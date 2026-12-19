// Enrutador mínimo sobre node:http (sin dependencias externas).
import fs from 'node:fs';
import path from 'node:path';

export class ErrorHttp extends Error { constructor(estado, mensaje) { super(mensaje); this.estado = estado; } }

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json' };

export function crearEnrutador({ publico, sesiones, modulos = async () => ({}) }) {
  const rutas = [];
  const agregar = (metodo, patron, manejador, opciones = {}) => {
    const claves = [];
    const re = new RegExp('^' + patron.replace(/:(\w+)/g, (_, k) => { claves.push(k); return '([^/]+)'; }) + '$');
    rutas.push({ metodo, re, claves, manejador, publica: !!opciones.publica, modulo: opciones.modulo || null });
  };
  const api = {
    get: (p, h, o) => agregar('GET', p, h, o), post: (p, h, o) => agregar('POST', p, h, o),
    put: (p, h, o) => agregar('PUT', p, h, o), delete: (p, h, o) => agregar('DELETE', p, h, o),
    async atender(req, res) {
      const url = new URL(req.url, 'http://localhost');
      try {
        if (url.pathname.startsWith('/api/')) {
          for (const r of rutas) {
            if (r.metodo !== req.method) continue;
            const m = url.pathname.match(r.re);
            if (!m) continue;
            const params = Object.fromEntries(r.claves.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
            const sesion = sesiones.leer(req);
            if (!r.publica && !sesion) throw new ErrorHttp(401, 'Sesión no válida o vencida');
            // Un módulo desactivado en Reglas y configuración no responde (ADR-012)
            if (r.modulo && !(await modulos())[r.modulo]) throw new ErrorHttp(403, 'Este módulo está desactivado. Puede activarlo en Reglas y configuración, pestaña Módulos.');
            const cuerpo = ['POST', 'PUT', 'DELETE'].includes(req.method) ? await leerJson(req) : {};
            const ctx = { req, res, params, consulta: Object.fromEntries(url.searchParams), cuerpo, sesion };
            const salida = await r.manejador(ctx);
            if (res.writableEnded) return;
            return enviarJson(res, 200, salida ?? { ok: true });
          }
          throw new ErrorHttp(404, 'Ruta no encontrada');
        }
        return servirEstatico(publico, url.pathname, res);
      } catch (e) {
        const estado = e.estado || 500;
        if (estado === 500) console.error(e);
        enviarJson(res, estado, { error: estado === 500 ? 'Error interno del servidor' : e.message });
      }
    },
  };
  return api;
}

async function leerJson(req, limite = 25 * 1024 * 1024) {
  let total = 0; const partes = [];
  for await (const c of req) { total += c.length; if (total > limite) throw new ErrorHttp(413, 'La solicitud es demasiado grande'); partes.push(c); }
  if (!total) return {};
  try { return JSON.parse(Buffer.concat(partes).toString('utf8')); } catch { throw new ErrorHttp(400, 'JSON inválido'); }
}

export function enviarJson(res, estado, datos) {
  res.writeHead(estado, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(datos));
}

export function enviarArchivo(res, nombre, tipo, contenido) {
  res.writeHead(200, { 'Content-Type': tipo, 'Content-Disposition': `attachment; filename="${nombre}"`, 'Cache-Control': 'no-store' });
  res.end(contenido);
}

function servirEstatico(publico, ruta, res) {
  let archivo = path.normalize(path.join(publico, ruta));
  if (!archivo.startsWith(publico)) throw new ErrorHttp(403, 'Prohibido');
  if (!fs.existsSync(archivo) || fs.statSync(archivo).isDirectory()) archivo = path.join(publico, 'index.html'); // SPA
  if (!fs.existsSync(archivo)) throw new ErrorHttp(404, 'No se encontró la interfaz. Compile el frontend (ver README).');
  res.writeHead(200, { 'Content-Type': MIME[path.extname(archivo)] || 'application/octet-stream' });
  fs.createReadStream(archivo).pipe(res);
}
