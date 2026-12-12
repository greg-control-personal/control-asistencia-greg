# Evidencia: historial protegido (v0.6.0, 12/12/2026)

Demuestra que el sistema nota si alguien altera el historial por fuera. Todo usa `datos-demo`.

- `01-integro.png`: historial verificado, con su código.
- `02-alterado.png`: después de cambiar el registro 5 y borrar el 12 con otro programa, el sistema señala los dos.
- `03-aviso-en-inicio.png`: la pantalla de inicio lo avisa sin que nadie lo busque.
- `pruebas-y-cobertura.txt`: 103 pruebas pasan. Incluyen nueve formas de alterar el historial, una cadena rehecha por completo (la
  delata el respaldo) y la restauración de un respaldo, que no se confunde con una alteración.
- Una instalación v0.2.0 se actualizó a la v0.6.0, se restauró un respaldo y el historial siguió íntegro.
