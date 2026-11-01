# Cómo trabajamos: Git, Scrum y tablero Kanban

## 1. Repositorio
- Un único repositorio para todo el sistema, creado en una **organización de GitHub** del equipo (no en una cuenta
  personal), con ambos practicantes como administradores. Así el repositorio no depende de una sola persona.
- Los repositorios anteriores (`demoBackend`, `Sistema-Papeletas`) se archivan como referencia; lo que se reutilice se
  trae por Pull Request indicando el origen. Si alguno tiene contraseñas en el código, se cambian.

## 2. Ramas
```
main                      ← siempre estable; lo que se muestra a la supervisora. Protegida: solo entra por Pull Request.
feat/HU07-importar-siga   ← una rama por historia de usuario
fix/HU07-rango-fechas     ← corrección
docs/arquitectura         ← documentación
```
1. Tomar una historia del tablero y moverla a **En progreso**.
2. Crear la rama desde `main` actualizado: `git switch main && git pull && git switch -c feat/HU07-importar-siga`.
3. Hacer commits pequeños y frecuentes.
4. Abrir un **Pull Request** que diga `Closes #<número del issue>`.
5. El **compañero revisa** y aprueba (mínimo 1 aprobación). Luego *Squash and merge*.
6. Borrar la rama.

## 3. Mensajes de commit (Conventional Commits)
`tipo(módulo): descripción en presente (#issue)`

| Tipo | Uso | Ejemplo |
|---|---|---|
| feat | Funcionalidad nueva | `feat(importacion): reemplaza marcas por rango (#12)` |
| fix | Corrección | `fix(asistencia): considera feriados en la deuda (#18)` |
| docs | Documentación | `docs(adr): decide tecnología del backend (#20)` |
| test | Pruebas | `test(asistencia): casos de marcas impares (#15)` |
| refactor | Mejora interna sin cambiar el comportamiento | `refactor(reportes): extrae exportador Excel` |
| chore | Configuración, dependencias | `chore: agrega .gitignore de datos` |

## 4. Issues
- **Historia de usuario** (plantilla *Historia de usuario*): Como / Quiero / Para, criterios de aceptación, dependencias.
- **Tarea** (plantilla *Tarea*): parte técnica de una historia; se enlaza como sub-issue de la historia.
- **Error** (plantilla *Error*).

Etiquetas: `historia`, `tarea`, `error`, `documentación` · `mod:seguridad`, `mod:personal`, `mod:reglas`, `mod:importacion`,
`mod:asistencia`, `mod:incidencias`, `mod:reportes`, `mod:auditoria` · `prioridad:alta`, `prioridad:media`, `prioridad:baja`.

## 5. Tablero Kanban (GitHub Projects)
Columnas:

| Backlog | Sprint actual | En progreso | En revisión | Terminado |
|---|---|---|---|---|
| Historias priorizadas sin sprint | Comprometidas para el sprint | Con rama abierta (máx. 2 por persona) | Pull Request abierto | Integrado en `main` y cumple la Definición de Terminado |

Campos del proyecto: **Sprint** (tipo *Iteration*, con las fechas de cada sprint), **Responsable** (assignee),
**Prioridad**, **Estimación** (puntos o horas) y **Módulo**.

Automatizaciones (Workflows del proyecto): issue nuevo → Backlog · PR abierto → En revisión · issue cerrado → Terminado.

**Vistas:** "Sprint actual — Alexis" y "Sprint actual — Jhayssson" (filtro por responsable). Cada practicante toma la
captura **de su propia vista** al inicio del sprint (todo en *Sprint actual*) y al cierre (en *Terminado*) para su informe.
Así el trabajo de cada uno queda separado y respaldado por sus commits y Pull Requests.

## 6. Definición de Terminado
- [ ] Cumple los criterios de aceptación de la historia.
- [ ] `npm test` (en backend) pasa sin errores.
- [ ] Integrado en `main` mediante un PR revisado por el compañero.
- [ ] Tiene al menos un caso de prueba (automatizado o documentado).
- [ ] Documentación actualizada si cambió una regla, una tabla o una decisión.
- [ ] Mostrado a la responsable del área (o anotado para la revisión del sprint).

## 7. Cierre de sprint
1. Revisión con la supervisora (Anexo 01 del informe quincenal).
2. Etiqueta en `main`: `git tag -a v0.3.0 -m "Sprint 3"` y `git push --tags`; crear el *Release* con las historias terminadas.
3. Las historias no terminadas vuelven a *Sprint actual* del siguiente sprint con una nota.

## 8. Datos
Nunca hacer commit de archivos del SIGA, bases de datos, Excel generados ni `.env` (ver ADR-004).
Antes de cada commit: `git status` y revisar que no aparezca nada de `datos/`.
