import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { RAIZ } from '../src/config.js';
import { abrirSqlite } from '../src/db/sqlite.js';
import { prepararBase } from '../src/db/preparar.js';
import { leerReporteSiga, arreglarTexto } from '../src/modulos/importacion/lectorSiga.js';
import { crearServicioAuditoria } from '../src/modulos/auditoria/servicio.js';
import { crearServicioReglas } from '../src/modulos/reglas/servicio.js';
import { crearServicioPersonal } from '../src/modulos/personal/servicio.js';
import { crearServicioImportacion } from '../src/modulos/importacion/servicio.js';
import { crearServicioAsistencia } from '../src/modulos/asistencia/servicio.js';

const DEMO = path.join(RAIZ, '..', 'datos-demo');
const archivo = (carpeta, n) => ({ nombre: n, contenido: fs.readFileSync(path.join(DEMO, carpeta, n)).toString('base64') });

async function preparar() {
  const db = abrirSqlite(':memory:'); await prepararBase(db, { modo: 'demo' });
  const auditoria = crearServicioAuditoria(db); const reglas = crearServicioReglas(db, auditoria);
  const personal = crearServicioPersonal(db, auditoria);
  return { db, personal, importacion: crearServicioImportacion(db, personal, auditoria), asistencia: crearServicioAsistencia(db, reglas, auditoria) };
}

test('lee los tres formatos del SIGA y corrige tildes dañadas', () => {
  const marc = leerReporteSiga(fs.readFileSync(path.join(DEMO, 'carga-inicial', 'reporte-marc-70000106.xls')));
  assert.equal(marc.tipo, 'MARCACIONES'); assert.ok(marc.marcas.length > 300); assert.equal(marc.marcas[0].empleado, 'CAPUÑAY ACOSTA PEDRO PABLO');
  const hl = leerReporteSiga(fs.readFileSync(path.join(DEMO, 'carga-inicial', 'reporte-HL-vs-HR-70000106.xls')));
  assert.equal(hl.tipo, 'HORAS'); assert.ok(hl.diasSiga.length > 250);
  assert.equal(arreglarTexto('biomÃ©trico fallado'), 'biométrico fallado');
});

test('importar dos veces lo mismo no duplica ni registra cambios falsos', async () => {
  const { db, importacion } = await preparar();
  const a = [archivo('carga-inicial', 'reporte-marc-70000102.xls')];
  await importacion.aplicar({ archivos: a, desde: '2026-01-01', hasta: '2026-06-15' }, 'test');   // importación parcial
  const r = await importacion.aplicar({ archivos: a, desde: '2026-01-01', hasta: '2026-10-16' }, 'test');
  assert.equal(r[0].agregadas, 0); assert.equal(r[0].eliminadas, 0);
  const n = await db.get("SELECT COUNT(*) AS n FROM marcacion WHERE dni = '70000102'");
  assert.equal(Number(n.n), r[0].marcas);
});

test('detecta marcas que desaparecieron del SIGA y agrega al trabajador nuevo como pendiente', async () => {
  const { db, importacion } = await preparar();
  await importacion.aplicar({ archivos: [archivo('carga-inicial', 'reporte-marc-70000102.xls')], desde: '2026-01-01', hasta: '2026-10-16' }, 'test');
  const prev = await importacion.analizar({ archivos: [archivo('para-probar', 'reporte-marc-70000102.xls'), archivo('para-probar', 'reporte-marc-70000109.xls')], desde: '2026-01-01', hasta: '2026-10-23' });
  const w = prev.archivos[0].trabajadores[0];
  assert.deepEqual(w.eliminadas.map((m) => m.fecha), ['2026-09-15', '2026-09-22']);
  assert.equal(prev.archivos[1].trabajadores[0].estado, 'NUEVO');
  await importacion.aplicar({ archivos: [archivo('para-probar', 'reporte-marc-70000109.xls')], desde: '2026-01-01', hasta: '2026-10-23' }, 'test');
  const t = await db.get("SELECT estado, grupo FROM trabajador WHERE dni = '70000109'");
  assert.equal(t.estado, 'PENDIENTE'); assert.equal(t.grupo, null);
});

test('un ajuste queda desactualizado si las marcas del día cambian', async () => {
  const { importacion, asistencia, personal } = await preparar();
  await personal.guardar({ dni: '70000102', nombres: 'SALAZAR VEGA MARCO ANTONIO', grupo: 'OFICINA', situacion_laboral: 'CAS' }, 'test');
  await importacion.aplicar({ archivos: [archivo('carga-inicial', 'reporte-marc-70000102.xls')], desde: '2026-01-01', hasta: '2026-10-16' }, 'test');
  await asistencia.guardarAjuste('70000102', '2026-09-15', { tipo: 'NOTA', nota: 'Revisado con el jefe inmediato' }, 'test');
  let d = (await asistencia.deTrabajador('70000102', '2026-09-15', '2026-09-15')).dias[0];
  assert.ok(d.ajuste && !d.ajuste.desactualizado);
  await importacion.aplicar({ archivos: [archivo('para-probar', 'reporte-marc-70000102.xls')], desde: '2026-01-01', hasta: '2026-10-23' }, 'test');
  d = (await asistencia.deTrabajador('70000102', '2026-09-15', '2026-09-15')).dias[0];
  assert.ok(d.ajuste.desactualizado); assert.ok(d.revisar);
});

test('solo se calculan los días cubiertos por una importación', async () => {
  const { importacion, asistencia, personal } = await preparar();
  await personal.guardar({ dni: '70000102', nombres: 'X', grupo: 'OFICINA' }, 'test');
  await importacion.aplicar({ archivos: [archivo('carga-inicial', 'reporte-marc-70000102.xls')], desde: '2026-10-01', hasta: '2026-10-16' }, 'test');
  const r = await asistencia.deTrabajador('70000102', '2026-10-01', '2026-10-31');
  assert.equal(r.dias.length, 16); assert.equal(r.dias.at(-1).fecha, '2026-10-16');
});
