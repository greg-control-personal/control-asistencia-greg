import { categoriaMotivo } from '../asistencia/motor.js';

export function crearServicioIncidencias(db, reglas) {
  return {
    /** Motivos de marcas manuales tal como se escribieron en el SIGA, con su categoría según el catálogo. */
    async motivos(desde, hasta) {
      const filas = await db.all(`SELECT motivo, COUNT(*) AS marcas, COUNT(DISTINCT dni) AS trabajadores, MIN(fecha) AS primera, MAX(fecha) AS ultima
        FROM marcacion WHERE manual = 1 AND fecha BETWEEN ? AND ? GROUP BY motivo ORDER BY marcas DESC`, [desde, hasta]);
      const reglasMotivo = await reglas.reglasMotivo();
      return filas.map((f) => ({ ...f, marcas: Number(f.marcas), trabajadores: Number(f.trabajadores), categoria: categoriaMotivo(f.motivo, reglasMotivo) || 'SIN MOTIVO' }));
    },
    async marcasManuales(desde, hasta) {
      const filas = await db.all(`SELECT m.dni, t.nombres, m.fecha, m.hora, m.motivo FROM marcacion m LEFT JOIN trabajador t ON t.dni = m.dni
        WHERE m.manual = 1 AND m.fecha BETWEEN ? AND ? ORDER BY m.fecha DESC, m.hora`, [desde, hasta]);
      const reglasMotivo = await reglas.reglasMotivo();
      return filas.map((f) => ({ ...f, categoria: categoriaMotivo(f.motivo, reglasMotivo) || 'SIN MOTIVO' }));
    },
  };
}
