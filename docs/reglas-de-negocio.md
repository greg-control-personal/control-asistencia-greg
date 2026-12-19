# Reglas de negocio

Estado: **Confirmada** (dicha por la responsable) · **Provisional** (supuesto del equipo, por validar) · **Pendiente** (falta información).

| N° | Regla | Estado |
|---|---|---|
| RN01 | El SIGA es la fuente de verdad de las marcaciones; el sistema no escribe en el SIGA. | Confirmada |
| RN02 | Cada trabajador pertenece a un grupo de control; las reglas de cálculo dependen del grupo, no del tipo de contrato. | Propuesta |
| RN03 | Oficina: 07:30–16:30, lunes a viernes, jornada de 8 h. | Confirmada |
| RN04 | Tolerancia de ingreso de 5 min (07:30 a 07:35). Pasada la tolerancia, la tardanza se cuenta desde la hora de entrada. | Confirmada (desde cuándo se cuenta: provisional) |
| RN05 | Limpieza: 05:30–13:30, jornada de 8 h; el sábado o domingo trabajado se compensa con un día libre entre semana. | Confirmada (cómo se registra: pendiente) |
| RN06 | Seguridad: turnos de 12 h rotativos, incluso nocturnos. | Fuera de alcance (requiere programación de turnos) |
| RN07 | Funcionarios: control en cuaderno, sin SIGA. | Fuera de alcance |
| RN08 | Marcas a 60 s o menos de la anterior son un rebote del biométrico y cuentan como una. | Provisional |
| RN09 | Las marcas se emparejan entrada-salida; las salidas intermedias se descuentan. Desde la v0.7.0, lo que pasa del refrigerio queda por regularizar (RN28). | Provisional |
| RN10 | Un día con número impar de marcas o con más de 6 queda "A REVISAR" y no se calcula. | Confirmada |
| RN11 | Refrigerio de 1 h (normalmente 13:00–14:00); unos lo marcan y otros no. Cómo descontarlo y con qué margen. | Pendiente |
| RN12 | Trabajadores que almuerzan dentro de la jornada y salen una hora antes: horario especial por trabajador. | Pendiente |
| RN13 | Vacaciones, descanso médico y permisos registrados en el SIGA como marca manual no generan horas por recuperar. | Provisional |
| RN14 | Los feriados y días no laborables del sector público no generan horas por recuperar. Se cargan los feriados nacionales de 2025 a 2027 según la ley vigente; los días no laborables que decreta el Gobierno se agregan a mano. | Provisional |
| RN15 | Los motivos de marcas manuales se clasifican en un catálogo (VACACIONES, FALLA DEL BIOMÉTRICO, DESCANSO MÉDICO…). | Propuesta |
| RN16 | Solo la responsable del área accede al sistema. | Confirmada |
| RN17 | Un día que ninguna importación cubre no se calcula: no es falta ni genera horas por recuperar. Incluye los periodos sin importar entre dos reportes. | Propuesta |
| RN18 | Vacaciones: 30 días calendario por año de servicio. Se cuentan los sábados, domingos y feriados que caen dentro. | Provisional |
| RN19 | Si un pedido de menos de 7 días termina en viernes, se suman el sábado y el domingo. En los pedidos largos no, para coincidir con el Excel de la oficina. El criterio de SERVIR podría exigirlo siempre. | Por confirmar con la resolución |
| RN20 | Como máximo 7 días hábiles por periodo en pedidos cortos. Se admite medio día. | Provisional |
| RN21 | El periodo se cuenta desde la fecha de ingreso y se goza al cumplir el año. Puede cambiarse a año calendario. | Por confirmar |
| RN22 | Las vacaciones con expediente justifican el día aunque el SIGA no las tenga. Sin expediente, no. | Propuesta |
| RN23 | Se avisa, sin bloquear, cuando: falta el expediente; marcó asistencia en vacaciones; al SIGA le faltan días; los días del documento no coinciden; se excede el saldo o el máximo en pedidos cortos; o se goza antes de generar el derecho. | Propuesta |
| RN24 | Las horas de los días por revisar no cuentan como corregidas: se informan aparte, como diferencia sin resolver. | Propuesta |
| RN25 | El historial de acciones no se puede modificar ni borrar. El sistema verifica que esté completo y avisa si fue alterado. | Propuesta |
| RN26 | Solo cuenta el tiempo trabajado dentro del horario del grupo. Llegar antes o quedarse después no completa la jornada: la tardanza no se compensa ([ADR-013](decisiones/ADR-013-puntualidad-y-regularizacion.md)). Los minutos dentro de la tolerancia se perdonan. | Pedido del docente (provisional para la oficina) |
| RN27 | La parte de la deuda que causa la tardanza se descuenta siempre, salvo que un permiso del jefe inmediato la cubra. | Pedido del docente |
| RN28 | La salida antes de hora y las salidas en medio de la jornada quedan "por regularizar": con papeleta van con goce, a recuperar o a descontar; sin papeleta, la responsable decide en el mes si se recuperan o se descuentan. | Propuesta |
| RN29 | Al cierre del mes, las horas por regularizar sin decisión y las que no se recuperaron se descuentan. | Provisional |
| RN30 | Quedarse más de 60 min (parámetro) después de la salida sin papeleta se señala como permanencia no autorizada. No se paga ni compensa. La papeleta de permanencia solo deja constancia; la de recuperación devuelve horas a cuenta de recuperación. | Pedido del docente (margen provisional) |
| RN31 | Una papeleta la autoriza el jefe inmediato. No se borra: se anula con motivo. | Propuesta |
| RN32 | Se propone un llamado de atención a quien llega a 3 tardanzas en el mes (parámetro). Se genera un memorando numerado; el sistema no envía correos. | Pedido del docente (límite provisional) |
| RN33 | Descuento referencial: valor del minuto = sueldo ÷ 30 días (o días laborables del mes) ÷ minutos de la jornada; la falta confirmada se descuenta por día. Solo se aplica si una resolución lo dispone; el módulo viene apagado. | Por confirmar con la norma |
| RN34 | Los módulos Papeletas, Llamados, Descuentos y Panel se pueden ocultar o activar; ocultarlos no borra sus datos ([ADR-012](decisiones/ADR-012-modulos-opcionales.md)). | Propuesta |
