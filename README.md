# Sistema de Control Interno de Asistencia — GRED Lambayeque

Aplicación web de uso interno para la **Oficina de Control de Personal y del AIRHSP** de la Gerencia Regional de
Educación de Lambayeque. Importa las marcaciones que registra el **SIGA**, las calcula con reglas configurables por
grupo de trabajadores (oficina, limpieza…) y clasifica cada día: normal, tardanza, sin marcas, por revisar, vacaciones,
feriado, compensación de fin de semana. No modifica el SIGA: los datos entran en una sola dirección.

> Proyecto de prácticas pre profesionales (USS) — Alexis Martin Chang Montenegro y Jhayssson Styven Requejo Huaman.
> **Estado: prototipo funcional (v0.7).** Las reglas marcadas como provisionales deben validarse con la responsable del área.

## Probarlo en 1 minuto (modo demo, datos ficticios)

En Windows basta con doble clic en `iniciar-expo.bat` (guion de exposición en `docs/guion-expo.md`).
Requisito: **Node.js 22.13 o superior** (se recomienda la versión LTS más reciente). No necesita MySQL ni `npm install`.
```bash
cd backend
npm run demo:reiniciar      # crea una base de prueba con 8 trabajadores ficticios
npm run demo:expo           # igual, con ejemplos en papeletas, llamados, descuentos y panel (para exponer)
```
Abra <http://127.0.0.1:3000> e ingrese con **demo / demo1234**. Para probar la importación use los archivos de
`datos-demo/para-probar/` con el rango 01/01/2026 – 23/10/2026: verá dos marcas que "desaparecieron del SIGA" y un trabajador nuevo.

Si la carpeta `backend/public` no existe, compile la interfaz primero: `cd frontend && npm install && npm run build`.

## Instalación en la oficina
Se instala con un paquete para Windows (`instalar.bat`), sin permisos de administrador y sin Docker.
Ambientes, versiones, actualizaciones, respaldos y nombre local: [docs/despliegue.md](docs/despliegue.md).

## Qué hace (pantallas)
| Pantalla | Para qué |
|---|---|
| Inicio | Pendientes del mes (días por revisar, cambios detectados en el SIGA, trabajadores sin grupo) y resumen |
| Días por revisar | Bandeja de días que el sistema no puede decidir solo |
| Asistencia por trabajador | El mes en una línea de tiempo por día: horario, presencia, marcas manuales; cálculo propio vs SIGA; ajustes con sustento |
| Vacaciones | Confirmar las que ya están en el SIGA con su expediente, ver saldos por periodo y descargar la cuenta o el cierre de año en Excel |
| Importar del SIGA | Subir varios reportes a la vez, ver las diferencias con lo ya importado y aplicar |
| Personal | Padrón: grupo de control, situación laboral, trabajadores pendientes de clasificar |
| Comparación con el SIGA | Horas por recuperar según el SIGA y según las reglas, y de qué días sale la diferencia |
| Calidad de datos | Por qué difieren el SIGA y el sistema (causa por causa), indicadores de las marcas y casos que conviene revisar |
| Historial y cambios | Importaciones, marcas que cambiaron en el SIGA y registro de acciones, con verificación de que nadie lo alteró |
| Reglas y configuración | Horarios y tolerancias por grupo, feriados, catálogo de motivos, parámetros, contraseña |

## Estructura
```
backend/        Servidor Node.js sin dependencias externas (solo mysql2 para el modo oficina)
  src/modulos/  seguridad, personal, reglas, importacion, asistencia, incidencias, reportes, auditoria
  src/db/       Esquema único y adaptadores: SQLite (demo/desarrollo) y MySQL 8 (oficina)
  test/         Pruebas automáticas (npm test)
  scripts/      Generador de datos ficticios
frontend/       Interfaz en React (se compila con esbuild hacia backend/public)
database/       Script de creación para MySQL (opcional)
instalacion/    Instalador y herramientas para Windows
.github/        Pruebas automáticas y publicación de versiones (GitHub Actions)
datos-demo/     Reportes FICTICIOS con el formato del SIGA
docs/           Arquitectura, casos de uso, reglas de negocio, decisiones, instalación
prototipos/     Prueba de concepto inicial en Python
```

## Desarrollo
```bash
cd backend && npm test                 # 103 pruebas (y 6 reglas de vacaciones por confirmar): lector del SIGA, motor, importación, ajustes, respaldos, restauración, migraciones, vacaciones, calidad, historial
cd frontend && npm install && npm run dev   # recompila la interfaz al guardar; en otra terminal: cd backend && npm run demo
```
Flujo de trabajo con Git y tablero Kanban: [CONTRIBUTING.md](CONTRIBUTING.md). Qué se hizo y qué falta: [docs/ESTADO-ACTUAL.md](docs/ESTADO-ACTUAL.md).

## Datos personales
Las marcaciones contienen DNI y nombres (Ley N.° 29733). Nunca se suben archivos del SIGA, bases de datos ni reportes
generados a este repositorio (`.gitignore` los excluye). Para pruebas y capturas de informes se usa el modo demo.
