# Guion para la exposición (unos 8 minutos)

## Antes de empezar

1. Doble clic en `iniciar-expo.bat`, en la carpeta del proyecto. También se puede abrir con `cd backend && npm run demo:expo`.
   - Si es la primera vez en esa PC, compila la interfaz solo (necesita internet una vez para `npm install`).
   - Cada vez que se abre, la demo vuelve a empezar desde cero: se puede ensayar sin miedo a romper nada.
2. Se abre el navegador en `http://127.0.0.1:3000`. Usuario `demo`, contraseña `demo1234`.
3. Todos los datos son **ficticios** (DNI 70000101 a 70000108). La franja amarilla de arriba lo recuerda.
4. La demo abre en **octubre de 2026**, el último mes con datos. Septiembre también tiene ejemplos.

Para tener las figuras a mano: `docs/arquitectura/diagramas/*.png` (o el Word `docs/Estado-del-sistema-y-mejoras.docx`).

## Recorrido

| Min. | Pantalla | Qué mostrar | Qué decir |
|---|---|---|---|
| 0:00 | Figura 1 (diagrama) | La tabla del SIGA frente al sistema | El SIGA no se puede modificar y calcula mal: cobra feriados, vacaciones y refrigerio. El sistema lee sus reportes y vuelve a calcular. |
| 1:00 | **Inicio** | "Horas por recuperar": SIGA 88,2 h frente a 12,5 h | En octubre, el SIGA cobra siete veces más. Los pendientes avisan qué revisar. |
| 1:45 | **Comparación con el SIGA** | Las dos barras por trabajador | Cada trabajador, lado a lado. |
| 2:15 | **Calidad de datos** | La tabla de causas | La diferencia no es magia: cada hora tiene una causa y la suma cuadra al minuto. |
| 3:00 | **Asistencia** → Salazar Vega | La línea de tiempo y el saldo del mes; abrir el 1 de octubre | La tardanza ya no se tapa quedándose más tarde. Ese día tiene una papeleta de cita médica: no cuenta como tardanza. |
| 4:00 | **Papeletas** | Las tres de octubre | Las firma el jefe: con goce, a recuperar o a descontar. No se borran, se anulan con motivo. |
| 4:45 | **Llamados de atención** | Octubre: clic en "Generar memorando" | Con 3 tardanzas en el mes se propone el llamado. Se imprime; el sistema trabaja sin internet. Cambiar a septiembre: ahí hay llamados generados y uno entregado. |
| 5:45 | **Panel de puntualidad** | Diario, semanal, mensual; "Descargar Excel" | Cuántos llegan tarde y si va bajando. Solo hasta mensual, porque el corte de pago es mensual. |
| 6:30 | **Descuentos** | El total del mes | Monto **referencial**: se aplica solo si una resolución lo dispone. Por eso viene apagado de fábrica. |
| 7:00 | **Reglas y configuración → Módulos** | Apagar *Descuentos*: desaparece del menú | Todo se puede ocultar hasta que la oficina lo decida, sin perder datos. |
| 7:30 | **Historial y cambios → Registro de acciones** | "Historial íntegro" y su código | Cada acción queda registrada y sellada; si alguien la altera, se nota. |

## Si preguntan

- **¿Dónde están los datos?** En la misma PC, en un archivo SQLite. No hay nube; el servidor solo escucha en 127.0.0.1 (Ley N.° 29733).
- **¿Se conecta con el SIGA?** No: se leen sus reportes exportados, en una sola dirección.
- **¿Cómo se sabe que calcula bien?** 146 pruebas automáticas, una prueba del sistema completo (71 de 71 funciones) y la de instalación
  y actualización desde la versión que corre en la oficina (`docs/pruebas.md`).
- **¿Qué falta?** Confirmar con la responsable las reglas provisionales (margen de permanencia, límite de tardanzas, base del descuento)
  e instalar la versión 0.7.0 en la oficina.
