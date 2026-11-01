// Migraciones del esquema. Cada versión se aplica una sola vez y queda registrada en esquema_version.
import { ahora, hoyLocal } from '../tiempo.js';
// Para cambiar la estructura de la base en una versión futura: agregar un elemento al final, nunca editar los anteriores.
export const MIGRACIONES = [
  { version: 1, descripcion: 'Esquema inicial (v0.1)', aplicar: (db) => db.crearEsquema() },
  // { version: 2, descripcion: 'Horarios especiales por trabajador', aplicar: async (db) => { await db.run('CREATE TABLE ...'); } },
];

export async function aplicarMigraciones(db) {
  await db.run('CREATE TABLE IF NOT EXISTS esquema_version (version INT PRIMARY KEY, descripcion VARCHAR(200), aplicada_en VARCHAR(19))');
  const hechas = new Set((await db.all('SELECT version FROM esquema_version')).map((r) => Number(r.version)));
  const aplicadas = [];
  for (const m of MIGRACIONES) {
    if (hechas.has(m.version)) continue;
    await m.aplicar(db);
    await db.run('INSERT INTO esquema_version (version, descripcion, aplicada_en) VALUES (?, ?, ?)',
      [m.version, m.descripcion, ahora()]);
    aplicadas.push(m.version);
  }
  return aplicadas;
}
export const versionEsquema = async (db) => Number((await db.get('SELECT MAX(version) AS v FROM esquema_version'))?.v || 0);
