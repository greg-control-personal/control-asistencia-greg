# ADR-012: Módulos opcionales que se pueden ocultar o activar

**Estado:** Aceptada · **Fecha:** 18/12/2026

## Contexto
En la asesoría de diciembre, el docente supervisor pidió completar el sistema con herramientas de control de puntualidad
(papeletas, llamados de atención, descuentos por sueldo y un panel de indicadores), aunque la oficina todavía no decida usarlas.
El área de asistencia está separada de la de planillas, y un descuento por tardanza necesita una resolución que lo respalde.
La recomendación fue: hacerlo todo y dejar la opción de **ocultarlo**, para que la responsable sepa que existe y lo active cuando quiera.

## Decisión
1. Cuatro módulos son **opcionales**: Papeletas, Llamados de atención, Descuentos y Panel de puntualidad.
2. Se activan o se ocultan en *Reglas y configuración → Módulos*. El estado se guarda en la tabla `parametro` (`modulo_<clave>`).
3. Un módulo apagado **desaparece del menú** y **su API responde 403**: el enrutador revisa el módulo antes de atender la ruta.
4. Apagar un módulo **no borra sus datos**: al activarlo, todo sigue ahí.
5. **Descuentos viene apagado de fábrica.** Los otros tres vienen activos.
6. Cada cambio queda en el historial encadenado (`MODULOS`).

## Consecuencias
- (+) La oficina conoce la herramienta y la activa cuando lo disponga una norma, sin instalar nada.
- (+) Un solo lugar decide qué se ve: el menú y la API no pueden quedar desalineados.
- (−) Apagar *Papeletas* cambia el cálculo: las papeletas registradas dejan de aplicarse mientras esté apagado. Es lo esperado
  (el módulo no se usa), pero conviene saberlo antes de apagarlo con papeletas cargadas.
