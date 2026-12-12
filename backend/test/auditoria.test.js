// Historial encadenado: detecta cualquier alteración, resiste la restauración de respaldos y va en la misma transacción que el cambio.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { RAIZ } from '../src/config.js';
import { abrirSqlite } from '../src/db/sqlite.js';
import { prepararBase } from '../src/db/preparar.js';
import { respaldar } from '../src/respaldo.js';
import { restaurar } from '../src/restaurar.js';
import { sello, codigoCorto } from '../src/modulos/auditoria/cadena.js';
import { crearServicioAuditoria } from '../src/modulos/auditoria/servicio.js';
import { crearServicioPersonal } from '../src/modulos/personal/servicio.js';
import { crearServicioReglas } from '../src/modulos/reglas/servicio.js';

function carpeta() {
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'ca-'));
  return { datos, sqlite: path.join(datos, 'asistencia.sqlite'), respaldos: path.join(datos, 'respaldos'), respaldosConservar: 30, modo: 'oficina', motor: 'sqlite' };
}
async function abrir(cfg, registros = 0) {
  const db = abrirSqlite(cfg.sqlite); await prepararBase(db, cfg); const auditoria = crearServicioAuditoria(db, cfg);
  for (let i = 1; i <= registros; i++) await auditoria.registrar('ana', `ACCION_${i}`, { i });
  return { db, auditoria };
}
/** Simula a alguien que abre el archivo con otro programa: quita la protección y escribe directo. */
async function porFuera(db, ...sentencias) {
  for (const s of ['DROP TRIGGER auditoria_sin_update', 'DROP TRIGGER auditoria_sin_delete', ...sentencias]) await db.run(s);
}
/** El atacante más hábil: rehace todos los sellos después de su cambio. */
async function rehacerCadena(db) {
  let previo = '';
  for (const r of await db.all('SELECT * FROM auditoria ORDER BY id')) { const h = sello(r, previo); await db.run('UPDATE auditoria SET hash_previo = ?, hash = ? WHERE id = ?', [previo, h, r.id]); previo = h; }
}
const tipos = (v) => [...new Set(v.problemas.map((p) => p.tipo))];

describe('detección', () => {
  test('un historial sin tocar es íntegro y da un código corto', async () => {
    const { db, auditoria } = await abrir(carpeta(), 5); const v = await auditoria.verificar();
    assert.ok(v.integro && await auditoria.estaIntegro()); assert.equal(v.registros, 5); assert.match(v.codigo, /^[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/);
    await auditoria.registrar('ana', 'OTRA', {}); assert.notEqual((await auditoria.verificar()).codigo, v.codigo); await db.cerrar();
  });
  test('un historial vacío también es íntegro', async () => {
    const { db, auditoria } = await abrir(carpeta()); const v = await auditoria.verificar(); assert.ok(v.integro); assert.equal(v.codigo, codigoCorto('')); await db.cerrar();
  });
  test('la base rechaza modificar o borrar registros', async () => {
    const { db } = await abrir(carpeta(), 2);
    await assert.rejects(db.run("UPDATE auditoria SET usuario = 'otro' WHERE id = 1"), /no se puede modificar/);
    await assert.rejects(db.run('DELETE FROM auditoria WHERE id = 1'), /no se puede modificar/); await db.cerrar();
  });
  const casos = [
    ['cambiar el contenido', ["UPDATE auditoria SET detalle = '{}' WHERE id = 3"], ['ALTERADO'], /registro 3 fue modificado/],
    ['cambiar quién lo hizo', ["UPDATE auditoria SET usuario = 'otra' WHERE id = 2"], ['ALTERADO'], /registro 2/],
    ['cambiar la fecha', ["UPDATE auditoria SET ts = '2020-01-01 00:00:00' WHERE id = 5"], ['ALTERADO'], /registro 5/],
    ['borrar uno de en medio', ['DELETE FROM auditoria WHERE id = 3'], ['FALTAN'], /entre los registros 2 y 4/],
    ['borrar el primero', ['DELETE FROM auditoria WHERE id = 1'], ['FALTAN'], /primeros registros/],
    ['borrar los últimos', ['DELETE FROM auditoria WHERE id > 3'], ['FALTAN'], /últimos 2 registros/],
    ['borrar todo', ['DELETE FROM auditoria'], ['FALTAN'], /últimos 5 registros/],
    ['agregar uno a mano', ["INSERT INTO auditoria (ts, usuario, accion, detalle) VALUES ('2026-12-12 10:00:00', 'ana', 'X', '{}')"], ['SIN_SELLO'], /por fuera/],
    ['intercambiar dos', ['UPDATE auditoria SET id = 99 WHERE id = 2', 'UPDATE auditoria SET id = 2 WHERE id = 3', 'UPDATE auditoria SET id = 3 WHERE id = 99'], ['FALTAN'], /entre/],
  ];
  for (const [nombre, sentencias, esperado, mensaje] of casos) {
    test(`se nota al ${nombre}`, async () => {
      const { db, auditoria } = await abrir(carpeta(), 5); await porFuera(db, ...sentencias);
      const v = await auditoria.verificar(); assert.equal(v.integro, false); assert.equal(await auditoria.estaIntegro(), false);
      assert.deepEqual(tipos(v), esperado); assert.match(v.problemas.map((p) => p.mensaje).join(' '), mensaje); await db.cerrar();
    });
  }
  test('si alguien rehace toda la cadena, lo delata el respaldo', async () => {
    const cfg = carpeta(); const { db, auditoria } = await abrir(cfg, 3); await respaldar(db, cfg, 'diario');
    await auditoria.registrar('ana', 'DESPUES', {}); assert.ok((await auditoria.verificar()).integro);
    await porFuera(db, "UPDATE auditoria SET detalle = '{\"i\":\"otro\"}' WHERE id = 2"); await rehacerCadena(db);
    assert.ok(await auditoria.estaIntegro(), 'la cadena por sí sola ya no lo nota');
    const v = await auditoria.verificar(); assert.deepEqual(tipos(v), ['RESPALDO']); assert.equal(v.problemas[0].id, 2); await db.cerrar();
  });
});

describe('respaldos y restauración', () => {
  test('restaurar un respaldo antiguo no es una alteración, y queda registrado', async () => {
    const cfg = carpeta(); const { db, auditoria } = await abrir(cfg, 3); const viejo = await respaldar(db, cfg, 'viejo');
    await auditoria.registrar('ana', 'EN_MEDIO', {}); await respaldar(db, cfg, 'nuevo'); await db.cerrar();
    await restaurar(cfg, viejo, 'ana');
    const n = await abrir(cfg, 0); await n.auditoria.registrar('ana', 'LUEGO', {}); const v = await n.auditoria.verificar();
    assert.ok(v.integro, JSON.stringify(v.problemas)); assert.equal(v.respaldos.coinciden, 1); assert.equal(v.respaldos.restaurados, 2, 'el nuevo y el antes-de-restaurar');
    await n.db.cerrar();
  });
  test('un respaldo dañado se informa, pero no se confunde con una alteración', async () => {
    const cfg = carpeta(); const { db, auditoria } = await abrir(cfg, 2); fs.mkdirSync(cfg.respaldos, { recursive: true }); fs.writeFileSync(path.join(cfg.respaldos, 'malo.sqlite'), 'no es una base');
    const v = await auditoria.verificar(); assert.ok(v.integro); assert.equal(v.respaldos.ilegibles.length, 1); await db.cerrar();
  });
  test('actualizar una base con historial: lo anterior se sella, y volver a ese respaldo también funciona', async () => {
    const cfg = carpeta(); const db = abrirSqlite(cfg.sqlite); await db.crearEsquema();
    await db.run('CREATE TABLE esquema_version (version INT PRIMARY KEY, descripcion VARCHAR(200), aplicada_en VARCHAR(19))'); await db.run("INSERT INTO esquema_version VALUES (1, 'x', '')");
    for (const i of [1, 2]) await db.run("INSERT INTO auditoria (ts, usuario, accion, detalle) VALUES ('2026-11-01 08:00:00', 'ana', ?, '{}')", [`VIEJA_${i}`]);
    await db.cerrar();
    const a = await abrir(cfg, 1); let v = await a.auditoria.verificar();
    assert.ok(v.integro); assert.deepEqual((await a.auditoria.listar()).map((r) => r.accion), ['ACCION_1', 'AUDITORIA_SELLADA', 'VIEJA_2', 'VIEJA_1']); assert.equal(v.respaldos.sinSello, 1);
    await respaldar(a.db, cfg, 'diario'); await a.db.cerrar();
    const antes = fs.readdirSync(cfg.respaldos).find((f) => f.includes('antes-de-migrar'));
    await restaurar(cfg, path.join(cfg.respaldos, antes), 'ana');
    const b = await abrir(cfg); v = await b.auditoria.verificar(); assert.ok(v.integro, JSON.stringify(v.problemas)); await b.db.cerrar();
  });
});

describe('cambio y registro juntos', () => {
  test('si el registro falla, el cambio tampoco se guarda', async () => {
    const { db } = await abrir(carpeta()); const rota = { registrar: async () => { throw new Error('sin registro'); } };
    await assert.rejects(crearServicioPersonal(db, rota).guardar({ dni: '70000101', nombres: 'X', grupo: 'OFICINA' }, 'ana'), /sin registro/);
    assert.equal((await db.get('SELECT COUNT(*) AS n FROM trabajador')).n, 0);
    await assert.rejects(crearServicioReglas(db, rota).quitarFeriado('2026-12-25', 'ana'), /sin registro/);
    assert.equal((await db.get("SELECT COUNT(*) AS n FROM feriado WHERE fecha = '2026-12-25'")).n, 1); await db.cerrar();
  });
  test('la fecha de ingreso se guarda y se conserva al editar sin ella', async () => {
    const { db, auditoria } = await abrir(carpeta()); const p = crearServicioPersonal(db, auditoria);
    await p.guardar({ dni: '70000101', nombres: 'X', grupo: 'OFICINA', fecha_ingreso: '2020-01-02' }, 'ana'); await p.guardar({ dni: '70000101', nombres: 'Y', grupo: 'OFICINA' }, 'ana');
    assert.deepEqual({ ...(await db.get('SELECT nombres, fecha_ingreso FROM trabajador')) }, { nombres: 'Y', fecha_ingreso: '2020-01-02' });
    assert.ok(await auditoria.estaIntegro()); await db.cerrar();
  });
});

test('cli verificar-auditoria: 0 si está íntegro, 1 si fue alterado', async () => {
  const cfg = carpeta(); const { db } = await abrir(cfg, 3);
  const cli = () => spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', path.join(RAIZ, 'src', 'cli.js'), 'verificar-auditoria'], { env: { ...process.env, CARPETA_DATOS: cfg.datos, MOTOR_BD: 'sqlite' }, encoding: 'utf8' });
  let r = cli(); assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /íntegro: 3 registros/);
  await porFuera(db, 'DELETE FROM auditoria WHERE id = 2'); await db.cerrar();
  r = cli(); assert.equal(r.status, 1); assert.match(r.stdout, /ATENCIÓN[\s\S]*registros 1 y 3/);
});
