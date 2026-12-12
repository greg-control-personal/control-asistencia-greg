# CLAUDE.md: Sistema de Control Interno de Asistencia (GRED Lambayeque)

> Este archivo va en la raíz del repositorio. Resume lo que hay que saber para trabajar en el proyecto.
> El contexto largo (historia, feedback del docente, propuesta de rediseño) está en `docs/contexto/`.

## Qué es el sistema

Es una herramienta interna de la Oficina de Control de Personal y del AIRHSP de la Gerencia Regional de
Educación de Lambayeque (GRED). La usa una sola persona, la responsable del área.

- **Problema.** El SIGA Regional, el sistema oficial que nadie puede modificar, registra las marcas del
  biométrico, pero calcula mal la deuda de horas:
  - toma la última marca menos la primera, sin descontar el refrigerio ni las salidas intermedias;
  - cuenta como deuda los feriados, las vacaciones (que se registran como marcas manuales) y los días
    con una sola marca;
  - guarda los motivos como texto libre;
  - no distingue grupos de trabajadores.
- **Solución.** Se importan los reportes `.xls` que exporta el SIGA, en una sola dirección. Con ellos se
  calcula la asistencia según las reglas de cada grupo (oficina, limpieza, seguridad, funcionarios), se
  marcan los días dudosos, se registran ajustes con sustento sin tocar las marcas originales y se compara
  el resultado con el SIGA.
- **Ejemplo medido** (anonimizado): un trabajador de limpieza tiene 454 h de deuda según el SIGA y 96 h
  con las reglas de su grupo. El motor se contrastó con un prototipo en Python sobre 592 días reales y
  dio resultados idénticos.

## Restricciones que no se negocian

1. **Datos personales (Ley N.° 29733 y D. S. 016-2024-JUS).** Los DNI, nombres, marcaciones y motivos
   (incluidos los descansos médicos, que son datos de salud):
   - nunca van a git, a la nube, a capturas ni a informes;
   - los reportes reales del SIGA solo se importan en la PC de producción;
   - para desarrollar se usan `datos-demo/` (DNI ficticios 70000101–70000109) o la exportación
     anonimizada (`cli.js exportar-anonimizado`).
   - Si un cambio necesitara datos reales para probarse, **detente y pregunta**.
2. **El SIGA solo se lee, a través de sus reportes exportados.** No hay integración con su base de datos.
3. **Las PCs de la oficina:**
   - tienen Windows bloqueado y no hay permisos de administrador;
   - no se usa Docker Desktop (su licencia exige suscripción para entidades públicas);
   - no se usan servicios en la nube ni software sin licencia.
4. **Acceso local.** El servidor escucha solo en `127.0.0.1` y hay un solo usuario.
5. **Lo que se pueda desplegar ya, gana.** Las prácticas terminan el **18/12/2026**. No se reescribe el
   stack ni se migra a microservicios.

## Stack y estructura (v0.2.x, verificar contra el código)

- **Backend:** Node.js 22.13+ (`node:http`, `node:sqlite`), sin dependencias de runtime. MySQL es
  opcional vía `mysql2` (`optionalDependencies`) y nunca se probó a fondo.
- **Frontend:** React 19 compilado con esbuild (`frontend/build.mjs`), servido desde `backend/public/`
  (que está en `.gitignore`).
- **Base de datos:** SQLite en producción, ubicada en `CARPETA_DATOS`. Respaldo diario con
  `VACUUM INTO` y retención de 30 copias.
- **Arquitectura:** monolito modular. Cada módulo está en `backend/src/modulos/<nombre>/servicio.js`:
  - `seguridad`: login con scrypt y sesión con vencimiento;
  - `personal`: padrón y grupo de control;
  - `reglas`: grupos, feriados, motivos y parámetros;
  - `importacion`: `lectorSiga.js` lee 3 formatos y reemplaza marcas por rango; detecta diferencias;
  - `asistencia`: `motor.js` (calcularDia, calcularRango, depurar, categoriaMotivo) y los ajustes que se
    superponen al cálculo con `marcas_firma`;
  - `vacaciones`: `motor.js` (días, periodos, conciliación), goces con expediente y `excel.js` (ADR-009);
  - `calidad`: `motor.js` (causas de la diferencia con el SIGA, indicadores, casos poco comunes) y `excel.js` (ADR-010);
  - `incidencias`: días por revisar;
  - `reportes`: comparación con el SIGA y CSV;
  - `auditoria`: historial encadenado con hash (`cadena.js`, ADR-011); todo cambio se registra con `registrar(..., t)` en su misma transacción.
- **Otros archivos del backend:** `config.js`, `db/` (esquema, sqlite, mysql, migraciones),
  `respaldo.js`, `anonimizar.js`, `tiempo.js` (hora local), `cli.js`, `servidor.js`, `rutas.js`,
  `semilla.js`.
- **Pruebas:** `backend/test/*.test.js`, 103 pruebas (y 6 `todo` con reglas de vacaciones por confirmar) con `node --test test/*.test.js`.
- **Herramientas:**
  - `scripts/generar-demo.js` y `scripts/empaquetar.js`;
  - `instalacion/windows/*.bat` (deben guardarse en CRLF y ASCII);
  - CI en `.github/workflows/`.
- **Documentación del repositorio** (puede estar desactualizada, así que contrástala con el código):
  - `docs/arquitectura.md`;
  - `docs/casos-de-uso.md` (CU01–CU14);
  - `docs/reglas-de-negocio.md` (RN01–RN16);
  - `docs/despliegue.md`;
  - `docs/decisiones/ADR-001..007`.

### Comandos

```bash
cd backend && npm run demo        # levanta el sistema con datos-demo
cd backend && npm test            # pruebas
cd frontend && node build.mjs     # compila la interfaz hacia backend/public
```

## Reglas de negocio clave (el detalle está en docs/reglas-de-negocio.md)

- **OFICINA:** de 07:30 a 16:30, con 5 minutos de tolerancia (de 07:30 a 07:35). El refrigerio de
  60 minutos es **provisional**, no está confirmado por el área.
- **LIMPIEZA:** de 05:30 a 13:30. El fin de semana trabajado se compensa.
- **SEGURIDAD:** turnos rotativos de 12 h. Hoy **no se calcula**.
- **FUNCIONARIOS:** se controlan en cuaderno.
- **Feriados:** no generan deuda.
- **Vacaciones:** se detectan por la categoría del motivo y no generan deuda.
- **Motivos de marcas manuales:** una regla por palabra clave asigna la categoría; cada categoría
  indica si justifica el día completo o solo completa la marca que falta.
- **Ajustes:** exigen un sustento. Se guardan aparte de las marcas y quedan "desactualizados" si una
  importación posterior cambia las marcas de ese día.
- **Importación:**
  - reemplaza las marcas del rango que cubre el archivo y es idempotente;
  - muestra las diferencias antes de aplicarse;
  - usa el reporte de horas (`HORAS`) solo si no hay marcaciones;
  - el cálculo se limita a los días que cubre la importación.

## Equipo

- **Alexis Martin Chang Montenegro** (RF1–RF6): base del sistema, padrón, reglas, importación, motor de
  cálculo e instalación.
- **Jhayssson Styven Requejo Huaman** (RF7–RF12): motivos, revisión, ajustes, resumen, comparación con
  el SIGA, reportes y auditoría.
- El sistema es uno solo: cualquier cambio en el modelo de datos o en el motor afecta a los dos.

## Estado actual (dic. 2026)

- **Producción.** La beta corre en la PC de la oficina. El instalador `.bat` **no funcionó directo**:
  se clonó el repositorio con git y se ejecutó desde cmd. Aparte de eso, solo tiene los detalles
  propios de una beta, y a la responsable le gustó. Falta verificar y documentar exactamente cómo se
  ejecuta hoy (versión de Node, si hubo `npm install`, dónde está `CARPETA_DATOS`, si los respaldos
  corren).
- **Lo que dicen los informes y no está verificado.** El IQ03 dice que se completó un "Sprint 05":
  cálculo con el catálogo de motivos validado (HU08), respaldo automático con **restauración** (HU09) y
  una comparación con el cálculo manual de la responsable. Hay que comprobar en el código que existen,
  sobre todo la restauración.
- **Feedback del docente:** el sistema "peca de simple"; "un programa de gestión lo hace cualquiera en
  2 días"; no alcanza para sustentar unas prácticas de Ingeniería de Sistemas.
- **Plan de cierre** (`docs/contexto/propuesta-rediseno.md`):
  - **V. Cuenta de vacaciones** con conciliación SIGA / SISGEDO (`docs/contexto/modulo-vacaciones.md`),
    a cargo de Alexis;
  - **Q. Panel de calidad de datos** y conciliación desglosada con el SIGA, a cargo de Jhayssson;
  - **S. Integridad:** restauración de respaldos, auditoría con hash y despliegue real documentado;
  - **T. Pruebas y diagramas.**
  - Meta: versión `v1.0.0` instalada en la oficina el jueves 17/12.
- **SISGEDO** (sistema de trámite documentario): **no se integra**. Del expediente solo se guarda el
  número como sustento. Los PDF y Excel de ejemplo que trajo la responsable tienen DNI y nombres reales:
  nunca van al repositorio; para pruebas se usan equivalentes ficticios.

## Cómo trabajar aquí

- Rama por cambio (`feat/...`, `fix/...`) hacia `main`. Las pruebas deben pasar antes de hacer merge.
- Toda decisión de diseño nueva va como ADR en `docs/decisiones/`. Si un cambio altera la arquitectura,
  las reglas o los casos de uso, actualiza `docs/` en el mismo PR.
- **Evidencias para el informe final.** Cada incremento deja en `docs/evidencias/<fecha>-<tema>/`:
  - capturas con `datos-demo`;
  - la salida de las pruebas y la cobertura;
  - métricas (tiempos, conteos);
  - un `LEEME.md` de 5 a 10 líneas que diga qué demuestra.
  La sesión de desarrollo del informe (otra sesión de Claude Code, en otra carpeta) copia de ahí lo
  que necesita.
- Prefiere cambios pequeños y desplegables. Antes de un cambio grande, propón un plan corto y espera
  confirmación.
- **Nunca** hagas commit de `datos/`, `*.sqlite`, `.env` ni de reportes `.xls` reales (los únicos
  permitidos están en `datos-demo/`).
