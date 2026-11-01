# ADR-006: SQLite como base de datos de producción (por ahora)

**Estado:** Aceptada · **Fecha:** 01/11/2026 · Ajusta [ADR-003](ADR-003-tecnologia.md)

## Contexto
Las PCs de la oficina tienen Windows bloqueado: instalar el servicio de MySQL requiere a TI. El sistema lo usa una sola
persona en una sola PC.

## Decisión
En producción se usa SQLite (`node:sqlite`): la base es un archivo en `C:\ControlAsistencia\datos`. MySQL queda como opción
soportada (`MOTOR_BD=mysql`) para cuando se necesite acceso desde varias PCs.

## Consecuencias
- (+) Se instala sin administrador. Respaldar es copiar un archivo; hay respaldo diario automático.
- (+) El mismo motor que en el modo demo, que es el más probado.
- (−) Node.js todavía marca `node:sqlite` como experimental; se fija la versión mínima de Node y se prueba cada actualización en la PC de pruebas.
- (−) No sirve para varios usuarios a la vez desde distintas PCs; en ese caso se migra a MySQL.
