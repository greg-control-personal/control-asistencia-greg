// Papeletas del jefe inmediato y regularización de horas (ADR-013).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { calcularDia } from '../src/modulos/asistencia/motor.js';
import { aplicarPapeletas, saldoDelMes } from '../src/modulos/papeletas/motor.js';
import { causasDelDia } from '../src/modulos/calidad/motor.js';
import { abrirSqlite } from '../src/db/sqlite.js';
import { aplicarMigraciones } from '../src/db/migraciones.js';
import { sembrar } from '../src/semilla.js';
import { crearServicioAuditoria } from '../src/modulos/auditoria/servicio.js';
import { crearServicioReglas } from '../src/modulos/reglas/servicio.js';
import { crearServicioPapeletas } from '../src/modulos/papeletas/servicio.js';
import { crearServicioAsistencia } from '../src/modulos/asistencia/servicio.js';

const OFICINA = { entrada: '07:30', salida: '16:30', jornada_min: 480, tolerancia_min: 5, refrigerio_min: 60, refrigerio_ini: '13:00', refrigerio_fin: '14:00', dias_laborables: [0, 1, 2, 3, 4], fin_semana: 'INFORMATIVO', calcula: true };
const CTX = { reboteSeg: 60, maxMarcas: 6, feriados: new Map(), reglasMotivo: [], justifican: new Set() };
const dia = (...horas) => calcularDia('2026-10-05', horas.map((hora) => ({ hora, manual: false, motivo: '' })), OFICINA, CTX);
const pap = (tipo, desde, hasta, a_cuenta = null) => ({ id: 1, tipo, desde, hasta, a_cuenta, autoriza: 'Jefe de prueba', documento: 'PAP-001' });

describe('aplicar papeletas a un día', () => {
  test('un permiso con goce cubre la salida anticipada y el día queda normal', () => {
    const d = aplicarPapeletas(dia('07:30:00', '15:30:00'), [pap('PERMISO', '15:30', '16:30', 'CON_GOCE')], OFICINA);
    assert.equal(d.deuda_min, 0); assert.equal(d.por_regularizar_min, 0); assert.equal(d.goce_min, 60); assert.equal(d.estado, 'NORMAL');
  });
  test('un permiso a recuperar o a descontar no borra la deuda: la pasa a su cuenta', () => {
    const rec = aplicarPapeletas(dia('07:30:00', '15:30:00'), [pap('PERMISO', '15:30', '16:30', 'RECUPERAR')], OFICINA);
    assert.equal(rec.deuda_min, 60); assert.equal(rec.por_regularizar_min, 0); assert.equal(rec.a_recuperar_min, 60);
    const des = aplicarPapeletas(dia('07:30:00', '15:30:00'), [pap('PERMISO', '15:30', '16:00', 'DESCONTAR')], OFICINA);
    assert.equal(des.a_descontar_min, 30); assert.equal(des.por_regularizar_min, 30, 'la media hora sin papeleta sigue por regularizar');
  });
  test('un permiso de ingreso cubre la tardanza, que ya no cuenta como tal', () => {
    const d = aplicarPapeletas(dia('09:00:00', '16:30:00'), [pap('PERMISO', '07:30', '09:00', 'CON_GOCE')], OFICINA);
    assert.equal(d.tardanza_min, 90, 'el dato se conserva'); assert.equal(d.deuda_tardanza_min, 0); assert.equal(d.deuda_min, 0);
  });
  test('la hora final de un permiso cubre todo ese minuto: una marca a las 08:05:22 queda cubierta hasta las 08:05', () => {
    const d = aplicarPapeletas(dia('08:05:22', '16:30:00'), [pap('PERMISO', '07:30', '08:05', 'CON_GOCE')], OFICINA);
    assert.equal(d.deuda_tardanza_min, 0); assert.equal(d.deuda_min, 0);
  });
  test('la permanencia autorizada quita el aviso, pero no se paga; la recuperación sí suma', () => {
    const base = dia('07:30:00', '20:30:00');
    assert.equal(base.permanencia_min, 240);
    const perm = aplicarPapeletas(base, [pap('PERMANENCIA', '16:30', '20:30')], OFICINA);
    assert.equal(perm.permanencia_min, 0); assert.equal(perm.recuperado_min, 0); assert.equal(perm.deuda_min, 0);
    const rec = aplicarPapeletas(base, [pap('RECUPERACION', '16:30', '18:30')], OFICINA);
    assert.equal(rec.recuperado_min, 120); assert.equal(rec.permanencia_min, 120, 'las otras 2 h siguen sin autorizar');
  });
  test('un permiso puede cubrir un día sin marcas', () => {
    const d = aplicarPapeletas(dia(), [pap('PERMISO', '07:30', '16:30', 'CON_GOCE')], OFICINA);
    assert.equal(d.estado, 'PERMISO'); assert.equal(d.revisar, false); assert.equal(d.deuda_min, 0);
  });
  test('lo que cubre el permiso con goce aparece como permiso en la conciliación con el SIGA, y cuadra', () => {
    const d = { ...aplicarPapeletas(dia('07:30:00', '15:30:00'), [pap('PERMISO', '15:30', '16:30', 'CON_GOCE')], OFICINA), siga: { deuda_min: 0 } };
    const c = Object.fromEntries([...causasDelDia(d, OFICINA)].map(([k, v]) => [k, v / 100]));
    assert.equal(Object.values(c).reduce((a, b) => a + b, 0), 0 - d.deuda_min);
    assert.equal(c.permisos, 60);
  });
});

describe('saldo de horas del mes', () => {
  const dias = [
    { deuda_tardanza_min: 20, por_regularizar_min: 0 },
    { deuda_tardanza_min: 0, por_regularizar_min: 30 },
    { deuda_tardanza_min: 0, por_regularizar_min: 0, a_recuperar_min: 60, a_descontar_min: 15 },
    { deuda_tardanza_min: 0, por_regularizar_min: 0, recuperado_min: 40 },
    { estado: 'FALTA', deuda_tardanza_min: 0 },
  ];
  test('mes abierto sin decisión: la tardanza se descuenta y lo demás queda pendiente', () => {
    const s = saldoDelMes(dias);
    assert.equal(s.tardanzas, 1); assert.equal(s.faltas, 1);
    assert.equal(s.descontar_min, 35, '20 de tardanza + 15 de permiso a descontar');
    assert.equal(s.sin_decidir_min, 30); assert.equal(s.pendiente_recuperar_min, 20);
  });
  test('si se decide recuperar, se suma a lo que falta recuperar', () => {
    const s = saldoDelMes(dias, 'RECUPERAR');
    assert.equal(s.a_recuperar_min, 90); assert.equal(s.pendiente_recuperar_min, 50); assert.equal(s.descontar_min, 35);
  });
  test('al cierre, lo que nadie decidió y lo no recuperado se descuenta', () => {
    const s = saldoDelMes(dias, null, true);
    assert.equal(s.descontar_min, 35 + 30 + 20); assert.equal(s.no_recuperado_min, 20); assert.equal(s.sin_decidir_min, 0);
  });
});

test('el servicio registra, anula y decide, y la asistencia del mes trae el saldo', async () => {
  const db = abrirSqlite(':memory:'); await aplicarMigraciones(db); await sembrar(db);
  const auditoria = crearServicioAuditoria(db); const reglas = crearServicioReglas(db, auditoria);
  const papeletas = crearServicioPapeletas(db, auditoria);
  const asistencia = crearServicioAsistencia(db, reglas, auditoria, null, papeletas);
  await db.run("INSERT INTO trabajador (dni, nombres, grupo, estado) VALUES ('70000101', 'PRUEBA UNO', 'OFICINA', 'ACTIVO')");
  const imp = await db.run("INSERT INTO importacion (realizada_en, dni, desde, hasta, tipo, marcas) VALUES ('2026-10-31 10:00:00', '70000101', '2026-10-01', '2026-10-31', 'MARCACIONES', 2)");
  for (const h of ['07:30:00', '15:30:00']) await db.run("INSERT INTO marcacion (dni, fecha, hora, manual, motivo, importacion_id) VALUES ('70000101', '2026-10-05', ?, 0, '', ?)", [h, imp.id]);

  await assert.rejects(papeletas.registrar({ dni: '70000101', fecha: '2026-10-05', tipo: 'PERMISO', desde: '15:30', hasta: '16:30', autoriza: 'Jefa' }, 'demo'), /a cuenta/);
  await assert.rejects(papeletas.registrar({ dni: '70000101', fecha: '2026-10-05', tipo: 'PERMISO', desde: '15:30', hasta: '16:30', a_cuenta: 'RECUPERAR' }, 'demo'), /jefe/);
  const { id } = await papeletas.registrar({ dni: '70000101', fecha: '2026-10-05', tipo: 'PERMISO', desde: '15:30', hasta: '16:30', a_cuenta: 'RECUPERAR', autoriza: 'Jefa de área', documento: 'PAP-12' }, 'demo');

  let r = await asistencia.deTrabajador('70000101', '2026-10-01', '2026-10-31');
  const d5 = r.dias.find((d) => d.fecha === '2026-10-05');
  assert.equal(d5.a_recuperar_min, 60); assert.equal(r.saldo.a_recuperar_min, 60); assert.equal(r.saldo.mes, '2026-10');

  await papeletas.anular(id, 'Se registró en otra fecha', 'demo');
  r = await asistencia.deTrabajador('70000101', '2026-10-01', '2026-10-31');
  assert.equal(r.saldo.sin_papeleta_min, 60, 'anulada, la hora vuelve a estar por regularizar');
  await papeletas.decidir('70000101', '2026-10', { decision: 'DESCONTAR', nota: 'Acordado con el jefe' }, 'demo');
  r = await asistencia.deTrabajador('70000101', '2026-10-01', '2026-10-31');
  assert.equal(r.saldo.descontar_min, 60); assert.equal(r.saldo.decision, 'DESCONTAR');

  await reglas.guardarModulos({ papeletas: false }, 'demo');
  r = await asistencia.deTrabajador('70000101', '2026-10-01', '2026-10-31');
  assert.equal(r.saldo.decision, null, 'con el módulo apagado no se aplican papeletas ni decisiones');
  assert.equal(r.saldo.sin_papeleta_min, 60);
  const acciones = (await auditoria.listar()).map((a) => a.accion);
  for (const a of ['PAPELETA_REGISTRADA', 'PAPELETA_ANULADA', 'REGULARIZACION']) assert.ok(acciones.includes(a), a);
  assert.equal((await auditoria.verificar()).integro, true);
});
