// Llamados de atención por tardanzas acumuladas en el mes (ADR-013). Usa la demo (datos ficticios).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cargarConfig } from '../src/config.js';
import { crearAplicacion } from '../src/aplicacion.js';
import { cargarDemo } from '../src/demo.js';
import { tardanzasDelMes } from '../src/modulos/llamados/servicio.js';

test('solo cuentan las tardanzas que se descuentan', () => {
  const dias = [{ fecha: '2026-10-01', deuda_tardanza_min: 10, tardanza_min: 10, marcas: [{ hora: '07:40:00' }] },
    { fecha: '2026-10-02', deuda_tardanza_min: 0, tardanza_min: 30, marcas: [{ hora: '08:00:00' }] }, // cubierta por un permiso
    { fecha: '2026-10-03', deuda_tardanza_min: 0, tardanza_min: 0, marcas: [] }];
  assert.deepEqual(tardanzasDelMes(dias), [{ fecha: '2026-10-01', ingreso: '07:40:00', minutos: 10 }]);
});

test('con 3 tardanzas en el mes se propone el llamado; se genera, se entrega o se anula, y todo queda en el historial', async () => {
  const log = console.log; console.log = () => {};
  const { servicios: s } = await crearAplicacion({ ...cargarConfig(['--demo']), sqlite: ':memory:' }); await cargarDemo(s);
  console.log = log;
  const mes = await s.llamados.delMes('2026-10');
  assert.equal(mes.umbral, 3);
  assert.ok(mes.trabajadores.length > 0);
  assert.ok(mes.trabajadores.every((t) => t.tardanzas >= 3 && t.llamado === null));
  const w = mes.trabajadores[0];

  const { id, numero } = await s.llamados.generar(w.dni, '2026-10', 'demo');
  assert.equal(numero, 'LLA-2026-001');
  await assert.rejects(s.llamados.generar(w.dni, '2026-10', 'demo'), /Ya hay un llamado/);
  const l = await s.llamados.obtener(id);
  assert.equal(l.tardanzas, w.tardanzas); assert.equal(l.detalle.length, w.tardanzas); assert.equal(l.estado, 'GENERADO');

  await s.llamados.entregar(id, 'Recibido con cargo', 'demo');
  assert.equal((await s.llamados.obtener(id)).estado, 'ENTREGADO');
  await s.llamados.anular(id, 'Se emitió por error', 'demo');
  const despues = await s.llamados.delMes('2026-10');
  assert.equal(despues.trabajadores.find((t) => t.dni === w.dni).llamado, null, 'anulado, se puede volver a generar');
  assert.equal(despues.anulados.length, 1);
  assert.equal((await s.llamados.generar(w.dni, '2026-10', 'demo')).numero, 'LLA-2026-002', 'el número no se reutiliza');

  // El límite es un parámetro
  await s.reglas.guardarParametros({ llamado_umbral_tardanzas: 99 }, 'demo');
  assert.ok((await s.llamados.delMes('2026-10')).trabajadores.every((t) => t.llamado), 'solo quedan los que ya tienen llamado');
  await assert.rejects(s.reglas.guardarParametros({ llamado_umbral_tardanzas: 0 }, 'demo'), /inválido/);
  const sinLlamado = mes.trabajadores.find((t) => t.dni !== w.dni);
  if (sinLlamado) await assert.rejects(s.llamados.generar(sinLlamado.dni, '2026-10', 'demo'), /el límite es 99/);

  const acciones = (await s.auditoria.listar()).map((a) => a.accion);
  for (const a of ['LLAMADO_GENERADO', 'LLAMADO_ENTREGADO', 'LLAMADO_ANULADO']) assert.ok(acciones.includes(a), a);
  assert.equal((await s.auditoria.verificar()).integro, true);
});
