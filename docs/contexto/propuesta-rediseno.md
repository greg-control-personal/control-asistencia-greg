# Propuesta de cierre (v2, 12/12/2026)

Fin de las prácticas: viernes 18/12/2026. Trabajan los dos: Alexis y Jhayssson.
Estado: **PROPUESTA ACORDADA EN LO GENERAL**. Los detalles se confirman después de la auditoría del
repositorio.

## 1. Diagnóstico

El docente vio el sistema solo en capturas y le pareció un CRUD de gestión. Lo que sí es ingeniería
quedó escondido:

- integración por ETL idempotente con un sistema legado que no se puede modificar;
- detección de cambios entre importaciones;
- motor de reglas validado con métricas (454 h → 96 h; 592 días con resultados idénticos al prototipo);
- privacidad desde el diseño;
- CI, pruebas y releases.

La rúbrica del informe final premia justo eso: solución innovadora con buenas prácticas,
justificación técnica, implementación funcionando, confidencialidad e impacto en la empresa.

**Plan:**

- **A.** Hacer visible la ingeniería que ya existe (arquitectura, datos, pruebas, métricas).
- **B.** Agregar dos módulos que respondan a necesidades reales y actuales del área y que un CRUD no
  resuelve, porque los dos son **conciliación entre fuentes con un motor de reglas**.

## 2. Qué NO hacer

Reescribir el stack, microservicios, nube, Docker, "IA" sin datos, integrar el SISGEDO o tocar datos
reales fuera de la PC de producción.

## 3. Incrementos (por prioridad)

### V. Cuenta de vacaciones con conciliación SIGA / SISGEDO (Alexis) [prioridad 1]

**Implementado el 12/12/2026 (v0.4.0, ADR-009).** La especificación `vacaciones-spec/` ya está integrada en
`backend/src/modulos/vacaciones/`. Falta ajustar los parámetros con la resolución interna.

Es la necesidad de cierre de año que pidió la responsable. Detalle en `modulo-vacaciones.md`. En
resumen:

- detecta los bloques de vacaciones desde las marcas del SIGA;
- la responsable solo asocia el número de expediente del SISGEDO;
- un motor de reglas del D. L. 1405 calcula los días (sábados y domingos contiguos, tope de 30,
  fraccionamiento) y los saldos por periodo;
- concilia las fuentes con alertas A–E;
- genera un reporte de cierre de año y lo exporta a Excel.

### Q. Panel de calidad de datos y conciliación con el SIGA desglosada (Jhayssson) [prioridad 1]

**Implementado el 12/12/2026 (v0.5.0, ADR-010).**

- **Indicadores:** % de marcas manuales, marcas impares, días sin marca, rebotes depurados y motivos
  sin clasificar, por trabajador, grupo y mes.
- **Conciliación de horas con el SIGA desglosada por causa** (feriados, vacaciones, refrigerio, marcas
  impares, días sin marca). La suma de las causas debe ser igual a la diferencia total.
- **Anomalías explicables** con reglas y estadística simple (z-score o IQR): picos de marcas manuales,
  marcas a la misma hora exacta varios días, fallas del biométrico concentradas en una fecha.
- **Criterios de aceptación:** la conciliación cuadra al minuto con los datos de demo, hay pruebas de
  cada regla de anomalía y existe un ADR.

### S. Integridad y operación (los dos) [prioridad 2]

**Implementado el 12/12/2026 (v0.3.0 y v0.6.0, ADR-008 y ADR-011).** Falta probar la instalación en la oficina.

- **Restauración de un respaldo probada de punta a punta.** El IQ03 la declara "cumple"; si no existe,
  se implementa.
- **Auditoría encadenada con hash** y el comando `cli.js verificar-auditoria`.
- **Despliegue real documentado:** por qué falló el `.bat` y el método oficial (corregido, o
  `git clone` + script) con su ADR.

### T. Calidad (los dos) [prioridad 2]

- Pruebas de los motores nuevos, *golden dataset* ficticio, cobertura (`--experimental-test-coverage`) y
  un *benchmark* de importación.
- Diagramas Mermaid de la arquitectura en `docs/arquitectura/`: C4 nivel 1 y 2, entidad-relación y
  secuencias.

### Por evaluar el lunes 14: reporte de horas de los practicantes

Hoy es un Excel en bruto que se actualiza a mano en la PC de la oficina. Es candidato a un reporte
generado por el sistema. Se revisa el lunes y se decide si entra o queda como trabajo futuro.

### Opcional [prioridad 3]

- Traza explicable por día del motor de asistencia.
- Leer el PDF del SISGEDO para autocompletar el expediente.
- Importación desde una carpeta vigilada.

## 4. Calendario

| Día | Alexis | Jhayssson |
|---|---|---|
| Sáb 12 | Auditoría del repo (sesión del programa), acuerdo de alcance y preguntas de reglas a la responsable | Lo mismo |
| Dom 13 – Lun 14 | Motor de vacaciones y sus pruebas, modelo de datos | Indicadores y conciliación desglosada |
| Mar 15 | Pantallas de vacaciones, bandeja y exportación | Panel y anomalías |
| Mié 16 | Restauración, auditoría con hash, pruebas, diagramas | Lo mismo |
| Jue 17 | Instalación `v1.0.0` en la PC de la oficina y prueba con la responsable | Lo mismo |
| Vie 18 | Cierre y evidencias | Lo mismo |

Para el informe, los sprints quedan así:

- **S06 (23/11–13/12):** instalación y manual, como dice el IQ03, más la auditoría.
- **S07 (14/12–18/12):** fortalecimiento (V, Q, S, T).

## 5. Preguntas para la responsable (llevarlas el lunes 14)

1. ¿Desde qué fecha se cuenta el periodo vacacional: fecha de ingreso o año calendario? ¿Cómo se
   etiqueta?
2. ¿Aplican las reglas de fraccionamiento y de fines de semana tal cual a todos los regímenes?
3. ¿El "permiso a cuenta de vacaciones" descuenta igual?
4. ¿De dónde sale la fecha de ingreso de cada trabajador?
5. ¿Qué formato quiere en el reporte de cierre de año?
