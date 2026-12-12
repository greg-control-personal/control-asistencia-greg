// Pruebas de las correcciones de la auditoría del 12/12/2026.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { RAIZ, cargarConfig } from '../src/config.js';
import { abrirSqlite } from '../src/db/sqlite.js';
import { ddl } from '../src/db/esquema.js';
import { aplicarMigraciones, versionEsquema, VERSION_ESQUEMA, MIGRACIONES } from '../src/db/migraciones.js';
import { prepararBase } from '../src/db/preparar.js';
import { feriadosNacionales, domingoDePascua } from '../src/feriados.js';
import { respaldar } from '../src/respaldo.js';
import { listarRespaldos, revisarRespaldo, restaurar } from '../src/restaurar.js';
import { unirTramos, huecosEntre } from '../src/modulos/asistencia/cobertura.js';
import { calcularRango } from '../src/modulos/asistencia/motor.js';
import { crearServicioAuditoria } from '../src/modulos/auditoria/servicio.js';
import { crearServicioReglas } from '../src/modulos/reglas/servicio.js';
import { crearServicioPersonal } from '../src/modulos/personal/servicio.js';
import { crearServicioImportacion } from '../src/modulos/importacion/servicio.js';
import { crearServicioAsistencia } from '../src/modulos/asistencia/servicio.js';

const DNI = '70000102';
const archivo = { nombre: `reporte-marc-${DNI}.xls`, contenido: fs.readFileSync(path.join(RAIZ, '..', 'datos-demo', 'carga-inicial', `reporte-marc-${DNI}.xls`)).toString('base64') };
function servicios(db) {
  const auditoria = crearServicioAuditoria(db); const reglas = crearServicioReglas(db, auditoria); const personal = crearServicioPersonal(db, auditoria);
  return { db, auditoria, personal, importacion: crearServicioImportacion(db, personal, auditoria), asistencia: crearServicioAsistencia(db, reglas, auditoria) };
}
function carpeta() {
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'ca-'));
  return { datos, sqlite: path.join(datos, 'asistencia.sqlite'), respaldos: path.join(datos, 'respaldos'), respaldosConservar: 30, modo: 'oficina', motor: 'sqlite' };
}
const contar = async (db, tabla) => Number((await db.get(`SELECT COUNT(*) AS n FROM ${tabla}`)).n);

// ---------- cobertura ----------
test('los tramos importados se unen si se tocan y se cortan en el día de la importación', () => {
  const tramos = unirTramos([
    { desde: '2026-03-01', hasta: '2026-03-31', realizada_en: '2026-04-02 09:00:00' },
    { desde: '2026-01-01', hasta: '2026-01-31', realizada_en: '2026-02-02 09:00:00' },
    { desde: '2026-02-01', hasta: '2026-02-10', realizada_en: '2026-02-11 09:00:00' },
    { desde: '2026-04-01', hasta: '2026-12-31', realizada_en: '2026-04-20 09:00:00' },
  ]);
  assert.deepEqual(tramos, [{ desde: '2026-01-01', hasta: '2026-02-10' }, { desde: '2026-03-01', hasta: '2026-04-20' }]);
  assert.deepEqual(huecosEntre(tramos), [{ desde: '2026-02-11', hasta: '2026-02-28' }]);
});
test('un mes sin importar entre dos importaciones no genera faltas ni deuda', async () => {
  const db = abrirSqlite(':memory:'); await prepararBase(db, { modo: 'demo' }); const s = servicios(db);
  await s.personal.guardar({ dni: DNI, nombres: 'X', grupo: 'OFICINA' }, 't');
  await s.importacion.aplicar({ archivos: [archivo], desde: '2026-01-01', hasta: '2026-01-31' }, 't');
  await s.importacion.aplicar({ archivos: [archivo], desde: '2026-03-01', hasta: '2026-03-31' }, 't');
  const feb = await s.asistencia.deTrabajador(DNI, '2026-02-01', '2026-02-28');
  assert.equal(feb.dias.length, 0); assert.equal(feb.totales.deuda_min, 0);
  assert.deepEqual(feb.cobertura.huecos, [{ desde: '2026-02-01', hasta: '2026-02-28' }]);
  assert.equal((await s.asistencia.deTrabajador(DNI, '2026-01-01', '2026-03-31')).dias.length, 62);
  assert.ok((await s.asistencia.porRevisar('2026-01-01', '2026-03-31')).every((d) => !d.fecha.startsWith('2026-02')));
  await s.importacion.aplicar({ archivos: [archivo], desde: '2026-02-01', hasta: '2026-02-28' }, 't');
  const lleno = await s.asistencia.deTrabajador(DNI, '2026-01-01', '2026-03-31');
  assert.equal(lleno.dias.length, 90); assert.deepEqual(lleno.cobertura.huecos, []);
});
test('los días sin importar no gastan la compensación de fin de semana', () => {
  const g = { entrada: '05:30', salida: '13:30', jornada_min: 480, tolerancia_min: 5, refrigerio_min: 0, dias_laborables: [0, 1, 2, 3, 4], fin_semana: 'COMPENSABLE' };
  const ctx = { reboteSeg: 60, maxMarcas: 6, feriados: new Map(), reglasMotivo: [], justifican: new Set() };
  const marcas = new Map([['2026-10-03', [{ hora: '05:30:00' }, { hora: '12:00:00' }]]]);
  const dias = calcularRango(marcas, g, ctx, '2026-10-03', '2026-10-07', (f) => f !== '2026-10-05' && f !== '2026-10-06');
  assert.deepEqual(dias.map((d) => d.fecha.slice(8) + d.estado), ['03DÍA A COMPENSAR', '04DESCANSO', '07COMPENSADO (SUGERIDO)']);
});

// ---------- feriados ----------
test('Semana Santa y los 16 feriados de cada año', () => {
  assert.deepEqual([2024, 2025, 2026, 2027].map((a) => domingoDePascua(a).toISOString().slice(0, 10)), ['2024-03-31', '2025-04-20', '2026-04-05', '2027-03-28']);
  for (const a of [2025, 2026, 2027]) assert.equal(new Set(feriadosNacionales(a).map((f) => f[0])).size, 16);
  assert.ok(feriadosNacionales(2026).some(([f, d]) => f === '2026-04-02' && d === 'Jueves Santo'));
});

// ---------- migraciones ----------
test('el esquema de la versión 1 está congelado (los cambios van en migraciones.js)', () => {
  const huella = crypto.createHash('sha1').update(ddl('sqlite').join(';')).digest('hex');
  assert.equal(huella, '6a5dec24960a60327c71e0ea0977cac4347ee855');
});
test('una base de la v0.2.0 se respalda y recibe los feriados que faltan sin perder los editados', async () => {
  const cfg = carpeta(); const db = abrirSqlite(cfg.sqlite);
  await db.crearEsquema();
  await db.run('CREATE TABLE esquema_version (version INT PRIMARY KEY, descripcion VARCHAR(200), aplicada_en VARCHAR(19))');
  await db.run("INSERT INTO esquema_version VALUES (1, 'Esquema inicial (v0.1)', '2026-11-01 00:00:00')");
  await db.run("INSERT INTO feriado VALUES ('2027-01-01', 'EDITADO')");
  assert.deepEqual(await prepararBase(db, cfg), MIGRACIONES.slice(1).map((m) => m.version));
  assert.equal((await db.get("SELECT descripcion AS d FROM feriado WHERE fecha = '2027-01-01'")).d, 'EDITADO');
  assert.equal(await contar(db, 'feriado WHERE fecha LIKE \'2025%\''), 16);
  assert.deepEqual(listarRespaldos(cfg).map((r) => r.motivo), ['antes-de-migrar']);
  assert.deepEqual(await prepararBase(db, cfg), []); assert.equal(listarRespaldos(cfg).length, 1);
  await db.cerrar();
});
test('un programa antiguo no abre una base más nueva', async () => {
  const db = abrirSqlite(':memory:'); await aplicarMigraciones(db);
  assert.equal(await versionEsquema(db), VERSION_ESQUEMA);
  await db.run("INSERT INTO esquema_version VALUES (999, 'futuro', '')");
  await assert.rejects(aplicarMigraciones(db), /versión más nueva/);
});

// ---------- restauración ----------
test('restaurar devuelve exactamente lo que tenía el respaldo, aunque el sistema se haya cortado de golpe', async () => {
  const cfg = carpeta(); const db = abrirSqlite(cfg.sqlite); await prepararBase(db, cfg); const s = servicios(db);
  await s.personal.guardar({ dni: DNI, nombres: 'ANTES', grupo: 'OFICINA' }, 't');
  const copia = await respaldar(db, cfg, 'prueba');
  await s.personal.guardar({ dni: DNI, nombres: 'DESPUES', grupo: 'OFICINA' }, 't');
  await s.importacion.aplicar({ archivos: [archivo], desde: '2026-01-01', hasta: '2026-10-16' }, 't');
  // Corte brusco: queda en disco la base con su -wal sin integrar
  const cortada = carpeta();
  for (const a of ['', '-wal']) fs.copyFileSync(cfg.sqlite + a, cortada.sqlite + a);
  await db.cerrar();
  assert.ok(fs.statSync(`${cortada.sqlite}-wal`).size > 0);

  const r = await restaurar(cortada, copia, 't');
  assert.equal(r.marcas, 0);
  const n = abrirSqlite(cortada.sqlite);
  assert.equal(await contar(n, 'marcacion'), 0);
  assert.equal((await n.get('SELECT nombres AS x FROM trabajador')).x, 'ANTES');
  assert.equal((await n.get('SELECT accion AS x FROM auditoria ORDER BY id DESC')).x, 'RESPALDO_RESTAURADO');
  await n.cerrar();
  assert.equal(revisarRespaldo(r.previo).marcas, 388, 'la base anterior queda guardada completa');
  assert.equal((await restaurar(cortada, r.previo, 't')).marcas, 388, 'y se puede deshacer');
});
test('dos respaldos en el mismo segundo no chocan', async () => {
  const cfg = carpeta(); const db = abrirSqlite(cfg.sqlite); await prepararBase(db, cfg);
  for (let i = 0; i < 3; i++) await respaldar(db, cfg, 'diario');
  assert.equal(listarRespaldos(cfg).length, 3); assert.ok(listarRespaldos(cfg).every((r) => r.fecha)); await db.cerrar();
});
test('no se restaura si el sistema está abierto ni si la copia está dañada', async () => {
  const cfg = carpeta(); const db = abrirSqlite(cfg.sqlite); await prepararBase(db, cfg);
  await crearServicioAuditoria(db).registrar('t', 'MARCA', {});
  const copia = await respaldar(db, cfg, 'prueba');
  await assert.rejects(restaurar(cfg, copia), /está abierto/);
  const mala = path.join(cfg.respaldos, 'mala.sqlite'); fs.writeFileSync(mala, 'esto no es una base');
  await assert.rejects(restaurar(cfg, mala), /No se puede usar/);
  await assert.rejects(restaurar(cfg, path.join(cfg.datos, 'no-existe.sqlite')), /No existe/);
  assert.equal(await contar(db, 'auditoria'), 1);
  await db.cerrar();
});
test('se puede restaurar aunque la base actual esté dañada', async () => {
  const cfg = carpeta(); const db = abrirSqlite(cfg.sqlite); await prepararBase(db, cfg);
  const copia = await respaldar(db, cfg, 'prueba'); await db.cerrar();
  fs.writeFileSync(cfg.sqlite, 'archivo dañado');
  const r = await restaurar(cfg, copia);
  assert.equal(fs.readFileSync(r.previo, 'utf8'), 'archivo dañado');
  const n = abrirSqlite(cfg.sqlite); assert.equal(await versionEsquema(n), VERSION_ESQUEMA); await n.cerrar();
});

// ---------- configuración ----------
test('CARPETA_DATOS relativa se entiende desde config.env, también con tildes y ñ', () => {
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ca-')), 'Peña y Túpac'); fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir, 'config.env'), 'CARPETA_DATOS=datos\r\n');
  process.env.ARCHIVO_CONFIG = path.join(dir, 'config.env');
  try { assert.equal(cargarConfig([]).datos, path.join(dir, 'datos')); } finally { delete process.env.ARCHIVO_CONFIG; }
});

// ---------- línea de comandos ----------
test('cli: crear-usuario guarda la contraseña escrita y restaurar pide confirmación', async () => {
  const { spawn } = await import('node:child_process');
  const cfg = carpeta();
  const correr = (args, entradas) => new Promise((ok) => {
    const p = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', path.join(RAIZ, 'src', 'cli.js'), ...args], { env: { ...process.env, CARPETA_DATOS: cfg.datos, MOTOR_BD: 'sqlite' } });
    let salida = ''; const leer = (d) => { salida += d; if (/: $/.test(salida) && entradas.length) p.stdin.write(entradas.shift() + '\n'); };
    p.stdout.on('data', leer); p.stderr.on('data', leer); p.on('close', (codigo) => ok({ codigo, salida }));
  });
  assert.equal((await correr(['hay-usuarios'], [])).codigo, 1);
  const corta = await correr(['crear-usuario', 'ana', 'Ana'], ['corta']);
  assert.equal(corta.codigo, 1); assert.match(corta.salida, /mínimo 8/);
  assert.equal((await correr(['crear-usuario', 'ana', 'Ana'], ['clave-ficticia'])).codigo, 0);
  assert.equal((await correr(['hay-usuarios'], [])).codigo, 0);
  assert.equal((await correr(['respaldar', 'p'], [])).codigo, 0);
  assert.match((await correr(['restaurar'], ['1', 'no'])).salida, /Cancelado/);
  assert.match((await correr(['restaurar'], ['1', 'si'])).salida, /restaurado y verificado/);
  const { crearServicioSeguridad } = await import('../src/modulos/seguridad/servicio.js');
  const db = abrirSqlite(cfg.sqlite); assert.equal((await crearServicioSeguridad(db).autenticar('ana', 'clave-ficticia')).usuario, 'ana'); await db.cerrar();
});
