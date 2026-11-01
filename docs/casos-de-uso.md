# Casos de uso — Módulo de control biométrico

Actor principal: **Responsable de Control de Personal** (usuaria única). Actor secundario: **Administrador del sistema**.
Sistema externo: **SIGA** (fuente de las marcaciones).

| CU | Nombre | Actor | Módulo | Prioridad | Estado |
|---|---|---|---|---|---|
| CU01 | Iniciar sesión | Responsable | Seguridad | Alta | Implementado (v0.1) |
| CU02 | Gestionar el padrón de trabajadores (DNI, situación laboral, unidad, grupo de control) | Responsable | Personal | Alta | Implementado (v0.1) |
| CU03 | Gestionar grupos de control y sus reglas | Administrador | Horarios y reglas | Alta | Implementado (v0.1) |
| CU04 | Asignar horarios especiales a un trabajador | Responsable | Horarios y reglas | Media | Por hacer |
| CU05 | Gestionar feriados y días no laborables | Responsable | Horarios y reglas | Media | Implementado (v0.1) |
| CU06 | Importar reportes del SIGA (uno o varios archivos a la vez) | Responsable | Importación | Alta | Implementado (v0.1) |
| CU07 | Revisar los cambios detectados en una importación antes de aplicarla | Responsable | Importación | Alta | Implementado (v0.1) |
| CU08 | Calcular la asistencia diaria | Sistema | Asistencia | Alta | Implementado (v0.1) |
| CU09 | Revisar y resolver los días "A REVISAR" | Responsable | Incidencias | Alta | Implementado (v0.1) |
| CU10 | Confirmar compensaciones de fin de semana (limpieza) | Responsable | Asistencia | Media | Implementado (v0.1) |
| CU11 | Normalizar motivos de marcas manuales | Responsable | Incidencias | Media | Implementado (v0.1) |
| CU12 | Consultar el historial mensual de un trabajador | Responsable | Reportes | Alta | Implementado (v0.1) |
| CU13 | Generar reportes y exportarlos a PDF/Excel | Responsable | Reportes | Alta | Implementado (v0.1) |
| CU14 | Consultar la auditoría de cambios | Responsable | Auditoría | Media | Implementado (v0.1) |

## CU06 — Importar reportes del SIGA (detalle)
**Precondición:** la responsable exportó del SIGA el "Reporte de marcaciones" de uno o más trabajadores.
1. La responsable abre "Importar", arrastra uno o varios archivos e indica el rango (desde/hasta) usado en el SIGA.
2. El sistema reconoce el tipo de reporte y el trabajador de cada archivo por su DNI.
3. Si un DNI no está en el padrón, lo agrega como "pendiente de clasificar" (sin grupo no se calcula).
4. El sistema compara con lo ya importado y muestra: marcas nuevas, marcas que desaparecieron y días afectados.
5. La responsable confirma; el sistema reemplaza las marcas del rango, registra el lote y recalcula los días.

**Alternativos:** archivo de tipo no reconocido → se rechaza con un mensaje; un día ya revisado cuyas marcas cambian → vuelve a "A REVISAR".
