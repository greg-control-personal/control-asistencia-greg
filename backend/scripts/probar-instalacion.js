// Prueba de instalación: usa un paquete ya descomprimido (dist/control-asistencia-vX.Y.Z) como lo haría la oficina, en una carpeta
// temporal y en modo oficina (no demo), con los reportes FICTICIOS de datos-demo. No toca la base real de esta PC.
//
//   node backend/scripts/probar-instalacion.js <carpeta del paquete nuevo> [--desde <carpeta de un paquete anterior>]
//
// Con --desde, primero instala la versión anterior, le carga datos y después actualiza a la nueva sobre la misma carpeta de datos
// (el caso de la oficina, que hoy tiene la v0.2.0).
import fs from 'node:fs';
import os from 'node:os';
import net from 'node:net';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';

const args = process.argv.slice(2);
const nuevo = path.resolve(args[0] || '');
const iAnterior = args.indexOf('--desde');
const anterior = iAnterior >= 0 ? path.resolve(args[iAnterior + 1]) : null;
if (!fs.existsSync(path.join(nuevo, 'app', 'backend', 'src', 'cli.js'))) { console.error('Indique la carpeta de un paquete descomprimido'); process.exit(2); }

const base = fs.mkdtempSync(path.join(os.tmpdir(), 'ca-instalacion-'));
const resultados = []; let fallas = 0;
const anotar = (ok, texto) => { resultados.push(`${ok ? 'OK   ' : 'FALLA'} ${texto}`); if (!ok) fallas++; console.log(resultados.at(-1)); };
const puertoLibre = () => new Promise((r) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });

async function instalarConfig() {
  const puerto = await puertoLibre();
  fs.writeFileSync(path.join(base, 'config.env'), ['MOTOR_BD=sqlite', 'HOST=127.0.0.1', `PUERTO=${puerto}`, 'SESION_HORAS=8', 'RESPALDOS_CONSERVAR=30',
    // Ruta completa: la v0.2.0 entendía una ruta relativa desde la carpeta donde se ejecuta, no desde este archivo
    `CARPETA_DATOS=${path.join(base, 'datos')}`, ''].join('\r\n'));
  return puerto;
}
const entorno = () => ({ ...process.env, ARCHIVO_CONFIG: path.join(base, 'config.env'), MODO: '' });
const cli = (paquete, ...a) => spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', path.join(paquete, 'app', 'backend', 'src', 'cli.js'), ...a],
  { env: entorno(), input: a[0] === 'crear-usuario' ? 'clave-de-prueba\n' : '\n', encoding: 'utf8', cwd: base });

async function conServidor(paquete, puerto, fn) {
  const proc = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', path.join(paquete, 'app', 'backend', 'src', 'servidor.js')], { env: entorno() });
  let salida = ''; proc.stdout.on('data', (d) => { salida += d; }); proc.stderr.on('data', (d) => { salida += d; });
  const url = `http://127.0.0.1:${puerto}`;
  for (let i = 0; i < 100; i++) { try { await fetch(url + '/api/info'); break; } catch { await new Promise((r) => setTimeout(r, 150)); } }
  try { return await fn(url, salida); } finally { proc.kill(); await new Promise((r) => proc.on('exit', r)); }
}
async function sesion(url) {
  const r = await fetch(url + '/api/sesion', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario: 'prueba', clave: 'clave-de-prueba' }) });
  const cookie = (r.headers.get('set-cookie') || '').split(';')[0];
  const pedir = async (m, ruta, cuerpo) => {
    const x = await fetch(url + ruta, { method: m, headers: { Cookie: cookie, ...(cuerpo ? { 'Content-Type': 'application/json' } : {}) }, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
    return { estado: x.status, datos: (x.headers.get('content-type') || '').includes('json') ? await x.json() : null };
  };
  return { ok: r.status === 200, pedir };
}
/** Lo que haría la responsable después de importar: asignar a cada trabajador su grupo (los DNI nuevos llegan sin grupo). */
async function asignarGrupos(paquete, s) {
  const padron = JSON.parse(fs.readFileSync(path.join(paquete, 'app', 'datos-demo', 'padron-demo.json'), 'utf8'));
  let n = 0;
  for (const t of padron) n += (await s.pedir('POST', '/api/personal', { dni: t.dni, nombres: t.nombres, grupo: t.grupo, situacion_laboral: t.situacion, unidad: 'GRED' })).estado === 200;
  return n;
}
const reportes = (paquete) => {
  const dir = path.join(paquete, 'app', 'datos-demo', 'carga-inicial');
  return fs.readdirSync(dir).map((n) => ({ nombre: n, contenido: fs.readFileSync(path.join(dir, n)).toString('base64') }));
};

console.log(`Carpeta temporal: ${base}`);
const puerto = await instalarConfig();

if (anterior) {
  console.log(`\n== Versión anterior: ${path.basename(anterior)}`);
  const u = cli(anterior, 'crear-usuario', 'prueba', 'Usuario de prueba');
  anotar(u.status === 0, `crear el usuario con la versión anterior (${(u.stdout + u.stderr).trim().split('\n').at(-1)})`);
  await conServidor(anterior, puerto, async (url) => {
    const s = await sesion(url); anotar(s.ok, 'iniciar sesión en la versión anterior');
    const imp = await s.pedir('POST', '/api/importaciones/aplicar', { archivos: reportes(anterior), desde: '2026-01-01', hasta: '2026-10-16' });
    anotar(imp.estado === 200, `importar ${reportes(anterior).length} reportes del SIGA (ficticios) en la versión anterior`);
    const per = await s.pedir('GET', '/api/personal'); anotar(per.datos?.length >= 8, `padrón con ${per.datos?.length} trabajadores`);
    anotar(await asignarGrupos(anterior, s) >= 8, 'asignar el grupo de cada trabajador en la versión anterior');
    const ajuste = await s.pedir('PUT', '/api/asistencia/70000102/2026-10-05/ajuste', { tipo: 'NOTA', nota: 'Ajuste hecho en la versión anterior' });
    anotar(ajuste.estado === 200, 'registrar un ajuste en la versión anterior');
  });
}

console.log(`\n== Versión nueva: ${path.basename(nuevo)}`);
if (!anterior) { const u = cli(nuevo, 'crear-usuario', 'prueba', 'Usuario de prueba'); anotar(u.status === 0, 'crear el usuario'); }
const v = cli(nuevo, 'version');
anotar(v.status === 0 && /esquema de base de datos v7/.test(v.stdout), `versión y esquema: ${v.stdout.trim().split('\n').at(-1)}`);
if (anterior) {
  const previos = fs.readdirSync(path.join(base, 'datos', 'respaldos')).filter((f) => f.includes('antes-de-migrar'));
  anotar(previos.length > 0, `antes de actualizar la base se guardó un respaldo (${previos[0] || 'ninguno'})`);
}
await conServidor(nuevo, puerto, async (url, salida) => {
  const info = await (await fetch(url + '/api/info')).json();
  anotar(info.modo === 'oficina', `el servidor arranca en modo oficina, v${info.version}, solo en 127.0.0.1`);
  const s = await sesion(url); anotar(s.ok, 'iniciar sesión');
  if (!anterior) {
    const imp = await s.pedir('POST', '/api/importaciones/aplicar', { archivos: reportes(nuevo), desde: '2026-01-01', hasta: '2026-10-16' });
    anotar(imp.estado === 200, `importar ${reportes(nuevo).length} reportes del SIGA (ficticios)`);
    anotar(await asignarGrupos(nuevo, s) >= 8, 'asignar el grupo de cada trabajador del padrón');
  } else {
    const a = await s.pedir('GET', '/api/asistencia/70000102?desde=2026-10-01&hasta=2026-10-31');
    anotar(a.datos?.dias?.find((d) => d.fecha === '2026-10-05')?.ajuste?.nota === 'Ajuste hecho en la versión anterior', 'los datos y ajustes de la versión anterior se conservan');
    const per = await s.pedir('GET', '/api/personal');
    anotar(per.datos?.filter((t) => t.grupo).length >= 8, `el padrón anterior se conserva con sus grupos (${per.datos?.length} trabajadores)`);
  }
  const a = await s.pedir('GET', '/api/asistencia/70000102?desde=2026-10-01&hasta=2026-10-31');
  anotar(a.estado === 200 && a.datos.dias.length > 0 && a.datos.saldo, `asistencia de octubre calculada con el motor nuevo (${a.datos?.dias?.length} días, saldo del mes)`);
  const m = await s.pedir('GET', '/api/modulos');
  anotar(m.datos?.estado?.descuentos === false && m.datos?.estado?.panel === true, 'módulos opcionales: Descuentos apagado y los demás activos');
  const p = await s.pedir('GET', '/api/panel?mes=2026-09'); anotar(p.estado === 200 && p.datos.diario.length > 0, 'panel de puntualidad');
  const l = await s.pedir('GET', '/api/llamados?mes=2026-10'); anotar(l.estado === 200, `llamados de atención (${l.datos?.trabajadores?.length} propuestos en octubre)`);
  const d = await s.pedir('GET', '/api/descuentos?mes=2026-10'); anotar(d.estado === 403, 'la API de Descuentos responde 403 mientras está apagado');
  const h = await s.pedir('GET', '/api/auditoria/verificar'); anotar(h.datos?.integro === true, `historial íntegro (${h.datos?.registros} registros, código ${h.datos?.codigo})`);
  const html = await (await fetch(url + '/')).text(); anotar(/<div id="raiz">/.test(html), 'la interfaz compilada se sirve');
});
const r = cli(nuevo, 'respaldar', 'prueba');
anotar(r.status === 0 && fs.existsSync(path.join(base, 'datos', 'respaldos')), `respaldo manual (${r.stdout.trim().split(/[\\/]/).at(-1)})`);
const va = cli(nuevo, 'verificar-auditoria');
anotar(va.status === 0, `verificar-auditoria: ${va.stdout.trim().split('\n')[0]}`);
const lr = cli(nuevo, 'restaurar');
anotar(lr.status === 0 && /Cancelado/.test(lr.stdout), `restaurar muestra los respaldos y se puede cancelar sin cambiar nada (${(lr.stdout.match(/^\s+\d+\./gm) || []).length} respaldos)`);

console.log(`\n${resultados.length - fallas} de ${resultados.length} comprobaciones correctas.`);
fs.rmSync(base, { recursive: true, force: true });
process.exitCode = fallas ? 1 : 0;
