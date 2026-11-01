// Compila la interfaz y la deja en backend/public, desde donde la sirve el servidor.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = path.dirname(fileURLToPath(import.meta.url));
const salida = path.join(aqui, '..', 'backend', 'public');
const extra = (process.env.NODE_PATH || '').split(path.delimiter).filter(Boolean);
async function cargarEsbuild() {
  try { return await import('esbuild'); } catch { /* se busca en NODE_PATH */ }
  for (const d of extra) { const p = path.join(d, 'esbuild', 'lib', 'main.js'); if (fs.existsSync(p)) return import(p); }
  throw new Error('No se encontró esbuild. Ejecute "npm install" en la carpeta frontend.');
}
const esbuild = await cargarEsbuild();
const vigilar = process.argv.includes('--vigilar');

fs.mkdirSync(salida, { recursive: true });
fs.copyFileSync(path.join(aqui, 'src', 'index.html'), path.join(salida, 'index.html'));
const opciones = {
  entryPoints: [path.join(aqui, 'src', 'main.jsx')], bundle: true, outdir: salida, entryNames: 'app',
  jsx: 'automatic', minify: !vigilar, sourcemap: vigilar, target: ['chrome110', 'edge110', 'firefox115'],
  define: { 'process.env.NODE_ENV': vigilar ? '"development"' : '"production"' }, nodePaths: extra, logLevel: 'info',
};
if (vigilar) { const ctx = await (esbuild.default || esbuild).context(opciones); await ctx.watch(); console.log('Vigilando cambios…'); }
else await (esbuild.default || esbuild).build(opciones);
