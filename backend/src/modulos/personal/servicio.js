import { ahora, hoyLocal } from '../../tiempo.js';
import { ErrorHttp } from '../../http/enrutador.js';

export const SITUACIONES = ['NOMBRADO', 'CAS INDETERMINADO', 'CAS', 'CAS TRANSITORIO', 'DESTACADO', 'CONTRATADO (FUNCIONAMIENTO)', 'EX-EMPLEADO', 'POR DEFINIR'];

export function crearServicioPersonal(db, auditoria) {
  return {
    async listar() {
      return db.all(`SELECT t.dni, t.nombres, t.situacion_laboral, t.unidad, t.grupo, t.estado, t.fecha_ingreso,
        (SELECT COUNT(*) FROM marcacion m WHERE m.dni = t.dni) AS marcas,
        (SELECT MAX(m.fecha) FROM marcacion m WHERE m.dni = t.dni) AS ultima_marca
        FROM trabajador t ORDER BY t.nombres`);
    },
    async obtener(dni) {
      const t = await db.get('SELECT * FROM trabajador WHERE dni = ?', [dni]);
      if (!t) throw new ErrorHttp(404, 'Trabajador no encontrado');
      return t;
    },
    async guardar(t, usuario) {
      const dni = String(t.dni || '').trim();
      if (!/^\d{8}$/.test(dni)) throw new ErrorHttp(400, 'El DNI debe tener 8 dígitos');
      if (!t.nombres?.trim()) throw new ErrorHttp(400, 'Los nombres son obligatorios');
      const ingreso = t.fecha_ingreso || null;
      if (ingreso && (!/^\d{4}-\d{2}-\d{2}$/.test(ingreso) || Number.isNaN(Date.parse(ingreso)) || ingreso > hoyLocal())) throw new ErrorHttp(400, 'La fecha de ingreso no es válida');
      const estado = t.grupo ? (t.estado === 'INACTIVO' ? 'INACTIVO' : 'ACTIVO') : 'PENDIENTE';
      const valores = [t.nombres.trim().toUpperCase(), t.situacion_laboral || 'POR DEFINIR', t.unidad || '', t.grupo || null, estado];
      const existe = await db.get('SELECT dni FROM trabajador WHERE dni = ?', [dni]);
      await db.tx(async (tx) => {
        if (existe) await tx.run('UPDATE trabajador SET nombres=?, situacion_laboral=?, unidad=?, grupo=?, estado=? WHERE dni=?', [...valores, dni]);
        else await tx.run('INSERT INTO trabajador (nombres, situacion_laboral, unidad, grupo, estado, dni, creado_en) VALUES (?,?,?,?,?,?,?)',
          [...valores, dni, ahora()]);
        // Si la petición no trae el dato, se conserva el que había
        if (t.fecha_ingreso !== undefined) await tx.run('UPDATE trabajador SET fecha_ingreso = ? WHERE dni = ?', [ingreso, dni]);
        await auditoria.registrar(usuario, existe ? 'TRABAJADOR_EDITADO' : 'TRABAJADOR_CREADO', { dni, grupo: t.grupo, situacion: t.situacion_laboral, ingreso: t.fecha_ingreso }, tx);
      });
    },
    /** Si el DNI no existe, se crea como pendiente de clasificar (sin grupo no se calcula). */
    async asegurar(t, dni, nombres, unidad) {
      const existe = await t.get('SELECT dni FROM trabajador WHERE dni = ?', [dni]);
      if (existe) return false;
      await t.run('INSERT INTO trabajador (dni, nombres, situacion_laboral, unidad, grupo, estado, creado_en) VALUES (?,?,?,?,?,?,?)',
        [dni, nombres, 'POR DEFINIR', unidad || '', null, 'PENDIENTE', ahora()]);
      return true;
    },
  };
}
