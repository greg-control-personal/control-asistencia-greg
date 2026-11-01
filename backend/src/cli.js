// Herramientas de administración. Uso: node src/cli.js <comando> [argumentos]
import { ahora, hoyLocal } from './tiempo.js';
import readline from 'node:readline';
import path from 'node:path';
import { cargarConfig } from './config.js';
import { abrirBD } from './db/index.js';
import { aplicarMigraciones, versionEsquema } from './db/migraciones.js';
import { crearServicioSeguridad } from './modulos/seguridad/servicio.js';
import { sembrar } from './semilla.js';
import { respaldar } from './respaldo.js';
import { exportarAnonimizado } from './anonimizar.js';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const [cmd, a1, a2] = args;
const cfg = cargarConfig();
const preguntar = (texto) => new Promise((res) => {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  rl.question(texto, (r) => { rl.close(); res(r); });
});

if (cmd === 'esquema-mysql') {
  const { ddl } = await import('./db/esquema.js');
  console.log(ddl('mysql').map((s) => s + ';').join('\n\n'));
  process.exit(0);
}
const db = await abrirBD({ ...cfg, reiniciar: false });
await aplicarMigraciones(db); await sembrar(db);

if (cmd === 'crear-usuario' && a1) {
  const clave = await preguntar('Contraseña (mínimo 8 caracteres): ');
  await crearServicioSeguridad(db).crearUsuario(a1, a2 || a1, clave);
  console.log(`Usuario "${a1}" creado.`);
} else if (cmd === 'respaldar') {
  console.log('Respaldo creado:', await respaldar(db, cfg, a1 || 'manual'));
} else if (cmd === 'exportar-anonimizado') {
  const salida = path.resolve(a1 || path.join(cfg.datos, `anonimizado_${hoyLocal()}.sqlite`));
  console.log('Copia anonimizada:', salida, await exportarAnonimizado(db, salida));
  console.log('Para usarla en desarrollo: cópiela como backend/datos/demo.sqlite y ejecute "npm run demo" (usuario demo / demo1234).');
} else if (cmd === 'version') {
  console.log(`Programa v${cfg.version}, esquema de base de datos v${await versionEsquema(db)}, motor ${cfg.motor}`);
} else {
  console.log(`Comandos:
  crear-usuario <usuario> "<Nombre completo>"   Crea un usuario (pide la contraseña)
  respaldar [motivo]                             Copia de seguridad de la base (SQLite)
  exportar-anonimizado [archivo]                 Copia sin DNI ni nombres, para desarrollo
  version                                        Versión del programa y del esquema
  esquema-mysql                                  Script de creación para MySQL`);
}
await db.cerrar();
