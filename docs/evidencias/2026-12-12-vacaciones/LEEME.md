# Evidencia: cuenta de vacaciones (v0.4.0, 12/12/2026)

Demuestra que el sistema reemplaza el Excel de vacaciones y lo concilia con el SIGA. Todo usa `datos-demo`.

- `01-por-confirmar.png`: el sistema encontró solo las vacaciones que ya estaban en el SIGA y muestra el saldo de cada trabajador.
- `02-confirmar.png`: al asociar el expediente se ve cuántos días cuentan y cómo queda el saldo antes de guardar.
- `03-cuenta-con-avisos.png`: tres avisos reales del motor: marcó asistencia, falta el expediente y días mal sumados (2 en vez de 4).
- `04-reglas.png`: las reglas por confirmar con la resolución son opciones, no código.
- `pruebas-y-cobertura.txt`: 69 pruebas pasan y 6 reglas quedan por confirmar; cobertura de líneas 87 %.
- Los casos de la oficina se reproducen en las pruebas: 19 + 11 = 30 (saldo 0) y 1 + 4 + 1 = 6 (saldo 24).
- El consolidado y el cierre de año se abrieron en Microsoft Excel y las fórmulas dieron los mismos saldos.

Falta: confirmar las reglas con la resolución interna y probarlo con la responsable.
