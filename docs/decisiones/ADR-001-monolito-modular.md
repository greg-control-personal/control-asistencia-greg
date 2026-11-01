# ADR-001: Monolito modular en lugar de microservicios

**Estado:** Propuesta · **Fecha:** 28/10/2026

## Contexto
Un solo usuario principal, dos desarrolladores practicantes, un solo servidor y sin soporte del área de TI. El sistema
deberá poder crecer (SISGEDO, AIRHSP, nuevos grupos de trabajadores).

## Decisión
Un único backend dividido en módulos con fronteras claras (ver arquitectura.md), una base de datos y un despliegue.

## Consecuencias
- (+) Se instala y mantiene con poco esfuerzo; una sola base de datos facilita reportes y auditoría.
- (+) Cada practicante es dueño de módulos distintos, con menos conflictos en Git.
- (−) Si un módulo creciera mucho, separarlo exigirá trabajo; se mitiga prohibiendo que un módulo lea tablas de otro.
- Microservicios se descartan: multiplicarían servidores, despliegues y puntos de falla sin un equipo que los mantenga.
