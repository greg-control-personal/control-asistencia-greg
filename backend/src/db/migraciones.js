// Migraciones del esquema. Cada versión se aplica una sola vez y queda registrada en esquema_version.
// Reglas para cambiar la base:
//   1. Agregar un elemento al final. Nunca editar ni quitar los anteriores.
//   2. No tocar esquema.js: describe la versión 1 y está congelado. Si se edita, las instalaciones nuevas fallan, porque
//      la migración 1 crearía la columna y la siguiente intentaría agregarla otra vez. Hay una prueba que lo vigila.
import { ahora } from '../tiempo.js';
import { agregarFeriados } from '../feriados.js';
import { sentenciaTabla } from './esquema.js';
import { sellarHistorial } from '../modulos/auditoria/servicio.js';

export const MIGRACIONES = [
  { version: 1, descripcion: 'Esquema inicial (v0.1)', aplicar: (db) => db.crearEsquema() },
  { version: 2, descripcion: 'Feriados nacionales de 2025 y 2027', aplicar: (db) => agregarFeriados(db, [2025, 2027]) },
  { version: 3, descripcion: 'Cuenta de vacaciones: fecha de ingreso y goces', aplicar: async (db) => {
    await db.run('ALTER TABLE trabajador ADD COLUMN fecha_ingreso VARCHAR(10)');
    await db.run(sentenciaTabla(db.dialecto, 'goce_vacacional', { id: 'id', dni: 'txt(8) NOT NULL', periodo: 'txt(12) NOT NULL', desde: 'txt(10) NOT NULL', hasta: 'txt(10) NOT NULL',
      medio_dia: 'ent NOT NULL DEFAULT 0', dias_declarados: 'dec', expediente: 'txt(40)', fecha_registro: 'txt(10)', origen: 'txt(10) NOT NULL', observacion: 'texto',
      creado_por: 'txt(50)', creado_en: 'ts' }));
    await db.run('CREATE INDEX ix_goce_dni ON goce_vacacional (dni, desde)');
  } },
  { version: 4, descripcion: 'Historial de acciones encadenado', aplicar: sellarHistorial },
  { version: 5, descripcion: 'Papeletas y regularización de horas', aplicar: async (db) => {
    await db.run(sentenciaTabla(db.dialecto, 'papeleta', { id: 'id', dni: 'txt(8) NOT NULL', fecha: 'txt(10) NOT NULL', tipo: 'txt(20) NOT NULL', desde: 'txt(5) NOT NULL',
      hasta: 'txt(5) NOT NULL', a_cuenta: 'txt(20)', autoriza: 'txt(120) NOT NULL', documento: 'txt(40)', nota: 'texto', anulada: 'ent NOT NULL DEFAULT 0',
      motivo_anulacion: 'texto', creado_por: 'txt(50)', creado_en: 'ts' }));
    await db.run('CREATE INDEX ix_papeleta_dni ON papeleta (dni, fecha)');
    await db.run(sentenciaTabla(db.dialecto, 'regularizacion', { dni: 'txt(8) NOT NULL', mes: 'txt(7) NOT NULL', decision: 'txt(20) NOT NULL', nota: 'texto',
      usuario: 'txt(50)', creado_en: 'ts', '': 'PRIMARY KEY (dni, mes)' }));
  } },
  { version: 6, descripcion: 'Llamados de atención por tardanzas', aplicar: async (db) => {
    await db.run(sentenciaTabla(db.dialecto, 'llamado_atencion', { id: 'id', dni: 'txt(8) NOT NULL', mes: 'txt(7) NOT NULL', numero: 'txt(20) NOT NULL', tardanzas: 'ent NOT NULL',
      umbral: 'ent NOT NULL', detalle: 'texto', estado: 'txt(12) NOT NULL', entregado_en: 'ts', nota: 'texto', creado_por: 'txt(50)', creado_en: 'ts' }));
    await db.run('CREATE INDEX ix_llamado_mes ON llamado_atencion (mes, dni)');
  } },
  { version: 7, descripcion: 'Sueldos para el descuento referencial', aplicar: async (db) => {
    await db.run(sentenciaTabla(db.dialecto, 'trabajador_sueldo', { id: 'id', dni: 'txt(8) NOT NULL', monto: 'dec NOT NULL', vigente_desde: 'txt(10) NOT NULL', nota: 'texto',
      creado_por: 'txt(50)', creado_en: 'ts' }));
    await db.run('CREATE INDEX ix_sueldo_dni ON trabajador_sueldo (dni, vigente_desde)');
  } },
];
export const VERSION_ESQUEMA = MIGRACIONES.at(-1).version;

export async function aplicarMigraciones(db) {
  await db.run('CREATE TABLE IF NOT EXISTS esquema_version (version INT PRIMARY KEY, descripcion VARCHAR(200), aplicada_en VARCHAR(19))');
  const hechas = new Set((await db.all('SELECT version FROM esquema_version')).map((r) => Number(r.version)));
  const mayor = Math.max(0, ...hechas);
  if (mayor > VERSION_ESQUEMA) {
    throw new Error(`La base de datos es de una versión más nueva del programa (esquema ${mayor}; este programa llega al ${VERSION_ESQUEMA}). Actualice el programa o restaure un respaldo anterior.`);
  }
  const aplicadas = [];
  for (const m of MIGRACIONES) {
    if (hechas.has(m.version)) continue;
    const paso = async (t) => {
      await m.aplicar(t);
      await t.run('INSERT INTO esquema_version (version, descripcion, aplicada_en) VALUES (?, ?, ?)', [m.version, m.descripcion, ahora()]);
    };
    // En SQLite cada migración es una transacción: si falla a la mitad, la base queda como estaba.
    if (db.dialecto === 'sqlite') await db.tx(paso); else await paso(db);
    aplicadas.push(m.version);
  }
  return aplicadas;
}

export async function versionEsquema(db) {
  try { return Number((await db.get('SELECT MAX(version) AS v FROM esquema_version'))?.v || 0); } catch { return 0; }
}
