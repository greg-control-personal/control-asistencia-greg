# Secuencias

## Importación de reportes del SIGA

```mermaid
sequenceDiagram
  actor R as Responsable
  participant UI as Interfaz
  participant IMP as importacion
  participant L as lectorSiga
  participant BD as SQLite
  participant AUD as auditoria

  R->>UI: arrastra los .xls e indica desde / hasta
  UI->>IMP: POST /api/importaciones/analizar
  IMP->>L: leer cada archivo
  L-->>IMP: tipo (MARCACIONES, HORAS o DETALLE), marcas y días SIGA
  IMP->>BD: marcas ya guardadas en ese rango
  IMP-->>UI: diferencias por trabajador (no escribe nada)
  R->>UI: confirma
  UI->>IMP: POST /api/importaciones/aplicar
  Note over IMP,BD: una sola transacción para todo el lote
  loop por archivo (MARCACIONES y DETALLE antes que HORAS) y trabajador
    IMP->>BD: si el DNI es nuevo, lo crea como PENDIENTE
    IMP->>BD: INSERT importacion
    IMP->>BD: INSERT cambio_importacion (agregadas y eliminadas)
    opt HORAS solo aporta marcas si no hay otro reporte
      IMP->>BD: DELETE e INSERT de marcas del rango
    end
    IMP->>BD: reemplaza dia_siga
  end
  IMP->>AUD: IMPORTACION_SIGA (misma transacción)
  IMP-->>UI: resumen por trabajador
```

## Cálculo de la asistencia

```mermaid
sequenceDiagram
  actor R as Responsable
  participant UI as Interfaz
  participant ASI as asistencia/servicio
  participant REG as reglas
  participant BD as SQLite
  participant M as motor.js (puro)

  R->>UI: abre el mes de un trabajador
  UI->>ASI: GET /api/asistencia/:dni?desde&hasta
  ASI->>REG: contexto (grupos, feriados, motivos, parámetros)
  ASI->>BD: cobertura = tramos importados, sin los huecos intermedios
  alt sin importaciones en el rango
    ASI-->>UI: sin días
  else con cobertura
    ASI->>BD: marcas, dia_siga, ajuste_dia y goces con expediente
    alt el grupo calcula
      ASI->>M: calcularRango desde el 1 de enero (créditos de fin de semana)
      M->>M: por día: depurar, justificar, feriado, pares, refrigerio, deuda
      M-->>ASI: días con estado, deuda y observaciones
    else sin grupo o SEGURIDAD
      ASI->>ASI: solo muestra las marcas (SIN CÁLCULO)
    end
    loop cada día con ajuste
      alt la firma de las marcas coincide
        ASI->>ASI: aplica el ajuste
      else cambiaron las marcas
        ASI->>ASI: ajuste desactualizado, vuelve a revisión
      end
    end
    ASI-->>UI: días, totales y comparación con el SIGA
  end
```

### Orden de decisión para un día (`calcularDia`)

```mermaid
flowchart TD
  A["Marcas del día"] --> B["Depurar rebotes de 60 s o menos"]
  B --> C{"¿Motivo que justifica<br/>el día?"}
  C -- sí --> C1["VACACIONES, DESCANSO MÉDICO,<br/>PERMISO o LICENCIA: deuda 0"]
  C -- no --> D{"¿Feriado?"}
  D -- sí --> D1["FERIADO: deuda 0"]
  D -- no --> E{"¿Hay marcas?"}
  E -- "no, laborable" --> E3{"¿Vacaciones con<br/>expediente?"}
  E3 -- sí --> C1
  E3 -- no --> E1["SIN MARCAS: debe la jornada<br/>o COMPENSADO (SUGERIDO)"]
  E -- "no, no laborable" --> E2["DESCANSO"]
  E -- sí --> F{"¿Impares o más de 6?"}
  F -- sí --> F1["A REVISAR: no se calcula"]
  F -- no --> G["Sumar pares entrada-salida<br/>y restar el refrigerio no marcado"]
  G --> H{"¿Laborable?"}
  H -- sí --> R["Recortar al horario del grupo<br/>(tolerancia perdonada)"]
  R --> S["Repartir la deuda: tardanza (se descuenta)<br/>y por regularizar; permanencia > 60 min: aviso"]
  S --> H1["NORMAL o CON OBSERVACIÓN"]
  H1 --> P["Papeletas del jefe (si el módulo está activo)"]
  P --> J["Ajustes de la responsable"]
  H -- no --> H2["DÍA A COMPENSAR o<br/>TRABAJO EN DÍA NO LABORABLE"]
```

Desde la v0.7.0 (ADR-013), solo cuenta el tiempo dentro del horario: llegar antes o quedarse después no completa la jornada.
Versión formal para presentar: [diagramas/06-flujo-del-calculo.svg](diagramas/06-flujo-del-calculo.svg).

## Papeletas y saldo del mes (v0.7.0)

```mermaid
sequenceDiagram
  actor R as Responsable
  participant UI as Interfaz
  participant PAP as papeletas
  participant ASI as asistencia
  participant AUD as auditoria
  R->>UI: Registra la papeleta firmada por el jefe
  UI->>PAP: POST /api/papeletas
  PAP->>AUD: PAPELETA_REGISTRADA (misma transacción)
  R->>UI: Abre la asistencia del mes
  UI->>ASI: GET /api/asistencia/:dni
  ASI->>ASI: calcularRango() con el motor
  ASI->>PAP: papeletas por fecha
  ASI->>ASI: aplicarPapeletas() y ajustes
  ASI-->>UI: días + saldo del mes (a descontar, por recuperar, sin decidir)
  R->>UI: Decide: las horas sin papeleta se recuperan o se descuentan
  UI->>PAP: PUT /api/regularizacion/:dni/:mes
  PAP->>AUD: REGULARIZACION
```

## Confirmación de vacaciones

```mermaid
sequenceDiagram
  actor R as Responsable
  participant UI as Interfaz
  participant VAC as vacaciones/servicio
  participant M as motor.js (puro)
  participant BD as SQLite
  participant AUD as auditoria

  R->>UI: abre Vacaciones
  UI->>VAC: GET /api/vacaciones
  VAC->>BD: marcas manuales de vacaciones, importaciones y goces
  VAC->>M: periodos, saldos, bloques del SIGA y avisos
  VAC-->>UI: bloques por confirmar y saldos
  R->>UI: Confirmar un bloque y escribir el expediente
  UI->>VAC: POST /api/vacaciones/:dni/calcular
  VAC-->>UI: días que cuentan, periodo sugerido y saldo resultante
  UI->>VAC: POST /api/vacaciones/:dni/goces
  alt choca con otro goce o no hay saldo
    VAC-->>UI: explica el problema, no guarda
  else correcto
    VAC->>BD: INSERT goce_vacacional
    VAC->>AUD: VACACIONES_REGISTRADAS
    VAC-->>UI: guardado
  end
  Note over VAC: desde ahora esos días quedan justificados en la asistencia
```
