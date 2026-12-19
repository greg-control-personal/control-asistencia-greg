// Prueba de sistema: levanta el servidor completo con la demo (datos ficticios) y recorre la API por HTTP, como lo hace el navegador.
// Al final comprueba que se llamó a TODOS los endpoints declarados en rutas.js.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { RAIZ, cargarConfig } from '../src/config.js';
import { crearAplicacion } from '../src/aplicacion.js';
import { cargarDemo } from '../src/demo.js';

// Endpoints declarados: [método, patrón] leídos de rutas.js
const DECLARADOS = [...fs.readFileSync(path.join(RAIZ, 'src', 'rutas.js'), 'utf8').matchAll(/r\.(get|post|put|delete)\('([^']+)'/g)]
  .map(([, m, p]) => ({ metodo: m.toUpperCase(), patron: p, re: new RegExp('^' + p.replace(/:(\w+)/g, '[^/]+') + '$') }));
const llamados = new Set();
let servidor, base, cookie = '', s;

async function pedir(metodo, ruta, cuerpo, { sinSesion = false } = {}) {
  const r = await fetch(base + ruta, { method: metodo, headers: { ...(cuerpo ? { 'Content-Type': 'application/json' } : {}), ...(cookie && !sinSesion ? { Cookie: cookie } : {}) },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined });
  const ruta0 = ruta.split('?')[0];
  const d = DECLARADOS.find((x) => x.metodo === metodo && x.re.test(ruta0));
  if (d) llamados.add(`${d.metodo} ${d.patron}`);
  const tipo = r.headers.get('content-type') || '';
  const datos = tipo.includes('json') ? await r.json() : Buffer.from(await r.arrayBuffer());
  return { estado: r.status, datos, tipo, cabeceras: r.headers };
}
const ok = async (...a) => { const r = await pedir(...a); assert.equal(r.estado, 200, `${a[0]} ${a[1]}: ${r.estado} ${JSON.stringify(r.datos?.error || '')}`); return r.datos; };
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const MES = { desde: '2026-10-01', hasta: '2026-10-31' };
const q = (o) => '?' + new URLSearchParams(o).toString();
const leer = (carpeta, n) => ({ nombre: n, contenido: fs.readFileSync(path.join(RAIZ, '..', 'datos-demo', carpeta, n)).toString('base64') });

before(async () => {
  const log = console.log; console.log = () => {};
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ca-sistema-'));
  const app = await crearAplicacion({ ...cargarConfig(['--demo']), sqlite: path.join(dir, 'demo.sqlite'), publico: path.join(dir, 'public') });
  await cargarDemo(app.servicios); s = app.servicios;
  console.log = log;
  fs.mkdirSync(path.join(dir, 'public')); fs.writeFileSync(path.join(dir, 'public', 'index.html'), '<!doctype html><title>prueba</title>');
  servidor = app.servidor; await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${servidor.address().port}`;
});
after(() => servidor?.close());

test('1. seguridad: sin sesión todo responde 401; con la clave mala no entra; con la buena, sí', async () => {
  assert.equal((await ok('GET', '/api/info')).modo, 'demo');
  assert.equal((await ok('GET', '/api/sesion')).usuario, null);
  for (const ruta of ['/api/personal', '/api/inicio' + q(MES), '/api/auditoria', '/api/panel?mes=2026-10']) assert.equal((await pedir('GET', ruta, null, { sinSesion: true })).estado, 401, ruta);
  assert.equal((await pedir('POST', '/api/sesion', { usuario: 'demo', clave: 'otra' })).estado, 401);
  const r = await pedir('POST', '/api/sesion', { usuario: 'demo', clave: 'demo1234' });
  assert.equal(r.estado, 200);
  const galleta = r.cabeceras.get('set-cookie');
  assert.match(galleta, /HttpOnly/); assert.match(galleta, /SameSite=Strict/);
  cookie = galleta.split(';')[0];
  assert.equal((await ok('GET', '/api/sesion')).usuario.usuario, 'demo');
  assert.equal((await pedir('GET', '/api/no-existe')).estado, 404);
  assert.equal((await pedir('GET', '/api/personal', null)).estado, 200);
});

test('2. padrón, catálogos y reglas', async () => {
  const cat = await ok('GET', '/api/catalogos');
  assert.ok(cat.grupos.length >= 3 && cat.estados.includes('NORMAL'));
  const personal = await ok('GET', '/api/personal');
  assert.ok(personal.length >= 8);
  assert.equal((await ok('GET', '/api/personal/70000102')).dni, '70000102');
  assert.equal((await pedir('POST', '/api/personal', { dni: '123', nombres: 'X' })).estado, 400);
  await ok('POST', '/api/personal', { dni: '70000199', nombres: 'PRUEBA DE SISTEMA', grupo: 'OFICINA', situacion_laboral: 'CAS' });
  await ok('PUT', '/api/personal/70000199', { nombres: 'PRUEBA DE SISTEMA', grupo: 'OFICINA', situacion_laboral: 'CAS', estado: 'INACTIVO' });
  const grupos = await ok('GET', '/api/reglas/grupos');
  const oficina = grupos.find((g) => g.codigo === 'OFICINA');
  await ok('PUT', '/api/reglas/grupos/OFICINA', oficina);
  assert.equal((await pedir('PUT', '/api/reglas/grupos/OFICINA', { ...oficina, entrada: '25:00' })).estado, 400);
  await ok('POST', '/api/reglas/feriados', { fecha: '2026-12-24', descripcion: 'Día no laborable (prueba)' });
  assert.ok((await ok('GET', '/api/reglas/feriados')).some((f) => f.fecha === '2026-12-24'));
  await ok('DELETE', '/api/reglas/feriados/2026-12-24');
  const p = await ok('GET', '/api/reglas/parametros');
  assert.equal(p.llamado_umbral_tardanzas, 3); assert.equal(p.margen_permanencia_min, 60);
  await ok('PUT', '/api/reglas/parametros', p);
  await ok('POST', '/api/reglas/motivos', { palabra: 'capacitacion', categoria: 'CAPACITACIÓN', justifica_dia: true });
  const motivos = await ok('GET', '/api/reglas/motivos');
  await ok('DELETE', `/api/reglas/motivos/${motivos.find((m) => m.palabra === 'capacitacion').id}`);
});

test('3. importación: analiza, aplica, es idempotente y registra los cambios', async () => {
  const archivos = [leer('para-probar', 'reporte-marc-70000102.xls'), leer('para-probar', 'reporte-marc-70000109.xls')];
  const rango = { desde: '2026-01-01', hasta: '2026-10-23' };
  const plan = await ok('POST', '/api/importaciones/analizar', { archivos, ...rango });
  assert.equal(plan.archivos.length, 2);
  assert.ok(plan.archivos.some((a) => a.trabajadores.some((t) => !t.existe)), 'detecta un trabajador nuevo');
  const r1 = await ok('POST', '/api/importaciones/aplicar', { archivos, ...rango });
  const r2 = await ok('POST', '/api/importaciones/aplicar', { archivos, ...rango });
  assert.ok(r2.every((x) => x.agregadas === 0 && x.eliminadas === 0), 'volver a importar lo mismo no cambia nada');
  assert.ok(r1.length >= 2);
  assert.ok((await ok('GET', '/api/importaciones')).length > 0);
  const cambios = await ok('GET', '/api/importaciones/cambios?pendientes=1');
  await ok('POST', '/api/importaciones/cambios/revisados', { ids: cambios.slice(0, 2).map((c) => c.id) });
  await ok('GET', '/api/importaciones/cambios');
  assert.equal((await pedir('POST', '/api/importaciones/aplicar', { archivos: [], ...rango })).estado, 400);
});

test('4. asistencia: cálculo del mes, ajustes con sustento, días por revisar y comparación con el SIGA', async () => {
  const a = await ok('GET', '/api/asistencia/70000102' + q(MES));
  assert.ok(a.dias.length > 0); assert.ok(a.saldo && a.saldo.mes === '2026-10');
  assert.ok(a.dias.every((d) => d.deuda_min === null || Math.abs(d.deuda_min - (d.deuda_tardanza_min + d.por_regularizar_min)) < 0.02 || ['SIN MARCAS', 'FALTA'].includes(d.estado)),
    'la deuda de un día calculado es tardanza + por regularizar');
  const dia = a.dias.find((d) => d.estado === 'CON OBSERVACIÓN') || a.dias[0];
  assert.equal((await pedir('PUT', `/api/asistencia/70000102/${dia.fecha}/ajuste`, { tipo: 'JUSTIFICADO', nota: '' })).estado, 400, 'el ajuste exige sustento');
  await ok('PUT', `/api/asistencia/70000102/${dia.fecha}/ajuste`, { tipo: 'JUSTIFICADO', nota: 'Papeleta 1 (prueba)' });
  const con = await ok('GET', '/api/asistencia/70000102' + q(MES));
  assert.equal(con.dias.find((d) => d.fecha === dia.fecha).estado, 'JUSTIFICADO');
  await ok('DELETE', `/api/asistencia/70000102/${dia.fecha}/ajuste`);
  assert.ok(Array.isArray(await ok('GET', '/api/revisar' + q(MES))));
  const comp = await ok('GET', '/api/comparacion' + q(MES));
  assert.ok(comp.length >= 5 && comp.every((c) => typeof c.deuda_siga_min === 'number'));
  assert.equal((await pedir('GET', '/api/asistencia/70000102?desde=2026-10-31&hasta=2026-10-01')).estado, 400);
});

test('5. papeletas y regularización del mes', async () => {
  const cat = await ok('GET', '/api/papeletas/catalogos');
  assert.deepEqual(Object.keys(cat.tipos), ['PERMISO', 'PERMANENCIA', 'RECUPERACION']);
  const { id } = await ok('POST', '/api/papeletas', { dni: '70000105', fecha: '2026-10-05', tipo: 'PERMISO', desde: '15:30', hasta: '16:30', a_cuenta: 'RECUPERAR', autoriza: 'Jefa (prueba)' });
  assert.ok((await ok('GET', '/api/papeletas' + q(MES))).some((p) => p.id === id));
  await ok('POST', `/api/papeletas/${id}/anular`, { motivo: 'Prueba de sistema' });
  assert.equal((await pedir('POST', `/api/papeletas/${id}/anular`, { motivo: 'otra vez' })).estado, 400);
  await ok('PUT', '/api/regularizacion/70000105/2026-10', { decision: 'RECUPERAR' });
  assert.equal((await ok('GET', '/api/asistencia/70000105' + q(MES))).saldo.decision, 'RECUPERAR');
  await ok('PUT', '/api/regularizacion/70000105/2026-10', { decision: null });
});

test('6. llamados de atención', async () => {
  const mes = await ok('GET', '/api/llamados?mes=2026-10');
  assert.equal(mes.umbral, 3); assert.ok(mes.trabajadores.length > 0);
  const { id, numero } = await ok('POST', '/api/llamados', { dni: mes.trabajadores[0].dni, mes: '2026-10' });
  assert.match(numero, /^LLA-2026-\d{3}$/);
  assert.equal((await ok('GET', `/api/llamados/${id}`)).detalle.length, mes.trabajadores[0].tardanzas);
  await ok('POST', `/api/llamados/${id}/entregar`, { nota: 'Recibido con cargo' });
  await ok('POST', `/api/llamados/${id}/anular`, { motivo: 'Prueba de sistema' });
});

test('7. módulos: apagado responde 403 y desaparece; Descuentos funciona al activarlo', async () => {
  const m = await ok('GET', '/api/modulos');
  assert.equal(m.estado.descuentos, false);
  assert.equal((await pedir('GET', '/api/descuentos?mes=2026-10')).estado, 403);
  await ok('PUT', '/api/modulos', { descuentos: true });
  await ok('PUT', '/api/descuentos/parametros', { base: '30' });
  assert.equal((await ok('GET', '/api/descuentos/parametros')).base, '30');
  await ok('POST', '/api/sueldos', { dni: '70000102', monto: 3000, vigente_desde: '2026-01-01' });
  const sueldos = await ok('GET', '/api/sueldos');
  const d = await ok('GET', '/api/descuentos?mes=2026-10');
  assert.ok(d.trabajadores.find((t) => t.dni === '70000102').total > 0);
  const x = await pedir('GET', '/api/exportar/descuentos.xlsx?mes=2026-10');
  assert.equal(x.tipo, XLSX); assert.equal(x.datos.subarray(0, 2).toString(), 'PK');
  await ok('DELETE', `/api/sueldos/${sueldos[0].id}`);
  await ok('PUT', '/api/modulos', { papeletas: false });
  assert.equal((await pedir('GET', '/api/papeletas' + q(MES))).estado, 403);
  await ok('PUT', '/api/modulos', { papeletas: true, descuentos: false });
});

test('8. panel de puntualidad y su Excel', async () => {
  const p = await ok('GET', '/api/panel?mes=2026-09');
  assert.ok(p.diario.length && p.semanal.length && p.tendencia.length);
  const x = await pedir('GET', '/api/exportar/panel.xlsx?mes=2026-09');
  assert.equal(x.tipo, XLSX); assert.match(x.cabeceras.get('content-disposition'), /puntualidad_2026-09\.xlsx/);
});

test('9. vacaciones: cuenta, cálculo, registro, edición y Excel', async () => {
  await ok('GET', '/api/vacaciones');
  const pv = await ok('GET', '/api/vacaciones/parametros');
  await ok('PUT', '/api/vacaciones/parametros', { fin_semana: pv.fin_semana?.valor ?? pv.fin_semana ?? 'solo_fraccionado' });
  const cuenta = await ok('GET', '/api/vacaciones/70000103');
  const periodo = cuenta.periodos.at(-1)?.etiqueta;
  const g = { periodo, desde: '2026-11-16', hasta: '2026-11-20', expediente: 'EXP-PRUEBA-1' };
  const calc = await ok('POST', '/api/vacaciones/70000103/calcular', g);
  assert.ok(calc.computados >= 5);
  const { id } = await ok('POST', '/api/vacaciones/70000103/goces', g);
  await ok('PUT', `/api/vacaciones/goces/${id}`, { ...g, hasta: '2026-11-19' });
  for (const [ruta, nombre] of [['/api/exportar/vacaciones.xlsx', /vacaciones_cierre/], ['/api/exportar/vacaciones/70000103', /vacaciones_70000103/]]) {
    const x = await pedir('GET', ruta); assert.equal(x.tipo, XLSX); assert.match(x.cabeceras.get('content-disposition'), nombre);
  }
  await ok('DELETE', `/api/vacaciones/goces/${id}`);
});

test('10. calidad de datos: la diferencia con el SIGA cuadra al minuto', async () => {
  const c = await ok('GET', '/api/calidad' + q(MES));
  assert.equal(c.conciliacion.cuadra, true);
  const causa = c.conciliacion.causas[0].clave;
  assert.ok(Array.isArray((await ok('GET', `/api/calidad/causas/${causa}` + q(MES))).dias ?? (await ok('GET', `/api/calidad/causas/${causa}` + q(MES)))));
  assert.equal((await pedir('GET', '/api/exportar/calidad.xlsx' + q(MES))).tipo, XLSX);
});

test('11. inicio, incidencias, reportes CSV e historial íntegro', async () => {
  const i = await ok('GET', '/api/inicio' + q(MES));
  assert.ok(i.trabajadores > 0 && i.historialIntegro === true);
  await ok('GET', '/api/incidencias/motivos' + q(MES));
  await ok('GET', '/api/incidencias/manuales' + q(MES));
  for (const ruta of ['/api/exportar/detalle.csv' + q({ ...MES, dni: '70000102' }), '/api/exportar/comparacion.csv' + q(MES)]) {
    const x = await pedir('GET', ruta);
    assert.match(x.tipo, /text\/csv/); assert.equal(x.datos.subarray(0, 3).toString('hex'), 'efbbbf', 'con BOM para que Excel muestre las tildes');
  }
  const h = await ok('GET', '/api/auditoria');
  for (const accion of ['IMPORTACION_SIGA', 'AJUSTE_DIA', 'PAPELETA_REGISTRADA', 'LLAMADO_GENERADO', 'MODULOS', 'SUELDO_REGISTRADO']) assert.ok(h.some((r) => r.accion === accion), accion);
  assert.equal((await ok('GET', '/api/auditoria/verificar')).integro, true);
});

test('12. la interfaz se sirve, una ruta con ../ no sale de la carpeta pública y se puede cerrar la sesión', async () => {
  const r = await fetch(base + '/');
  assert.equal(r.status, 200); assert.match(await r.text(), /<title>prueba<\/title>/);
  const fuera = await fetch(base + '/..%2F..%2Fpackage.json');
  assert.ok([200, 403, 404].includes(fuera.status)); assert.doesNotMatch(await fuera.text(), /control-asistencia-greg-backend/);
  assert.equal((await pedir('POST', '/api/sesion/clave', { actual: 'mala', nueva: 'otraclave123' })).estado, 400);
  await ok('POST', '/api/sesion/clave', { actual: 'demo1234', nueva: 'demo1234' });
  await ok('DELETE', '/api/sesion');
  assert.equal((await pedir('GET', '/api/personal')).estado, 401);
});

test('13. se llamó a todos los endpoints declarados en rutas.js', () => {
  const faltan = DECLARADOS.map((d) => `${d.metodo} ${d.patron}`).filter((k) => !llamados.has(k));
  assert.deepEqual(faltan, [], `Endpoints sin probar: ${faltan.join(', ')}`);
  console.log(`Endpoints probados por HTTP: ${llamados.size} de ${DECLARADOS.length}`);
});
