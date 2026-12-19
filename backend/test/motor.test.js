import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calcularDia, calcularRango, depurar, categoriaMotivo } from '../src/modulos/asistencia/motor.js';
import { MOTIVOS } from '../src/semilla.js';

const reglasMotivo = MOTIVOS.map(([palabra, categoria, j]) => ({ palabra, categoria, justifica_dia: j }));
const ctx = { reboteSeg: 60, maxMarcas: 6, feriados: new Map([['2026-10-08', 'Combate de Angamos']]), reglasMotivo,
  justifican: new Set(reglasMotivo.filter((r) => r.justifica_dia).map((r) => r.categoria)) };
const OFICINA = { entrada: '07:30', salida: '16:30', jornada_min: 480, tolerancia_min: 5, refrigerio_min: 60, refrigerio_ini: '13:00', refrigerio_fin: '14:00', dias_laborables: [0, 1, 2, 3, 4], fin_semana: 'INFORMATIVO' };
const LIMPIEZA = { entrada: '05:30', salida: '13:30', jornada_min: 480, tolerancia_min: 5, refrigerio_min: 0, dias_laborables: [0, 1, 2, 3, 4], fin_semana: 'COMPENSABLE' };
const m = (...horas) => horas.map((h) => (typeof h === 'string' ? { hora: h, manual: false, motivo: '' } : h));

test('día normal de oficina: descuenta el refrigerio no marcado', () => {
  const d = calcularDia('2026-10-05', m('07:20:00', '16:40:00'), OFICINA, ctx);
  // exceso: tiempo después de la hora de salida (16:30 -> 16:40), no la diferencia con la jornada
  assert.equal(d.estado, 'NORMAL'); assert.equal(d.efectivo_min, 500); assert.equal(d.deuda_min, 0); assert.equal(d.exceso_min, 10);
  assert.equal(d.permanencia_min, 0, 'dentro del margen de 60 min: no se señala');
});
test('tardanza fuera de la tolerancia se cuenta desde la hora de entrada', () => {
  assert.equal(calcularDia('2026-10-05', m('07:34:59', '16:40:00'), OFICINA, ctx).tardanza_min, 0);
  const d = calcularDia('2026-10-05', m('07:40:00', '16:40:00'), OFICINA, ctx);
  assert.equal(d.tardanza_min, 10); assert.equal(d.estado, 'CON OBSERVACIÓN');
});
test('las salidas intermedias se descuentan (pares entrada-salida)', () => {
  const d = calcularDia('2026-10-05', m('07:30:00', '10:00:00', '11:00:00', '16:30:00'), OFICINA, ctx);
  assert.equal(d.efectivo_min, 480); assert.equal(d.deuda_min, 0);
});
test('marcas impares o más de 6 quedan por revisar y no se calculan', () => {
  const d = calcularDia('2026-10-05', m('07:30:00', '12:00:00', '16:30:00'), OFICINA, ctx);
  assert.equal(d.estado, 'A REVISAR'); assert.equal(d.deuda_min, null); assert.ok(d.revisar);
  assert.equal(calcularDia('2026-10-05', m('07:00:00', '08:00:00', '09:00:00', '10:00:00', '11:00:00', '12:00:00', '13:00:00', '14:00:00'), OFICINA, ctx).estado, 'A REVISAR');
});
test('los rebotes del biométrico cuentan como una sola marca', () => {
  const { limpias, rebotes } = depurar(m('16:22:23', '16:22:25', '16:22:27', '05:29:38'), 60);
  assert.equal(limpias.length, 2); assert.equal(rebotes, 2);
});
test('vacaciones registradas como marca manual no generan deuda', () => {
  const d = calcularDia('2026-08-04', m({ hora: '05:00:00', manual: true, motivo: 'USO DE VACACIONES DESDE EL 01 AL 31 DE AGOSTO 2026' }), OFICINA, ctx);
  assert.equal(d.estado, 'VACACIONES'); assert.equal(d.deuda_min, 0);
});
test('los feriados no generan deuda', () => {
  const d = calcularDia('2026-10-08', [], OFICINA, ctx);
  assert.equal(d.estado, 'FERIADO'); assert.equal(d.deuda_min, 0);
});
test('limpieza: el sábado trabajado compensa el siguiente día laborable sin marcas', () => {
  const marcas = new Map([['2026-10-03', m('05:30:00', '12:00:00')], ['2026-10-05', m('05:30:00', '13:30:00')]]);
  const dias = calcularRango(marcas, LIMPIEZA, ctx, '2026-10-03', '2026-10-06');
  assert.deepEqual(dias.map((d) => d.estado), ['DÍA A COMPENSAR', 'DESCANSO', 'NORMAL', 'COMPENSADO (SUGERIDO)']);
});
test('los motivos se clasifican sin importar tildes ni mayúsculas', () => {
  assert.equal(categoriaMotivo('FALLAS BIOMÉTRICAS', reglasMotivo), 'FALLA DEL BIOMÉTRICO');
  assert.equal(categoriaMotivo('Descanso medico', reglasMotivo), 'DESCANSO MÉDICO');
  assert.equal(categoriaMotivo('algo distinto', reglasMotivo), 'OTRO');
});

// ---------- Puntualidad (ADR-013) ----------
test('la tardanza no se compensa quedándose después de la salida', () => {
  const d = calcularDia('2026-10-05', m('07:50:00', '17:10:00'), OFICINA, ctx);
  assert.equal(d.efectivo_min, 500, 'trabajó más de la jornada');
  assert.equal(d.tardanza_min, 20); assert.equal(d.deuda_min, 20); assert.equal(d.deuda_tardanza_min, 20); assert.equal(d.por_regularizar_min, 0);
  assert.equal(d.exceso_min, 40); assert.equal(d.estado, 'CON OBSERVACIÓN');
  const tarde = calcularDia('2026-10-05', m('07:30:00', '21:30:00'), OFICINA, ctx);
  assert.equal(tarde.permanencia_min, 300, 'se quedó 5 h sin papeleta'); assert.equal(tarde.deuda_min, 0);
});
test('los minutos dentro de la tolerancia se perdonan y no generan deuda', () => {
  const d = calcularDia('2026-10-05', m('07:34:00', '16:30:00'), OFICINA, ctx);
  assert.equal(d.tardanza_min, 0); assert.equal(d.deuda_min, 0); assert.equal(d.estado, 'NORMAL');
  const tarde = calcularDia('2026-10-05', m('07:35:01', '16:30:00'), OFICINA, ctx);
  assert.ok(tarde.tardanza_min > 5, 'cinco minutos y un segundo ya es tardanza, contada desde la entrada');
});
test('la salida anticipada queda por regularizar, aparte de la tardanza', () => {
  const d = calcularDia('2026-10-05', m('07:30:00', '15:30:00'), OFICINA, ctx);
  assert.equal(d.salida_ant_min, 60); assert.equal(d.deuda_min, 60); assert.equal(d.deuda_tardanza_min, 0); assert.equal(d.por_regularizar_min, 60);
  const ambas = calcularDia('2026-10-05', m('07:45:00', '16:00:00'), OFICINA, ctx);
  assert.equal(ambas.deuda_tardanza_min, 15); assert.equal(ambas.por_regularizar_min, 30); assert.equal(ambas.deuda_min, 45);
});
test('llegar temprano no adelanta la jornada ni cubre una salida anticipada', () => {
  const d = calcularDia('2026-10-05', m('06:30:00', '15:30:00'), OFICINA, ctx);
  assert.equal(d.efectivo_min, 480); assert.equal(d.deuda_min, 60); assert.equal(d.por_regularizar_min, 60);
});
test('quedarse dentro del margen no se señala; el margen es un parámetro (para ser estricto, 0)', () => {
  assert.equal(calcularDia('2026-10-05', m('07:30:00', '17:20:00'), OFICINA, ctx).permanencia_min, 0);
  assert.equal(calcularDia('2026-10-05', m('07:30:00', '16:34:00'), OFICINA, { ...ctx, margenPermanencia: 0 }).permanencia_min, 4);
});
test('el trabajo en días no laborables y la compensación de limpieza no cambian', () => {
  const sab = calcularDia('2026-10-03', m('05:30:00', '12:00:00'), LIMPIEZA, ctx);
  assert.equal(sab.estado, 'DÍA A COMPENSAR'); assert.equal(sab.compensable_min, 390); assert.equal(sab.permanencia_min, 0);
});
