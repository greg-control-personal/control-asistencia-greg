// Panel de calidad: la diferencia con el SIGA repartida por causa, los indicadores y cada regla de detección. Datos ficticios.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { cargarConfig } from '../src/config.js';
import { crearAplicacion } from '../src/aplicacion.js';
import { cargarDemo } from '../src/demo.js';
import { CAUSAS, causasDelDia, conciliarConSiga, indicadores, detectarCasos, cuartil, limiteAtipico } from '../src/modulos/calidad/motor.js';
import { libroCalidad } from '../src/modulos/calidad/excel.js';
import { calcularDia } from '../src/modulos/asistencia/motor.js';

const OFICINA = { entrada: '07:30', salida: '16:30', jornada_min: 480, tolerancia_min: 5, refrigerio_min: 60, refrigerio_ini: '13:00', refrigerio_fin: '14:00', dias_laborables: [0, 1, 2, 3, 4], fin_semana: 'INFORMATIVO' };
const REGLAS = [{ palabra: 'vacacion', categoria: 'VACACIONES' }, { palabra: 'biometric', categoria: 'FALLA DEL BIOMÉTRICO' }];
const CTX = { reboteSeg: 60, maxMarcas: 6, feriados: new Map([['2026-10-08', 'Angamos']]), reglasMotivo: REGLAS, justifican: new Set(['VACACIONES']) };
const marca = (h) => (typeof h === 'string' ? { hora: h, manual: false, motivo: '' } : h);
/** Día calculado por el motor real, con la deuda que le pondría el SIGA. */
const dia = (fecha, horas, siga, ajuste) => ({ ...calcularDia(fecha, horas.map(marca), OFICINA, CTX), siga: siga === null ? null : { deuda_min: siga }, ...(ajuste || {}) });
const causas = (d) => Object.fromEntries([...causasDelDia(d, OFICINA)].map(([k, v]) => [k, v / 100]));

describe('causas de la diferencia', () => {
  test('un día calculado se reparte en salidas, refrigerio y tiempo fuera del horario, en ese orden', () => {
    // 07:30-10:00 y 11:00-15:30 = 7 h. El SIGA ve 07:30-15:30 = 8 h y no cobra nada.
    assert.deepEqual(causas(dia('2026-10-05', ['07:30:00', '10:00:00', '11:00:00', '15:30:00'], 0)), { salidas: -60 });
    // 07:30-16:00 = 8,5 h; con una hora de refrigerio son 7,5 h
    assert.deepEqual(causas(dia('2026-10-05', ['07:30:00', '16:00:00'], 0)), { refrigerio: -30 });
  });
  test('lo trabajado fuera del horario es su propia causa: no tapa la tardanza', () => {
    // 07:50-17:10: el SIGA ve 9 h 20 y no cobra nada; el sistema cobra los 20 min de tardanza
    assert.deepEqual(causas(dia('2026-10-05', ['07:50:00', '17:10:00'], 0)), { fuera_horario: -20 });
    // dentro de la tolerancia: el sistema perdona los 4 min
    assert.deepEqual(causas(dia('2026-10-05', ['07:34:00', '16:30:00'], 0)), { refrigerio: -4, fuera_horario: 4 });
  });
  test('si el SIGA usó otras marcas, la parte que no se explica va a horario o marcas distintas', () => {
    assert.deepEqual(causas(dia('2026-10-05', ['07:30:00', '16:00:00'], 120)), { jornada: 120, refrigerio: -30 });
  });
  test('feriados, vacaciones, días por revisar y días sin reporte del SIGA', () => {
    assert.deepEqual(causas(dia('2026-10-08', [], 480)), { feriados: 480 });
    assert.deepEqual(causas(dia('2026-10-05', [{ hora: '05:00:00', manual: true, motivo: 'VACACIONES' }], 480)), { vacaciones: 480 });
    assert.deepEqual(causas(dia('2026-10-05', ['07:30:00'], 480)), { por_revisar: 480 });
    assert.deepEqual(causas(dia('2026-10-05', [], 480)), {}, 'los dos cobran la jornada: no hay diferencia');
    assert.deepEqual(causas(dia('2026-10-05', [], null)), { sin_siga: -480 });
  });
  test('un ajuste vigente es su propia causa; uno desactualizado no', () => {
    const j = (desactualizado) => ({ estado: 'JUSTIFICADO', deuda_min: 0, ajuste: { tipo: 'JUSTIFICADO', desactualizado } });
    assert.deepEqual(causas(dia('2026-10-05', [], 480, j(false))), { ajustes: 480 });
    assert.deepEqual(causas({ ...dia('2026-10-05', ['07:30:00'], 480), ajuste: { tipo: 'JUSTIFICADO', desactualizado: true } }), { por_revisar: 480 });
  });
  test('suma exacta con 5000 días al azar, incluidos segundos y deudas arbitrarias', () => {
    let x = 7; const azar = (n) => { x = (x * 48271) % 2147483647; return x % n; };
    const hora = (s) => [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((v) => String(v).padStart(2, '0')).join(':');
    const dias = Array.from({ length: 5000 }, (_, i) => {
      const f = new Date(Date.UTC(2026, 0, 1 + (i % 360))).toISOString().slice(0, 10);
      const horas = Array.from({ length: azar(7) }, () => 18000 + azar(50000)).sort((a, b) => a - b).map(hora);
      return dia(f, horas, azar(10) ? azar(48001) / 100 : null);
    });
    const r = conciliarConSiga([{ trabajador: { dni: '1', nombres: 'X', grupo: 'OFICINA' }, grupo: OFICINA, dias }]);
    assert.ok(r.cuadra && r.trabajadores[0].cuadra);
    assert.equal(Math.round(r.causas.reduce((a, c) => a + c.min, 0) * 100), Math.round(r.diferencia * 100));
    const claves = new Set(CAUSAS.map((c) => c.clave)); assert.ok(r.causas.every((c) => claves.has(c.clave)));
  });
});

describe('indicadores', () => {
  test('las vacaciones no cuentan como marcas manuales problemáticas y los motivos raros se señalan', () => {
    const r = indicadores([
      dia('2026-10-05', ['07:30:00', '16:30:00'], 0), dia('2026-10-06', ['07:30:00'], 0), dia('2026-10-07', [], 0), dia('2026-10-08', [], 0), dia('2026-10-10', [], 0),
      dia('2026-10-12', [{ hora: '05:00:00', manual: true, motivo: 'VACACIONES' }], 0),
      dia('2026-10-13', [{ hora: '07:30:00', manual: true, motivo: 'fallo biometrico' }, { hora: '16:30:00', manual: true, motivo: 'se olvidó' }, '16:30:10'], 0),
    ], REGLAS);
    assert.deepEqual([r.dias, r.sinAyuda, r.revisar, r.impares, r.sinMarcas, r.rebotes], [5, 3, 2, 1, 1, 1]);
    assert.deepEqual([r.manuales, r.sinClasificar, r.pctSinAyuda], [2, 1, 60]);
  });
});

describe('casos que conviene revisar', () => {
  const N = 8; const NORMAL = ['07:30:00', '16:30:00'];
  const fechas = (a, n) => { const f = []; for (let i = 0; f.length < n; i++) { const d = new Date(Date.parse(`${a}T00:00:00Z`) + i * 86400000); if (d.getUTCDay() % 6) f.push(d.toISOString().slice(0, 10)); } return f; };
  const equipo = (dias, horas) => Array.from({ length: N }, (_, i) => ({ trabajador: { dni: `7000010${i}`, nombres: `FICTICIO ${i}`, grupo: 'OFICINA' }, grupo: OFICINA,
    dias: dias.map((f) => dia(f, horas(i, f) || NORMAL, 0)) }));
  const MES = fechas('2026-06-01', 20);
  const tipos = (c) => c.map((x) => x.tipo);

  test('un mes normal, con fallas sueltas, no señala nada', () => {
    assert.deepEqual(detectarCasos(equipo(MES, (i, f) => (f === MES[i] ? ['07:30:00'] : null)), []), []);
  });
  test('falla del biométrico: varios con marcas incompletas el mismo día', () => {
    const c = detectarCasos(equipo(MES, (i, f) => (f === MES[4] && i < 4 ? ['07:30:00'] : null)), []);
    assert.deepEqual(tipos(c), ['FALLA_COMUN']); assert.equal(c[0].fecha, MES[4]); assert.equal(c[0].trabajadores.length, 4); assert.match(c[0].mensaje, /4 de 8/);
    assert.deepEqual(detectarCasos(equipo(MES, (i, f) => (f === MES[4] && i < 2 ? ['07:30:00'] : null)), []), [], 'dos personas pueden ser casualidad');
  });
  test('casi nadie marcó: se sugiere un feriado sin registrar, no una falla', () => {
    const c = detectarCasos(equipo(MES, (i, f) => (f === MES[9] && i < 6 ? [] : null)), []);
    assert.deepEqual(tipos(c), ['DIA_SIN_MARCAS']); assert.match(c[0].mensaje, /Feriados/);
  });
  test('la misma hora al segundo: 3 veces en 30 días sí; repartidas en el año, no', () => {
    const base = equipo(MES, () => null); const m = (...fs) => fs.map((fecha) => ({ dni: '70000103', fecha, hora: '07:21:33' }));
    const c = detectarCasos(base, m('2026-06-02', '2026-06-10', '2026-06-25'));
    assert.deepEqual(tipos(c), ['MISMA_HORA']); assert.equal(c[0].trabajadores.length, 3); assert.match(c[0].mensaje, /07:21:33/);
    assert.deepEqual(detectarCasos(base, m('2026-02-02', '2026-04-10', '2026-06-25')), []);
    assert.deepEqual(detectarCasos(base, m('2026-06-02', '2026-06-02', '2026-06-10')), [], 'dos marcas el mismo día cuentan una vez');
  });
  test('muchas marcas manuales frente a los demás, sin contar vacaciones', () => {
    const falla = [{ hora: '07:30:00', manual: true, motivo: 'falla biometrico' }, '16:30:00']; const vac = [{ hora: '05:00:00', manual: true, motivo: 'VACACIONES' }];
    const c = detectarCasos(equipo(MES, (i, f) => (i === 2 && MES.indexOf(f) < 6 ? falla : i === 5 ? vac : null)), []);
    assert.deepEqual(tipos(c), ['MANUALES_ALTAS']); assert.equal(c[0].trabajadores[0].dni, '70000102');
  });
  test('pico mensual: se compara al trabajador consigo mismo', () => {
    const anio = ['2026-02-02', '2026-03-02', '2026-04-01', '2026-05-04', '2026-06-01'].flatMap((a) => fechas(a, 12));
    const falla = [{ hora: '07:30:00', manual: true, motivo: 'falla biometrico' }, '16:30:00'];
    const c = detectarCasos(equipo(anio, (i, f) => (i === 1 && f.startsWith('2026-05') ? falla : null)), []);
    assert.ok(tipos(c).includes('PICO_MENSUAL')); assert.match(c.find((x) => x.tipo === 'PICO_MENSUAL').titulo, /mayo/);
  });
  test('cuartiles y límite de Tukey', () => {
    assert.equal(cuartil([1, 2, 3, 4], 0.25), 1.75); assert.equal(limiteAtipico([1, 2, 3, 4, 5]), 7);
  });
});

test('con la demo completa la diferencia cuadra al minuto, coincide con la comparación y se puede abrir por causa', async () => {
  const { servicios: s } = await crearAplicacion({ ...cargarConfig(['--demo']), sqlite: ':memory:' }); await cargarDemo(s);
  const [d, h] = ['2026-01-01', '2026-12-31'];
  const p = await s.calidad.panel(d, h); const comp = await s.asistencia.comparacion(d, h); const c = p.conciliacion;
  const suma = (k) => comp.reduce((a, x) => a + x[k], 0);
  assert.ok(c.cuadra); assert.ok(c.trabajadores.every((t) => t.cuadra));
  assert.ok(Math.abs(c.siga - suma('deuda_siga_min')) < 0.05); assert.ok(Math.abs(c.propia - suma('deuda_min')) < 0.05);
  assert.equal(Math.round(c.causas.find((x) => x.clave === 'feriados').min), 552 * 60); assert.equal(Math.round(c.pendiente), 280 * 60);
  assert.deepEqual(c.causas.filter((x) => x.redondeo).map((x) => x.clave), ['jornada'], 'el SIGA redondea algunos días por un segundo');
  assert.equal(p.resumen.revisar, suma('revisar'));
  for (const x of c.causas) {
    const r = await s.calidad.diasDeCausa(x.clave, d, h);
    assert.equal(r.total, x.dias); assert.ok(Math.abs(r.dias.reduce((a, y) => a + y.min, 0) - x.min) < 0.01, x.clave);
  }
  await assert.rejects(s.calidad.diasDeCausa('otra', d, h), /desconocida/);
  const zip = libroCalidad(p); const i = zip.indexOf('xl/worksheets/sheet1.xml');
  const hoja = zlib.inflateRawSync(zip.subarray(i + 24, i + 24 + zip.readUInt32LE(i - 30 + 18))).toString('utf8');
  assert.match(hoja, /Feriados/); assert.match(hoja, /ROUND\(C4-SUM\(D4:/); assert.doesNotMatch(hoja, /NaN|undefined/);
  await s.db.cerrar();
});
