// Copias de seguridad de la base SQLite: automáticas (una por día) y a pedido (antes de cada actualización).
import { ahora, hoyLocal } from './tiempo.js';
import fs from 'node:fs';
import path from 'node:path';

const marca = () => ahora().replace(/[-:]/g, '').replace(' ', '_');

export async function respaldar(db, cfg, motivo = 'manual') {
  if (db.dialecto !== 'sqlite') throw new Error('Con MySQL use mysqldump (ver docs/despliegue.md).');
  fs.mkdirSync(cfg.respaldos, { recursive: true });
  const base = `asistencia_${marca()}_`; let destino = path.join(cfg.respaldos, `${base}${motivo}.sqlite`);
  for (let i = 2; fs.existsSync(destino); i++) destino = path.join(cfg.respaldos, `${base}${i}_${motivo}.sqlite`); // dos en el mismo segundo
  await db.respaldarEn(destino);
  const viejos = fs.readdirSync(cfg.respaldos).filter((f) => f.endsWith('_diario.sqlite')).sort();
  for (const f of viejos.slice(0, Math.max(0, viejos.length - cfg.respaldosConservar))) fs.rmSync(path.join(cfg.respaldos, f));
  return destino;
}

/** Hace un respaldo diario mientras el sistema esté encendido. */
export function programarRespaldoDiario(db, cfg) {
  if (db.dialecto !== 'sqlite' || cfg.modo === 'demo') return;
  const revisar = async () => {
    try {
      fs.mkdirSync(cfg.respaldos, { recursive: true });
      const hoy = hoyLocal().replace(/-/g, '');
      if (!fs.readdirSync(cfg.respaldos).some((f) => f.startsWith(`asistencia_${hoy}`) && f.endsWith('_diario.sqlite'))) {
        console.log('Respaldo diario:', await respaldar(db, cfg, 'diario'));
      }
    } catch (e) { console.error('No se pudo hacer el respaldo diario:', e.message); }
  };
  revisar();
  setInterval(revisar, 3 * 3600e3).unref();
}
