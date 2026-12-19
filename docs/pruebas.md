# Plan y resultado de pruebas (v0.7.0)

> Actualizado: 18/12/2026. Todas las pruebas usan datos **ficticios** (`datos-demo/`, DNI 70000101–70000109). Ninguna necesita datos reales.

## 1. Resumen

| Nivel | Qué comprueba | Cómo se ejecuta | Resultado |
|---|---|---|---|
| Unitarias (motores) | Reglas de cálculo como funciones puras: asistencia, puntualidad, papeletas, vacaciones, calidad, descuentos, panel | `cd backend && npm test` | Pasan |
| Integración (servicios) | Cada módulo con su base SQLite real: guardar, anular, auditar, migrar, respaldar, restaurar | `cd backend && npm test` | Pasan |
| **Sistema (API por HTTP)** | El servidor completo, con sesión, recorriendo **los 71 endpoints** como lo hace el navegador | `node --test test/sistema-api.test.js` | 13 de 13; 71 de 71 endpoints |
| **Instalación y actualización** | El paquete ZIP en una carpeta limpia y en modo oficina; y la actualización desde la v0.2.0 que corre hoy en la oficina | `node backend/scripts/probar-instalacion.js <paquete> [--desde <paquete anterior>]` | 16 de 16 y 22 de 22 |
| Aceptación (recorrido) | Todas las pantallas en el navegador, sin errores en la consola | A mano, con la demo | Sin errores |

**Total de la suite automática:** 152 pruebas: 146 pasan, 0 fallan y 6 están pendientes (`todo`, reglas de vacaciones que confirma la
resolución interna). Cobertura de líneas del backend: 97,1 % (funciones 97,8 %) (`node --test --experimental-test-coverage test/*.test.js`).

## 2. Archivos de prueba

| Archivo | Pruebas | Qué cubre |
|---|---|---|
| `motor.test.js` | 15 | Cálculo diario: refrigerio, tolerancia, tardanza que no se compensa, salida anticipada, rebotes, feriados, compensación de limpieza |
| `papeletas.test.js` | 11 | Permiso con goce, a recuperar o a descontar; permanencia; recuperación; saldo del mes y cierre; servicio con auditoría |
| `llamados.test.js` | 2 | Solo cuentan las tardanzas que se descuentan; generar, entregar, anular; número sin reutilizar; límite como parámetro |
| `descuentos.test.js` | 4 | Valor del minuto con base 30 o días laborables; sueldo vigente; Excel con fórmulas; el sueldo no sale en la copia anonimizada |
| `panel.test.js` | 2 | Porcentaje sobre días trabajados; vistas diaria, semanal y mensual; monto solo con Descuentos activo |
| `modulos.test.js` | 3 | Estado de fábrica; activar u ocultar con auditoría; la API de un módulo apagado responde 403 |
| `calidad.test.js` | 15 | Causas de la diferencia con el SIGA, incluido el tiempo fuera del horario; cuadra al minuto con la demo completa |
| `vacaciones-motor.test.js` | 26 (+6 pendientes) | Reglas de vacaciones como especificación ejecutable |
| `vacaciones-servicio.test.js` | 14 | Cuenta de vacaciones de punta a punta y conciliación con el SIGA |
| `importacion.test.js` | 5 | Lectura de los tres formatos del SIGA, reemplazo por rango, detección de cambios |
| `correcciones.test.js` | 13 | Correcciones de la auditoría del 12/12: deuda inventada, feriados, restauración, migraciones |
| `auditoria.test.js` | 11 | Historial encadenado: nueve formas de alterarlo, cadena rehecha, restauración |
| `operacion.test.js` | 3 | Configuración de oficina, migraciones una sola vez, respaldo y copia anonimizada |
| `sistema-api.test.js` | 13 | **Prueba de sistema** por HTTP (sección 3) |
| `demo-expo.test.js` | 1 | La demo de expo deja ejemplos en todos los módulos y no los duplica |

## 3. Prueba de sistema por HTTP (`sistema-api.test.js`)

Levanta el servidor real con la demo y lo usa como el navegador, con la cookie de sesión. Al final verifica que se llamó a todos los
endpoints que declara `rutas.js`: si alguien agrega uno sin probarlo, la prueba falla.

| N.° | Escenario | Casos de uso |
|---|---|---|
| 1 | Sin sesión todo responde 401; clave equivocada rechazada; cookie `HttpOnly` y `SameSite=Strict` | CU01 |
| 2 | Padrón, catálogos, grupos, feriados, parámetros y motivos (con validaciones) | CU02–CU05, CU11 |
| 3 | Importación: analizar, aplicar, idempotencia, trabajador nuevo, cambios revisados | CU06, CU07 |
| 4 | Asistencia del mes, ajuste que exige sustento, días por revisar, comparación con el SIGA | CU08–CU10, CU12 |
| 5 | Papeletas: registrar, anular (no dos veces) y decidir la regularización del mes | CU22, CU23 |
| 6 | Llamados: generar, ver el memorando, entregar, anular | CU24 |
| 7 | Módulos: Descuentos apagado responde 403; al activarlo, sueldos, cálculo y Excel | CU21, CU25 |
| 8 | Panel de puntualidad y su Excel | CU26 |
| 9 | Vacaciones: cuenta, cálculo, registro, edición, Excel por trabajador y de cierre | CU15–CU18 |
| 10 | Calidad: la diferencia con el SIGA cuadra; detalle por causa; Excel | CU19, CU20 |
| 11 | Inicio, incidencias, CSV con BOM para Excel, historial con las acciones nuevas e íntegro | CU13, CU14 |
| 12 | La interfaz se sirve; una ruta con `../` no sale de la carpeta pública; cambio de clave; cerrar sesión | CU01 |
| 13 | Los 71 endpoints declarados se llamaron | — |

## 4. Prueba de instalación y actualización (`scripts/probar-instalacion.js`)

Toma el paquete descomprimido (`dist/control-asistencia-v0.7.0`), lo usa en una carpeta temporal **en modo oficina** y lo borra al terminar.

- **Instalación nueva (16 comprobaciones):** crear el usuario con `cli.js`; versión y esquema v7; arranque solo en `127.0.0.1`; importar
  16 reportes; asignar grupos; asistencia con saldo del mes; módulos de fábrica; panel; llamados; Descuentos responde 403; historial
  íntegro; interfaz; respaldo manual; `verificar-auditoria`; lista de respaldos para restaurar (se cancela sin cambiar nada).
- **Actualización desde la v0.2.0 (22 comprobaciones):** instala la v0.2.0, le carga datos y un ajuste, y actualiza a la v0.7.0 sobre la
  misma carpeta. Comprueba que **antes de migrar se guarda un respaldo**, que los datos, los grupos y el ajuste se conservan y que todo lo
  nuevo funciona.

Para repetirla en otra PC:

```bash
cd backend && npm run empaquetar          # genera dist/control-asistencia-v0.7.0(.zip)
node backend/scripts/probar-instalacion.js dist/control-asistencia-v0.7.0
```

## 5. Recorrido de aceptación (a mano)

Con la demo (`npm run demo:reiniciar`, usuario `demo`), se recorrieron: ingreso, Inicio, Panel, Días por revisar, Asistencia con el detalle
de un día, Papeletas (registro), Llamados (memorando), Descuentos (activado), Vacaciones, Importar, Personal, Comparación, Calidad,
Historial (íntegro) y Configuración con la pestaña Módulos. La consola del navegador no mostró errores (solo el 401 esperado al cerrar
la sesión). Capturas: `docs/evidencias/2026-12-18-pruebas-sistema/` y `docs/evidencias/2026-12-18-puntualidad/`.

## 6. Lo que no está probado

- **Datos reales:** por la Ley 29733, solo se importan en la PC de la oficina. Allí falta la prueba de aceptación con la responsable.
- **MySQL:** opcional y nunca probado a fondo; producción usa SQLite.
- **El instalador `.bat` con doble clic:** el script prueba lo mismo que hace `instalar.bat` (crear usuario, configurar, arrancar), pero
  no la ventana de `cmd` ni los accesos directos. Se probó a mano en la v0.3.0.
- **Reglas por confirmar:** vacaciones (6 pruebas pendientes) y los parámetros provisionales de puntualidad (ADR-013).
- **El ZIP** que arma `Compress-Archive` guarda las rutas con `\`. El Explorador de Windows y `Expand-Archive` lo abren bien; otras
  herramientas avisan, pero también lo descomprimen.
