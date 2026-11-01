# ADR-005: Sin Docker en la PC de la oficina

**Estado:** Aceptada · **Fecha:** 30/10/2026

## Contexto
Los términos de Docker Desktop exigen una suscripción de pago a las "Government Entities"; sin ella, su uso en la
GRED sería una observación en una auditoría de software. Docker Engine es libre, pero en Windows requiere WSL2 y añade
complejidad que la usuaria no necesita.

## Decisión
En la oficina el sistema se instala directamente con Node.js y MySQL Community (licencias libres). Docker no es
necesario para desarrollar: el modo demo funciona solo con Node.

Fuente: Docker, "Docker Desktop license agreement" y "Pricing FAQ" (docs.docker.com, docker.com/pricing/faq).
