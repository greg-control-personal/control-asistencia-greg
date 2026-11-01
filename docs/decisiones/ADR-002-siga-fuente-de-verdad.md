# ADR-002: El SIGA es la fuente de verdad de las marcaciones

**Estado:** Propuesta · **Fecha:** 28/10/2026

## Contexto
El SIGA solo exporta reportes por trabajador. Un mismo periodo puede importarse varias veces (exportaciones parciales,
meses a medias) y el área de TI puede borrar o corregir marcas antiguas sin avisar.

## Decisión
1. Cada importación indica trabajador y rango (desde/hasta, el mismo usado en el SIGA).
2. Dentro de ese rango, las marcas del sistema se **reemplazan** por las del archivo (no se suman).
3. Antes de reemplazar se comparan: las marcas que aparecen o desaparecen dentro de un rango ya importado se guardan en
   `cambio_importacion` y se muestran como alerta.
4. Las decisiones de la responsable (`ajuste_dia`) se guardan aparte; si cambian las marcas de un día ya revisado,
   ese día vuelve a "A REVISAR".
5. El reporte de base es el **Reporte de marcaciones** (una fila por marca, con tipo manual/biométrico y motivo).

## Consecuencias
- (+) Importar dos veces lo mismo no duplica nada; una importación más completa corrige a una parcial.
- (+) Los borrados hechos por TI se detectan y quedan registrados (auditoría).
- (−) Una importación con un rango mal escrito puede borrar marcas válidas: la pantalla debe pedir confirmación
  mostrando las diferencias antes de aplicar.
