# Entidad-relación

Catorce tablas: doce en `backend/src/db/esquema.js` (versión 1, congelada), y `esquema_version` y `goce_vacacional` en `migraciones.js`.

```mermaid
erDiagram
  grupo_control ||--o{ trabajador : "clasifica"
  trabajador ||--o{ importacion : "recibe"
  trabajador ||--o{ marcacion : "registra"
  trabajador ||--o{ dia_siga : "tiene"
  trabajador ||--o{ ajuste_dia : "tiene"
  trabajador ||--o{ goce_vacacional : "toma"
  importacion ||--o{ marcacion : "origina"
  importacion ||--o{ cambio_importacion : "detecta"
  usuario ||--o{ auditoria : "genera"

  trabajador {
    txt dni PK
    txt nombres
    txt situacion_laboral
    txt unidad
    txt grupo "grupo_control.codigo o nulo"
    txt estado "ACTIVO, PENDIENTE, INACTIVO"
    ts creado_en
    txt fecha_ingreso "desde la migración 3"
  }
  grupo_control {
    txt codigo PK
    txt descripcion
    txt entrada
    txt salida
    ent jornada_min
    ent tolerancia_min
    ent refrigerio_min
    txt refrigerio_ini
    txt refrigerio_fin
    txt dias_laborables
    txt fin_semana "INFORMATIVO o COMPENSABLE"
    ent calcula
    texto provisional
  }
  importacion {
    id id PK
    ts realizada_en
    txt usuario
    txt archivo
    txt tipo "MARCACIONES, HORAS, DETALLE"
    txt dni
    txt desde
    txt hasta
    ent marcas
    ent agregadas
    ent eliminadas
  }
  marcacion {
    id id PK
    txt dni
    txt fecha
    txt hora
    ent manual
    txt motivo
    ent importacion_id
  }
  cambio_importacion {
    id id PK
    ent importacion_id
    txt dni
    txt fecha
    txt hora
    ent manual
    txt motivo
    txt accion "AGREGADA o ELIMINADA"
    ent revisado
  }
  dia_siga {
    txt dni PK
    txt fecha PK
    dec jornada_min
    txt marcaciones
    dec laborado_min
    dec por_recuperar_min
  }
  ajuste_dia {
    txt dni PK
    txt fecha PK
    txt tipo
    texto nota
    txt marcas_firma "SHA-1 de las marcas del día"
    txt usuario
    ts creado_en
  }
  goce_vacacional {
    id id PK
    txt dni
    txt periodo "2024-2025 o 2025"
    txt desde
    txt hasta
    ent medio_dia
    dec dias_declarados "lo que dice el documento"
    txt expediente "SISGEDO"
    txt fecha_registro
    txt origen "SIGA o MANUAL"
    texto observacion
    txt creado_por
    ts creado_en
  }
  feriado {
    txt fecha PK
    txt descripcion
  }
  motivo_regla {
    id id PK
    txt palabra
    txt categoria
    ent justifica_dia
    ent orden
  }
  parametro {
    txt clave PK
    txt valor
  }
  usuario {
    id id PK
    txt usuario UK
    txt nombre
    txt clave_hash "scrypt"
    txt rol
    ent activo
  }
  auditoria {
    id id PK
    ts ts
    txt usuario
    txt accion
    texto detalle "JSON"
    txt hash_previo "sello del registro anterior"
    txt hash "SHA-256, desde la migración 4"
  }
  esquema_version {
    ent version PK
    txt descripcion
    txt aplicada_en
  }
```

- **Las relaciones son lógicas.** El esquema no declara ninguna `FOREIGN KEY`, aunque `sqlite.js` activa `foreign_keys`.
- **El resultado del cálculo no se guarda.** Se obtiene al consultar, con las marcas y las reglas vigentes. Por eso cambiar una
  regla cambia también los meses ya cerrados.
