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
| CU13 | Generar reportes y exportarlos (CSV; vacaciones en Excel) | Responsable | Reportes | Alta | Implementado (v0.1) |
| CU14 | Consultar el historial de acciones y verificar que no fue alterado | Responsable | Auditoría | Media | Implementado (v0.1; verificación en v0.6) |
| CU15 | Confirmar las vacaciones del SIGA con su expediente | Responsable | Vacaciones | Alta | Implementado (v0.4) |
| CU16 | Registrar, corregir o quitar vacaciones a mano | Responsable | Vacaciones | Alta | Implementado (v0.4) |
| CU17 | Consultar la cuenta de un trabajador y descargarla en Excel | Responsable | Vacaciones | Alta | Implementado (v0.4) |
| CU18 | Generar el cierre de año de vacaciones | Responsable | Vacaciones | Alta | Implementado (v0.4) |
| CU19 | Ver por qué difieren el SIGA y el sistema, por causa y por día | Responsable | Calidad de datos | Alta | Implementado (v0.5) |
| CU20 | Revisar los indicadores de calidad y los casos poco comunes | Responsable | Calidad de datos | Media | Implementado (v0.5) |
| CU21 | Activar u ocultar los módulos opcionales | Responsable | Reglas | Media | Implementado (v0.7) |
| CU22 | Registrar o anular una papeleta del jefe inmediato | Responsable | Papeletas | Alta | Implementado (v0.7) |
| CU23 | Decidir si las horas sin papeleta del mes se recuperan o se descuentan | Responsable | Papeletas | Alta | Implementado (v0.7) |
| CU24 | Generar, entregar o anular un llamado de atención por tardanzas | Responsable | Llamados | Media | Implementado (v0.7) |
| CU25 | Registrar sueldos y consultar el descuento referencial del mes | Responsable | Descuentos | Baja (módulo apagado) | Implementado (v0.7) |
| CU26 | Consultar el panel de puntualidad diario, semanal y mensual, y descargarlo | Responsable | Panel | Media | Implementado (v0.7) |

## CU06 — Importar reportes del SIGA (detalle)
**Precondición:** la responsable exportó del SIGA el "Reporte de marcaciones" de uno o más trabajadores.
1. La responsable abre "Importar", arrastra uno o varios archivos e indica el rango (desde/hasta) usado en el SIGA.
2. El sistema reconoce el tipo de reporte y el trabajador de cada archivo por su DNI.
3. Si un DNI no está en el padrón, lo agrega como "pendiente de clasificar" (sin grupo no se calcula).
4. El sistema compara con lo ya importado y muestra: marcas nuevas, marcas que desaparecieron y días afectados.
5. La responsable confirma; el sistema reemplaza las marcas del rango, registra el lote y recalcula los días.

**Alternativos:** archivo de tipo no reconocido → se rechaza con un mensaje; un día ya revisado cuyas marcas cambian → vuelve a "A REVISAR".

## CU15 — Confirmar las vacaciones del SIGA (detalle)
**Precondición:** se importó el reporte de marcaciones y el motivo está clasificado como VACACIONES.
1. El sistema agrupa los días de vacaciones del SIGA en bloques. Un fin de semana o un feriado en medio no los separa.
2. La responsable abre "Vacaciones" y pulsa **Confirmar** en un bloque.
3. El sistema muestra los días que cuentan, el periodo sugerido y cómo queda el saldo.
4. La responsable escribe el número de expediente del SISGEDO y guarda.
5. El bloque sale de la lista y los días se descuentan del periodo.

**Alternativos:** ningún periodo tiene saldo suficiente → se elige el periodo o se registra en dos partes; las fechas chocan con otro goce → se
rechaza e indica cuál.
