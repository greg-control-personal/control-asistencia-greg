import crypto from 'node:crypto';
import { ErrorHttp } from '../../http/enrutador.js';

export function hashClave(clave) {
  const sal = crypto.randomBytes(16).toString('hex');
  return `scrypt$${sal}$${crypto.scryptSync(clave, sal, 64).toString('hex')}`;
}
export function verificarClave(clave, hash) {
  const [, sal, h] = String(hash).split('$');
  if (!sal || !h) return false;
  const calc = crypto.scryptSync(clave, sal, 64);
  return crypto.timingSafeEqual(calc, Buffer.from(h, 'hex'));
}

// Sesiones en memoria: una sola usuaria y un solo proceso. Al reiniciar el servidor se vuelve a iniciar sesión.
export function crearSesiones(horas) {
  const activas = new Map();
  const leerCookie = (req) => Object.fromEntries((req.headers.cookie || '').split(';').map((c) => c.trim().split('=')).filter((p) => p.length === 2)).sesion;
  return {
    crear(res, usuario) {
      const token = crypto.randomBytes(32).toString('hex');
      activas.set(token, { ...usuario, expira: Date.now() + horas * 3600e3 });
      res.setHeader('Set-Cookie', `sesion=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${horas * 3600}`);
    },
    leer(req) {
      const t = leerCookie(req); const s = t && activas.get(t);
      if (!s) return null;
      if (s.expira < Date.now()) { activas.delete(t); return null; }
      return s;
    },
    cerrar(req, res) { activas.delete(leerCookie(req)); res.setHeader('Set-Cookie', 'sesion=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0'); },
  };
}

export function crearServicioSeguridad(db) {
  return {
    async autenticar(usuario, clave) {
      const u = await db.get('SELECT * FROM usuario WHERE usuario = ? AND activo = 1', [usuario || '']);
      if (!u || !verificarClave(clave || '', u.clave_hash)) throw new ErrorHttp(401, 'Usuario o contraseña incorrectos');
      return { id: u.id, usuario: u.usuario, nombre: u.nombre, rol: u.rol };
    },
    async crearUsuario(usuario, nombre, clave, rol = 'RESPONSABLE') {
      if (!usuario || !clave || clave.length < 8) throw new ErrorHttp(400, 'Usuario y contraseña (mínimo 8 caracteres) son obligatorios');
      await db.run('INSERT INTO usuario (usuario, nombre, clave_hash, rol, activo) VALUES (?, ?, ?, ?, 1)', [usuario, nombre, hashClave(clave), rol]);
    },
    async cambiarClave(id, actual, nueva) {
      const u = await db.get('SELECT * FROM usuario WHERE id = ?', [id]);
      if (!u || !verificarClave(actual || '', u.clave_hash)) throw new ErrorHttp(400, 'La contraseña actual no es correcta');
      if (!nueva || nueva.length < 8) throw new ErrorHttp(400, 'La nueva contraseña debe tener al menos 8 caracteres');
      await db.run('UPDATE usuario SET clave_hash = ? WHERE id = ?', [hashClave(nueva), id]);
    },
  };
}
