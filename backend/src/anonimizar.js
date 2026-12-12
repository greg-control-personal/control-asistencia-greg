// Copia anonimizada de la base: mismas marcas, horarios y reglas, pero sin DNI, nombres ni notas.
// Sirve para que los desarrolladores reproduzcan un problema real sin sacar datos personales de la oficina.
import fs from 'node:fs';
import { abrirSqlite } from './db/sqlite.js';
import { aplicarMigraciones } from './db/migraciones.js';
import { crearServicioSeguridad } from './modulos/seguridad/servicio.js';

const quitarDocumentos = (t) => String(t ?? '').replace(/\b\d{8}\b/g, '********');

export async function exportarAnonimizado(origen, rutaSalida) {
  for (const s of ['', '-wal', '-shm']) fs.rmSync(rutaSalida + s, { force: true });
  const destino = abrirSqlite(rutaSalida);
  await aplicarMigraciones(destino);
  const trabajadores = await origen.all('SELECT * FROM trabajador ORDER BY dni');
  const mapa = new Map(trabajadores.map((t, i) => [t.dni, String(90000001 + i)]));
  const dni = (d) => mapa.get(d) || '90000000';
  const copiar = async (tabla, transformar = (f) => f, omitir = []) => {
    const filas = await origen.all(`SELECT * FROM ${tabla}`);
    await destino.run(`DELETE FROM ${tabla}`);
    for (const f of filas) {
      const g = transformar({ ...f });
      for (const k of omitir) delete g[k];
      const cols = Object.keys(g);
      await destino.run(`INSERT INTO ${tabla} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, cols.map((c) => g[c]));
    }
    return filas.length;
  };
  const resumen = {};
  // Las vacaciones (expedientes y fecha de ingreso) no se copian: ayudan a identificar al trabajador.
  await destino.tx(async () => {
    for (const t of ['grupo_control', 'feriado', 'motivo_regla', 'parametro']) resumen[t] = await copiar(t);
    resumen.trabajador = await copiar('trabajador', (f) => ({ ...f, dni: dni(f.dni), fecha_ingreso: null, nombres: `TRABAJADOR ${String([...mapa.keys()].indexOf(f.dni) + 1).padStart(3, '0')}` }));
    resumen.marcacion = await copiar('marcacion', (f) => ({ ...f, dni: dni(f.dni), motivo: quitarDocumentos(f.motivo) }), ['id']);
    resumen.importacion = await copiar('importacion', (f) => ({ ...f, dni: dni(f.dni), usuario: 'anonimo', archivo: `reporte_${f.tipo.toLowerCase()}_${dni(f.dni)}.xls` }));
    resumen.cambio_importacion = await copiar('cambio_importacion', (f) => ({ ...f, dni: dni(f.dni), motivo: quitarDocumentos(f.motivo) }), ['id']);
    resumen.dia_siga = await copiar('dia_siga', (f) => ({ ...f, dni: dni(f.dni) }));
    resumen.ajuste_dia = await copiar('ajuste_dia', (f) => ({ ...f, dni: dni(f.dni), nota: '(nota anonimizada)', usuario: 'anonimo' }));
  });
  await crearServicioSeguridad(destino).crearUsuario('demo', 'Usuaria de demostración', 'demo1234');
  await destino.cerrar();
  return resumen;
}
