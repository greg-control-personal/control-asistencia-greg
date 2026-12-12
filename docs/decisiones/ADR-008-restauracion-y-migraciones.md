# ADR-008: Restauración verificada y esquema congelado

**Estado:** Aceptada · **Fecha:** 12/12/2026

## Contexto
La auditoría encontró dos riesgos en la base de datos:
- Restaurar copiando el archivo a mano dejaba el `-wal` anterior. En la prueba, un respaldo con 0 marcas volvió a tener 388.
- La migración 1 creaba las tablas con el esquema vigente. Si se agregaba una columna ahí y también en una migración, las
  instalaciones nuevas fallaban.

## Decisión
1. La restauración se hace solo con `cli.js restaurar` (o `restaurar.bat`). Exige que el sistema esté cerrado, revisa la copia, guarda la
   base actual, borra `-wal` y `-shm`, y comprueba el resultado. Si algo falla, deja la base como estaba.
2. `esquema.js` queda congelado como versión 1. Todo cambio va en `migraciones.js`, y una prueba falla si se edita.
3. Al iniciar, si hay migraciones pendientes, primero se respalda la base. Cada migración es una transacción en SQLite.
4. Un programa antiguo no abre una base más nueva que él.

## Consecuencias
- (+) Se puede volver atrás después de una actualización o un error, y deshacer la propia restauración.
- (−) Los usuarios y contraseñas también vuelven a los que tenía el respaldo.
- (−) Los respaldos que no son diarios no se borran solos; hay que revisarlos de vez en cuando.
