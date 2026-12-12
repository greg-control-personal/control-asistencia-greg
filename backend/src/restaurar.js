// Restauración de un respaldo. Verifica la copia antes de usarla y guarda la base actual para poder deshacer.
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { abrirSqlite } from './db/sqlite.js';
import { VERSION_ESQUEMA } from './db/migraciones.js';
import { prepararBase } from './db/preparar.js';
import { crearServicioAuditoria } from './modulos/auditoria/servicio.js';
import { ahora } from './tiempo.js';

const ANEXOS = ['-wal', '-shm'];

export function listarRespaldos(cfg) {
  if (!fs.existsSync(cfg.respaldos)) return [];
  return fs.readdirSync(cfg.respaldos).filter((f) => f.endsWith('.sqlite')).map((nombre) => {
    const ruta = path.join(cfg.respaldos, nombre);
    const m = nombre.match(/_(\d{4})(\d{2})(\d{2})_(\d{2})(\d{2})(\d{2})_(.+)\.sqlite$/);
    return { nombre, ruta, fecha: m ? `${m[1]}-${m[2]}-${m[3]} ${m[4]}:${m[5]}:${m[6]}` : '', motivo: m ? m[7] : '', kb: Math.round(fs.statSync(ruta).size / 1024) };
  }).sort((a, b) => (b.fecha || b.nombre).localeCompare(a.fecha || a.nombre));
}

/** Abre la copia en solo lectura y comprueba que esté sana y sea de este sistema. */
export function revisarRespaldo(ruta) {
  if (!fs.existsSync(ruta)) throw new Error(`No existe el respaldo: ${ruta}`);
  let db;
  try {
    db = new DatabaseSync(ruta, { readOnly: true });
    const uno = (sql) => Object.values(db.prepare(sql).get())[0];
    if (uno('PRAGMA integrity_check') !== 'ok') throw new Error('la copia está dañada');
    const esquema = Number(uno('SELECT MAX(version) FROM esquema_version') || 0);
    if (esquema > VERSION_ESQUEMA) throw new Error(`es de una versión más nueva del programa (esquema ${esquema})`);
    return { esquema, trabajadores: Number(uno('SELECT COUNT(*) FROM trabajador')), marcas: Number(uno('SELECT COUNT(*) FROM marcacion')),
      ajustes: Number(uno('SELECT COUNT(*) FROM ajuste_dia')), usuarios: Number(uno('SELECT COUNT(*) FROM usuario')) };
  } catch (e) { throw new Error(`No se puede usar ${path.basename(ruta)}: ${e.message}`); } finally { db?.close(); }
}

/**
 * Reemplaza la base actual por el respaldo. El sistema debe estar cerrado.
 * Los archivos -wal y -shm de la base anterior se borran: si quedaran, SQLite volvería a aplicar los cambios viejos sobre el respaldo.
 */
export async function restaurar(cfg, ruta, usuario = 'sistema') {
  const contenido = revisarRespaldo(ruta);
  fs.mkdirSync(cfg.respaldos, { recursive: true });
  let previo = null;
  if (fs.existsSync(cfg.sqlite)) {
    const base = path.join(cfg.respaldos, `asistencia_${ahora().replace(/[-:]/g, '').replace(' ', '_')}_antes-de-restaurar`);
    for (let i = 1; !previo || fs.existsSync(previo); i++) previo = `${base}${i > 1 ? `-${i}` : ''}.sqlite`;
    let db;
    try {
      db = new DatabaseSync(cfg.sqlite, { timeout: 500 });
      // Salir del modo WAL exige ser la única conexión: si el sistema está abierto, falla aquí y no se toca nada.
      db.exec('PRAGMA journal_mode = DELETE');
      db.prepare('SELECT COUNT(*) FROM sqlite_master').get();
    } catch (e) {
      if (/locked|busy/i.test(e.message)) throw new Error('El sistema está abierto. Deténgalo (herramientas\\detener.bat) y vuelva a intentar.');
      // Base actual dañada: justo el caso en que más se necesita restaurar. Se guarda tal como está.
      console.warn('La base actual está dañada; se guarda una copia sin procesar.');
      db?.close(); db = null;
      for (const a of ANEXOS) if (fs.existsSync(cfg.sqlite + a)) fs.copyFileSync(cfg.sqlite + a, previo + a);
    } finally { db?.close(); }
    fs.copyFileSync(cfg.sqlite, previo);
  }
  const colocar = (origen) => {
    const nueva = `${cfg.sqlite}.nueva`;
    fs.mkdirSync(path.dirname(cfg.sqlite), { recursive: true });
    fs.copyFileSync(origen, nueva);
    for (const a of ANEXOS) fs.rmSync(cfg.sqlite + a, { force: true });
    fs.renameSync(nueva, cfg.sqlite);
  };
  let db;
  try {
    colocar(ruta);
    db = abrirSqlite(cfg.sqlite);
    await prepararBase(db, cfg);
    const marcas = Number((await db.get('SELECT COUNT(*) AS n FROM marcacion')).n);
    if (marcas !== contenido.marcas) throw new Error(`el respaldo tiene ${contenido.marcas} marcas y la base quedó con ${marcas}`);
    await crearServicioAuditoria(db).registrar(usuario, 'RESPALDO_RESTAURADO', { archivo: path.basename(ruta), anterior: previo && path.basename(previo), ...contenido });
    await db.cerrar();
  } catch (e) {
    try { await db?.cerrar(); } catch { /* ya estaba cerrada */ }
    if (previo) colocar(previo);
    throw new Error(`No se pudo restaurar (${e.message}). ${previo ? 'La base quedó como estaba.' : ''}`);
  }
  return { ...contenido, previo };
}
