// Deja la base lista para usarse: respalda si va a cambiar la estructura, aplica migraciones y siembra los datos iniciales.
import { aplicarMigraciones, versionEsquema, VERSION_ESQUEMA } from './migraciones.js';
import { sembrar } from '../semilla.js';
import { respaldar } from '../respaldo.js';

export async function prepararBase(db, cfg) {
  if (db.dialecto === 'sqlite' && cfg.modo !== 'demo') {
    const enUso = await db.get("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'usuario'");
    if (enUso && await versionEsquema(db) < VERSION_ESQUEMA) console.log('Respaldo antes de actualizar la base:', await respaldar(db, cfg, 'antes-de-migrar'));
  }
  const migradas = await aplicarMigraciones(db);
  await sembrar(db);
  return migradas;
}
