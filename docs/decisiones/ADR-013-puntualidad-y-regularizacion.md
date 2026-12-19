# ADR-013: Puntualidad, papeletas y regularización de horas

**Estado:** Aceptada (reglas provisionales hasta validarlas con la responsable) · **Fecha:** 18/12/2026

## Contexto
Hasta la v0.6.0 la deuda del día era `jornada − tiempo efectivo`. Quien entraba 20 min tarde y se quedaba 40 min más completaba sus
8 horas: la tardanza se anotaba, pero no costaba nada. El docente supervisor pidió que **la tardanza no se compense** con tiempo
extra, que no haya horas extra pagadas y que quedarse después de hora requiera una **papeleta del jefe inmediato**. También pidió
llamados de atención por tardanzas acumuladas, un descuento proporcional al sueldo y un panel con indicadores.

## Decisión
1. **Solo cuenta el tiempo dentro del horario.** Lo trabajado antes de la entrada o después de la salida no completa la jornada.
   Los minutos dentro de la tolerancia se perdonan (llegar 07:34 no genera deuda).
2. **La deuda del día se reparte en dos:**
   - **tardanza**, que se descuenta siempre;
   - **por regularizar**: salida antes de hora o salidas en medio de la jornada.
3. **Permanencia no autorizada.** Quedarse más del margen (60 min, parámetro) sin papeleta se señala. No se paga ni compensa nada.
4. **Papeletas** (las firma el jefe inmediato; no se borran, se anulan con motivo):
   - *Permiso*: cubre una salida, una salida en la jornada o un ingreso tarde, y va **con goce**, **a recuperar** o **a descontar**.
     Una tardanza cubierta por permiso no cuenta como tardanza.
   - *Permanencia*: solo deja constancia de que se quedó; quita el aviso, pero no se paga.
   - *Recuperación*: el tiempo después de la salida devuelve horas que se deben a cuenta de recuperación.
5. **Saldo del mes** (corte mensual). Para las horas sin papeleta la responsable decide si se recuperan o se descuentan. **Al cierre del
   mes**, lo que nadie decidió y lo que no se recuperó a tiempo se descuenta. La falta confirmada se descuenta por día.
6. **Llamado de atención** a quien llega a 3 tardanzas en el mes (parámetro). Se genera un memorando numerado para imprimir; no se
   envían correos porque el sistema trabaja sin internet.
7. **Descuento referencial** (módulo apagado, [ADR-012](ADR-012-modulos-opcionales.md)): valor del minuto = sueldo ÷ 30 días (o días
   laborables del mes) ÷ minutos de la jornada. El sueldo tiene fecha de vigencia, no sale en la copia anonimizada y el historial no
   guarda el monto.
8. **Panel de puntualidad** diario, semanal y mensual (sin vista anual: el corte es mensual), con descarga en Excel.
9. **Calidad de datos** agrega la causa *Tiempo fuera del horario* y cuenta como *Permisos* lo que cubre una papeleta con goce, para que
   la diferencia con el SIGA siga cuadrando al minuto.

## Consecuencias
- (+) Con la demo, la tardanza a descontar pasa de 0 h a 61,6 h y aparecen 22,9 h por regularizar que antes se tapaban.
- (+) Se mantienen el cálculo al consultar (cambiar una regla actualiza todo) y la compensación de fin de semana de limpieza.
- (−) Las horas por recuperar del sistema suben (de 270,6 h a 332,5 h en la demo). La comparación con el SIGA lo explica por causa.
- (−) Las reglas son **provisionales**: margen de permanencia, base de 30 días, descuento al cierre y límite de 3 tardanzas deben
  confirmarse con la responsable o con la norma interna. Todas son parámetros.
- (−) Salir unos segundos antes de las 16:30 deja minutos por regularizar. Si resulta molesto, se puede agregar una tolerancia de salida.
