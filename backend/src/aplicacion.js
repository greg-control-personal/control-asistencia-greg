// Arma la aplicación: base de datos, servicios de cada módulo y rutas.
import http from 'node:http';
import { abrirBD } from './db/index.js';
import { prepararBase } from './db/preparar.js';
import { crearEnrutador } from './http/enrutador.js';
import { crearSesiones, crearServicioSeguridad } from './modulos/seguridad/servicio.js';
import { crearServicioAuditoria } from './modulos/auditoria/servicio.js';
import { crearServicioReglas } from './modulos/reglas/servicio.js';
import { crearServicioPersonal } from './modulos/personal/servicio.js';
import { crearServicioImportacion } from './modulos/importacion/servicio.js';
import { crearServicioVacaciones } from './modulos/vacaciones/servicio.js';
import { crearServicioAsistencia } from './modulos/asistencia/servicio.js';
import { crearServicioPapeletas } from './modulos/papeletas/servicio.js';
import { crearServicioLlamados } from './modulos/llamados/servicio.js';
import { crearServicioDescuentos } from './modulos/descuentos/servicio.js';
import { crearServicioPanel } from './modulos/panel/servicio.js';
import { crearServicioIncidencias } from './modulos/incidencias/servicio.js';
import { crearServicioCalidad } from './modulos/calidad/servicio.js';
import { crearServicioReportes } from './modulos/reportes/servicio.js';
import { registrarRutas } from './rutas.js';

export async function crearAplicacion(cfg) {
  const db = await abrirBD(cfg);
  const migradas = await prepararBase(db, cfg);
  if (migradas.length) console.log('Base de datos actualizada a la versión de esquema', migradas.at(-1));
  const auditoria = crearServicioAuditoria(db, cfg);
  const reglas = crearServicioReglas(db, auditoria);
  const personal = crearServicioPersonal(db, auditoria);
  const vacaciones = crearServicioVacaciones(db, reglas, auditoria);
  const papeletas = crearServicioPapeletas(db, auditoria);
  const asistencia = crearServicioAsistencia(db, reglas, auditoria, vacaciones, papeletas);
  const s = {
    db, auditoria, reglas, personal, vacaciones, asistencia, papeletas,
    sesiones: crearSesiones(cfg.sesionHoras),
    seguridad: crearServicioSeguridad(db),
    importacion: crearServicioImportacion(db, personal, auditoria),
    incidencias: crearServicioIncidencias(db, reglas),
    calidad: crearServicioCalidad(db, asistencia, reglas),
    reportes: crearServicioReportes(db, asistencia, vacaciones, auditoria),
    llamados: crearServicioLlamados(db, asistencia, reglas, auditoria),
    descuentos: crearServicioDescuentos(db, asistencia, reglas, auditoria),
  };
  s.panel = crearServicioPanel(db, asistencia, reglas, s.descuentos, s.llamados);
  const enrutador = crearEnrutador({ publico: cfg.publico, sesiones: s.sesiones, modulos: () => reglas.modulos() });
  registrarRutas(enrutador, s, cfg);
  const servidor = http.createServer((req, res) => enrutador.atender(req, res));
  return { servidor, servicios: s };
}
