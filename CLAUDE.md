# CLAUDE.md: Sistema de Control Interno de Asistencia (GRED Lambayeque)

> Este archivo va en la raíz del repositorio. Resume lo que hay que saber para trabajar en el proyecto.
> El contexto largo (historia, feedback del docente, propuesta de rediseño) está en `docs/contexto/`.
> **Para retomar el trabajo, lee también `docs/ESTADO-ACTUAL.md`:** qué se hizo, qué falta y en qué rama está.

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

## Stack y estructura (v0.7.0)

- **Backend:** Node.js 22.13+ (`node:http`, `node:sqlite`), sin dependencias de runtime. MySQL es
  opcional vía `mysql2` (`optionalDependencies`) y nunca se probó a fondo.
- **Frontend:** React 19 compilado con esbuild (`frontend/build.mjs`), servido desde `backend/public/`
  (que está en `.gitignore`).
- **Base de datos:** SQLite en producción, ubicada en `CARPETA_DATOS`. Respaldo diario con
  `VACUUM INTO` y retención de 30 copias. Restauración con `restaurar.bat` / `cli.js restaurar` (ADR-008).
- **Arquitectura:** monolito modular. Cada módulo está en `backend/src/modulos/<nombre>/servicio.js`:
  - `seguridad`: login con scrypt y sesión con vencimiento;
  - `personal`: padrón y grupo de control;
  - `reglas`: grupos, feriados, motivos y parámetros;
  - `importacion`: `lectorSiga.js` lee 3 formatos y reemplaza marcas por rango; detecta diferencias;
  - `asistencia`: `motor.js` (calcularDia, calcularRango, depurar, categoriaMotivo), `cobertura.js` (no calcula
    periodos sin importar) y los ajustes que se superponen al cálculo con `marcas_firma`;
  - `vacaciones`: `motor.js` (días, periodos, conciliación), goces con expediente y `excel.js` (ADR-009);
  - `calidad`: `motor.js` (causas de la diferencia con el SIGA, indicadores, casos poco comunes) y `excel.js` (ADR-010);
  - `incidencias`: días por revisar;
  - `reportes`: comparación con el SIGA y CSV;
  - `auditoria`: historial encadenado con hash (`cadena.js`, ADR-011); todo cambio se registra con `registrar(..., t)` en su misma transacción.
  - **opcionales** (ADR-012; se ocultan en *Reglas y configuración → Módulos*, el enrutador responde 403 con `{ modulo }`):
    `papeletas` (`motor.js`: aplicarPapeletas, saldoDelMes), `llamados`, `descuentos` (`motor.js`, `excel.js`; apagado de fábrica) y
    `panel` (`motor.js`, `excel.js`).
- **Otros archivos del backend:** `config.js`, `db/` (esquema v1 **congelado**, migraciones 1–7, `preparar.js`,
  sqlite, mysql), `respaldo.js`, `restaurar.js`, `feriados.js` (Semana Santa calculada), `xlsx.js` (Excel sin
  dependencias), `anonimizar.js`, `tiempo.js` (hora local), `cli.js`, `servidor.js`, `rutas.js` (71 endpoints), `semilla.js`.
- **Cambios a la base:** nunca editar `db/esquema.js`; agregar una migración al final de `db/migraciones.js` (una prueba lo vigila).
- **Pruebas:** `backend/test/*.test.js`, 146 pruebas (incluye `sistema-api.test.js`, los 71 endpoints por HTTP) (y 6 `todo` con reglas de vacaciones por confirmar) con `node --test test/*.test.js`.
- **Herramientas:**
  - `scripts/generar-demo.js` y `scripts/empaquetar.js`;
  - `instalacion/windows/*.bat` (deben guardarse en CRLF y ASCII);
  - CI en `.github/workflows/`.
- **Documentación del repositorio** (al día con la v0.7.0):
  - `docs/ESTADO-ACTUAL.md` (historial de versiones, pendientes, ramas);
  - `docs/arquitectura.md`, diagramas Mermaid en `docs/arquitectura/` y figuras formales en `docs/arquitectura/diagramas/`;
  - `docs/pruebas.md` (plan y resultado de pruebas);
  - `docs/casos-de-uso.md` (CU01–CU26);
  - `docs/reglas-de-negocio.md` (RN01–RN34);
  - `docs/despliegue.md`;
  - `docs/decisiones/ADR-001..013`;
  - `docs/auditoria-2026-12-12.md` (diagnóstico inicial) y `docs/Estado-del-sistema-y-mejoras.docx` (versión sencilla).

### Comandos

```bash
cd backend && npm run demo        # levanta el sistema con datos-demo
cd backend && npm test            # pruebas
cd frontend && node build.mjs     # compila la interfaz hacia backend/public
cd backend && npm run empaquetar -- --con-node   # paquete de instalación en dist/
node backend/src/cli.js verificar-auditoria      # integridad del historial
```

Cuenta de la demo: `demo` / `demo1234` (datos ficticios).

## Reglas de negocio clave (el detalle está en docs/reglas-de-negocio.md)

- **Puntualidad (v0.7.0, ADR-013, pedido del docente):** solo cuenta el tiempo dentro del horario; la tardanza se descuenta y no se
  compensa con tiempo extra; la salida antes de hora queda por regularizar (papeleta: con goce, a recuperar o a descontar; sin papeleta,
  la responsable decide en el mes y al cierre se descuenta); quedarse más de 60 min sin papeleta se señala y no se paga; llamado de
  atención con 3 tardanzas al mes. Margen, límite y base de descuento son parámetros provisionales.
- **OFICINA:** de 07:30 a 16:30, con 5 minutos de tolerancia (de 07:30 a 07:35). El refrigerio de
  60 minutos es **provisional**, no está confirmado por el área.
- **LIMPIEZA:** de 05:30 a 13:30. El fin de semana trabajado se compensa.
- **SEGURIDAD:** turnos rotativos de 12 h. Hoy **no se calcula**.
- **FUNCIONARIOS:** se controlan en cuaderno.
- **Feriados:** no generan deuda.
- **Vacaciones:** se detectan por la categoría del motivo y no generan deuda. Un goce registrado con expediente también
  justifica el día aunque el SIGA no lo tenga. Las reglas de cómputo son **provisionales** (RN18–RN23).
- **Motivos de marcas manuales:** una regla por palabra clave asigna la categoría; cada categoría
  indica si justifica el día completo o solo completa la marca que falta.
- **Ajustes:** exigen un sustento. Se guardan aparte de las marcas y quedan "desactualizados" si una
  importación posterior cambia las marcas de ese día.
- **Importación:**
  - reemplaza las marcas del rango que cubre el archivo y es idempotente;
  - muestra las diferencias antes de aplicarse;
  - usa el reporte de horas (`HORAS`) solo si no hay marcaciones;
  - el cálculo se limita a los días que cubre la importación, sin los huecos entre dos importaciones.
- **Días por revisar:** su diferencia con el SIGA se informa como "sin resolver", nunca como horas corregidas.

## Equipo

- **Alexis Martin Chang Montenegro** (RF1–RF6): base del sistema, padrón, reglas, importación, motor de
  cálculo e instalación.
- **Jhayssson Styven Requejo Huaman** (RF7–RF12): motivos, revisión, ajustes, resumen, comparación con
  el SIGA, reportes y auditoría.
- El sistema es uno solo: cualquier cambio en el modelo de datos o en el motor afecta a los dos.

## Estado actual (18/12/2026)

El detalle está en `docs/ESTADO-ACTUAL.md`. En resumen:

- **Versión 0.7.0**, en `main`, subida a GitHub el 19/12/2026 (`origin/main`). Las ramas de trabajo anteriores quedaron solo en local.
- **Hecho:** auditoría del código; correcciones (deuda inventada, feriados, restauración, instaladores, migraciones);
  **V** cuenta de vacaciones; **Q** calidad de datos; **S** historial encadenado; **pedidos del docente** (módulos ocultables,
  tardanza sin compensar, papeletas, llamados, descuentos, panel); pruebas de sistema e instalación; diagramas formales
  (`docs/arquitectura/diagramas/`) y Word de estado al día; demo de expo (`iniciar-expo.bat`, `npm run demo:expo`, guion en `docs/guion-expo.md`). 146 pruebas pasan.
- **Producción.** La beta (v0.2.0) corre en la PC de la oficina, instalada con `git clone` porque el instalador viejo
  fallaba. La v0.7.0 todavía no se instaló allí.
- **Falta:** confirmar las reglas de vacaciones con la resolución interna; instalar y probar en la oficina; ajustar
  los umbrales de calidad con datos reales.
- **Pospuesto por el usuario:** anonimización (H5) y limpieza de datos de la laptop.
- **Feedback del docente:** el sistema "pecaba de simple". Los módulos V, Q y S responden a eso: son conciliación
  entre fuentes con motores de reglas probados. En la asesoría de diciembre pidió además el control de puntualidad de la v0.7.0,
  con todo ocultable hasta que la oficina lo active.
- **SISGEDO** (sistema de trámite documentario): **no se integra**. Del expediente solo se guarda el
  número como sustento. Los PDF y Excel de ejemplo que trajo la responsable tienen DNI y nombres reales:
  nunca van al repositorio; para pruebas se usan equivalentes ficticios.
- **Cómo prefiere trabajar el usuario:** explicaciones sencillas (y un Word con imágenes para presentar);
  subir a GitHub solo cuando lo pida.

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
