// Papeletas firmadas por el jefe inmediato y decisión mensual sobre las horas por regularizar (ADR-013).
// Una papeleta no se borra: se anula con un motivo, y las dos cosas quedan en el historial.
import { ahora, hoyLocal } from '../../tiempo.js';
import { ErrorHttp } from '../../http/enrutador.js';
import { TIPOS, A_CUENTA } from './motor.js';

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const MES = /^\d{4}-(0[1-9]|1[0-2])$/;
export const DECISIONES = { RECUPERAR: 'Se recuperan', DESCONTAR: 'Se descuentan' };

export function crearServicioPapeletas(db, auditoria) {
  const existente = async (id) => {
    const p = await db.get('SELECT * FROM papeleta WHERE id = ?', [id]);
    if (!p) throw new ErrorHttp(404, 'Papeleta no encontrada');
    return p;
  };
  return {
    async listar({ desde, hasta, dni } = {}) {
      if (!FECHA.test(desde || '') || !FECHA.test(hasta || '')) throw new ErrorHttp(400, 'Rango de fechas inválido');
      return db.all(`SELECT p.*, t.nombres FROM papeleta p LEFT JOIN trabajador t ON t.dni = p.dni
        WHERE p.fecha BETWEEN ? AND ? ${dni ? 'AND p.dni = ?' : ''} ORDER BY p.fecha DESC, p.desde`, dni ? [desde, hasta, dni] : [desde, hasta]);
    },
    async registrar(p, usuario) {
      const t = await db.get('SELECT dni FROM trabajador WHERE dni = ?', [p.dni || '']);
      if (!t) throw new ErrorHttp(400, 'Elija un trabajador del padrón');
      if (!FECHA.test(p.fecha || '') || Number.isNaN(Date.parse(p.fecha))) throw new ErrorHttp(400, 'La fecha no es válida');
      if (!TIPOS[p.tipo]) throw new ErrorHttp(400, 'Tipo de papeleta inválido');
      if (!HORA.test(p.desde || '') || !HORA.test(p.hasta || '') || p.desde >= p.hasta) throw new ErrorHttp(400, 'Indique la hora de inicio y de fin (la de fin, después)');
      if (p.tipo === 'PERMISO' && !A_CUENTA[p.a_cuenta]) throw new ErrorHttp(400, 'Indique a cuenta de qué va el permiso');
      if (!p.autoriza?.trim()) throw new ErrorHttp(400, 'Indique el jefe inmediato que autoriza');
      const fila = { dni: t.dni, fecha: p.fecha, tipo: p.tipo, desde: p.desde, hasta: p.hasta, a_cuenta: p.tipo === 'PERMISO' ? p.a_cuenta : null,
        autoriza: p.autoriza.trim().slice(0, 120), documento: (p.documento || '').trim().slice(0, 40), nota: (p.nota || '').trim() };
      return db.tx(async (tx) => {
        const r = await tx.run(`INSERT INTO papeleta (dni, fecha, tipo, desde, hasta, a_cuenta, autoriza, documento, nota, anulada, creado_por, creado_en)
          VALUES (?,?,?,?,?,?,?,?,?,0,?,?)`, [...Object.values(fila), usuario, ahora()]);
        await auditoria.registrar(usuario, 'PAPELETA_REGISTRADA', { id: r.id, ...fila }, tx);
        return { id: r.id };
      });
    },
    async anular(id, motivo, usuario) {
      const p = await existente(id);
      if (Number(p.anulada)) throw new ErrorHttp(400, 'La papeleta ya está anulada');
      if (!motivo?.trim()) throw new ErrorHttp(400, 'Escriba el motivo de la anulación');
      await db.tx(async (t) => {
        await t.run('UPDATE papeleta SET anulada = 1, motivo_anulacion = ? WHERE id = ?', [motivo.trim(), p.id]);
        await auditoria.registrar(usuario, 'PAPELETA_ANULADA', { id: p.id, dni: p.dni, fecha: p.fecha, tipo: p.tipo, motivo: motivo.trim() }, t);
      });
    },
    /** Para el cálculo: fecha -> [papeletas vigentes] */
    async porFecha(dni, desde, hasta) {
      const filas = await db.all('SELECT * FROM papeleta WHERE dni = ? AND fecha BETWEEN ? AND ? AND anulada = 0 ORDER BY desde', [dni, desde, hasta]);
      const m = new Map();
      for (const f of filas) { if (!m.has(f.fecha)) m.set(f.fecha, []); m.get(f.fecha).push(f); }
      return m;
    },
    async decision(dni, mes) {
      return (await db.get('SELECT decision, nota, usuario, creado_en FROM regularizacion WHERE dni = ? AND mes = ?', [dni, mes])) || null;
    },
    async decidir(dni, mes, { decision, nota }, usuario) {
      if (!MES.test(mes || '')) throw new ErrorHttp(400, 'Mes inválido');
      if (decision !== null && !DECISIONES[decision]) throw new ErrorHttp(400, 'Decisión inválida');
      if (!(await db.get('SELECT dni FROM trabajador WHERE dni = ?', [dni]))) throw new ErrorHttp(404, 'Trabajador no encontrado');
      await db.tx(async (t) => {
        await t.run('DELETE FROM regularizacion WHERE dni = ? AND mes = ?', [dni, mes]);
        if (decision) await t.run('INSERT INTO regularizacion (dni, mes, decision, nota, usuario, creado_en) VALUES (?,?,?,?,?,?)', [dni, mes, decision, (nota || '').trim(), usuario, ahora()]);
        await auditoria.registrar(usuario, 'REGULARIZACION', { dni, mes, decision, nota: nota || '' }, t);
      });
    },
    /** El mes terminó: ya no se puede recuperar en él. */
    mesCerrado: (mes) => mes < hoyLocal().slice(0, 7),
  };
}
