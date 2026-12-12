# Arquitectura

## 1. Contexto
El sistema convive con aplicaciones institucionales que **no se pueden modificar**. La integración es **en una sola
dirección**: los datos salen de ellas (exportación manual) y entran al sistema; nunca al revés.

```mermaid
flowchart LR
  BIO[Biométrico] --> SIGA[(SIGA Regional)]
  SIGA -- "Exporta .xls por trabajador<br/>(manual)" --> SIS[Sistema de Control Interno<br/>de Asistencia]
  SISGEDO[(SISGEDO)] -. "Futuro: documentos sustentatorios" .-> SIS
  AIRHSP[(AIRHSP)] -. "Futuro: por definir" .-> SIS
  RESP((Responsable de<br/>Control de Personal)) --> SIS
```

| Sistema externo | Qué aporta | Estado |
|---|---|---|
| SIGA | Marcaciones (biométricas y manuales con motivo), cálculo de horas del SIGA | En alcance |
| SISGEDO | Documentos que sustentan justificaciones | Fuera de alcance por ahora |
| AIRHSP | Registro de servidores y planillas | Fuera de alcance (no se conoce aún) |

## 2. Estilo: monolito modular
Un solo backend, una sola base de datos y un solo despliegue, dividido en **módulos con fronteras claras**.
Ver [ADR-001](decisiones/ADR-001-monolito-modular.md). Un módulo solo usa a otro a través de sus servicios públicos,
nunca leyendo directamente sus tablas.

```mermaid
flowchart TB
  UI[Frontend web] --> API[API REST]
  subgraph Backend
    API --> SEG[Seguridad<br/>usuarios, roles]
    API --> PER[Personal<br/>padrón, grupos, situación laboral]
    API --> REG[Horarios y reglas<br/>por grupo, feriados]
    API --> IMP[Importación SIGA<br/>lotes, cambios]
    API --> ASI[Asistencia<br/>cálculo y clasificación diaria]
    API --> INC[Incidencias<br/>marcas manuales, días a revisar]
    API --> REP[Reportes<br/>PDF / Excel, dashboard]
    API --> AUD[Auditoría]
    IMP --> ASI
    PER --> ASI
    REG --> ASI
    ASI --> INC
    ASI --> REP
  end
  Backend --> DB[(Base de datos)]
```

| Módulo | Responsabilidad | Requisitos | Responsable |
|---|---|---|---|
| Seguridad | Inicio de sesión, usuarios, roles | RF1, RNF14 | Alexis |
| Personal | Padrón de trabajadores, grupo de control, situación laboral, unidad | RF2 | Alexis |
| Horarios y reglas | Parámetros por grupo, horarios especiales, feriados | RF2, RF5 | Alexis |
| Importación SIGA | Leer reportes, reemplazar por rango, detectar cambios | RF4, RNF13 | Alexis |
| Asistencia | Emparejar marcas, calcular horas y clasificar el día; compensaciones | RF5, RF6 | Alexis |
| Vacaciones | Goces con su expediente, saldos por periodo, conciliación con el SIGA y Excel | RF5, RF6 | Alexis |
| Calidad de datos | Causas de la diferencia con el SIGA, indicadores y casos poco comunes ([ADR-010](decisiones/ADR-010-calidad-de-datos.md)) | RF9, RF10 | Jhayssson |
| Incidencias | Marcas manuales, catálogo de motivos, días "a revisar", alertas | RF7, RF8, RF9 | Jhayssson |
| Reportes | Reportes con filtros, PDF/Excel, dashboard | RF10, RF11 | Jhayssson |
| Auditoría | Registro de cambios (incluidos los cambios detectados entre importaciones) | RF12, RNF16 | Jhayssson |

## 3. Modelo de datos (núcleo)
| Tabla | Contenido |
|---|---|
| `trabajador` | DNI, nombres, situación laboral, unidad orgánica, grupo de control, estado |
| `grupo_control` | OFICINA, LIMPIEZA, SEGURIDAD… con sus reglas: entrada, salida, jornada, tolerancia, refrigerio, días laborables, trato del fin de semana |
| `horario_especial` | (Pendiente) Excepciones por trabajador, p. ej. almuerza dentro de la jornada y sale una hora antes |
| `feriado` | Feriados y días no laborables del sector público |
| `importacion` | Lote: archivo, tipo de reporte, trabajador, rango, usuario, fecha, conteos |
| `marcacion` | DNI, fecha, hora, manual (sí/no), motivo original, importación de origen |
| `dia_siga` | Cálculo del SIGA por día (para comparar) |
| `cambio_importacion` | Marcas que aparecieron o desaparecieron respecto a la importación anterior |
| `motivo_regla` | Catálogo normalizado (VACACIONES, FALLA DEL BIOMÉTRICO…) y sus palabras clave |
| `ajuste_dia` | Decisiones de la responsable (confirmar compensación, justificar). **Nunca** lo pisa una importación |
| `goce_vacacional` | Vacaciones por trabajador: fechas, periodo, expediente del SISGEDO y días que dice el documento ([ADR-009](decisiones/ADR-009-cuenta-de-vacaciones.md)) |
| `usuario`, `auditoria` (encadenada, [ADR-011](decisiones/ADR-011-historial-encadenado.md)) | Seguridad y trazabilidad |

## 4. Regla de importación
Ver [ADR-002](decisiones/ADR-002-siga-fuente-de-verdad.md): el SIGA manda sobre las marcaciones; cada importación
reemplaza el rango indicado y registra las diferencias. Lo que agrega el sistema (`ajuste_dia`) se guarda aparte.

## 5. Tecnología y código
Node.js + React + SQLite (MySQL opcional), sin Docker; despliegue en [despliegue.md](despliegue.md) ([ADR-003](decisiones/ADR-003-tecnologia.md), [ADR-005](decisiones/ADR-005-sin-docker-en-oficina.md)).

```
backend/src/
  servidor.js           arranque (modo demo u oficina)
  aplicacion.js         une base de datos, servicios y rutas
  rutas.js              API REST (/api/...)
  db/                   esquema v1 (congelado), migraciones, preparación y adaptadores SQLite y MySQL
  restaurar.js          vuelve a un respaldo, con verificación y posibilidad de deshacer
  feriados.js           feriados nacionales por año, con Semana Santa calculada
  modulos/<módulo>/     servicio.js de cada módulo (lógica de negocio)
  modulos/asistencia/motor.js   cálculo diario (funciones puras, con pruebas)
frontend/src/paginas/   una pantalla por sección
```
El cálculo no se guarda: se hace al consultar, a partir de las marcas y las reglas vigentes, por lo que cambiar una regla
actualiza todos los días al instante. Solo se calculan los días cubiertos por alguna importación (`modulos/asistencia/cobertura.js`);
los periodos sin importar entre dos reportes se omiten y la pantalla lo avisa.
