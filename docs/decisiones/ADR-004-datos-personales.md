# ADR-004: Datos personales fuera del repositorio

**Estado:** Aceptada · **Fecha:** 28/10/2026

Los reportes del SIGA, las bases de datos y los Excel generados contienen DNI y nombres (Ley N.° 29733). No se versionan:
`.gitignore` excluye `datos/`, `*.xls`, `*.xlsx`, `*.db` y `.env`. Las capturas para informes se toman de versiones
anonimizadas (`--anonimizar` en el prototipo). Las contraseñas y claves van en `.env`, nunca en el código.
