// Arma el paquete de instalación para Windows: dist/control-asistencia-v<versión>(.zip)
// Requiere haber compilado la interfaz (frontend: npm run build).
// Con --con-node incluye el node.exe de esta PC (solo en Windows), para instalar en equipos sin Node.js ni permisos.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { RAIZ, VERSION } from '../src/config.js';

const PROYECTO = path.join(RAIZ, '..');
const nombre = `control-asistencia-v${VERSION}`;
const dist = path.join(PROYECTO, 'dist');
const destino = path.join(dist, nombre);
if (!fs.existsSync(path.join(RAIZ, 'public', 'app.js'))) { console.error('Falta compilar la interfaz: cd frontend && npm run build'); process.exit(1); }

fs.rmSync(destino, { recursive: true, force: true });
const copiar = (de, a) => fs.cpSync(path.join(PROYECTO, de), path.join(destino, a), { recursive: true });
copiar('backend/src', 'app/backend/src');
copiar('backend/public', 'app/backend/public');
copiar('backend/package.json', 'app/backend/package.json');
copiar('backend/.env.example', 'app/backend/.env.example');
copiar('datos-demo', 'app/datos-demo');
copiar('instalacion/windows/herramientas', 'herramientas');
copiar('instalacion/windows/instalar.bat', 'instalar.bat');
copiar('instalacion/windows/actualizar.bat', 'actualizar.bat');
// cmd.exe necesita CRLF; si el paquete se arma en Linux los archivos podrían venir con LF
for (const f of fs.readdirSync(destino, { recursive: true }).filter((f) => /\.(bat|vbs|plantilla)$/.test(f))) {
  const ruta = path.join(destino, f); fs.writeFileSync(ruta, fs.readFileSync(ruta, 'utf8').replace(/\r?\n/g, '\r\n'));
}
if (process.argv.includes('--con-node')) {
  if (process.platform !== 'win32') { console.error('--con-node solo funciona al empaquetar en Windows'); process.exit(1); }
  fs.mkdirSync(path.join(destino, 'node')); fs.copyFileSync(process.execPath, path.join(destino, 'node', 'node.exe'));
}
fs.writeFileSync(path.join(destino, 'LEAME.txt'), [
  `Sistema de Control Interno de Asistencia v${VERSION}`,
  '',
  'PRIMERO: descomprima todo el ZIP en una carpeta. No abra los .bat desde dentro del ZIP.',
  '',
  'Primera instalacion:  doble clic en instalar.bat',
  'Version nueva:        doble clic en actualizar.bat',
  'Probar con datos ficticios (PC de pruebas):  herramientas\\iniciar-demo.bat',
  'Volver a un respaldo (ya instalado):         herramientas\\restaurar.bat',
  '',
  'Requiere Node.js 22.13 o superior (si el paquete trae la carpeta "node", ya esta incluido). Si no se puede instalar, descomprima el ZIP de Node.js para Windows en una carpeta "node" junto a este archivo antes de instalar.',
  'Guia completa: docs/despliegue.md en el repositorio.',
].join('\r\n'));

const zip = path.join(dist, `${nombre}.zip`);
fs.rmSync(zip, { force: true });
try {
  if (process.platform === 'win32') execFileSync('powershell', ['-NoProfile', '-Command', `Compress-Archive -Path '${destino}' -DestinationPath '${zip}'`]);
  else execFileSync('zip', ['-qr', zip, nombre], { cwd: dist });
  console.log('Paquete listo:', zip);
} catch {
  console.log('Carpeta lista (comprímala manualmente):', destino);
}
