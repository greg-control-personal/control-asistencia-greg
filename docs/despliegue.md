# Despliegue: de las laptops a la PC de la oficina

## 1. Tres ambientes

| Ambiente | Dónde | Datos | Para qué |
|---|---|---|---|
| **Desarrollo** | Laptops de Alexis y Jhayssson | Ficticios (modo demo) o una copia anonimizada | Programar y probar |
| **Pruebas** | PC 2 de la oficina | Ficticios (`herramientas\iniciar-demo.bat`) | Verificar que el paquete se instala y funciona en una PC de la GRED |
| **Producción** | PC de la Srta. Soledad | **Reales. Es el único lugar donde existen** | Uso diario |

```mermaid
flowchart LR
  L1[Laptop Alexis] -- Pull Request --> M[main en GitHub]
  L2[Laptop Jhayssson] -- Pull Request --> M
  M -- "etiqueta v0.3.0" --> R[Release: control-asistencia-v0.3.0.zip]
  R -- "descarga o USB" --> P[PC de pruebas<br/>datos ficticios]
  P -- "si pasa la lista de verificación" --> PR[PC de la Srta.<br/>datos reales]
  PR -. "copia anonimizada por USB<br/>(solo si hay que revisar un error)" .-> L1
```

El código viaja de las laptops a la oficina. Los datos reales **no viajan nunca** fuera de la PC de producción. Cuando hay
que investigar un problema, sale únicamente una copia anonimizada.

## 2. Cómo sale una versión

1. Las historias del sprint se integran a `main` por Pull Request, con las pruebas pasando.
2. Se sube el número de versión en `backend/package.json` siguiendo `MAYOR.MENOR.PARCHE`:
   - PARCHE para correcciones.
   - MENOR para funciones nuevas.
   - MAYOR si cambia algo que obliga a reinstalar.
3. Se crea la etiqueta:
   ```bash
   git tag -a v0.3.0 -m "Sprint 3"
   git push --tags
   ```
4. GitHub Actions (`.github/workflows/release.yml`) prueba el código, compila la interfaz y publica en **Releases** el
   archivo `control-asistencia-v0.3.0.zip`.

Sin GitHub Actions, el mismo paquete se arma a mano:
```bash
cd frontend && npm run build
cd ../backend && npm run empaquetar
```
Para PCs sin Node.js ni permisos, en Windows se agrega `-- --con-node`: el paquete lleva su propio `node.exe`.

## 3. Cómo queda instalado

```
C:\ControlAsistencia\
  app\              programa (versión actual). Se reemplaza en cada actualización
  app-anterior\     versión previa, para revertir
  herramientas\     iniciar, detener, abrir, respaldar, crear usuario…
  node\             (opcional) Node.js portable si no se puede instalar
  datos\            asistencia.sqlite, respaldos\, registro.log   ← nunca lo toca una actualización
  config.env        configuración de esta PC                       ← nunca lo toca una actualización
```

**Primera instalación** (en la sesión de Windows de la Srta.): descomprimir **todo** el paquete y abrir `instalar.bat` desde esa carpeta, no desde dentro del ZIP ni desde el repositorio. El instalador:
1. Copia el programa.
2. Crea `config.env`.
3. Pide crear el usuario de la Srta.
4. Activa el inicio automático.
5. Crea el acceso directo **Control de asistencia** en el escritorio.
6. Abre el sistema.

**Actualizar:** descomprimir la versión nueva y abrir `actualizar.bat`. El script:
1. Comprueba que el paquete esté completo y copia la versión nueva aparte. Si algo falla, la instalación no se toca.
2. Detiene el sistema.
3. **Respalda la base**.
4. Guarda la versión actual en `app-anterior` y coloca la nueva.
5. Inicia el sistema y comprueba que responda.

Si la nueva versión trae cambios en la base de datos, se aplican solos al iniciar (migraciones).

**Revertir:** `herramientas\revertir.bat` vuelve a `app-anterior`. Si esa versión había cambiado la base de datos, además
hay que restaurar el respaldo `antes-de-actualizar`.

**Restaurar un respaldo:** `herramientas\restaurar.bat`. El script:
1. Detiene el sistema y muestra la lista de respaldos.
2. Comprueba que la copia elegida esté sana y pide escribir `SI`.
3. Guarda la base actual como `antes-de-restaurar`, para poder deshacer.
4. Coloca el respaldo, verifica que tenga las mismas marcas y lo anota en la auditoría.
5. Vuelve a iniciar el sistema.

**No copie el archivo a mano sobre `asistencia.sqlite`.** Si el sistema se cerró de golpe quedan los archivos `-wal` y `-shm`, y
SQLite vuelve a aplicar los cambios viejos sobre el respaldo sin avisar ([ADR-008](decisiones/ADR-008-restauracion-y-migraciones.md)).

## 4. Inicio automático, acceso y nombre

| Qué | Cómo | ¿Requiere administrador? |
|---|---|---|
| Que se inicie al entrar a Windows | Archivo en la carpeta *Inicio* del usuario (`activar-inicio-automatico.bat`) | No |
| Abrirlo como una aplicación | Acceso directo que abre Microsoft Edge en modo aplicación, sin barra de direcciones (`abrir.bat`) | No |
| Entrar como `http://controlinterno` en vez de `127.0.0.1:3000` | Línea en el archivo `hosts` de Windows (`agregar-nombre-local.bat`) y `NOMBRE_LOCAL=controlinterno` en `config.env`. Con `PUERTO=80` desaparece también el `:3000` | **Sí: lo ejecuta TI** |
| HTTPS (`https://`) | No es necesario: el sistema solo escucha en la propia PC (`127.0.0.1`), así que los datos no pasan por la red. Requeriría un certificado instalado por TI | Sí |

Para la Srta., el uso queda así: enciende la PC, el sistema arranca solo y abre el ícono **Control de asistencia**.

## 5. PCs con Windows bloqueado

Pídale a TI solo lo que no se puede hacer como usuario normal:

| Tarea | Usuario normal | TI |
|---|---|---|
| Node.js | Sí, con el ZIP portable de nodejs.org descomprimido en `C:\ControlAsistencia\node` | O instalarlo con el instalador .msi |
| Copiar el programa, crear accesos, inicio automático | Sí | — |
| Nombre `controlinterno` | No | `agregar-nombre-local.bat` como administrador |
| Excluir la carpeta del antivirus (si bloquea `node.exe`) | No | Sí |
| MySQL (solo si se elige ese motor) | No | Instalación del servicio |
| Cifrado del disco (BitLocker) | No | Recomendado para la PC de producción |

Si `C:\` no permite crear carpetas, se instala en el perfil del usuario: `instalar.bat "%USERPROFILE%\ControlAsistencia"`.

## 6. Base de datos y respaldos

En producción se usa **SQLite**: toda la base es un solo archivo, `datos\asistencia.sqlite`. No hay servicio que instalar ni contraseña de base que administrar ([ADR-006](decisiones/ADR-006-motor-en-produccion.md)).

| Respaldo | Cuándo | Dónde |
|---|---|---|
| Diario automático | Al iniciar y cada 3 h, si no hay uno del día. Se conservan 30 | `datos\respaldos\` |
| Antes de actualizar | Lo hace `actualizar.bat` | `datos\respaldos\` |
| Antes de cambiar la estructura de la base | Automático al iniciar una versión nueva | `datos\respaldos\` |
| Antes de restaurar | Lo hace `restaurar.bat` | `datos\respaldos\` |
| Manual | `herramientas\respaldar.bat` | `datos\respaldos\` |
| **Fuera de la PC** | Semanal | USB del área o carpeta de red **autorizada por TI**. En USB, comprimido con contraseña (7-Zip, AES-256) |

### Verificar el historial
En *Historial y cambios → Registro de acciones* se ve si alguien alteró el historial. También por comando, desde `app\backend`:
```bat
node src\cli.js verificar-auditoria
```
Los respaldos son el testigo de esta verificación ([ADR-011](decisiones/ADR-011-historial-encadenado.md)): no los borre a mano.

## 7. ¿Centralizar la base o subirla a Git?

**No a Git, ni siquiera cifrada** ([ADR-007](decisiones/ADR-007-datos-reales-fuera-de-git.md)). Las razones:
- **Los datos son personales y, en parte, sensibles.** DNI, nombres y asistencia son datos personales. Los descansos médicos son datos de salud, que la Ley N.° 29733 trata como sensibles. GitHub es un servicio en el extranjero: subirlos sería una transferencia que la entidad no ha autorizado.
- **Git guarda todo para siempre.** Cada versión del archivo queda en el historial. Si algún día se filtra la clave, quedan expuestas todas las versiones a la vez, y una clave compartida entre practicantes que se van termina filtrándose.
- **Git no sirve para un archivo de base de datos.** Dos personas no pueden "fusionar" un `.sqlite`: el último que sube pisa al otro.

**Y no hace falta centralizar.** Hay una sola usuaria, que importa en una sola PC. El problema de reportes subidos en varias PCs con versiones distintas desaparece si se respeta esta regla: **los reportes del SIGA solo se importan en la PC de producción**. La PC de pruebas y las laptops trabajan con datos ficticios.

Si en el futuro se necesitara usar el sistema desde varias PCs, la solución correcta es instalar MySQL en un servidor de la red con TI. El sistema ya lo soporta: `MOTOR_BD=mysql`.

**Para revisar un problema con datos parecidos a los reales:**
1. En producción, ejecutar `herramientas\exportar-anonimizado.bat`. Genera una copia con las mismas marcas y reglas, pero los DNI cambian a `90000001…`, los nombres a `TRABAJADOR 001…` y no lleva notas ni auditoría.
2. Llevar esa copia en USB.
3. En la laptop, copiarla como `backend\datos\demo.sqlite`.
4. Ejecutar `npm run demo` e ingresar con `demo / demo1234`.

## 8. Lista de verificación antes de pasar a producción
- [ ] El Release se instaló en la **PC de pruebas** con `instalar.bat` o `actualizar.bat` sin errores.
- [ ] `herramientas\version.bat` muestra la versión nueva.
- [ ] Modo demo: iniciar sesión, importar los archivos de `app\datos-demo\para-probar`, abrir un trabajador, guardar un ajuste, exportar CSV.
- [ ] Tras reiniciar la PC, el sistema arranca solo y el acceso del escritorio lo abre.
- [ ] En producción: existe el respaldo `antes-de-actualizar` y la Srta. ve sus datos de siempre.
- [ ] Se anotó en el Release qué cambió y en qué fecha se instaló.

## 9. MySQL (opcional)
Con `MOTOR_BD=mysql` y los datos `MYSQL_*` en `config.env`, más `npm install` dentro de `app\backend` para instalar `mysql2`.
El script de creación está en `database/esquema-mysql.sql`.

Con MySQL, los respaldos se hacen con `mysqldump`:
```bat
"C:\Program Files\MySQL\MySQL Server 8.0\bin\mysqldump.exe" -u control_asistencia -p control_asistencia > respaldo.sql
```
**Este camino todavía no se probó en una instalación real.**
