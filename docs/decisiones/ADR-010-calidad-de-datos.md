# ADR-010: Panel de calidad de datos y conciliación por causa

**Estado:** Aceptada · **Fecha:** 12/12/2026

## Contexto
La pantalla de comparación decía cuántas horas difieren del SIGA, pero no por qué. Además, los días "A REVISAR" no se calculan, así que
su deuda aparecía como si se hubiera corregido. En la demo son 280 de las 1171 horas de diferencia.

## Decisión
1. **Cada día se reparte entre sus causas y la suma cuadra exacta.** En un día calculado se aplica una corrección a la vez, siempre en el
   mismo orden: horario o marcas, salidas intermedias y refrigerio. Se anota cuánto cambia la deuda en cada paso. Se trabaja con centésimas
   de minuto enteras para no arrastrar decimales.
2. **Los días por revisar son una causa aparte, "sin resolver".** El panel separa la diferencia explicada de la pendiente.
3. **Los casos poco comunes se detectan con reglas simples y visibles**, no con un modelo que no se pueda explicar:

| Caso | Regla |
|---|---|
| Casi nadie marcó | 3 trabajadores o más y al menos la mitad sin marcas el mismo día |
| Posible falla del biométrico | 3 o más, al menos el 25 % de los evaluados, y más que en un día común (límite de Tukey) |
| La misma hora, al segundo | 3 o más días dentro de 30 |
| Muchas marcas manuales | Más que el tercer cuartil más 1.5 veces el rango entre cuartiles de los compañeros |
| Pico mensual | Más que el promedio del propio trabajador más 2 desviaciones estándar |

4. **No se guarda nada.** Todo se calcula al consultar a partir del módulo de asistencia.
5. **Los textos no acusan.** Cada caso dice dónde mirar y muestra la regla usada.

## Consecuencias
- (+) Se puede sustentar cada hora de diferencia y abrir los días que la forman.
- (+) La cifra de horas corregidas ya no incluye días sin resolver.
- (−) El orden de las correcciones influye en cuánto se asigna a salidas y cuánto a refrigerio cuando ocurren el mismo día. El total no cambia.
- (−) Con menos de 5 trabajadores no se comparan las marcas manuales entre compañeros.
- (−) Los umbrales son una propuesta inicial; conviene ajustarlos con los datos de la oficina.
