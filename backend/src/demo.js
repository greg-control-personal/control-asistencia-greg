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

/**
 * Modo expo (npm run demo:expo): sobre la demo, deja ejemplos FICTICIOS en todos los módulos para mostrarlos sin preparar nada:
 * los cuatro módulos activos, sueldos, papeletas de cada tipo, decisiones del mes, un ajuste y llamados de atención de septiembre.
 * Octubre queda con llamados por generar y días por revisar, para hacerlo en vivo. Se aplica una sola vez.
 */
export async function cargarExpo(s) {
  if (await s.db.get("SELECT valor FROM parametro WHERE clave = 'demo_expo'")) return;
  const u = 'demo';
  await s.reglas.guardarModulos({ papeletas: true, llamados: true, descuentos: true, panel: true }, u);
  const sueldos = { 70000101: 4200, 70000102: 3000, 70000103: 2800, 70000104: 3500, 70000105: 2400, 70000106: 1500, 70000107: 1500, 70000108: 1800 };
  for (const [dni, monto] of Object.entries(sueldos)) {
    if (await s.db.get('SELECT dni FROM trabajador WHERE dni = ?', [dni])) await s.descuentos.registrarSueldo({ dni, monto, vigente_desde: '2026-01-01', nota: 'Sueldo ficticio de la demostración' }, u);
  }
  const hhmm = (h) => h.slice(0, 5);
  const sumar = (h, min) => { const [a, b] = h.split(':').map(Number); const t = Math.min(23 * 60 + 59, a * 60 + b + Math.round(min)); return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };
  const papeleta = (dni, d, tipo, desde, hasta, a_cuenta, autoriza, documento, nota) =>
    s.papeletas.registrar({ dni, fecha: d.fecha, tipo, desde, hasta, a_cuenta, autoriza, documento, nota }, u).catch(() => null);
  const cuentas = ['RECUPERAR', 'CON_GOCE', 'DESCONTAR'];
  let n = 0, pap = 0;
  for (const mes of ['2026-09', '2026-10']) {
    const [desde, hasta] = [`${mes}-01`, `${mes}-${mes === '2026-09' ? '30' : '31'}`];
    for (const r of await s.asistencia.porTrabajador(desde, hasta)) {
      const g = r.grupo; const dni = r.trabajador.dni; if (!g || !r.dias.length) continue;
      // Permiso firmado por el jefe, con distinta cuenta según el trabajador
      // (salida antes de hora o salida en medio de la jornada)
      const salida = r.dias.find((d) => d.por_regularizar_min >= 5 && (d.salida_ant_min > 0 || d.marcas.length >= 4));
      if (salida) {
        const cuenta = cuentas[n++ % 3];
        const [ini, fin] = salida.salida_ant_min > 0 ? [hhmm(salida.marcas.at(-1).hora), g.salida] : [hhmm(salida.marcas[1].hora), hhmm(salida.marcas[2].hora)];
        if (await papeleta(dni, salida, 'PERMISO', ini, fin, cuenta, 'Jefe de la Unidad (ficticio)', `PAP-${mes.slice(5)}-${String(++pap).padStart(3, '0')}`,
          cuenta === 'CON_GOCE' ? 'Comisión de servicio' : 'Asunto personal')) {
          // Si va a recuperar, recupera otro día quedándose después de la salida
          const extra = cuenta === 'RECUPERAR' && r.dias.find((d) => d.fecha > salida.fecha && d.exceso_min >= 20 && d.deuda_tardanza_min === 0);
          if (extra) await papeleta(dni, extra, 'RECUPERACION', g.salida, sumar(g.salida, Math.min(extra.exceso_min, 90)), null, 'Jefe de la Unidad (ficticio)', `PAP-${mes.slice(5)}-${String(++pap).padStart(3, '0')}`, 'Recupera la salida anterior');
        }
      }
      // Quedarse por documentos urgentes: solo constancia, no se paga
      const perm = r.dias.find((d) => d.permanencia_min > 0);
      if (perm) await papeleta(dni, perm, 'PERMANENCIA', g.salida, hhmm(perm.marcas.at(-1).hora), null, 'Jefe de la Unidad (ficticio)', `PAP-${mes.slice(5)}-${String(++pap).padStart(3, '0')}`, 'Documentos urgentes');
      // Una tardanza con permiso del jefe (cita médica) deja de contar para el llamado de atención
      const tardes = r.dias.filter((d) => d.deuda_tardanza_min >= 20);
      if (tardes.length >= 4) await papeleta(dni, tardes[0], 'PERMISO', g.entrada, hhmm(tardes[0].marcas[0].hora), 'CON_GOCE', 'Jefe de la Unidad (ficticio)', `PAP-${mes.slice(5)}-${String(++pap).padStart(3, '0')}`, 'Cita médica');
      // En septiembre, la responsable ya decidió qué hacer con lo que quedó sin papeleta
      if (mes === '2026-09' && r.dias.some((d) => d.por_regularizar_min > 0)) await s.papeletas.decidir(dni, mes, { decision: n % 2 ? 'DESCONTAR' : 'RECUPERAR', nota: 'Coordinado con el jefe inmediato' }, u);
      // Un día sin marcas de septiembre justificado con sustento
      const sin = mes === '2026-09' && r.dias.find((d) => d.estado === 'SIN MARCAS');
      if (sin) await s.asistencia.guardarAjuste(dni, sin.fecha, { tipo: 'JUSTIFICADO', nota: 'Comisión de servicio: memorando N.° 045-2026 (ficticio)' }, u);
    }
  }
  // Llamados de septiembre ya generados; el primero, entregado. Los de octubre se generan en vivo.
  const sep = await s.llamados.delMes('2026-09');
  for (const [i, t] of sep.trabajadores.entries()) {
    if (t.llamado) continue;
    const { id } = await s.llamados.generar(t.dni, '2026-09', u);
    if (i === 0) await s.llamados.entregar(id, 'Recibido con cargo el 05/10/2026', u);
  }
  await s.db.run("INSERT INTO parametro (clave, valor) VALUES ('demo_expo', '1')");
  console.log(`Modo expo: módulos activos, ${Object.keys(sueldos).length} sueldos, ${pap} papeletas y ${sep.trabajadores.length} llamados de septiembre (todo ficticio).`);
}
