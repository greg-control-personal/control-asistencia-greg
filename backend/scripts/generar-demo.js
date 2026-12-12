// Genera reportes FICTICIOS con el mismo formato que exporta el SIGA, para el modo demo y para pruebas.
// Ningún DNI ni nombre corresponde a personas reales.
import fs from 'node:fs';
import path from 'node:path';
import { RAIZ } from '../src/config.js';
import { FERIADOS_2026 } from '../src/semilla.js';
import { rangoFechas, diaSemana } from '../src/modulos/asistencia/motor.js';

const SALIDA = path.join(RAIZ, '..', 'datos-demo');
let semilla = 20261030;
const rnd = () => ((semilla = (semilla * 1664525 + 1013904223) % 4294967296) / 4294967296);
const entre = (a, b) => a + rnd() * (b - a);
const hms = (s) => [Math.floor(s / 3600), Math.floor(s / 60) % 60, Math.floor(s) % 60].map((x) => String(x).padStart(2, '0')).join(':');
const H = (h, m = 0) => h * 3600 + m * 60;
const feriados = new Set(FERIADOS_2026.map((f) => f[0]));
const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Setiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const DIAS_L = ['Lunes', 'Martes', 'Miercoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const DIAS_C = ['LUN', 'MAR', 'MIE', 'JUE', 'VIE', 'SAB', 'DOM'];

export const TRABAJADORES = [
  { dni: '70000101', nombres: 'ROJAS PAREDES LUCIA ELENA', grupo: 'OFICINA', situacion: 'NOMBRADO', perfil: 'puntual', vac: ['2026-02-02', '2026-02-13'] },
  { dni: '70000102', nombres: 'SALAZAR VEGA MARCO ANTONIO', grupo: 'OFICINA', situacion: 'CAS', perfil: 'tardon' },
  { dni: '70000103', nombres: 'CHAVEZ LLONTOP ROSA MARIA', grupo: 'OFICINA', situacion: 'CAS INDETERMINADO', perfil: 'fallas' },
  { dni: '70000104', nombres: 'GUEVARA SANTISTEBAN JORGE LUIS', grupo: 'OFICINA', situacion: 'DESTACADO', perfil: 'irregular', dm: ['2026-05-11', '2026-05-13'] },
  { dni: '70000105', nombres: 'MECHAN DIAZ KAREN PATRICIA', grupo: 'OFICINA', situacion: 'CAS TRANSITORIO', perfil: 'almuerzo' },
  { dni: '70000106', nombres: 'CAPUÑAY ACOSTA PEDRO PABLO', grupo: 'LIMPIEZA', situacion: 'NOMBRADO', perfil: 'limpieza_fds', vac: ['2026-08-03', '2026-08-28'] },
  { dni: '70000107', nombres: 'SANTA CRUZ FIESTAS NELLY', grupo: 'LIMPIEZA', situacion: 'CAS', perfil: 'limpieza' },
  { dni: '70000108', nombres: 'TORRES CUMPA WALTER IVAN', grupo: 'SEGURIDAD', situacion: 'CONTRATADO (FUNCIONAMIENTO)', perfil: 'seguridad' },
];
// Cuenta de vacaciones de demostración. Las cifras reproducen los casos de la oficina sin datos reales.
export const VACACIONES = {
  ingresos: { 70000101: '2016-03-01', 70000102: '2023-07-10', 70000103: '2021-02-15', 70000104: '2012-05-02', 70000106: '2014-04-01', 70000107: '2024-08-19', 70000108: '2022-01-03' },
  goces: [
    { dni: '70000103', periodo: '2024-2025', desde: '2025-10-13', hasta: '2025-10-31', diasDeclarados: 19, expediente: 'DEMO-0001', fechaRegistro: '2025-10-06' },
    { dni: '70000106', periodo: '2025-2026', desde: '2026-08-03', hasta: '2026-08-28', diasDeclarados: 26, expediente: 'DEMO-0002', fechaRegistro: '2026-07-24', origen: 'SIGA' },
    { dni: '70000102', periodo: '2024-2025', desde: '2026-05-14', hasta: '2026-05-15', diasDeclarados: 2, expediente: 'DEMO-0003', fechaRegistro: '2026-05-11' },
    { dni: '70000102', periodo: '2024-2025', desde: '2026-12-21', hasta: '2026-12-31', diasDeclarados: 11, expediente: '', fechaRegistro: '', observacion: 'Pedido verbal; falta el documento' },
  ],
};
export const NUEVO = { dni: '70000109', nombres: 'BANCES ZEÑA CARLOS ALBERTO', grupo: null, situacion: 'POR DEFINIR', perfil: 'puntual' };

function marcasDelDia(t, f) {
  const ds = diaSemana(f); const lab = ds < 5;
  const manual = (h, motivo) => ({ s: h, manual: true, motivo });
  if (t.vac && f >= t.vac[0] && f <= t.vac[1]) return [manual(H(5), `VACACIONES DEL ${t.vac[0].slice(8)} AL ${t.vac[1].slice(8)} DE ${MESES[Number(f.slice(5, 7)) - 1].toUpperCase()}`)];
  if (t.dm && f >= t.dm[0] && f <= t.dm[1]) return [manual(H(5), 'Descanso medico')];
  if (t.perfil === 'seguridad') {
    if (rnd() < 0.45) return [];
    return rnd() < 0.5 ? [{ s: H(6, 50) + entre(0, 900) }, { s: H(19) + entre(0, 900) }] : [{ s: H(18, 50) + entre(0, 900) }];
  }
  if (feriados.has(f)) return [];
  if (t.perfil.startsWith('limpieza')) {
    if (!lab) return t.perfil === 'limpieza_fds' && ds === 5 && rnd() < 0.3 ? [{ s: H(5, 20) + entre(0, 1500) }, { s: H(12) + entre(0, 5400) }] : [];
    if (rnd() < 0.04) return [];
    const ent = H(5, 15) + entre(0, t.perfil === 'limpieza_fds' ? 2400 : 1200);
    const ms = [{ s: ent }, { s: H(13, 30) + entre(-300, t.perfil === 'limpieza_fds' ? 10800 : 1800) }];
    if (rnd() < 0.05) ms.pop();
    if (rnd() < 0.04) ms.push({ s: ms[ms.length - 1].s + entre(1, 5) }); // rebote
    return ms;
  }
  if (!lab) return [];
  const p = t.perfil;
  if (rnd() < (p === 'irregular' ? 0.06 : 0.015)) return [];
  let ent = H(7, 5) + entre(0, 1500);
  if (p === 'tardon' && rnd() < 0.45) ent = H(7, 36) + entre(0, 1800);
  if (p === 'irregular' && rnd() < 0.15) ent = H(7, 40) + entre(0, 2400);
  const sal = H(16, 30) + entre(-200, 2700);
  let ms = [{ s: ent }, { s: sal }];
  if (p === 'almuerzo' && rnd() < 0.6) ms = [{ s: ent }, { s: H(13) + entre(-300, 600) }, { s: H(14) + entre(-120, 1500) }, { s: sal }];
  if (p === 'fallas' && rnd() < 0.12) ms = [manual(rnd() < 0.5 ? H(7, 30) : H(7, 25), rnd() < 0.5 ? 'FALLAS EN EL BIOMETRICO' : 'FALLA BIOMETRICO'), { s: sal }];
  if (p === 'fallas' && rnd() < 0.05) ms.pop();
  if (p === 'irregular' && rnd() < 0.12) ms.splice(1, 0, { s: H(11) + entre(0, 3600) });           // marca suelta: impar
  if (p === 'irregular' && rnd() < 0.08) ms.push({ s: ms[ms.length - 1].s + entre(1, 4) });     // rebote
  return ms;
}

function tablaHtml(cab, filas) {
  return '<table><tr>' + cab.map((c) => `<td><b>${c}</b></td>`).join('') + '</tr>' +
    filas.map((f) => '<tr>' + f.map((v) => `<td>${v ?? ''}</td>`).join('') + '</tr>').join('') + '</table>';
}

export function generar(desde, hasta, carpeta, trabajadores, alterar = () => {}) {
  fs.mkdirSync(carpeta, { recursive: true });
  for (const t of trabajadores) {
    semilla = Number(t.dni);                       // mismo trabajador -> mismas marcas en cualquier corrida
    const marcas = []; const dias = [];
    for (const f of rangoFechas('2026-01-01', hasta)) {
      const ms = marcasDelDia(t, f).map((m) => ({ ...m, s: Math.round(m.s) })).sort((a, b) => a.s - b.s);
      if (f < desde) continue;
      alterar(t, f, ms);
      const ds = diaSemana(f);
      for (const m of ms) marcas.push(['GRED', 'HORARIO ORDINARIO', t.dni, t.nombres, f, hms(m.s), m.manual ? 1 : 0, m.motivo || '', DIAS_L[ds], MESES[Number(f.slice(5, 7)) - 1], f.slice(0, 4), Number(f.slice(8))]);
      const jornada = ds < 5 ? 480 : 0;
      const lab = ms.length >= 2 ? (ms[ms.length - 1].s - ms[0].s) / 60 : ms.length === 1 ? 0 : null;
      const pr = jornada - (lab ?? 0);
      const fmt = (min) => `${min < 0 ? '-' : ''}${hms(Math.abs(min) * 60)}`;
      dias.push([t.dni.slice(-5), 'HORARIO ORDINARIO', 90001, 'GRED', t.nombres, t.dni, f, fmt(jornada),
        ms.length ? `${hms(ms[0].s)}-${hms(ms[ms.length - 1].s)}` : '', DIAS_C[ds], lab === null ? '' : fmt(lab), fmt(pr)]);
    }
    fs.writeFileSync(path.join(carpeta, `reporte-marc-${t.dni}.xls`), tablaHtml(['depe_nombrecorto', 'hora_descripcion', 'pers_dni', 'empleado', 'pema_fecha', 'pema_hora', 'pema_tipo', 'pema_autorizacion', 'dia', 'mes', 'anno', 'numdia'], marcas), 'latin1');
    fs.writeFileSync(path.join(carpeta, `reporte-HL-vs-HR-${t.dni}.xls`), tablaHtml(['pers_id', 'hora_descripcion', 'depe_id', 'depe_nombrecorto', 'empleado', 'pers_dni', 'fecha', 'jornada', 'marcaciones', 'dia_semana', 'horasxdia_trabajado_empleado', 'por_recuperar'], dias), 'latin1');
  }
}

if (process.argv[1] && process.argv[1].endsWith('generar-demo.js')) {
  fs.rmSync(SALIDA, { recursive: true, force: true });
  generar('2026-01-01', '2026-10-16', path.join(SALIDA, 'carga-inicial'), TRABAJADORES);
  // Archivos para probar la importación: reportes más recientes, con dos marcas "borradas por TI" en septiembre y un trabajador nuevo
  generar('2026-01-01', '2026-10-23', path.join(SALIDA, 'para-probar'), [TRABAJADORES[1], NUEVO], (t, f, ms) => {
    if (t.dni === '70000102' && (f === '2026-09-15' || f === '2026-09-22') && ms.length) ms.splice(ms.length - 1, 1);
  });
  fs.writeFileSync(path.join(SALIDA, 'padron-demo.json'), JSON.stringify(TRABAJADORES.map(({ dni, nombres, grupo, situacion }) => ({ dni, nombres, grupo, situacion })), null, 2));
  fs.writeFileSync(path.join(SALIDA, 'vacaciones-demo.json'), JSON.stringify(VACACIONES, null, 2));
  fs.writeFileSync(path.join(SALIDA, 'LEAME.txt'), 'Datos FICTICIOS generados por backend/scripts/generar-demo.js con el formato de los reportes del SIGA.\r\nNingún DNI ni nombre corresponde a personas reales.\r\n\r\ncarga-inicial/: se carga sola al iniciar el modo demo (01/01 al 16/10/2026).\r\npara-probar/: úselos en la pantalla Importar (rango 01/01/2026 al 23/10/2026) para ver la detección de cambios y un trabajador nuevo.\r\n');
  console.log('Datos demo generados en', SALIDA);
}
