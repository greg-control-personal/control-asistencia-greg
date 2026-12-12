# Auditoría del repositorio (v0.2.0, 12/12/2026)

Contrasta el código con `CLAUDE.md`, `docs/` y lo declarado en el IQ03. No se cambió código ni se usaron datos reales.
Evidencias: [`docs/evidencias/2026-12-12-auditoria/`](evidencias/2026-12-12-auditoria/). Diagramas: [`docs/arquitectura/`](arquitectura/README.md).

> **Actualización del mismo día (v0.3.0, rama `fix/correcciones-base`):** H1, H2, H3, H4, H7, H8 y H9 están corregidos y probados.
> H6 (auditoría con hash) se corrigió en la v0.6.0. Sigue pendiente H5 (anonimización). Este documento conserva el diagnóstico original.
> La versión explicada en lenguaje sencillo está en `Estado-del-sistema-y-mejoras.docx`.

## Resumen

- El sistema funciona: 17 de 17 pruebas pasan y el paquete v0.2.0 se instala bien si se usa completo.
- **La restauración de respaldos no existe**, aunque el IQ03 la da por cumplida. Hacerla a mano como dice la guía puede fallar sin avisar.
- **El instalador dice "terminada" aunque no haya copiado el programa.** Es la causa reproducida de la falla.
- **El cálculo inventa deuda** si hay un mes sin importar entre dos importaciones.
- **Faltan los feriados de 2025 y 2027.** Desde el 01/01/2027 los feriados volverían a contar como deuda.
- V, Q y S caben hasta el miércoles 16 en su versión esencial.

## 1. Inventario real

**Módulos (8):** seguridad, personal, reglas, importacion, asistencia, incidencias, reportes y auditoria.
**Tablas (13):** `usuario`, `grupo_control`, `trabajador`, `feriado`, `motivo_regla`, `parametro`, `importacion`, `marcacion`,
`cambio_importacion`, `dia_siga`, `ajuste_dia`, `auditoria` y `esquema_version`.

**Endpoints (36):**

| Grupo | Endpoints |
|---|---|
| Sesión e información | `GET /api/info` · `GET POST DELETE /api/sesion` · `POST /api/sesion/clave` · `GET /api/catalogos` |
| Personal | `GET POST /api/personal` · `GET PUT /api/personal/:dni` |
| Reglas | `GET /api/reglas/grupos` · `PUT …/grupos/:codigo` · `GET POST …/feriados` · `DELETE …/feriados/:fecha` · `GET PUT …/parametros` · `GET POST …/motivos` · `DELETE …/motivos/:id` |
| Importación | `POST /api/importaciones/analizar` · `POST …/aplicar` · `GET /api/importaciones` · `GET …/cambios` · `POST …/cambios/revisados` |
| Asistencia | `GET /api/asistencia/:dni` · `PUT DELETE …/:fecha/ajuste` · `GET /api/revisar` · `GET /api/comparacion` |
| Incidencias | `GET /api/incidencias/motivos` · `GET …/manuales` |
| Reportes y auditoría | `GET /api/inicio` · `GET /api/exportar/detalle.csv` · `GET …/comparacion.csv` · `GET /api/auditoria` |

La interfaz no usa `GET /api/incidencias/manuales` ni `GET /api/personal/:dni`.

**Lo que no coincide con el código:**

| Dónde | Dice | En el código |
|---|---|---|
| `CLAUDE.md` | Grupo FUNCIONARIOS | No existe. Solo OFICINA, LIMPIEZA y SEGURIDAD |
| `casos-de-uso.md`, CU13 | Exporta a PDF/Excel, "implementado" | Solo CSV |
| `arquitectura.md` | Tablas `rol` y `horario_especial` | No existen (`rol` es una columna de `usuario`) |
| ADR-001 | Un módulo no lee tablas de otro | Cinco módulos sí las leen |
| `README.md`, `backend/README.md`, ADR-005 | MySQL en la oficina | SQLite (ADR-006) |
| `respaldo.js` | Menciona `respaldar-mysql.bat` | El archivo no existe |

Además, `prototipos/prototipos/` es una copia repetida de `prototipos/`.

## 2. Lo que declara el IQ03

| Declarado | Estado | Detalle |
|---|---|---|
| Cálculo con el catálogo de motivos **validado** | **Parcial** | El catálogo existe y se edita en la interfaz. No hay registro de su validación: RN13 sigue "provisional" y RN15, "propuesta" |
| Comparación con el cálculo manual de la responsable | **Sin evidencia** | No hay muestra ni resultado en el repositorio |
| Respaldo automático | **Existe** | Al iniciar y cada 3 h si falta el del día. Conserva 30 diarios; los manuales no se borran nunca |
| **Restauración** de un respaldo | **No existe** | No hay comando, pantalla, `.bat` ni prueba; solo una instrucción en `despliegue.md` |

**La restauración manual es riesgosa.** La guía dice detener el sistema y copiar el respaldo sobre `asistencia.sqlite`, pero
`detener.bat` mata el proceso y deja el archivo `-wal`. En la prueba, que simuló ese corte, se restauró un respaldo con 0 marcas y, al abrir, la base
volvió a tener 388: SQLite reaplicó el `-wal` viejo, sin ningún error. Hay que borrar también `-wal` y `-shm`.

## 3. Pruebas

| | Resultado |
|---|---|
| `npm test` | 17 de 17 pasan |
| Cobertura | 78,8 % de líneas, 78,7 % de ramas, 76,1 % de funciones |
| `motor.js` | 100 % de líneas |
| Menos cubiertos | `enrutador.js` 22 %, `seguridad` 45 %, `reglas` 52 %, `respaldo.js` 59 % |
| Sin pruebas | `rutas.js`, `reportes`, `incidencias`, `cli.js`, `servidor.js` y toda la interfaz |
| Rendimiento (demo) | 16 reportes (3149 marcas) se importan en unos 0,12 s |

La cobertura solo cuenta los archivos que alguna prueba carga; los de "sin pruebas" no entran en el 78,8 %.

## 4. Por qué falla la versión exportada

El paquete no tiene nada dañado: su código es **idéntico** al del repositorio e incluye la interfaz compilada. Se probaron estos
casos en carpetas temporales (se simularon el acceso directo, la apertura del navegador y `detener.bat`):

| Caso | Resultado |
|---|---|
| Paquete completo, con Node instalado | Funciona |
| `node.exe` portable directamente en `node\` | Funciona |
| `.bat` con finales de línea LF | Funciona |
| **`instalar.bat` sin la carpeta `app` al lado** | No copia nada, sale `Cannot find module …\src\cli.js` y termina con "Instalacion terminada" |
| **`actualizar.bat` sin la carpeta `app` al lado** | Mueve `app` a `app-anterior`, no copia nada y dice "Actualizacion terminada". **El sistema queda sin programa** |
| Sin Node | Avisa y se detiene. Correcto |
| **ZIP de Node descomprimido en `node\`** | Dice que falta Node: el ZIP crea una subcarpeta y `node.exe` queda un nivel más abajo |
| **Carpeta con tilde o ñ** | Los datos van a otra carpeta con el nombre dañado (`Pe�a`), porque el `.bat` escribe `config.env` en una codificación que Node no lee |

**Causa reproducida:** ejecutar los `.bat` desde `instalacion\windows\` del repositorio, donde no hay carpeta `app`. Lo mismo
pasaría al abrir el `.bat` desde dentro del ZIP sin descomprimir. Los scripts no comprueban el resultado de `robocopy`.

**Otras causas posibles en la oficina, sin confirmar:**
- **Arranque lento.** El instalador abre el navegador a los 5 s, y el primer arranque tardó unos 12 s en una de las pruebas: se
  vería un error de conexión aunque todo esté bien.
- **Versión de Node.** El instalador no comprueba que sea 22.13 o superior.

### Qué necesita un `git clone` para correr sin administrador

1. Node.js 22.13+ (sirve el ZIP portable) y git, o descargar el ZIP del repositorio.
2. `cd frontend`, `npm install` y `npm run build`. Necesita internet. Sin este paso el servidor arranca, pero la pantalla da 404.
3. `cd backend`, `node src/cli.js crear-usuario …` y `npm start`.

**Riesgo de ese método:** sin `CARPETA_DATOS`, la base real queda en `backend/datos/`, **dentro del repositorio**. Git la ignora,
pero se pierde si alguien borra la carpeta o ejecuta `git clean -fdx`. Tampoco hay inicio automático ni respaldo antes de actualizar.

**Recomendación:** que el método oficial sea el paquete con Node incluido y los `.bat` corregidos. Antes del jueves hay que anotar
en la oficina la versión de Node, dónde está `asistencia.sqlite` y si existe la carpeta `respaldos`.

## 5. Hallazgos que conviene corregir

| # | Prioridad | Hallazgo | Comprobación |
|---|---|---|---|
| H1 | Alta | Si se importan enero y marzo, **febrero se calcula como 20 días sin marcas y 160 h de deuda**. La cobertura usa la primera y la última fecha, sin ver los huecos | Sonda 1 |
| H2 | Alta | Solo hay feriados de 2026. Afecta a enero de 2027 y al conteo de vacaciones de 2025 | Sonda 2 |
| H3 | Alta | No hay restauración y la manual puede fallar en silencio | Sonda 5 |
| H4 | Alta | Los instaladores no detectan que faltó copiar el programa | Sección 4 |
| H5 | Alta | **La copia "anonimizada" conserva el texto libre de los motivos**, que puede incluir nombres o datos de salud. Solo quita números de 8 dígitos | Sonda 3 |
| H6 | Media | La auditoría se puede modificar o borrar sin que se note, y se graba fuera de la transacción del cambio | Sonda 4 |
| H7 | Media | La migración 1 usa el esquema vigente: agregar una columna a una tabla existente **falla en instalaciones nuevas** si también se edita `esquema.js` | Sonda 7 |
| H8 | Media | Una migración se aplica al arrancar sin respaldo previo, salvo que se use `actualizar.bat` | Lectura |
| H9 | Baja | No hay `.gitattributes`; los `.bat` están en LF dentro de git | `git ls-files --eol` |

**Hasta corregir H5, no se debe sacar ninguna copia anonimizada de la oficina.**

**Cuidado con la cifra de ahorro.** En la demo la deuda baja de 1441,6 h a 270,6 h, pero 280 h de esa diferencia son días "A REVISAR",
que el sistema **no calcula**. No están resueltas, sino pendientes. El informe debe decir lo mismo de las 454 h → 96 h, o indicar
cuántas horas quedaban por revisar. El bloque Q sirve justo para mostrarlo.

## 6. Recomendación sobre V, Q, S y T

### Qué cabe hasta el miércoles 16

Estimación en jornadas de una persona; entre los dos hay unas ocho (domingo a miércoles).

| Bloque | Entra | Jornadas | Queda fuera o al final | Riesgo |
|---|---|---|---|---|
| **S** | Restaurar por comando con prueba, corregir instaladores, hash en la auditoría, H1, H2, H5 y H7 | 2 | Pantalla para restaurar | Bajo |
| **V** | Motor, tablas, bandeja de bloques, cuenta por trabajador, alertas A–E, reporte de cierre en CSV | 3 | Excel con el formato actual (si sobra tiempo) y lectura de PDF (no) | **Alto:** depende de la resolución del lunes |
| **Q** | Indicadores por trabajador, grupo y mes; conciliación por causa que cuadre | 2 | Anomalías: solo dos reglas simples | Medio |
| **T** | Pruebas de lo nuevo y de las rutas principales, `golden dataset`, diagramas al día | 1 | `Benchmark` formal | Bajo |

- **Orden sugerido:** primero H7 y H1 (los dos dependen de eso), luego V y Q en paralelo, y S el martes y miércoles.
- **Si hay atraso,** se recortan primero las anomalías y luego el Excel. No se recortan la restauración ni los instaladores.

**Ajustes que necesita el motor de vacaciones:**
- Un feriado en medio parte unas vacaciones en dos bloques: `detectarBloques` solo salta fines de semana.
- Un goce sin periodo indicado que no cabe entero en ninguno queda como `SIN_PERIODO` y no se cuenta.
- Supone que el SIGA no registra vacaciones en sábado ni domingo, pero los datos de demo sí las tienen. Hay que confirmar cómo es en la realidad.

### Reparto para no chocar

| | Alexis | Jhayssson |
|---|---|---|
| Ramas | `fix/esquema-y-cobertura`, `feat/vacaciones`, `fix/instalador` | `feat/calidad-datos`, `feat/auditoria-hash`, `feat/restauracion` |
| Archivos propios | `modulos/vacaciones/`, `paginas/Vacaciones.jsx`, `instalacion/windows/`, `semilla.js` | `modulos/calidad/`, `paginas/Calidad.jsx`, `modulos/auditoria/`, `respaldo.js`, `cli.js`, `anonimizar.js` |
| Compartidos | `migraciones.js`, `esquema.js`, `rutas.js`, `aplicacion.js`, `main.jsx` | Los mismos |

1. `fix/esquema-y-cobertura` se integra **antes que todo**: congela la migración 1 y reserva los números de versión.
2. En los archivos compartidos, cada uno agrega sus líneas en un bloque propio y en commits pequeños.
3. Nadie cambia `motor.js` sin avisar al otro.

### Tablas y migraciones nuevas

| Versión | Responsable | Contenido |
|---|---|---|
| 2 | Alexis | `trabajador.fecha_ingreso`; tablas `periodo_vacacional` y `goce_vacacional` |
| 3 | Jhayssson | `auditoria.hash_previo` y `auditoria.hash`, calculando el hash de las filas que ya existen |

- Q no necesita tablas: se calcula al consultar.
- Los feriados de 2025 y 2027 y los parámetros de vacaciones van en `semilla.js` y en la migración 2, porque la semilla solo actúa
  sobre bases vacías.
- `anonimizar.js` debe decidir qué hace con las tablas nuevas: el número de expediente del SISGEDO no puede salir.
- El arranque debe respaldar la base antes de aplicar una migración (H8).

## 7. Qué falta confirmar

1. **Lunes 14, con la responsable:** las cinco preguntas de `propuesta-rediseno.md` y la resolución interna.
2. **En la PC de la oficina:** cómo corre hoy (sección 4) y qué error dio el instalador allí.
3. **Entre los dos:** alcance, reparto y si existe evidencia de la comparación con el cálculo manual.
