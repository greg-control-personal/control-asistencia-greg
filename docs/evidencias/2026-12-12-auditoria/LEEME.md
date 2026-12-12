# Evidencia: auditoría del repositorio (12/12/2026)

Demuestra en qué estado estaba la v0.2.0 antes del cierre. Todo se ejecutó con `datos-demo` o datos inventados.

- `pruebas-y-cobertura.txt`: 17 de 17 pruebas pasan; cobertura de líneas 78,8 %.
- `pruebas-vacaciones-spec.txt`: 26 pruebas pasan y 6 reglas quedan pendientes (`todo`).
- `sondas-salida.txt`: siete comprobaciones de comportamiento que las pruebas no cubren (hueco entre importaciones,
  feriados, anonimización, auditoría, restauración, comparación con el SIGA y migraciones).
- `sondas.mjs`: el script. Se repite con `node docs/evidencias/2026-12-12-auditoria/sondas.mjs . <carpeta temporal>`.

Las conclusiones están en [`docs/auditoria-2026-12-12.md`](../../auditoria-2026-12-12.md).
