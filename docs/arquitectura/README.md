# Diagramas de la arquitectura actual (v0.7.0)

Sacados del código (12/12/2026, actualizados el 18/12/2026 para la v0.7.0). Describen lo que **existe hoy**.

| Diagrama | Archivo |
|---|---|
| Contexto (C4 nivel 1) | [01-contexto.md](01-contexto.md) |
| Contenedores y módulos (C4 nivel 2) | [02-contenedores-y-modulos.md](02-contenedores-y-modulos.md) |
| Entidad-relación | [03-entidad-relacion.md](03-entidad-relacion.md) |
| Secuencias: importación, cálculo y vacaciones | [04-secuencias.md](04-secuencias.md) |

## Versión formal para presentar (SVG y PNG)

En [diagramas/](diagramas/), con el mismo estilo y numeradas como figuras. Se regeneran con
`node docs/arquitectura/diagramas/generar.mjs --png` (los PNG necesitan Chrome o Edge).

| Figura | Qué muestra | Archivo |
|---|---|---|
| 1 | Por qué el sistema: el SIGA frente al sistema, con cifras | [01-problema-y-solucion](diagramas/01-problema-y-solucion.svg) |
| 2 | Contexto (C4 nivel 1): usuarios y sistemas externos | [02-contexto](diagramas/02-contexto.svg) |
| 3 | Contenedores y despliegue (C4 nivel 2): todo en una PC | [03-contenedores-y-despliegue](diagramas/03-contenedores-y-despliegue.svg) |
| 4 | Módulos del servidor (C4 nivel 3) | [04-modulos](diagramas/04-modulos.svg) |
| 5 | Modelo de datos (18 tablas) | [05-modelo-de-datos](diagramas/05-modelo-de-datos.svg) |
| 6 | Cómo se calcula un día y el saldo del mes | [06-flujo-del-calculo](diagramas/06-flujo-del-calculo.svg) |
| 7 | Protección de los datos e integridad | [07-integridad-y-seguridad](diagramas/07-integridad-y-seguridad.svg) |

La descripción en texto está en [../arquitectura.md](../arquitectura.md) y las decisiones en [../decisiones/](../decisiones/).
