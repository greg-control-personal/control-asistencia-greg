import { enviarArchivo } from './http/enrutador.js';
import { SITUACIONES } from './modulos/personal/servicio.js';
import { MODULOS } from './modulos/reglas/servicio.js';
import { TIPOS as TIPOS_PAPELETA, A_CUENTA } from './modulos/papeletas/motor.js';
import { DECISIONES } from './modulos/papeletas/servicio.js';
import { TIPOS_AJUSTE } from './modulos/asistencia/servicio.js';
import { ESTADOS } from './modulos/asistencia/motor.js';
import { libroCalidad } from './modulos/calidad/excel.js';
import { libroConsolidado, libroCierre } from './modulos/vacaciones/excel.js';
import { libroDescuentos } from './modulos/descuentos/excel.js';
import { libroPanel } from './modulos/panel/excel.js';

export function registrarRutas(r, s, cfg) {
  const u = (ctx) => ctx.sesion.usuario;
  const rango = (ctx) => [ctx.consulta.desde, ctx.consulta.hasta];
  const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

  // Seguridad
  // En la demo se sugiere el último mes con datos, para no abrir en un mes vacío
  r.get('/api/info', async () => ({ modo: cfg.modo, version: cfg.version, motor: cfg.motor,
    periodoSugerido: cfg.modo === 'demo' ? ((await s.db.get('SELECT MAX(hasta) AS h FROM importacion'))?.h || '').slice(0, 7) || null : null }), { publica: true });
  r.get('/api/sesion', (ctx) => ({ usuario: ctx.sesion ? { usuario: ctx.sesion.usuario, nombre: ctx.sesion.nombre, rol: ctx.sesion.rol } : null }), { publica: true });
  r.post('/api/sesion', async (ctx) => {
    const usuario = await s.seguridad.autenticar(ctx.cuerpo.usuario, ctx.cuerpo.clave);
    s.sesiones.crear(ctx.res, usuario);
    await s.auditoria.registrar(usuario.usuario, 'INICIO_SESION', {});
    return { usuario };
  }, { publica: true });
  r.delete('/api/sesion', (ctx) => { s.sesiones.cerrar(ctx.req, ctx.res); return { ok: true }; }, { publica: true });
  r.post('/api/sesion/clave', async (ctx) => { await s.seguridad.cambiarClave(ctx.sesion.id, ctx.cuerpo.actual, ctx.cuerpo.nueva); await s.auditoria.registrar(u(ctx), 'CAMBIO_CLAVE', {}); });

  // Catálogos para la interfaz
  r.get('/api/catalogos', async () => ({ situaciones: SITUACIONES, grupos: (await s.reglas.grupos()).map((g) => ({ codigo: g.codigo, descripcion: g.descripcion, calcula: g.calcula })),
    tiposAjuste: TIPOS_AJUSTE, estados: ESTADOS }));

  // Personal
  r.get('/api/personal', () => s.personal.listar());
  r.get('/api/personal/:dni', (ctx) => s.personal.obtener(ctx.params.dni));
  r.post('/api/personal', (ctx) => s.personal.guardar(ctx.cuerpo, u(ctx)));
  r.put('/api/personal/:dni', (ctx) => s.personal.guardar({ ...ctx.cuerpo, dni: ctx.params.dni }, u(ctx)));

  // Reglas
  r.get('/api/reglas/grupos', () => s.reglas.grupos());
  r.put('/api/reglas/grupos/:codigo', (ctx) => s.reglas.guardarGrupo(ctx.params.codigo, ctx.cuerpo, u(ctx)));
  r.get('/api/reglas/feriados', () => s.reglas.feriados());
  r.post('/api/reglas/feriados', (ctx) => s.reglas.agregarFeriado(ctx.cuerpo.fecha, ctx.cuerpo.descripcion, u(ctx)));
  r.delete('/api/reglas/feriados/:fecha', (ctx) => s.reglas.quitarFeriado(ctx.params.fecha, u(ctx)));
  r.get('/api/reglas/parametros', () => s.reglas.parametros());
  r.put('/api/reglas/parametros', (ctx) => s.reglas.guardarParametros(ctx.cuerpo, u(ctx)));
  r.get('/api/reglas/motivos', () => s.reglas.reglasMotivo());
  r.post('/api/reglas/motivos', (ctx) => s.reglas.guardarReglaMotivo(ctx.cuerpo, u(ctx)));
  r.get('/api/modulos', async () => ({ estado: await s.reglas.modulos(), catalogo: MODULOS }));
  r.put('/api/modulos', (ctx) => s.reglas.guardarModulos(ctx.cuerpo, u(ctx)));
  r.delete('/api/reglas/motivos/:id', (ctx) => s.reglas.quitarReglaMotivo(Number(ctx.params.id), u(ctx)));

  // Importación
  r.post('/api/importaciones/analizar', (ctx) => s.importacion.analizar(ctx.cuerpo));
  r.post('/api/importaciones/aplicar', (ctx) => s.importacion.aplicar(ctx.cuerpo, u(ctx)));
  r.get('/api/importaciones', () => s.importacion.historial());
  r.get('/api/importaciones/cambios', (ctx) => s.importacion.cambios({ soloPendientes: ctx.consulta.pendientes === '1' }));
  r.post('/api/importaciones/cambios/revisados', (ctx) => s.importacion.marcarCambiosRevisados(ctx.cuerpo.ids, u(ctx)));

  // Asistencia
  r.get('/api/asistencia/:dni', (ctx) => s.asistencia.deTrabajador(ctx.params.dni, ...rango(ctx)));
  r.put('/api/asistencia/:dni/:fecha/ajuste', (ctx) => s.asistencia.guardarAjuste(ctx.params.dni, ctx.params.fecha, ctx.cuerpo, u(ctx)));
  r.delete('/api/asistencia/:dni/:fecha/ajuste', (ctx) => s.asistencia.quitarAjuste(ctx.params.dni, ctx.params.fecha, u(ctx)));
  r.get('/api/revisar', (ctx) => s.asistencia.porRevisar(...rango(ctx)));
  r.get('/api/comparacion', (ctx) => s.asistencia.comparacion(...rango(ctx)));

  // Papeletas y regularización de horas (módulo opcional)
  const pap = { modulo: 'papeletas' };
  r.get('/api/papeletas/catalogos', () => ({ tipos: TIPOS_PAPELETA, aCuenta: A_CUENTA, decisiones: DECISIONES }), pap);
  r.get('/api/papeletas', (ctx) => s.papeletas.listar(ctx.consulta), pap);
  r.post('/api/papeletas', (ctx) => s.papeletas.registrar(ctx.cuerpo, u(ctx)), pap);
  r.post('/api/papeletas/:id/anular', (ctx) => s.papeletas.anular(Number(ctx.params.id), ctx.cuerpo.motivo, u(ctx)), pap);
  r.put('/api/regularizacion/:dni/:mes', (ctx) => s.papeletas.decidir(ctx.params.dni, ctx.params.mes, { decision: ctx.cuerpo.decision ?? null, nota: ctx.cuerpo.nota }, u(ctx)), pap);

  // Llamados de atención (módulo opcional)
  const lla = { modulo: 'llamados' };
  r.get('/api/llamados', (ctx) => s.llamados.delMes(ctx.consulta.mes), lla);
  r.post('/api/llamados', (ctx) => s.llamados.generar(ctx.cuerpo.dni, ctx.cuerpo.mes, u(ctx)), lla);
  r.get('/api/llamados/:id', (ctx) => s.llamados.obtener(Number(ctx.params.id)), lla);
  r.post('/api/llamados/:id/entregar', (ctx) => s.llamados.entregar(Number(ctx.params.id), ctx.cuerpo.nota, u(ctx)), lla);
  r.post('/api/llamados/:id/anular', (ctx) => s.llamados.anular(Number(ctx.params.id), ctx.cuerpo.motivo, u(ctx)), lla);

  // Sueldos y descuento referencial (módulo opcional, apagado de fábrica)
  const des = { modulo: 'descuentos' };
  r.get('/api/descuentos', (ctx) => s.descuentos.delMes(ctx.consulta.mes), des);
  r.get('/api/descuentos/parametros', () => s.descuentos.parametros(), des);
  r.put('/api/descuentos/parametros', (ctx) => s.descuentos.guardarBase(ctx.cuerpo.base, u(ctx)), des);
  r.get('/api/sueldos', () => s.descuentos.sueldos(), des);
  r.post('/api/sueldos', (ctx) => s.descuentos.registrarSueldo(ctx.cuerpo, u(ctx)), des);
  r.delete('/api/sueldos/:id', (ctx) => s.descuentos.quitarSueldo(Number(ctx.params.id), u(ctx)), des);
  r.get('/api/exportar/descuentos.xlsx', async (ctx) => {
    const d = await s.descuentos.delMes(ctx.consulta.mes);
    enviarArchivo(ctx.res, `descuentos_referenciales_${d.mes}.xlsx`, XLSX, libroDescuentos(d));
  }, des);

  // Panel de puntualidad (módulo opcional)
  r.get('/api/panel', (ctx) => s.panel.delMes(ctx.consulta.mes), { modulo: 'panel' });
  r.get('/api/exportar/panel.xlsx', async (ctx) => {
    const p = await s.panel.delMes(ctx.consulta.mes);
    enviarArchivo(ctx.res, `puntualidad_${p.mes}.xlsx`, XLSX, libroPanel(p));
  }, { modulo: 'panel' });

  // Vacaciones (las rutas fijas van antes que las que llevan :dni)
  r.get('/api/vacaciones', (ctx) => s.vacaciones.resumen(ctx.consulta.corte));
  r.get('/api/vacaciones/parametros', () => s.vacaciones.parametros());
  r.put('/api/vacaciones/parametros', (ctx) => s.vacaciones.guardarParametros(ctx.cuerpo, u(ctx)));
  r.put('/api/vacaciones/goces/:id', (ctx) => s.vacaciones.editar(Number(ctx.params.id), ctx.cuerpo, u(ctx)));
  r.delete('/api/vacaciones/goces/:id', (ctx) => s.vacaciones.quitar(Number(ctx.params.id), u(ctx)));
  r.get('/api/vacaciones/:dni', (ctx) => s.vacaciones.deTrabajador(ctx.params.dni, ctx.consulta.corte));
  r.post('/api/vacaciones/:dni/calcular', (ctx) => s.vacaciones.calcular(ctx.params.dni, ctx.cuerpo, ctx.cuerpo.id || null));
  r.post('/api/vacaciones/:dni/goces', (ctx) => s.vacaciones.registrar(ctx.params.dni, ctx.cuerpo, u(ctx)));
  r.get('/api/exportar/vacaciones.xlsx', async (ctx) => {
    const d = await s.vacaciones.resumen(ctx.consulta.corte);
    enviarArchivo(ctx.res, `vacaciones_cierre_${d.corte}.xlsx`, XLSX, libroCierre(d));
  });
  r.get('/api/exportar/vacaciones/:dni', async (ctx) => {
    const d = await s.vacaciones.deTrabajador(ctx.params.dni, ctx.consulta.corte);
    enviarArchivo(ctx.res, `vacaciones_${d.trabajador.dni}_${d.corte}.xlsx`, XLSX, libroConsolidado(d));
  });

  // Calidad de datos
  r.get('/api/calidad', (ctx) => s.calidad.panel(...rango(ctx)));
  r.get('/api/calidad/causas/:causa', (ctx) => s.calidad.diasDeCausa(ctx.params.causa, ...rango(ctx)));
  r.get('/api/exportar/calidad.xlsx', async (ctx) => {
    const [d, h] = rango(ctx);
    enviarArchivo(ctx.res, `calidad_${d}_${h}.xlsx`, XLSX, libroCalidad(await s.calidad.panel(d, h)));
  });

  // Incidencias, reportes y auditoría
  r.get('/api/incidencias/motivos', (ctx) => s.incidencias.motivos(...rango(ctx)));
  r.get('/api/incidencias/manuales', (ctx) => s.incidencias.marcasManuales(...rango(ctx)));
  r.get('/api/inicio', (ctx) => s.reportes.inicio(...rango(ctx)));
  r.get('/api/exportar/detalle.csv', async (ctx) => {
    const [d, h] = rango(ctx);
    enviarArchivo(ctx.res, `asistencia_${ctx.consulta.dni || 'todos'}_${d}_${h}.csv`, 'text/csv; charset=utf-8', await s.reportes.detalleCsv(d, h, ctx.consulta.dni));
  });
  r.get('/api/exportar/comparacion.csv', async (ctx) => {
    const [d, h] = rango(ctx);
    enviarArchivo(ctx.res, `comparacion_siga_${d}_${h}.csv`, 'text/csv; charset=utf-8', await s.reportes.comparacionCsv(d, h));
  });
  r.get('/api/auditoria', () => s.auditoria.listar());
  r.get('/api/auditoria/verificar', () => s.auditoria.verificar());
}
