// Adaptador SQLite (módulo node:sqlite, incluido en Node.js 22+). Se usa en el modo demo y para desarrollo.
import { DatabaseSync } from 'node:sqlite';
import { ddl } from './esquema.js';

export function abrirSqlite(ruta) {
  const db = new DatabaseSync(ruta);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  const api = {
    dialecto: 'sqlite',
    async all(sql, p = []) { return db.prepare(sql).all(...p); },
    async get(sql, p = []) { return db.prepare(sql).get(...p); },
    async run(sql, p = []) { const r = db.prepare(sql).run(...p); return { id: Number(r.lastInsertRowid), cambios: Number(r.changes) }; },
    async tx(fn) {
      db.exec('BEGIN');
      try { const r = await fn(api); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
    },
    async crearEsquema() { for (const s of ddl('sqlite')) db.exec(s); },
    /** Copia consistente de la base aunque el sistema esté en uso (VACUUM INTO). */
    async respaldarEn(ruta) { db.exec(`VACUUM INTO '${ruta.replace(/'/g, "''")}'`); },
    async cerrar() { db.close(); },
  };
  return api;
}
