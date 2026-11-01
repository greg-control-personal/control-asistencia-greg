# Prototipo: importador del SIGA y comparación de cálculo (spike)

Prueba de concepto para validar con el área las reglas de cálculo y la política de importación **antes** de
programarlas en el sistema. No es código de producción.

## Qué hace
1. Lee los reportes exportados por el SIGA (`.xls` que en realidad son tablas HTML): *Reporte de marcaciones*,
   *Horas laboradas vs horas por recuperar* y *Detalle de marcaciones*.
2. Los guarda en una base SQLite aplicando la regla del ADR-002 (reemplazar por rango y registrar los cambios).
3. Calcula cada día con las reglas de `reglas.py` y genera un Excel que compara el cálculo del SIGA con el propuesto.

## Uso (Python 3.10+, `pip install pandas openpyxl lxml`)
```bash
python importar.py importar --db datos/asistencia.db --desde 2026-01-01 --hasta 2026-10-23 datos/reporte-marc-XX.xls datos/reporte-HL-vs-HR-XX.xls
python importar.py reporte  --db datos/asistencia.db --padron datos/padron.csv --desde 2026-01-01 --hasta 2026-10-23 --salida datos/comparacion.xlsx
# versión sin DNI ni nombres, para informes:
python importar.py reporte ... --salida datos/comparacion_anonimizada.xlsx --anonimizar
```
`padron.csv` (ver `padron_ejemplo.csv`): `dni,nombre,grupo,situacion_laboral`, con grupo `OFICINA` o `LIMPIEZA`.

## Archivos
| Archivo | Contenido |
|---|---|
| `siga_lector.py` | Reconoce y lee los tres tipos de reporte del SIGA; corrige textos con tildes dañadas |
| `almacen.py` | SQLite: importaciones, marcaciones, cambios entre importaciones |
| `reglas.py` | Parámetros por grupo, feriados 2026 y catálogo de motivos (valores provisionales marcados) |
| `calculo.py` | Depura rebotes, empareja marcas, clasifica el día y calcula tardanza y horas por recuperar |
| `excel.py` | Genera el libro de comparación |

Los datos van en `datos/`, que está excluida del repositorio.
