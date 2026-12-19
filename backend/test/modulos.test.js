// Módulos opcionales que la responsable puede ocultar o activar (ADR-012).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { abrirSqlite } from '../src/db/sqlite.js';
import { aplicarMigraciones } from '../src/db/migraciones.js';
import { sembrar } from '../src/semilla.js';
import { crearEnrutador } from '../src/http/enrutador.js';
import { crearServicioAuditoria } from '../src/modulos/auditoria/servicio.js';
import { crearServicioReglas, MODULOS } from '../src/modulos/reglas/servicio.js';

async function base() {
  const db = abrirSqlite(':memory:'); await aplicarMigraciones(db); await sembrar(db);
  const auditoria = crearServicioAuditoria(db);
  return { db, auditoria, reglas: crearServicioReglas(db, auditoria) };
}

test('de fábrica todo está activo menos Descuentos, que espera una resolución', async () => {
  const { reglas } = await base();
  assert.deepEqual(await reglas.modulos(), { papeletas: true, llamados: true, descuentos: false, panel: true });
  assert.deepEqual(MODULOS.map((m) => m.clave), ['papeletas', 'llamados', 'descuentos', 'panel']);
});

test('activar u ocultar un módulo se guarda y queda en el historial; los valores inválidos se rechazan', async () => {
  const { reglas, auditoria } = await base();
  const estado = await reglas.guardarModulos({ descuentos: true, panel: false, inventado: true }, 'demo');
  assert.equal(estado.descuentos, true); assert.equal(estado.panel, false); assert.equal(estado.inventado, undefined);
  const ultimo = (await auditoria.listar()).find((r) => r.accion === 'MODULOS');
  assert.deepEqual(JSON.parse(ultimo.detalle), { descuentos: true, panel: false });
  await assert.rejects(reglas.guardarModulos({ panel: 'si' }, 'demo'), /Indique qué módulos/);
  assert.equal((await auditoria.verificar()).integro, true);
});

test('la API de un módulo apagado responde 403 y vuelve a responder al activarlo', async () => {
  const { reglas } = await base();
  const r = crearEnrutador({ publico: '.', sesiones: { leer: () => ({ usuario: 'demo' }) }, modulos: () => reglas.modulos() });
  r.get('/api/prueba-descuentos', () => ({ ok: 'sí' }), { modulo: 'descuentos' });
  r.get('/api/prueba-libre', () => ({ ok: 'sí' }));
  const servidor = http.createServer((req, res) => r.atender(req, res));
  await new Promise((ok) => servidor.listen(0, '127.0.0.1', ok));
  const url = (p) => `http://127.0.0.1:${servidor.address().port}${p}`;
  try {
    const apagado = await fetch(url('/api/prueba-descuentos'));
    assert.equal(apagado.status, 403);
    assert.match((await apagado.json()).error, /desactivado/);
    assert.equal((await fetch(url('/api/prueba-libre'))).status, 200);
    await reglas.guardarModulos({ descuentos: true }, 'demo');
    assert.equal((await fetch(url('/api/prueba-descuentos'))).status, 200);
  } finally { servidor.close(); }
});
