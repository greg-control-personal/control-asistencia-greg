// Panel de puntualidad (ADR-013). Usa la demo (datos ficticios).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cargarConfig } from '../src/config.js';
import { crearAplicacion } from '../src/aplicacion.js';
import { cargarDemo } from '../src/demo.js';
import { indicadoresDelMes, variacion } from '../src/modulos/panel/motor.js';
import { libroPanel } from '../src/modulos/panel/excel.js';

const dia = (fecha, estado, tard = 0, extra = {}) => ({ fecha, dia: 'LUN', estado, efectivo_min: estado.startsWith('SIN') ? null : 480, deuda_tardanza_min: tard, tardanza_min: tard, permanencia_min: 0, ...extra });

test('el porcentaje se mide sobre los días trabajados; feriados, faltas y justificados no cuentan', () => {
  const r = indicadoresDelMes([
    { trabajador: { dni: '1', nombres: 'A', grupo: 'OFICINA' }, dias: [dia('2026-10-05', 'CON OBSERVACIÓN', 10), dia('2026-10-06', 'NORMAL'), dia('2026-10-08', 'FERIADO')] },
    { trabajador: { dni: '2', nombres: 'B', grupo: 'OFICINA' }, dias: [dia('2026-10-05', 'NORMAL'), dia('2026-10-06', 'SIN MARCAS'), dia('2026-10-07', 'JUSTIFICADO')] },
  ]);
  assert.equal(r.resumen.dias_persona, 3); assert.equal(r.resumen.tardanzas, 1); assert.equal(r.resumen.pct, 33.3);
  assert.deepEqual(r.diario.map((d) => [d.fecha, d.presentes, d.tarde]), [['2026-10-05', 2, 1], ['2026-10-06', 1, 0]]);
  assert.equal(r.semanal.length, 1); assert.equal(r.semanal[0].trabajadores_tarde, 1);
  assert.equal(r.trabajadores[0].dni, '1');
  assert.equal(variacion(20, 15), -5); assert.equal(variacion(null, 15), null);
});

test('el panel de la demo trae día, semana, tendencia de hasta 6 meses y monto solo con Descuentos activo', async () => {
  const log = console.log; console.log = () => {};
  const { servicios: s } = await crearAplicacion({ ...cargarConfig(['--demo']), sqlite: ':memory:' }); await cargarDemo(s);
  console.log = log;
  let p = await s.panel.delMes('2026-09');
  assert.ok(p.diario.length > 15); assert.ok(p.semanal.length >= 4); assert.ok(p.tendencia.length <= 6 && p.tendencia.at(-1).mes === '2026-09');
  assert.equal(p.resumen.tardanzas, p.diario.reduce((a, d) => a + d.tarde, 0));
  assert.equal(p.conMonto, false); assert.equal(p.monto, null); assert.ok(p.llamados);
  await s.reglas.guardarModulos({ descuentos: true }, 'demo');
  await s.descuentos.registrarSueldo({ dni: '70000102', monto: 3000, vigente_desde: '2026-01-01' }, 'demo');
  p = await s.panel.delMes('2026-09');
  assert.equal(p.conMonto, true); assert.ok(p.monto > 0); assert.ok(p.tendencia.every((t) => typeof t.monto === 'number'));
  assert.ok(libroPanel(p).length > 1000);
});
