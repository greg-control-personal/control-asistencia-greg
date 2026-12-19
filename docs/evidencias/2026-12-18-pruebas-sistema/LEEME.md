# Evidencia: pruebas de sistema, instalación y recorrido (v0.7.0, 18/12/2026)

Demuestra que el sistema completo funciona, no solo sus partes. Todo usa `datos-demo` (ficticios). Detalle en `docs/pruebas.md`.

- `prueba-de-sistema-api.txt`: el servidor real recorrido por HTTP, con sesión: 13 escenarios y **71 de 71 endpoints** probados.
- `instalacion-y-actualizacion.txt`: el paquete ZIP en una carpeta limpia y en modo oficina (16 de 16), y la **actualización desde la v0.2.0**
  que corre hoy en la oficina, con respaldo previo y datos conservados (22 de 22).
- `01-ingreso.jpg` a `11-configuracion.jpg`: recorrido por las pantallas sin errores en la consola (las de los módulos nuevos están en
  `../2026-12-18-puntualidad/`).
- Suite completa: 150 pruebas, 144 pasan, 0 fallan, 6 pendientes de vacaciones; cobertura de líneas del backend 97,1 % (antes de esta prueba, 92,4 %); ver `pruebas-y-cobertura.txt`.
