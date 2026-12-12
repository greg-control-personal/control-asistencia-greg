// Modo demo: crea la usuaria de demostración y carga datos FICTICIOS (carpeta datos-demo).
import fs from 'node:fs';
import path from 'node:path';
import { RAIZ } from './config.js';

export async function cargarDemo(s) {
  const hay = await s.db.get("SELECT COUNT(*) AS n FROM usuario WHERE usuario = 'demo'");
  if (Number(hay.n) === 0) await s.seguridad.crearUsuario('demo', 'Usuaria de demostración', 'demo1234');
  const imp = await s.db.get('SELECT COUNT(*) AS n FROM importacion');
  if (Number(imp.n) > 0) return;
  const base = path.join(RAIZ, '..', 'datos-demo');
  const carpeta = path.join(base, 'carga-inicial');
  if (!fs.existsSync(carpeta)) { console.warn('No se encontró datos-demo/carga-inicial; ejecute: node scripts/generar-demo.js'); return; }
  const padron = JSON.parse(fs.readFileSync(path.join(base, 'padron-demo.json'), 'utf8'));
  for (const t of padron) await s.personal.guardar({ dni: t.dni, nombres: t.nombres, grupo: t.grupo, situacion_laboral: t.situacion, unidad: 'GRED' }, 'demo');
  const archivos = fs.readdirSync(carpeta).map((n) => ({ nombre: n, contenido: fs.readFileSync(path.join(carpeta, n)).toString('base64') }));
  await s.importacion.aplicar({ archivos, desde: '2026-01-01', hasta: '2026-10-16' }, 'demo');
  const vac = JSON.parse(fs.readFileSync(path.join(base, 'vacaciones-demo.json'), 'utf8'));
  for (const t of padron) if (vac.ingresos[t.dni]) await s.personal.guardar({ dni: t.dni, nombres: t.nombres, grupo: t.grupo, situacion_laboral: t.situacion, unidad: 'GRED', fecha_ingreso: vac.ingresos[t.dni] }, 'demo');
  for (const { dni, ...g } of vac.goces) await s.vacaciones.registrar(dni, g, 'demo');
  console.log(`Modo demo: ${padron.length} trabajadores ficticios y ${archivos.length} reportes cargados.`);
}
