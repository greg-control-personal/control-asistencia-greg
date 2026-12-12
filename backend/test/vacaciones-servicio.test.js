// Cuenta de vacaciones de punta a punta: goces, periodos, conciliación con el SIGA y Excel. Datos ficticios.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { RAIZ } from '../src/config.js';
import { abrirSqlite } from '../src/db/sqlite.js';
import { ddl, sentenciaTabla } from '../src/db/esquema.js';
import { prepararBase } from '../src/db/preparar.js';
import { exportarAnonimizado } from '../src/anonimizar.js';
import { detectarBloques, describirDias, periodosDesdeIngreso, rango } from '../src/modulos/vacaciones/motor.js';
import { libroConsolidado, libroCierre, situacion } from '../src/modulos/vacaciones/excel.js';
import { crearServicioAuditoria } from '../src/modulos/auditoria/servicio.js';
import { crearServicioReglas } from '../src/modulos/reglas/servicio.js';
import { crearServicioPersonal } from '../src/modulos/personal/servicio.js';
import { crearServicioImportacion } from '../src/modulos/importacion/servicio.js';
import { crearServicioVacaciones } from '../src/modulos/vacaciones/servicio.js';
import { crearServicioAsistencia } from '../src/modulos/asistencia/servicio.js';
import { crearServicioReportes } from '../src/modulos/reportes/servicio.js';

const CORTE = '2026-12-12';
async function preparar() {
  const db = abrirSqlite(':memory:'); await prepararBase(db, { modo: 'demo' });
  const auditoria = crearServicioAuditoria(db); const reglas = crearServicioReglas(db, auditoria); const personal = crearServicioPersonal(db, auditoria);
  const vacaciones = crearServicioVacaciones(db, reglas, auditoria); const asistencia = crearServicioAsistencia(db, reglas, auditoria, vacaciones);
  const alta = (dni, mas = {}) => personal.guardar({ dni, nombres: `FICTICIO ${dni}`, grupo: 'OFICINA', ...mas }, 't');
  return { db, auditoria, reglas, personal, vacaciones, asistencia, alta, importacion: crearServicioImportacion(db, personal, auditoria), reportes: crearServicioReportes(db, asistencia, vacaciones) };
}
const reporte = (dni) => [{ nombre: `reporte-marc-${dni}.xls`, contenido: fs.readFileSync(path.join(RAIZ, '..', 'datos-demo', 'carga-inicial', `reporte-marc-${dni}.xls`)).toString('base64') }];
const tipos = (c) => c.alertas.filter((a) => a.revisar).map((a) => a.tipo).sort();
const periodo = (c, e) => c.periodos.find((p) => p.etiqueta === e);

// ---------- motor ----------
test('un feriado en medio no parte las vacaciones en dos bloques', () => {
  assert.equal(detectarBloques(['2026-07-27', '2026-07-30'], ['2026-07-28', '2026-07-29']).length, 1);
  assert.equal(detectarBloques(['2026-07-27', '2026-07-30']).length, 2);
});
test('quien ingresó un 1 de enero tiene periodos de un solo año', () => {
  assert.deepEqual(periodosDesdeIngreso('2024-01-01', '2025-06-01').map((p) => p.etiqueta), ['2024', '2025']);
});
test('los días se describen como en el Excel de la oficina', () => {
  assert.equal(describirDias(rango('2026-05-14', '2026-05-17')), 'jue 14, vie 15, sáb 16 y dom 17 de mayo del 2026');
  assert.equal(describirDias(rango('2025-10-13', '2025-10-31')), 'del 13 al 31 de octubre del 2025');
  assert.equal(describirDias(rango('2026-12-28', '2027-01-08')), 'del 28 de diciembre del 2026 al 8 de enero del 2027');
  assert.equal(describirDias(['2026-02-04']), 'mié 4 de febrero del 2026');
});

// ---------- casos de la oficina ----------
test('caso A: 19 + 11 = 30, saldo 0; caso B: 1 + 4 + 1 = 6, saldo 24', async () => {
  const { vacaciones, alta } = await preparar();
  await alta('70000103', { fecha_ingreso: '2021-02-15' });
  await vacaciones.registrar('70000103', { periodo: '2024-2025', desde: '2025-10-13', hasta: '2025-10-31', diasDeclarados: 19, expediente: 'E1' }, 't');
  await vacaciones.registrar('70000103', { periodo: '2024-2025', desde: '2026-07-06', hasta: '2026-07-16', diasDeclarados: 11, expediente: 'E2' }, 't');
  const a = await vacaciones.deTrabajador('70000103', CORTE);
  assert.equal(periodo(a, '2024-2025').tomados, 30); assert.equal(periodo(a, '2024-2025').saldo, 0); assert.deepEqual(tipos(a), []);

  await vacaciones.guardarParametros({ periodo_por: 'anio' }, 't');
  await alta('70000104', { fecha_ingreso: '2012-05-02' });
  for (const g of [{ desde: '2026-02-04', diasDeclarados: 1 }, { desde: '2026-05-14', hasta: '2026-05-17', diasDeclarados: 4 }, { desde: '2026-06-17', diasDeclarados: 1 }]) {
    await vacaciones.registrar('70000104', { periodo: '2025', expediente: 'X', ...g }, 't');
  }
  const b = await vacaciones.deTrabajador('70000104', CORTE);
  assert.equal(periodo(b, '2025').tomados, 6); assert.equal(periodo(b, '2025').saldo, 24); assert.deepEqual(tipos(b), []);
});

// ---------- conciliación A a E ----------
test('A: las vacaciones del SIGA se proponen como bloque y desaparecen al confirmarlas con su expediente', async () => {
  const { vacaciones, alta, importacion, reportes } = await preparar();
  await alta('70000106', { grupo: 'LIMPIEZA', fecha_ingreso: '2014-04-01' });
  await importacion.aplicar({ archivos: reporte('70000106'), desde: '2026-01-01', hasta: '2026-10-16' }, 't');
  const antes = await vacaciones.deTrabajador('70000106', CORTE);
  assert.equal(antes.bloques.length, 1);
  const b = antes.bloques[0];
  assert.deepEqual([b.desde, b.hasta, b.computados, b.periodoSugerido], ['2026-08-03', '2026-08-28', 26, '2024-2025']);
  assert.match(b.motivo, /VACACIONES/); assert.deepEqual(tipos(antes), ['SIGA_SIN_EXPEDIENTE']);
  assert.equal((await reportes.inicio('2026-08-01', '2026-08-31')).vacacionesPorConfirmar, 1);
  const r = await vacaciones.registrar('70000106', { desde: b.desde, hasta: b.hasta, expediente: 'E-9', origen: 'SIGA' }, 't');
  assert.equal(r.periodo, '2024-2025');
  const despues = await vacaciones.deTrabajador('70000106', CORTE);
  assert.equal(despues.bloques.length, 0); assert.deepEqual(tipos(despues), []); assert.equal(periodo(despues, '2024-2025').saldo, 4);
});
test('B: avisa una sola vez si marcó asistencia en días del goce, y no cuenta los medios días', async () => {
  const { vacaciones, alta, importacion } = await preparar();
  await alta('70000101', { fecha_ingreso: '2016-03-01' });
  await importacion.aplicar({ archivos: reporte('70000101'), desde: '2026-01-01', hasta: '2026-10-16' }, 't');
  await vacaciones.registrar('70000101', { periodo: '2024-2025', desde: '2026-06-01', hasta: '2026-06-04', expediente: 'E' }, 't');
  await vacaciones.registrar('70000101', { periodo: '2024-2025', desde: '2026-06-17', medioDia: true, expediente: 'M' }, 't');
  const avisos = (await vacaciones.deTrabajador('70000101', CORTE)).alertas.filter((a) => a.tipo === 'EXPEDIENTE_CON_ASISTENCIA');
  assert.equal(avisos.length, 1); assert.equal(avisos[0].expediente, 'E'); assert.ok(avisos[0].dias.length >= 3);
});
test('C y D: días mal sumados y saldo excedido', async () => {
  const { vacaciones, alta } = await preparar(); await alta('70000102', { fecha_ingreso: '2023-07-10' });
  await vacaciones.registrar('70000102', { periodo: '2024-2025', desde: '2026-05-14', hasta: '2026-05-15', diasDeclarados: 2, expediente: 'E1' }, 't');
  assert.deepEqual(tipos(await vacaciones.deTrabajador('70000102', CORTE)), ['DIAS_DECLARADOS_DISTINTOS']);
  await vacaciones.registrar('70000102', { periodo: '2024-2025', desde: '2026-09-01', hasta: '2026-09-30', expediente: 'E2' }, 't');
  const c = await vacaciones.deTrabajador('70000102', CORTE);
  assert.ok(tipos(c).includes('TOPE_EXCEDIDO')); assert.equal(periodo(c, '2024-2025').saldo, -4);
});
test('E: el cierre de año separa lo que está por gozar, lo acumulado y lo que aún no se genera', async () => {
  const { vacaciones, alta } = await preparar(); await alta('70000102', { fecha_ingreso: '2023-07-10' }); await alta('70000105');
  const r = await vacaciones.resumen(CORTE);
  const [conIngreso, sinIngreso] = [r.trabajadores.find((t) => t.dni === '70000102'), r.trabajadores.find((t) => t.dni === '70000105')];
  assert.deepEqual(conIngreso.periodos.map((p) => `${p.etiqueta}: ${situacion(p, CORTE)}`),
    ['2024-2025: Acumulado más de un año', '2025-2026: Por gozar', '2026-2027: En curso, se genera el 10/07/2027']);
  assert.equal(conIngreso.saldo, 60, 'el periodo en curso no suma');
  assert.ok(sinIngreso.provisional); assert.deepEqual(sinIngreso.periodos.map((p) => p.generado), [true, false]); assert.equal(sinIngreso.saldo, 30); assert.equal(sinIngreso.alertas.length, 0, 'sin fecha de ingreso no se afirma que tenga saldo');
});

// ---------- asistencia ----------
test('un goce con expediente justifica el día que el SIGA no registró; sin expediente, no', async () => {
  const { db, vacaciones, asistencia, alta } = await preparar(); await alta('70000102', { fecha_ingreso: '2023-07-10' });
  await db.run("INSERT INTO importacion (realizada_en, usuario, archivo, tipo, dni, desde, hasta, marcas) VALUES ('2026-12-01 08:00:00','t','x','MARCACIONES','70000102','2026-11-01','2026-11-30',0)");
  const dia = async (f) => (await asistencia.deTrabajador('70000102', f, f)).dias[0];
  assert.equal((await dia('2026-11-16')).estado, 'SIN MARCAS');
  const { id } = await vacaciones.registrar('70000102', { desde: '2026-11-16', hasta: '2026-11-22' }, 't');
  assert.equal((await dia('2026-11-16')).deuda_min, 480);
  assert.deepEqual(tipos(await vacaciones.deTrabajador('70000102', CORTE)), ['FALTA_EN_SIGA', 'SIN_EXPEDIENTE']);
  await vacaciones.editar(id, { desde: '2026-11-16', hasta: '2026-11-22', expediente: 'E-77' }, 't');
  const d = await dia('2026-11-16');
  assert.equal(d.estado, 'VACACIONES'); assert.equal(d.deuda_min, 0); assert.equal(d.revisar, false); assert.match(d.observaciones[0], /E-77/);
  assert.equal((await dia('2026-11-23')).estado, 'SIN MARCAS');
  await vacaciones.quitar(id, 't'); assert.equal((await dia('2026-11-16')).estado, 'SIN MARCAS');
});

// ---------- validaciones ----------
test('rechaza fechas inválidas, goces repetidos y periodos ajenos, y pide elegir si nada alcanza', async () => {
  const { vacaciones, alta } = await preparar(); await alta('70000102', { fecha_ingreso: '2024-11-01' });
  const r = (g) => vacaciones.registrar('70000102', g, 't');
  await assert.rejects(r({ desde: '2026-02-30' }), /Indique las fechas/);
  await assert.rejects(r({ desde: '2026-05-10', hasta: '2026-05-01' }), /anterior/);
  await assert.rejects(r({ desde: '2026-01-01', hasta: '2026-12-31' }), /más de 90/);
  await assert.rejects(r({ desde: '2026-05-04', periodo: '1999' }), /no corresponde/);
  await assert.rejects(r({ desde: '2026-05-04', diasDeclarados: 'abc' }), /mayor que 0/);
  await assert.rejects(vacaciones.registrar('99999999', { desde: '2026-05-04' }, 't'), /no encontrado/);
  await r({ desde: '2026-05-04', hasta: '2026-05-24', expediente: 'E1' }); // 21 días del único periodo generado
  await assert.rejects(r({ desde: '2026-05-20' }), /Ya hay un goce.*E1/);
  await assert.rejects(r({ desde: '2026-06-01', hasta: '2026-06-12' }), /Ningún periodo tiene saldo para 12 días|Ningún periodo tiene saldo/);
  const c = await vacaciones.calcular('70000102', { desde: '2026-06-01', hasta: '2026-06-05' });
  assert.equal(c.computados, 7, 'lunes a viernes suma el fin de semana'); assert.equal(c.sugerido, '2024-2025');
});
test('cambiar una regla recalcula los saldos y los valores inválidos se rechazan', async () => {
  const { vacaciones, alta } = await preparar(); await alta('70000103', { fecha_ingreso: '2021-02-15' });
  await vacaciones.registrar('70000103', { periodo: '2024-2025', desde: '2025-10-13', hasta: '2025-10-31', expediente: 'E' }, 't');
  await vacaciones.guardarParametros({ fin_semana: 'siempre' }, 't');
  assert.equal(periodo(await vacaciones.deTrabajador('70000103', CORTE), '2024-2025').tomados, 21);
  await assert.rejects(vacaciones.guardarParametros({ derecho_dias: 'x' }, 't'), /Días por periodo/);
  assert.equal((await vacaciones.parametros()).derecho_dias, 30);
});
test('todo cambio queda en la auditoría y editar al trabajador no borra su fecha de ingreso', async () => {
  const { db, vacaciones, alta, auditoria } = await preparar(); await alta('70000102', { fecha_ingreso: '2023-07-10' });
  const { id } = await vacaciones.registrar('70000102', { desde: '2026-05-04', expediente: 'E1' }, 't');
  await vacaciones.editar(id, { desde: '2026-05-05', expediente: 'E1' }, 't'); await vacaciones.quitar(id, 't');
  assert.deepEqual((await auditoria.listar()).map((a) => a.accion).slice(0, 3), ['VACACIONES_QUITADAS', 'VACACIONES_EDITADAS', 'VACACIONES_REGISTRADAS']);
  await alta('70000102');
  assert.equal((await db.get("SELECT fecha_ingreso AS f FROM trabajador WHERE dni = '70000102'")).f, '2023-07-10');
  await assert.rejects(alta('70000102', { fecha_ingreso: '2099-01-01' }), /ingreso/);
});

// ---------- salidas ----------
test('los libros de Excel tienen los datos, las fórmulas y escapan caracteres especiales', async () => {
  const { vacaciones, alta } = await preparar(); await alta('70000103', { fecha_ingreso: '2021-02-15' });
  await vacaciones.registrar('70000103', { periodo: '2024-2025', desde: '2025-10-13', hasta: '2025-10-31', diasDeclarados: 19, expediente: 'A&B <1>', fechaRegistro: '2025-10-06' }, 't');
  const leer = (zip, nombre) => { // busca la entrada por su nombre y la descomprime
    const i = zip.indexOf(Buffer.from(nombre)); const cab = i - 30;
    assert.equal(zip.readUInt32LE(cab), 0x04034b50);
    const datos = zlib.inflateRawSync(zip.subarray(i + nombre.length, i + nombre.length + zip.readUInt32LE(cab + 18)));
    assert.equal(zlib.crc32(datos), zip.readUInt32LE(cab + 14)); return datos.toString('utf8');
  };
  const hoja = leer(libroConsolidado(await vacaciones.deTrabajador('70000103', CORTE)), 'xl/worksheets/sheet1.xml');
  assert.match(hoja, /del 13 al 31 de octubre del 2025/); assert.match(hoja, /A&amp;B &lt;1&gt;/); assert.match(hoja, /<f>SUMIF\(/); assert.match(hoja, /<f>30-I6<\/f><v>11<\/v>/);
  assert.match(leer(libroCierre(await vacaciones.resumen(CORTE)), 'xl/worksheets/sheet1.xml'), /Acumulado más de un año/);
});
test('la copia para desarrollo no lleva expedientes ni fecha de ingreso, y la tabla nueva existe también en MySQL', async () => {
  const { db, vacaciones, alta } = await preparar(); await alta('70000103', { fecha_ingreso: '2021-02-15' });
  await vacaciones.registrar('70000103', { desde: '2026-05-04', expediente: 'SECRETO-1' }, 't');
  const salida = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ca-')), 'anon.sqlite'); await exportarAnonimizado(db, salida);
  const c = abrirSqlite(salida);
  assert.equal((await c.get('SELECT COUNT(*) AS n FROM goce_vacacional')).n, 0); assert.equal((await c.get('SELECT fecha_ingreso AS f FROM trabajador')).f, null);
  await c.cerrar();
  assert.match(sentenciaTabla('mysql', 'x', { id: 'id', a: 'txt(8) NOT NULL' }), /id INT AUTO_INCREMENT PRIMARY KEY,\n {2}a VARCHAR\(8\) NOT NULL/);
  assert.equal(ddl('mysql').length, 15);
});
