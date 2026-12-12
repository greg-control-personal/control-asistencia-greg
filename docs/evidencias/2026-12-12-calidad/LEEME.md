# Evidencia: panel de calidad de datos (v0.5.0, 12/12/2026)

Demuestra que cada hora de diferencia con el SIGA tiene una causa y que la suma cuadra. Todo usa `datos-demo`.

- `01-causas.png`: 1441.6 h del SIGA frente a 270.6 h del sistema. 890.9 h están explicadas y 280 h son de días sin resolver.
- `02-dias-de-una-causa.png`: los días que forman una causa, con enlace a cada uno.
- `03-casos-e-indicadores.png`: casos poco comunes y estado de las marcas por mes.
- `pruebas-y-cobertura.txt`: 83 pruebas pasan y 6 reglas de vacaciones quedan por confirmar.
- La suma exacta se probó además con 5000 días generados al azar, y cada regla de detección tiene su prueba.
- En Microsoft Excel, la columna de comprobación del libro exportado da 0.00 en todos los trabajadores.

- `imagenes/`: diagramas de la arquitectura con los diez módulos, para el informe.

Falta: ajustar los umbrales con los datos de la oficina. La demo solo genera dos casos poco comunes; los demás se comprobaron con pruebas.
