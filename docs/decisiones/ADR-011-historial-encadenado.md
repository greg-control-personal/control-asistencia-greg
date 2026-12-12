# ADR-011: Historial de acciones encadenado

**Estado:** Aceptada · **Fecha:** 12/12/2026

## Contexto
El historial dice quién cambió qué, pero era una tabla común: quien abriera el archivo de la base podía borrar o cambiar un registro
sin dejar rastro. Además, el cambio y su registro se guardaban por separado.

## Decisión
1. **Cada registro lleva un sello** (SHA-256) calculado con su contenido y con el sello del anterior. Cambiar, borrar, insertar o
   reordenar uno rompe la cadena.
2. **Los respaldos sirven de testigo.** Quien altere un registro podría rehacer todos los sellos, pero entonces el historial deja de
   coincidir con los respaldos ya guardados. La verificación los compara todos.
3. **Se distingue una restauración de una alteración.** Al restaurar un respaldo la historia se separa de los más nuevos; eso es normal
   y queda anotado como `RESPALDO_RESTAURADO`.
4. **La base rechaza** modificar o borrar registros (*triggers* de SQLite). Evita descuidos; no detiene a quien los quite a propósito.
5. **El cambio y su registro van en la misma transacción**: se guardan los dos o ninguno.
6. **Se verifica** en *Historial y cambios → Registro de acciones*, con `cli.js verificar-auditoria`, y la pantalla de inicio avisa si la
   cadena está rota.

## Consecuencias
- (+) Una alteración se nota y se sabe desde qué registro.
- (−) **Detecta, no impide.** Quien controle la PC y además altere o borre todos los respaldos podría ocultarla. Por eso conviene la copia
  semanal fuera de la PC, o anotar de vez en cuando el código que muestra la pantalla.
- (−) Lo registrado antes de la versión 0.6.0 se sella tal como estaba ese día. No se puede asegurar que no se hubiera tocado antes.
- (−) Con MySQL no hay *triggers* ni comparación con respaldos; solo la cadena.
