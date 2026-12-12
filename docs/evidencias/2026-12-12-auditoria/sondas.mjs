// Sondas de auditoría: solo datos ficticios y base en memoria o temporal.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const RAIZ = process.argv[2]; const TMP = process.argv[3];
const imp = (p) => import(pathToFileURL(path.join(RAIZ, 'backend/src', p)).href);
const { abrirSqlite } = await imp('db/sqlite.js');
const { aplicarMigraciones } = await imp('db/migraciones.js');
const { sembrar } = await imp('semilla.js');
const { respaldar } = await imp('respaldo.js');
const { exportarAnonimizado } = await imp('anonimizar.js');
const A = (await imp('modulos/auditoria/servicio.js')).crearServicioAuditoria;
const R = (await imp('modulos/reglas/servicio.js')).crearServicioReglas;
const P = (await imp('modulos/personal/servicio.js')).crearServicioPersonal;
const I = (await imp('modulos/importacion/servicio.js')).crearServicioImportacion;
const S = (await imp('modulos/asistencia/servicio.js')).crearServicioAsistencia;
async function app(ruta = ':memory:') {
  const db = abrirSqlite(ruta); await aplicarMigraciones(db); await sembrar(db);
  const auditoria = A(db), reglas = R(db, auditoria), personal = P(db, auditoria);
  return { db, auditoria, reglas, personal, importacion: I(db, personal, auditoria), asistencia: S(db, reglas, auditoria) };
}
const demo = (n, c = 'carga-inicial') => ({ nombre: n, contenido: fs.readFileSync(path.join(RAIZ, 'datos-demo', c, n)).toString('base64') });
const D = '70000102';

{ // 1. Hueco entre dos importaciones
  const s = await app();
  await s.personal.guardar({ dni: D, nombres: 'X', grupo: 'OFICINA' }, 't');
  const a = [demo(`reporte-marc-${D}.xls`)];
  await s.importacion.aplicar({ archivos: a, desde: '2026-01-01', hasta: '2026-01-31' }, 't');
  await s.importacion.aplicar({ archivos: a, desde: '2026-03-01', hasta: '2026-03-31' }, 't');
  const r = await s.asistencia.deTrabajador(D, '2026-02-01', '2026-02-28');
  console.log('1. Febrero NO importado ->', r.totales.dias, 'días,', JSON.stringify(r.totales.por_estado), 'deuda h:', r.totales.deuda_min / 60);
}
{ // 2. Año sin feriados cargados
  const s = await app();
  console.log('2. Feriados por año:', JSON.stringify(await s.db.all('SELECT substr(fecha,1,4) a, COUNT(*) n FROM feriado GROUP BY 1')));
}
{ // 3. Anonimización de motivos con nombre en texto libre
  const s = await app(path.join(TMP, 'anon-origen.sqlite'));
  await s.personal.guardar({ dni: D, nombres: 'SALAZAR VEGA MARCO ANTONIO', grupo: 'OFICINA', unidad: 'UNIDAD FICTICIA' }, 't');
  await s.db.run("INSERT INTO marcacion (dni, fecha, hora, manual, motivo) VALUES (?, '2026-05-04', '08:00:00', 1, 'Permiso de Marco Salazar, cita en oncologia')", [D]);
  const f = path.join(TMP, 'anon.sqlite'); await exportarAnonimizado(s.db, f);
  const c = abrirSqlite(f);
  console.log('3. Copia "anonimizada":', JSON.stringify(await c.get('SELECT dni, motivo FROM marcacion')), JSON.stringify(await c.get('SELECT nombres, unidad FROM trabajador')));
  await c.cerrar(); await s.db.cerrar();
}
{ // 4. Auditoría: se puede alterar y borrar sin que nada lo detecte
  const s = await app();
  for (const n of [1, 2, 3]) await s.auditoria.registrar('u', 'X' + n, {});
  await s.db.run("UPDATE auditoria SET detalle='alterado' WHERE id=2"); await s.db.run('DELETE FROM auditoria WHERE id=1');
  console.log('4. Auditoría tras UPDATE y DELETE directos:', (await s.auditoria.listar()).map((x) => x.accion + ':' + x.detalle).join(' | '));
}
{ // 5. Restaurar copiando el archivo encima, dejando el -wal (procedimiento de docs/despliegue.md, sección 3)
  const ruta = path.join(TMP, 'rest.sqlite'); const s = await app(ruta);
  await s.auditoria.registrar('u', 'ANTES', {});
  const cfg = { respaldos: path.join(TMP, 'resp'), respaldosConservar: 30 };
  const copia = await respaldar(s.db, cfg, 'prueba');
  await s.importacion.aplicar({ archivos: [demo(`reporte-marc-${D}.xls`)], desde: '2026-01-01', hasta: '2026-10-16' }, 't');
  // Estado tras matar el proceso: se copian base y -wal tal como están en disco
  const roto = path.join(TMP, 'roto.sqlite');
  fs.copyFileSync(ruta, roto); fs.copyFileSync(ruta + '-wal', roto + '-wal');
  fs.copyFileSync(copia, roto); // "copiar ese respaldo sobre asistencia.sqlite"
  const ver = async (f, t) => {
    try { const d = abrirSqlite(f); const q = await d.get('PRAGMA integrity_check'); const n = await d.get('SELECT COUNT(*) n FROM marcacion'); console.log(t, 'integridad:', String(Object.values(q)[0]).slice(0, 90).replace(/\n/g, ' '), '| marcas:', n.n, '(el respaldo tenía 0)'); await d.cerrar(); }
    catch (e) { console.log(t, 'ERROR', e.message); }
  };
  await ver(roto, '5a. con -wal viejo ->');
  const bien = path.join(TMP, 'bien.sqlite'); fs.copyFileSync(copia, bien); await ver(bien, '5b. sin -wal ->');
  await s.db.cerrar();
}
{ // 6. Comparación con el SIGA: cuánta "reducción" viene de días sin calcular
  const s = await app(); const base = path.join(RAIZ, 'datos-demo');
  for (const t of JSON.parse(fs.readFileSync(path.join(base, 'padron-demo.json')))) await s.personal.guardar({ dni: t.dni, nombres: t.nombres, grupo: t.grupo, situacion_laboral: t.situacion }, 'd');
  const t0 = performance.now();
  await s.importacion.aplicar({ archivos: fs.readdirSync(path.join(base, 'carga-inicial')).map((n) => demo(n)), desde: '2026-01-01', hasta: '2026-10-16' }, 'd');
  const t1 = performance.now();
  const c = await s.asistencia.comparacion('2026-01-01', '2026-10-16'); const t2 = performance.now();
  const por = {}; for (const f of c) for (const [e, v] of Object.entries(f.deuda_siga_por_estado)) { por[e] ??= { siga: 0, propia: 0, dias: 0 }; por[e].siga += v; por[e].propia += f.deuda_por_estado[e] || 0; por[e].dias += f.por_estado[e]; }
  const h = (x) => (x / 60).toFixed(1);
  console.log('6. Marcas:', (await s.db.get('SELECT COUNT(*) n FROM marcacion')).n, '| importar 16 archivos', (t1 - t0).toFixed(0), 'ms | comparar', (t2 - t1).toFixed(0), 'ms');
  for (const [e, v] of Object.entries(por).sort((a, b) => b[1].siga - a[1].siga)) console.log('   ', e.padEnd(28), 'días', String(v.dias).padStart(4), '| SIGA h', h(v.siga).padStart(7), '| propia h', h(v.propia).padStart(7));
  const sum = (k) => c.reduce((a, x) => a + x[k], 0); console.log('    TOTAL SIGA', h(sum('deuda_siga_min')), 'propia', h(sum('deuda_min')));
  console.log('    marcas manuales por categoría en agosto, limpieza con vacaciones:', (await s.asistencia.deTrabajador('70000106', '2026-08-01', '2026-08-31')).dias.filter((d) => d.estado === 'VACACIONES').map((d) => d.fecha.slice(8)).join(' '));
}
{ // 7. Trampa de migraciones: la versión 1 crea el esquema con TABLAS "vivas"
  const { TABLAS } = await imp('db/esquema.js'); TABLAS.trabajador.fecha_ingreso = 'txt(10)';
  const db = abrirSqlite(':memory:'); await aplicarMigraciones(db);
  try { await db.run('ALTER TABLE trabajador ADD COLUMN fecha_ingreso TEXT'); console.log('7. ok'); } catch (e) { console.log('7. Base nueva: migración 2 con ADD COLUMN ->', e.message); }
}
