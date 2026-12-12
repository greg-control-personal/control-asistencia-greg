// CONGELADO: es la versión 1. Los cambios nuevos van en migraciones.js (ver ahí el motivo).
// Esquema único, traducido a SQLite (modo demo/desarrollo) y a MySQL 8 (oficina).
// Tipos lógicos: id (autoincremental), txt(n), texto, ent, dec, fecha (YYYY-MM-DD), hora (HH:MM:SS), ts (fecha y hora ISO)
export const TABLAS = {
  usuario: { id: 'id', usuario: 'txt(50) UNIQUE NOT NULL', nombre: 'txt(120)', clave_hash: 'txt(200) NOT NULL', rol: 'txt(20) NOT NULL', activo: 'ent NOT NULL DEFAULT 1' },
  grupo_control: { codigo: 'txt(20) PRIMARY KEY', descripcion: 'txt(120)', entrada: 'txt(5)', salida: 'txt(5)', jornada_min: 'ent', tolerancia_min: 'ent',
    refrigerio_min: 'ent', refrigerio_ini: 'txt(5)', refrigerio_fin: 'txt(5)', dias_laborables: 'txt(20)', fin_semana: 'txt(20)', calcula: 'ent NOT NULL DEFAULT 1', provisional: 'texto' },
  trabajador: { dni: 'txt(8) PRIMARY KEY', nombres: 'txt(150) NOT NULL', situacion_laboral: 'txt(40)', unidad: 'txt(80)', grupo: 'txt(20)',
    estado: "txt(20) NOT NULL DEFAULT 'ACTIVO'", creado_en: 'ts' },
  feriado: { fecha: 'txt(10) PRIMARY KEY', descripcion: 'txt(120) NOT NULL' },
  motivo_regla: { id: 'id', palabra: 'txt(60) NOT NULL', categoria: 'txt(40) NOT NULL', justifica_dia: 'ent NOT NULL DEFAULT 0', orden: 'ent NOT NULL DEFAULT 0' },
  parametro: { clave: 'txt(40) PRIMARY KEY', valor: 'txt(200)' },
  importacion: { id: 'id', realizada_en: 'ts', usuario: 'txt(50)', archivo: 'txt(200)', tipo: 'txt(20)', dni: 'txt(8)', desde: 'txt(10)', hasta: 'txt(10)',
    marcas: 'ent', agregadas: 'ent', eliminadas: 'ent' },
  marcacion: { id: 'id', dni: 'txt(8) NOT NULL', fecha: 'txt(10) NOT NULL', hora: 'txt(8) NOT NULL', manual: 'ent NOT NULL DEFAULT 0', motivo: 'txt(255)', importacion_id: 'ent' },
  cambio_importacion: { id: 'id', importacion_id: 'ent', dni: 'txt(8)', fecha: 'txt(10)', hora: 'txt(8)', manual: 'ent', motivo: 'txt(255)', accion: 'txt(20)', revisado: 'ent NOT NULL DEFAULT 0' },
  dia_siga: { dni: 'txt(8) NOT NULL', fecha: 'txt(10) NOT NULL', jornada_min: 'dec', marcaciones: 'txt(60)', laborado_min: 'dec', por_recuperar_min: 'dec', '': 'PRIMARY KEY (dni, fecha)' },
  ajuste_dia: { dni: 'txt(8) NOT NULL', fecha: 'txt(10) NOT NULL', tipo: 'txt(30) NOT NULL', nota: 'texto', marcas_firma: 'txt(64)', usuario: 'txt(50)', creado_en: 'ts', '': 'PRIMARY KEY (dni, fecha)' },
  auditoria: { id: 'id', ts: 'ts', usuario: 'txt(50)', accion: 'txt(60)', detalle: 'texto' },
};
export const INDICES = [
  ['ix_marcacion_dni_fecha', 'marcacion', 'dni, fecha'],
  ['ix_cambio_imp', 'cambio_importacion', 'importacion_id'],
  ['ix_importacion_dni', 'importacion', 'dni'],
];

const TIPOS = {
  sqlite: { id: 'INTEGER PRIMARY KEY AUTOINCREMENT', txt: () => 'TEXT', texto: 'TEXT', ent: 'INTEGER', dec: 'REAL', ts: 'TEXT' },
  mysql: { id: 'INT AUTO_INCREMENT PRIMARY KEY', txt: (n) => `VARCHAR(${n})`, texto: 'TEXT', ent: 'INT', dec: 'DECIMAL(10,2)', ts: 'VARCHAR(19)' },
};

/** CREATE TABLE para SQLite o MySQL a partir de los tipos lógicos. Lo usan también las migraciones. */
export function sentenciaTabla(dialecto, tabla, cols) {
  const T = TIPOS[dialecto];
  const defs = Object.entries(cols).map(([c, def]) => {
    if (c === '') return def;
    const m = def.match(/^(\w+)(?:\((\d+)\))?(.*)$/);
    const base = typeof T[m[1]] === 'function' ? T[m[1]](m[2]) : T[m[1]];
    return `${c} ${base}${m[3]}`;
  });
  return `CREATE TABLE IF NOT EXISTS ${tabla} (\n  ${defs.join(',\n  ')}\n)${dialecto === 'mysql' ? ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4' : ''}`;
}

export function ddl(dialecto) {
  const sentencias = Object.entries(TABLAS).map(([tabla, cols]) => sentenciaTabla(dialecto, tabla, cols));
  for (const [n, t, c] of INDICES) {
    sentencias.push(dialecto === 'mysql' ? `CREATE INDEX ${n} ON ${t} (${c})` : `CREATE INDEX IF NOT EXISTS ${n} ON ${t} (${c})`);
  }
  return sentencias;
}
