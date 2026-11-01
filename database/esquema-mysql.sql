-- Esquema del Sistema de Control Interno de Asistencia para MySQL 8 (generado con: node backend/src/cli.js esquema-mysql)
-- El servidor también lo crea solo al iniciar. Antes, cree la base y el usuario:
--   CREATE DATABASE control_asistencia CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--   CREATE USER 'control_asistencia'@'localhost' IDENTIFIED BY '<clave segura>';
--   GRANT ALL PRIVILEGES ON control_asistencia.* TO 'control_asistencia'@'localhost';

CREATE TABLE IF NOT EXISTS usuario (
  id INT AUTO_INCREMENT PRIMARY KEY,
  usuario VARCHAR(50) UNIQUE NOT NULL,
  nombre VARCHAR(120),
  clave_hash VARCHAR(200) NOT NULL,
  rol VARCHAR(20) NOT NULL,
  activo INT NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS grupo_control (
  codigo VARCHAR(20) PRIMARY KEY,
  descripcion VARCHAR(120),
  entrada VARCHAR(5),
  salida VARCHAR(5),
  jornada_min INT,
  tolerancia_min INT,
  refrigerio_min INT,
  refrigerio_ini VARCHAR(5),
  refrigerio_fin VARCHAR(5),
  dias_laborables VARCHAR(20),
  fin_semana VARCHAR(20),
  calcula INT NOT NULL DEFAULT 1,
  provisional TEXT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS trabajador (
  dni VARCHAR(8) PRIMARY KEY,
  nombres VARCHAR(150) NOT NULL,
  situacion_laboral VARCHAR(40),
  unidad VARCHAR(80),
  grupo VARCHAR(20),
  estado VARCHAR(20) NOT NULL DEFAULT 'ACTIVO',
  creado_en VARCHAR(19)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS feriado (
  fecha VARCHAR(10) PRIMARY KEY,
  descripcion VARCHAR(120) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS motivo_regla (
  id INT AUTO_INCREMENT PRIMARY KEY,
  palabra VARCHAR(60) NOT NULL,
  categoria VARCHAR(40) NOT NULL,
  justifica_dia INT NOT NULL DEFAULT 0,
  orden INT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS parametro (
  clave VARCHAR(40) PRIMARY KEY,
  valor VARCHAR(200)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS importacion (
  id INT AUTO_INCREMENT PRIMARY KEY,
  realizada_en VARCHAR(19),
  usuario VARCHAR(50),
  archivo VARCHAR(200),
  tipo VARCHAR(20),
  dni VARCHAR(8),
  desde VARCHAR(10),
  hasta VARCHAR(10),
  marcas INT,
  agregadas INT,
  eliminadas INT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS marcacion (
  id INT AUTO_INCREMENT PRIMARY KEY,
  dni VARCHAR(8) NOT NULL,
  fecha VARCHAR(10) NOT NULL,
  hora VARCHAR(8) NOT NULL,
  manual INT NOT NULL DEFAULT 0,
  motivo VARCHAR(255),
  importacion_id INT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS cambio_importacion (
  id INT AUTO_INCREMENT PRIMARY KEY,
  importacion_id INT,
  dni VARCHAR(8),
  fecha VARCHAR(10),
  hora VARCHAR(8),
  manual INT,
  motivo VARCHAR(255),
  accion VARCHAR(20),
  revisado INT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS dia_siga (
  dni VARCHAR(8) NOT NULL,
  fecha VARCHAR(10) NOT NULL,
  jornada_min DECIMAL(10,2),
  marcaciones VARCHAR(60),
  laborado_min DECIMAL(10,2),
  por_recuperar_min DECIMAL(10,2),
  PRIMARY KEY (dni, fecha)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS ajuste_dia (
  dni VARCHAR(8) NOT NULL,
  fecha VARCHAR(10) NOT NULL,
  tipo VARCHAR(30) NOT NULL,
  nota TEXT,
  marcas_firma VARCHAR(64),
  usuario VARCHAR(50),
  creado_en VARCHAR(19),
  PRIMARY KEY (dni, fecha)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS auditoria (
  id INT AUTO_INCREMENT PRIMARY KEY,
  ts VARCHAR(19),
  usuario VARCHAR(50),
  accion VARCHAR(60),
  detalle TEXT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE INDEX ix_marcacion_dni_fecha ON marcacion (dni, fecha);

CREATE INDEX ix_cambio_imp ON cambio_importacion (importacion_id);

CREATE INDEX ix_importacion_dni ON importacion (dni);
