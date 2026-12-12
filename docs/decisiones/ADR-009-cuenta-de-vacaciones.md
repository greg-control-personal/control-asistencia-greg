# ADR-009: Cuenta de vacaciones conciliada con el SIGA

**Estado:** Aceptada, con reglas provisionales · **Fecha:** 12/12/2026

## Contexto
La oficina lleva las vacaciones en un Excel por trabajador, con un expediente del SISGEDO por cada pedido. El SIGA ya tiene esas
vacaciones como marcas manuales, pero nadie compara las dos fuentes. Varias reglas dependen de una resolución interna que todavía no
se revisó.

## Decisión
1. **El sistema propone y la responsable confirma.** Detecta los bloques de vacaciones del SIGA y solo pide el número de expediente.
   No se integra con el SISGEDO ni se guardan sus PDF.
2. **Solo se guardan los goces** (`goce_vacacional`). Los periodos, saldos y avisos se calculan al consultar, igual que la
   asistencia. La propuesta inicial incluía una tabla de periodos; se descartó porque repetiría datos que se obtienen de la fecha de ingreso.
3. **Las reglas dudosas son parámetros** y se cambian en Configuración, sin tocar el código.
4. **El motor es puro** (`vacaciones/motor.js`) y se prueba sin base de datos.
5. **Un goce con expediente justifica el día** en la asistencia si el SIGA no lo registró. Sin expediente, o si es de medio día, no.
6. **Sin fecha de ingreso** se usan años calendario y el saldo se muestra como no definitivo.
7. **Un goce pertenece a un solo periodo.** Si no cabe completo en ninguno, el sistema pide elegir o registrarlo en dos partes.
8. **El Excel se genera sin dependencias** (`xlsx.js`), con fórmulas y el formato del consolidado de la oficina.

## Consecuencias
- (+) Al confirmar las reglas, los saldos se corrigen solos.
- (+) Las diferencias entre el SIGA y los expedientes quedan a la vista.
- (−) Un saldo solo es correcto si se registraron todas las vacaciones de ese periodo, incluidas las anteriores al sistema.
- (−) Cambiar una regla también cambia los saldos de años cerrados.
