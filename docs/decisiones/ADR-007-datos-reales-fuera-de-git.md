# ADR-007: Los datos reales nunca salen de la PC de producción

**Estado:** Aceptada · **Fecha:** 01/11/2026 · Amplía [ADR-004](ADR-004-datos-personales.md)

## Decisión
- Los reportes del SIGA se importan **solo** en la PC de producción.
- La base de datos no se sube a Git ni a servicios en la nube, ni siquiera cifrada.
- Para desarrollo se usa el modo demo o una copia anonimizada (`exportar-anonimizado.bat`) transportada por USB.

## Motivos
DNI, nombres y asistencia son datos personales; los descansos médicos son datos de salud (sensibles según la Ley N.° 29733).
Git conserva todas las versiones para siempre y no permite fusionar archivos de base de datos. Una sola usuaria en una sola
PC no necesita una base centralizada.
