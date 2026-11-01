// Arma la aplicación: base de datos, servicios de cada módulo y rutas.
import http from 'node:http';
import { abrirBD } from './db/index.js';
import { sembrar } from './semilla.js';
import { aplicarMigraciones } from './db/migraciones.js';
import { crearEnrutador } from './http/enrutador.js';
import { crearSesiones, crearServicioSeguridad } from './modulos/seguridad/servicio.js';
import { crearServicioAuditoria } from './modulos/auditoria/servicio.js';
import { crearServicioReglas } from './modulos/reglas/servicio.js';
import { crearServicioPersonal } from './modulos/personal/servicio.js';
import { crearServicioImportacion } from './modulos/importacion/servicio.js';
import { crearServicioAsistencia } from './modulos/asistencia/servicio.js';
import { crearServicioIncidencias } from './modulos/incidencias/servicio.js';
import { crearServicioReportes } from './modulos/reportes/servicio.js';
import { registrarRutas } from './rutas.js';

export async function crearAplicacion(cfg) {
  const db = await abrirBD(cfg);
  const migradas = await aplicarMigraciones(db);
  if (migradas.length) console.log('Base de datos actualizada a la versión de esquema', migradas.at(-1));
  await sembrar(db);
  const auditoria = crearServicioAuditoria(db);
  const reglas = crearServicioReglas(db, auditoria);
  const personal = crearServicioPersonal(db, auditoria);
  const asistencia = crearServicioAsistencia(db, reglas, auditoria);
  const s = {
    db, auditoria, reglas, personal, asistencia,
    sesiones: crearSesiones(cfg.sesionHoras),
    seguridad: crearServicioSeguridad(db),
    importacion: crearServicioImportacion(db, personal, auditoria),
    incidencias: crearServicioIncidencias(db, reglas),
    reportes: crearServicioReportes(db, asistencia),
  };
  const enrutador = crearEnrutador({ publico: cfg.publico, sesiones: s.sesiones });
  registrarRutas(enrutador, s, cfg);
  const servidor = http.createServer((req, res) => enrutador.atender(req, res));
  return { servidor, servicios: s };
}
