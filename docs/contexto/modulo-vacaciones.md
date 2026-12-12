# Módulo: cuenta de vacaciones con conciliación contra el SIGA (borrador)

Dueño sugerido: Alexis. Es el RF5–RF6 del plan de prácticas ("control de vacaciones y saldo"), que en
el roadmap del IQ02 quedó como trabajo futuro.

## 1. Cómo se hace hoy (a mano)

- **Por cada trabajador hay un Excel "Consolidado de cuenta de vacaciones":**
  - cabecera: nombre y fecha de revisión;
  - una fila por expediente, con las columnas `Nro`, `Fecha Reg.`, `Registro` (número de expediente del
    SISGEDO, p. ej. `000000000-0`), `Perteneciente` (periodo, a veces "2024-2025" y a veces "2025"),
    `Días pedidos` (texto libre: "del 13 al 31 de octubre del 2025" o "jue 14, vie 15, sab 16 y dom 17
    de may del 2026") y `Días total`;
  - a la derecha, la suma por periodo y "Días disponibles = 30 − suma".
- **El sustento oficial es el expediente del SISGEDO:** un PDF de "Solicitud – Permiso a cuenta de
  vacaciones" con número de registro, fechas pedidas en texto libre y firmas electrónicas. Se generan
  unos 50 documentos al día en total; solo una parte son de vacaciones.
- **El SIGA ya registra las vacaciones** como marcas manuales con motivo de vacaciones, y el motor
  actual ya las clasifica con `categoriaMotivo`. Es decir, **el sistema ya sabe qué días el SIGA tiene
  como vacaciones**.
- **Los ejemplos reales (Excel y PDF) tienen nombres y DNI: no se suben al repositorio.** Para pruebas,
  genera equivalentes ficticios en `datos-demo/vacaciones/`.

## 2. Idea central: el sistema propone y la responsable confirma

No se integra con el SISGEDO, porque importar PDF uno por uno no compensa:

1. El sistema **detecta los bloques de vacaciones** a partir de las marcas del SIGA con categoría
   VACACIONES, agrupando días consecutivos por trabajador.
2. La responsable **confirma cada bloque** y le asocia el número de expediente del SISGEDO, su fecha y
   el periodo al que pertenece. Solo escribe el número.
3. También se puede **registrar un goce a mano**, para los que el SIGA no tenga.
4. El sistema calcula los saldos por periodo y **concilia** las dos fuentes.

Opcional (prioridad 3): soltar el PDF del SISGEDO para autocompletar el número y las fechas. El PDF tiene texto
(TCPDF), así que se puede leer con expresiones regulares, pero sin guardar el PDF.

## 3. Reglas (parámetros configurables; CONFIRMAR con la resolución interna)

> La especificación ya está integrada (`backend/src/modulos/vacaciones/motor.js`). Encontró una discrepancia: el Excel
> cuenta 13–31 oct 2025 (termina en viernes) como 19 días, y la lectura literal del criterio SERVIR
> daría 21. Ver el ADR-009.

Base normativa del sector público: D. L. 1405 y su reglamento, D. S. 013-2019-PCM. Criterio SERVIR:
Informe 000682-2022-SERVIR-GPGSC.

| Regla | Valor por defecto | Fuente / estado |
|---|---|---|
| Derecho por periodo | 30 días calendario por cada año de servicio | Norma; confirmar desde qué fecha se cuenta el periodo (fecha de ingreso o año calendario) |
| Se cuentan sábados, domingos y feriados dentro del goce | Sí (días calendario) | Norma; el ejemplo de 13–31 oct da 19 días |
| Goce que termina en viernes o empieza en lunes | Se suman el sábado y el domingo contiguos | Criterio SERVIR; el ejemplo de jue 14 a dom 17 da 4 días |
| Fraccionamiento | Hasta 7 días hábiles en fracciones de hasta medio día; el resto en bloques de al menos 7 días calendario | Norma; confirmar si el área lo controla |
| Tope | Nunca más de 30 días por periodo | Norma |
| "Permiso a cuenta de vacaciones" | Descuenta igual que las vacaciones | Ejemplo del SISGEDO; confirmar |
| Etiqueta del periodo | Unificar ("2024-2025" o "2025") | Confirmar |
| Regímenes (276, CAS, otros) | Mismas reglas | Confirmar |

El motor de vacaciones debe ser **puro y probado**, igual que `motor.js`: entrada (goces, fecha de
ingreso, feriados, parámetros) → salida (días computados por goce, saldo por periodo, alertas).

## 4. Conciliación (lo que no hace el Excel)

Para cada trabajador y periodo:

- **A. Vacaciones en el SIGA sin expediente asociado.** Falta el sustento.
- **B. Expediente registrado, pero el trabajador marcó asistencia esos días.** Puede que no las haya
  tomado o que haya un error de fechas.
- **C. Días computados distintos de los "días total" registrados.** Por ejemplo, olvidaron sumar el fin
  de semana.
- **D. Saldo negativo** (más de 30) o **fraccionamiento que viola la regla**.
- **E. Cierre de año:** trabajadores con saldo pendiente o periodo por vencer.

Cada alerta enlaza a los días y documentos que la causan, y no es una acusación: es para revisar.

## 5. Pantallas y salidas

- **Cuenta de vacaciones de un trabajador:** reemplaza el Excel. Muestra los periodos, los goces con su
  expediente, los días computados, el saldo y las alertas.
- **Bandeja de bloques detectados por confirmar.**
- **Reporte de cierre de año:** todos los trabajadores con días tomados, saldo y alertas.
- **Exportación a Excel** con el mismo formato del consolidado actual, para que la responsable lo
  reconozca. CSV como mínimo.

## 6. Modelo de datos (propuesta)

- `periodo_vacacional` (trabajador, inicio, fin, etiqueta, derecho_dias).
- `goce_vacacional` (trabajador, periodo, fecha_inicio, fecha_fin o lista de días, dias_computados,
  expediente_sisgedo, fecha_registro, origen = SIGA_DETECTADO | MANUAL, estado = PROPUESTO | CONFIRMADO,
  observación).
- Se necesita la **fecha de ingreso** del trabajador en `personal`. Si no viene en el SIGA, se registra a
  mano.
- Todo cambio va a `auditoria`.

## 7. Criterios de aceptación

- Con los dos casos de ejemplo (en versión ficticia), el sistema reproduce los totales del Excel:
  - periodo A: 19 + 11 = 30, saldo 0;
  - periodo B: 1 + 4 + 1 = 6, saldo 24.
- Pruebas del motor: fines de semana contiguos, feriados dentro del goce, tope de 30, fraccionamiento y
  goce que cruza dos periodos.
- Pruebas de cada alerta (A–E) con datos de demo.
- Hay un ADR del módulo y se actualizan `docs/reglas-de-negocio.md` (nuevas RN de vacaciones) y
  `docs/casos-de-uso.md`.
- Evidencias en `docs/evidencias/<fecha>-vacaciones/`.
