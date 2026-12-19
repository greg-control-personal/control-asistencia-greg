import { cargarConfig } from './config.js';
import { crearAplicacion } from './aplicacion.js';
import { cargarDemo, cargarExpo } from './demo.js';
import { programarRespaldoDiario } from './respaldo.js';

const cfg = cargarConfig();
const { servidor, servicios } = await crearAplicacion(cfg);
if (cfg.modo === 'demo') { await cargarDemo(servicios); if (cfg.expo) await cargarExpo(servicios); }
else {
  const n = await servicios.db.get('SELECT COUNT(*) AS n FROM usuario');
  if (Number(n.n) === 0) console.warn('\n⚠  No hay usuarios. Cree uno con:  node src/cli.js crear-usuario <usuario> "<Nombre completo>"\n');
  programarRespaldoDiario(servicios.db, cfg);
}
servidor.on('error', (e) => {
  if (e.code === 'EADDRINUSE') console.error(`El puerto ${cfg.puerto} ya está en uso: probablemente el sistema ya está abierto. Abra http://${cfg.host}:${cfg.puerto}`);
  else console.error(e);
  process.exit(1);
});
servidor.listen(cfg.puerto, cfg.host, () => {
  console.log(`\nControl Interno de Asistencia v${cfg.version} — modo ${cfg.modo.toUpperCase()} (${cfg.motor}, datos en ${cfg.motor === 'sqlite' ? cfg.sqlite : cfg.mysql.database})`);
  console.log(`Abra en el navegador: http://${cfg.host === '0.0.0.0' ? 'localhost' : cfg.host}:${cfg.puerto}`);
  if (cfg.modo === 'demo') console.log('Usuario de demostración: demo  ·  Contraseña: demo1234  (datos ficticios)\n');
});
