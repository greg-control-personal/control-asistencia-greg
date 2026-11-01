# ADR-003: Tecnología

**Estado:** Aceptada · **Fecha:** 30/10/2026

## Decisión
- **Backend:** Node.js (22.13+ / LTS) con el módulo `http` nativo y una estructura por módulos; sin framework para
  reducir dependencias que mantener en una PC de oficina.
- **Base de datos:** SQLite en producción (ver [ADR-006](ADR-006-motor-en-produccion.md)), con MySQL 8 como opción; SQLite (módulo `node:sqlite` incluido en Node) en el modo demo y
  para desarrollo. Un único esquema (`backend/src/db/esquema.js`) genera ambos.
- **Frontend:** React, compilado con esbuild y servido por el mismo backend (una sola aplicación que instalar).
- **Exportación:** CSV compatible con Excel.

## Motivos
Un solo lenguaje (JavaScript) en pantalla y servidor; aprovecha la experiencia del equipo con Node; se instala con
software libre; el modo demo funciona sin instalar nada más que Node, lo que permite mostrarlo sin datos reales.

## Consecuencias
- El código Java de `demoBackend` no se reutiliza; su diseño de base de datos sí inspiró el esquema actual.
- El IQ02 debe explicar este cambio respecto al IQ01 (re-planificación tras validar requisitos con la usuaria).
