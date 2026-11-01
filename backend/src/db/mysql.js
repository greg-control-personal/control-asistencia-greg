// Adaptador MySQL 8 (modo oficina). Requiere: npm install mysql2
import { ddl } from './esquema.js';

export async function abrirMysql(cfg) {
  let mysql;
  try { mysql = (await import('mysql2/promise')).default; } catch {
    throw new Error('Falta el paquete mysql2. Ejecute "npm install" dentro de la carpeta backend.');
  }
  const pool = mysql.createPool({ host: cfg.host, port: cfg.port, user: cfg.user, password: cfg.password, database: cfg.database,
    connectionLimit: 5, dateStrings: true, decimalNumbers: true });
  const envolver = (con) => ({
    dialecto: 'mysql',
    async all(sql, p = []) { const [r] = await con.query(sql, p); return r; },
    async get(sql, p = []) { const [r] = await con.query(sql, p); return r[0]; },
    async run(sql, p = []) { const [r] = await con.query(sql, p); return { id: r.insertId, cambios: r.affectedRows }; },
  });
  const api = {
    ...envolver(pool),
    async tx(fn) {
      const con = await pool.getConnection();
      try { await con.beginTransaction(); const r = await fn({ ...envolver(con), tx: (f) => f(envolver(con)) }); await con.commit(); return r; }
      catch (e) { await con.rollback(); throw e; } finally { con.release(); }
    },
    async crearEsquema() {
      for (const s of ddl('mysql')) {
        try { await pool.query(s); } catch (e) { if (e.code !== 'ER_DUP_KEYNAME') throw e; } // índice ya existente
      }
    },
    async cerrar() { await pool.end(); },
  };
  return api;
}
