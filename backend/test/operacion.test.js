import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { RAIZ, cargarConfig } from '../src/config.js';
import { abrirSqlite } from '../src/db/sqlite.js';
import { aplicarMigraciones, versionEsquema, MIGRACIONES } from '../src/db/migraciones.js';
import { sembrar } from '../src/semilla.js';
import { respaldar } from '../src/respaldo.js';
import { exportarAnonimizado } from '../src/anonimizar.js';
import { crearServicioAuditoria } from '../src/modulos/auditoria/servicio.js';
import { crearServicioPersonal } from '../src/modulos/personal/servicio.js';
import { crearServicioImportacion } from '../src/modulos/importacion/servicio.js';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'ca-'));

test('la configuración de oficina se lee de un archivo externo y los datos quedan fuera del programa', () => {
  const dir = tmp(); const archivo = path.join(dir, 'config.env');
  fs.writeFileSync(archivo, `CARPETA_DATOS=${path.join(dir, 'datos')}\nPUERTO=8080\n`);
  process.env.ARCHIVO_CONFIG = archivo;
  const cfg = cargarConfig([]);
  delete process.env.ARCHIVO_CONFIG;
  assert.equal(cfg.modo, 'oficina'); assert.equal(cfg.motor, 'sqlite'); assert.equal(cfg.puerto, 8080);
  assert.equal(cfg.sqlite, path.join(dir, 'datos', 'asistencia.sqlite'));
});

test('las migraciones se aplican una sola vez', async () => {
  const db = abrirSqlite(':memory:');
  assert.deepEqual(await aplicarMigraciones(db), MIGRACIONES.map((m) => m.version));
  assert.deepEqual(await aplicarMigraciones(db), []);
  assert.equal(await versionEsquema(db), MIGRACIONES.at(-1).version);
});

test('respaldo y copia anonimizada sin DNI ni nombres reales', async () => {
  const dir = tmp();
  const db = abrirSqlite(path.join(dir, 'asistencia.sqlite')); await aplicarMigraciones(db); await sembrar(db);
  const auditoria = crearServicioAuditoria(db); const personal = crearServicioPersonal(db, auditoria);
  const imp = crearServicioImportacion(db, personal, auditoria);
  const f = 'reporte-marc-70000102.xls';
  await imp.aplicar({ archivos: [{ nombre: f, contenido: fs.readFileSync(path.join(RAIZ, '..', 'datos-demo', 'carga-inicial', f)).toString('base64') }], desde: '2026-01-01', hasta: '2026-10-16' }, 'test');
  const cfg = { respaldos: path.join(dir, 'respaldos'), respaldosConservar: 30 };
  const r = await respaldar(db, cfg, 'prueba');
  assert.ok(fs.existsSync(r));
  const copia = abrirSqlite(r); assert.ok(Number((await copia.get('SELECT COUNT(*) AS n FROM marcacion')).n) > 300); await copia.cerrar();

  const salida = path.join(dir, 'anon.sqlite');
  const resumen = await exportarAnonimizado(db, salida);
  assert.equal(resumen.trabajador, 1);
  const anon = abrirSqlite(salida);
  const t = await anon.get('SELECT * FROM trabajador');
  assert.equal(t.dni, '90000001'); assert.equal(t.nombres, 'TRABAJADOR 001');
  assert.equal(Number((await anon.get("SELECT COUNT(*) AS n FROM marcacion WHERE dni = '70000102'")).n), 0);
  assert.equal(Number((await anon.get("SELECT COUNT(*) AS n FROM marcacion WHERE dni = '90000001'")).n), resumen.marcacion);
  assert.equal(Number((await anon.get('SELECT COUNT(*) AS n FROM auditoria')).n), 0);
  await anon.cerrar(); await db.cerrar();
});
