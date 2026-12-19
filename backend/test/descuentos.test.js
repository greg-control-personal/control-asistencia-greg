// Sueldos y descuento referencial (ADR-013). Usa la demo (datos ficticios) y sueldos inventados.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { cargarConfig } from '../src/config.js';
import { crearAplicacion } from '../src/aplicacion.js';
import { cargarDemo } from '../src/demo.js';
import { sueldoVigente, diasLaborables, descuentoDelMes } from '../src/modulos/descuentos/motor.js';
import { libroDescuentos } from '../src/modulos/descuentos/excel.js';
import { exportarAnonimizado } from '../src/anonimizar.js';
import { abrirSqlite } from '../src/db/sqlite.js';

const OFICINA = { jornada_min: 480, dias_laborables: [0, 1, 2, 3, 4] };
const saldo = { tardanza_min: 60, descontar_min: 150, faltas: 1 };

test('valor del minuto con base de 30 días: 3000 ÷ 30 ÷ 480', () => {
  const d = descuentoDelMes(saldo, 3000, OFICINA);
  assert.equal(d.valor_dia, 100); assert.equal(d.valor_minuto, 0.2083);
  assert.equal(d.tardanza_monto, 12.5); assert.equal(d.horas_min, 90); assert.equal(d.horas_monto, 18.75); assert.equal(d.faltas_monto, 100);
  assert.equal(d.total, 131.25);
});
test('con base en días laborables del mes, y sin sueldo no hay monto', () => {
  const d = descuentoDelMes(saldo, 3000, OFICINA, { base: 'laborables', laborables: 20 });
  assert.equal(d.valor_dia, 150); assert.equal(d.tardanza_monto, 18.75);
  const sin = descuentoDelMes(saldo, null, OFICINA);
  assert.equal(sin.total, null); assert.equal(sin.tardanza_min, 60, 'los minutos se muestran igual');
});
test('el sueldo vigente es el último que empezó antes del fin del mes; los días laborables no cuentan feriados', () => {
  const sueldos = [{ monto: 2500, vigente_desde: '2026-01-01' }, { monto: 2800, vigente_desde: '2026-09-01' }, { monto: 3100, vigente_desde: '2026-11-01' }];
  assert.equal(sueldoVigente(sueldos, '2026-10-31').monto, 2800);
  assert.equal(sueldoVigente(sueldos, '2025-12-31'), null);
  assert.equal(diasLaborables('2026-10', OFICINA, new Set(['2026-10-08'])), 21);
});

test('el módulo calcula el mes, exporta a Excel y los sueldos no salen en la copia anonimizada ni en el historial', async () => {
  const log = console.log; console.log = () => {};
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ca-'));
  const { servicios: s } = await crearAplicacion({ ...cargarConfig(['--demo']), sqlite: path.join(dir, 'demo.sqlite') }); await cargarDemo(s);
  console.log = log;
  await assert.rejects(s.descuentos.registrarSueldo({ dni: '70000102', monto: -5, vigente_desde: '2026-01-01' }, 'demo'), /mayor que cero/);
  await s.descuentos.registrarSueldo({ dni: '70000102', monto: 3000, vigente_desde: '2026-01-01' }, 'demo');
  const mes = await s.descuentos.delMes('2026-10');
  const w = mes.trabajadores.find((t) => t.dni === '70000102');
  assert.equal(w.sueldo, 3000); assert.ok(w.tardanza_min > 0); assert.ok(w.total > 0);
  assert.equal(mes.sinSueldo, mes.trabajadores.length - 1);

  const xlsx = libroDescuentos(mes);
  const hoja = zlib.inflateRawSync(xlsx.subarray(xlsx.indexOf('xl/worksheets/sheet1.xml') + 'xl/worksheets/sheet1.xml'.length, xlsx.lastIndexOf('PK\x01\x02'.slice(0, 4))))
    .toString('utf8');
  assert.match(hoja, /Falta el sueldo/); assert.match(hoja, /<f>ROUND\(D\d+\*E\d+,2\)<\/f>/);

  const registro = (await s.auditoria.listar()).find((a) => a.accion === 'SUELDO_REGISTRADO');
  assert.ok(!registro.detalle.includes('3000'), 'el historial no guarda el monto');
  const salida = path.join(dir, 'anon.sqlite');
  await exportarAnonimizado(s.db, salida);
  const anon = abrirSqlite(salida);
  assert.equal(Number((await anon.get('SELECT COUNT(*) AS n FROM trabajador_sueldo')).n), 0);
  await anon.cerrar(); await s.db.cerrar();
});
