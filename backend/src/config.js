import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const VERSION = JSON.parse(fs.readFileSync(path.join(RAIZ, 'package.json'), 'utf8')).version;

function leerEnv(ruta) {
  if (!ruta || !fs.existsSync(ruta)) return {};
  const env = Object.fromEntries(fs.readFileSync(ruta, 'utf8').split(/\r?\n/)
    .filter((l) => l.trim() && !l.trim().startsWith('#') && l.includes('='))
    .map((l) => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; }));
  // Una ruta relativa se entiende desde la carpeta del archivo. El instalador escribe CARPETA_DATOS=datos: así no hay que
  // guardar la ruta completa, que cmd.exe graba con otra codificación y se dañaba si tenía tildes o ñ.
  if (env.CARPETA_DATOS) env.CARPETA_DATOS = path.resolve(path.dirname(path.resolve(ruta)), env.CARPETA_DATOS);
  return env;
}

/**
 * La configuración se lee de (en orden de prioridad): variables de entorno, el archivo indicado en ARCHIVO_CONFIG
 * (en la oficina: C:\ControlAsistencia\config.env, fuera de la carpeta del programa para que una actualización no lo borre)
 * y backend/.env (desarrollo).
 */
export function cargarConfig(argv = process.argv.slice(2)) {
  const env = { ...leerEnv(path.join(RAIZ, '.env')), ...leerEnv(process.env.ARCHIVO_CONFIG), ...process.env };
  const demo = argv.includes('--demo') || env.MODO === 'demo';
  const datos = path.resolve(env.CARPETA_DATOS || path.join(RAIZ, 'datos'));
  return {
    version: VERSION,
    modo: demo ? 'demo' : 'oficina',
    reiniciar: argv.includes('--reiniciar'),
    expo: demo && argv.includes('--expo'),   // demo con ejemplos en todos los módulos (para exposiciones)
    host: env.HOST || '127.0.0.1',           // por defecto solo se accede desde la misma PC
    puerto: Number(env.PUERTO || 3000),
    datos,
    respaldos: path.join(datos, 'respaldos'),
    respaldosConservar: Number(env.RESPALDOS_CONSERVAR || 30),
    sqlite: path.join(datos, demo ? 'demo.sqlite' : (env.SQLITE_ARCHIVO || 'asistencia.sqlite')),
    motor: demo ? 'sqlite' : (env.MOTOR_BD || 'sqlite'),
    mysql: { host: env.MYSQL_HOST || '127.0.0.1', port: Number(env.MYSQL_PUERTO || 3306), user: env.MYSQL_USUARIO || 'control_asistencia',
      password: env.MYSQL_CLAVE || '', database: env.MYSQL_BD || 'control_asistencia' },
    sesionHoras: Number(env.SESION_HORAS || 8),
    publico: path.join(RAIZ, 'public'),
  };
}
