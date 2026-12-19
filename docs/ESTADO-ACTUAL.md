# Estado actual del proyecto (v0.7.0)

> Punto de partida para retomar el trabajo en un chat nuevo. Léelo junto con `CLAUDE.md` (reglas y restricciones).
> Actualizado: 18/12/2026 (v0.7.0).

## 1. Dónde está cada cosa

| Qué | Dónde |
|---|---|
| **Repositorio real (con git)** | `C:\Users\sinno\Desktop\control-asistencia-greg` |
| Rama con todo el trabajo | `feat/puntualidad` (ver la sección 4) |
| Reglas del proyecto | `CLAUDE.md` |
| Arquitectura en texto | `docs/arquitectura.md` |
| Diagramas (Mermaid) | `docs/arquitectura/` (contexto, módulos, entidad-relación, secuencias) |
| Diagramas formales para presentar (SVG y PNG) | `docs/arquitectura/diagramas/` (figuras 1 a 7, se regeneran con `generar.mjs --png`) |
| Plan y resultado de pruebas | `docs/pruebas.md` |
| Decisiones | `docs/decisiones/ADR-001` a `ADR-013` |
| Reglas de negocio | `docs/reglas-de-negocio.md` (RN01–RN34) |
| Casos de uso | `docs/casos-de-uso.md` (CU01–CU26) |
| Instalación y respaldos | `docs/despliegue.md` |
| Auditoría inicial (diagnóstico técnico) | `docs/auditoria-2026-12-12.md` |
| Explicación en lenguaje sencillo, con imágenes | `docs/Estado-del-sistema-y-mejoras.docx` |
| Evidencias para el informe | `docs/evidencias/2026-12-12-*/` y `2026-12-18-puntualidad/` (cada una con su `LEEME.md`) |
| Plan de cierre original y módulo de vacaciones | `docs/contexto/` |
| Pedidos del docente (asesoría de diciembre) | Transcripción del usuario, fuera del repositorio; resumen en ADR-012 y ADR-013 |
| Paquete de instalación | `dist/control-asistencia-v0.7.0.zip` (se genera con `npm run empaquetar`; no va a git) |

**Cuidado con las copias viejas.** La carpeta `Desktop\paquete-cierre-practicas\paquete\1-desarrollo-programa` tiene una copia del
repositorio en la v0.2.0, **sin git**, más `vacaciones-spec/` y un `CLAUDE.md` antiguo. No se trabaja ahí.

## 2. Qué cambió desde la v0.2.0

Del 12 al 18/12/2026, con datos ficticios. Cada versión es un commit en git (la 0.7.0, uno por etapa).

| Versión | Commit | Qué se hizo |
|---|---|---|
| — | `9108a74` | Auditoría del código, diagramas y documentos de contexto |
| 0.3.0 | `1a0f172` | Corrige: deuda inventada en meses sin importar; feriados de 2025 y 2027; **restauración de respaldos** (`restaurar.bat`); instaladores que decían "terminada" sin terminar; migraciones seguras con respaldo previo (ADR-008) |
| 0.4.0 | `7d76bb3` | **V. Cuenta de vacaciones:** detecta las del SIGA, pide el expediente, calcula saldos, avisos A–E, Excel (ADR-009) |
| 0.5.0 | `d1663f0` | **Q. Calidad de datos:** diferencia con el SIGA por causa (cuadra exacta), indicadores y casos poco comunes, Excel (ADR-010) |
| 0.6.0 | `432eb01` | **S. Historial encadenado:** detecta si alguien altera la auditoría, comparando también con los respaldos (ADR-011) |
| 0.7.0 | `bde252d`…`f2b92cd` (18/12) | **Pedidos del docente.** Módulos que se ocultan o activan (ADR-012); la tardanza ya no se compensa con tiempo extra y la salida antes de hora queda por regularizar; papeletas del jefe y saldo del mes; llamados de atención con memorando; sueldos y descuento referencial (apagado); panel de puntualidad diario, semanal y mensual (ADR-013) |

Los commits `4f70dfe`, `3422dbd` y el último solo actualizan el Word y las evidencias.

**Cifras de hoy:** 14 módulos (4 opcionales), 15 pantallas, 71 endpoints, 18 tablas, 7 migraciones, 146 pruebas que pasan y 6 pendientes
(`todo`, reglas de vacaciones por confirmar), cobertura de líneas 97,1 %. La prueba de sistema recorre los 71 endpoints por HTTP y la de
instalación prueba el paquete y la actualización desde la v0.2.0 (`docs/pruebas.md`).

## 3. Lo que falta

**Depende de la oficina o de la responsable**
1. Confirmar las reglas de vacaciones con la resolución interna. Son parámetros en *Reglas y configuración → Vacaciones*; las 6
   pruebas `todo` de `backend/test/vacaciones-motor.test.js` se convierten en pruebas reales. La más importante: si las vacaciones
   largas que terminan en viernes suman el sábado y el domingo.
2. Las cinco preguntas de `docs/contexto/propuesta-rediseno.md`, sección 5.
3. Instalar la v0.7.0 en la PC de la oficina y anotar cómo corre (Node, `CARPETA_DATOS`, respaldos). El instalador solo se probó en
   carpetas temporales de esta laptop.
4. Cargar la fecha de ingreso de cada trabajador y las vacaciones ya tomadas del periodo.
5. Confirmar las reglas de puntualidad de la v0.7.0 (ADR-013): margen de permanencia (60 min), límite de 3 tardanzas, base de 30 días,
   descuento al cierre de lo no regularizado y si hace falta una tolerancia de salida. Todas son parámetros. Descuentos sigue apagado.
6. Ajustar los umbrales de los casos poco comunes (`backend/src/modulos/calidad/motor.js`, `UMBRALES`) con datos reales.

**Pospuesto a propósito por el usuario (hacer al final)**
7. **H5, anonimización:** `anonimizar.js` deja el texto libre de los motivos, que puede tener nombres o datos de salud. No sacar
   copias "anonimizadas" de la oficina hasta corregirlo.
8. Limpiar los datos de esta laptop: `C:\ControlAsistencia\datos\asistencia.sqlite` tiene 2 DNI fuera del rango ficticio.
   No borrar nada sin confirmar que la oficina tiene su propia copia.
9. Subir a GitHub (nada se ha subido) y unir las ramas en `main`.

**Mejoras sin urgencia**
10. Cerrar un mes, para que cambiar una regla no altere meses entregados (pesa más ahora que hay descuentos).
11. Asistencia en Excel con formato (hoy solo CSV); turnos de 12 h de seguridad.
12. La escala de horas de la tabla mensual de Asistencia se encima en pantallas angostas (detalle visual anterior a la v0.7.0).

## 4. Estado de git

- Cada rama sale de la anterior:
  `main` → `docs/contexto-cierre` → `fix/correcciones-base` → `feat/vacaciones` → `feat/calidad-datos` → `feat/auditoria-sellada` → `feat/puntualidad`.
- **`main` todavía está en la v0.2.0.** Quien abra `main` no verá nada de lo anterior. Para trabajar, usar `feat/puntualidad`
  o unirla a `main` (es un avance directo: `git switch main && git merge --ff-only feat/puntualidad`).
- Nada se subió al remoto.

## 5. Cómo probarlo

```bash
cd backend && npm test                 # 146 pruebas
cd backend && npm run demo:expo        # demo para exponer: ejemplos en todos los módulos (o doble clic en iniciar-expo.bat)
cd backend && npm run demo:reiniciar   # demo en http://127.0.0.1:3000, usuario demo / demo1234, datos ficticios
cd frontend && npm install && npm run build   # si falta backend/public
cd backend && npm run empaquetar -- --con-node   # paquete de instalación en dist/
node backend/scripts/probar-instalacion.js dist/control-asistencia-v0.7.0 [--desde <paquete anterior>]
node backend/src/cli.js verificar-auditoria      # integridad del historial
```

En la demo conviene elegir **octubre 2026** arriba a la derecha.

## 6. Cómo prefiere trabajar el usuario

- Explicaciones en lenguaje sencillo; los informes técnicos densos le resultan ilegibles. Para presentar avances, prefiere un Word
  con imágenes.
- Commits locales, sin subir a GitHub hasta el final.
- Primero que funcione la lógica del programa; la privacidad y la limpieza de datos se ven al final, porque todo se queda en esta PC.
