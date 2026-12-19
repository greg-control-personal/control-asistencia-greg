// Modo expo: la demo deja ejemplos ficticios en todos los módulos, sin duplicarlos al volver a cargar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cargarConfig } from '../src/config.js';
import { crearAplicacion } from '../src/aplicacion.js';
import { cargarDemo, cargarExpo } from '../src/demo.js';

test('la demo de expo tiene datos en cada módulo y se puede cargar dos veces sin duplicar', async () => {
  const log = console.log; console.log = () => {};
  const cfg = { ...cargarConfig(['--demo', '--expo']), sqlite: ':memory:' };
  assert.equal(cfg.expo, true);
  const { servicios: s } = await crearAplicacion(cfg);
  await cargarDemo(s); await cargarExpo(s);
  const n = async (sql) => Number((await s.db.get(sql)).n);
  const antes = { pap: await n('SELECT COUNT(*) AS n FROM papeleta'), lla: await n('SELECT COUNT(*) AS n FROM llamado_atencion') };
  await cargarExpo(s);
  console.log = log;
  assert.deepEqual(await s.reglas.modulos(), { papeletas: true, llamados: true, descuentos: true, panel: true });
  assert.ok(antes.pap >= 6, `papeletas: ${antes.pap}`);
  for (const tipo of ['PERMISO', 'PERMANENCIA', 'RECUPERACION']) assert.ok(await n(`SELECT COUNT(*) AS n FROM papeleta WHERE tipo = '${tipo}'`) > 0, tipo);
  assert.ok(antes.lla >= 1 && await n("SELECT COUNT(*) AS n FROM llamado_atencion WHERE estado = 'ENTREGADO'") === 1);
  assert.deepEqual({ pap: await n('SELECT COUNT(*) AS n FROM papeleta'), lla: await n('SELECT COUNT(*) AS n FROM llamado_atencion') }, antes, 'no duplica');
  const oct = await s.llamados.delMes('2026-10');
  assert.ok(oct.trabajadores.some((t) => !t.llamado), 'en octubre quedan llamados por generar en vivo');
  const d = await s.descuentos.delMes('2026-10');
  assert.equal(d.sinSueldo, 0); assert.ok(d.totales.total > 0);
  assert.ok((await s.panel.delMes('2026-10')).resumen.tardanzas > 0);
  assert.equal((await s.auditoria.verificar()).integro, true);
});
