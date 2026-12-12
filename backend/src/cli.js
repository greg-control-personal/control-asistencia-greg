// Herramientas de administración. Uso: node src/cli.js <comando> [argumentos]
import readline from 'node:readline';
import path from 'node:path';
import { hoyLocal } from './tiempo.js';
import { cargarConfig } from './config.js';
import { abrirBD } from './db/index.js';
import { versionEsquema } from './db/migraciones.js';
import { prepararBase } from './db/preparar.js';
import { crearServicioSeguridad } from './modulos/seguridad/servicio.js';
import { respaldar } from './respaldo.js';
import { listarRespaldos, revisarRespaldo, restaurar } from './restaurar.js';
import { exportarAnonimizado } from './anonimizar.js';
import { crearServicioAuditoria } from './modulos/auditoria/servicio.js';

const AYUDA = `Comandos:
  crear-usuario <usuario> "<Nombre completo>"   Crea un usuario (pide la contraseña)
  respaldar [motivo]                             Copia de seguridad de la base (SQLite)
  respaldos                                      Lista los respaldos disponibles
  restaurar [número o archivo]                   Vuelve a un respaldo (el sistema debe estar cerrado)
  verificar-auditoria                            Comprueba que nadie haya alterado el historial
  exportar-anonimizado [archivo]                 Copia sin DNI ni nombres, para desarrollo
  esperar [segundos]                             Espera a que el sistema responda
  version                                        Versión del programa y del esquema
  esquema-mysql                                  Script de creación para MySQL`;

const [cmd, a1, a2] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const cfg = cargarConfig();
const preguntar = (texto) => new Promise((res) => {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  rl.on('close', () => res('')); // sin respuesta (entrada cerrada o Ctrl+C)
  rl.question(texto, (r) => { res(r); rl.close(); });
});
const conBase = async (fn) => {
  const db = await abrirBD({ ...cfg, reiniciar: false });
  try { await prepararBase(db, cfg); return await fn(db); } finally { await db.cerrar(); }
};
const mostrarRespaldos = (lista) => lista.forEach((r, i) => console.log(`${String(i + 1).padStart(4)}. ${r.fecha || r.nombre}   ${r.motivo.padEnd(22)} ${r.kb} KB`));

const COMANDOS = {
  async 'crear-usuario'() {
    if (!a1) throw new Error('Falta el nombre de usuario');
    const clave = await preguntar('Contraseña (mínimo 8 caracteres): ');
    await conBase(async (db) => {
      if (await db.get('SELECT id FROM usuario WHERE usuario = ?', [a1])) throw new Error(`Ya existe el usuario "${a1}"`);
      await crearServicioSeguridad(db).crearUsuario(a1, a2 || a1, clave);
    });
    console.log(`Usuario "${a1}" creado.`);
  },
  // Lo usa instalar.bat para no pedir otra vez el usuario al reinstalar. Código de salida 1 si no hay ninguno.
  'hay-usuarios': () => conBase(async (db) => { if (!Number((await db.get('SELECT COUNT(*) AS n FROM usuario')).n)) process.exitCode = 1; }),
  respaldar: () => conBase(async (db) => console.log('Respaldo creado:', await respaldar(db, cfg, a1 || 'manual'))),
  respaldos() {
    const lista = listarRespaldos(cfg);
    if (lista.length) mostrarRespaldos(lista); else console.log('Todavía no hay respaldos en', cfg.respaldos);
  },
  async restaurar() {
    if (cfg.motor !== 'sqlite') throw new Error('La restauración es solo para SQLite. Con MySQL use el cliente mysql.');
    const lista = listarRespaldos(cfg);
    let elegido = a1;
    if (!elegido) {
      if (!lista.length) throw new Error(`No hay respaldos en ${cfg.respaldos}`);
      mostrarRespaldos(lista);
      elegido = (await preguntar('Número del respaldo a restaurar (Enter para cancelar): ')).trim();
      if (!elegido) { console.log('Cancelado. No se cambió nada.'); return; }
    }
    const r = /^\d+$/.test(elegido) ? lista[Number(elegido) - 1] : lista.find((x) => x.nombre === elegido) || { ruta: path.resolve(elegido), nombre: elegido };
    if (!r) throw new Error('Ese número no está en la lista');
    const c = revisarRespaldo(r.ruta);
    console.log(`\n${r.nombre}: ${c.trabajadores} trabajadores, ${c.marcas} marcas, ${c.ajustes} ajustes.`);
    console.log('Se perderá lo registrado después de esa copia. La base actual se guarda como "antes-de-restaurar".');
    if (!process.argv.includes('--si') && (await preguntar('Escriba SI para continuar: ')).trim().toUpperCase() !== 'SI') { console.log('Cancelado. No se cambió nada.'); return; }
    const fin = await restaurar(cfg, r.ruta);
    console.log('Respaldo restaurado y verificado.', fin.previo ? `La base anterior quedó en ${path.basename(fin.previo)}` : '');
  },
  // Código de salida 1 si el historial fue alterado
  'verificar-auditoria': () => conBase(async (db) => {
    const v = await crearServicioAuditoria(db, cfg).verificar(); const r = v.respaldos;
    console.log(v.integro ? `Historial íntegro: ${v.registros} registros. Código ${v.codigo || '(vacío)'}` : `ATENCIÓN: el historial fue alterado (${v.registros} registros).`);
    for (const p of v.problemas) console.log(' -', p.mensaje);
    console.log(`Respaldos comparados: ${r.revisados} (coinciden ${r.coinciden}${r.restaurados ? `, anteriores a una restauración ${r.restaurados}` : ''}${r.sinSello ? `; sin sello por ser más antiguos ${r.sinSello}` : ''}).`);
    for (const m of r.ilegibles) console.log(' -', m);
    if (!v.integro) process.exitCode = 1;
  }),
  async esperar() {
    const limite = Date.now() + Number(a1 || 40) * 1000;
    do {
      try {
        const r = await fetch(`http://127.0.0.1:${cfg.puerto}/api/info`, { signal: AbortSignal.timeout(1500) });
        if (r.ok && (await r.json()).version) return;
      } catch { /* todavía no responde */ }
      await new Promise((ok) => setTimeout(ok, 400));
    } while (Date.now() < limite);
    process.exitCode = 1;
  },
  'exportar-anonimizado': () => conBase(async (db) => {
    const salida = path.resolve(a1 || path.join(cfg.datos, `anonimizado_${hoyLocal()}.sqlite`));
    console.log('Copia anonimizada:', salida, await exportarAnonimizado(db, salida));
    console.log('Para usarla en desarrollo: cópiela como backend/datos/demo.sqlite y ejecute "npm run demo" (usuario demo / demo1234).');
  }),
  version: () => conBase(async (db) => console.log(`Programa v${cfg.version}, esquema de base de datos v${await versionEsquema(db)}, motor ${cfg.motor}`)),
  async 'esquema-mysql'() {
    const { ddl } = await import('./db/esquema.js');
    console.log(ddl('mysql').map((s) => s + ';').join('\n\n'));
  },
};

if (!COMANDOS[cmd]) console.log(AYUDA);
else {
  try { await COMANDOS[cmd](); } catch (e) { console.error('\nERROR:', e.message); process.exitCode = 1; }
  process.stdin.destroy(); // si se hizo una pregunta, la entrada abierta impediría que el proceso termine
}
