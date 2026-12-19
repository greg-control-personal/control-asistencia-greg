// Sueldos y descuento referencial del mes (ADR-013). Los sueldos son datos personales: no salen en la copia anonimizada.
import { ahora } from '../../tiempo.js';
import { ErrorHttp } from '../../http/enrutador.js';
import { BASES, sueldoVigente, diasLaborables, descuentoDelMes } from './motor.js';

const MES = /^\d{4}-(0[1-9]|1[0-2])$/;
const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const limites = (mes) => {
  const [a, m] = mes.split('-').map(Number);
  return [`${mes}-01`, `${mes}-${String(new Date(Date.UTC(a, m, 0)).getUTCDate()).padStart(2, '0')}`];
};

export function crearServicioDescuentos(db, asistencia, reglas, auditoria) {
  const base = async () => (await db.get("SELECT valor FROM parametro WHERE clave = 'descuento_base'"))?.valor === 'laborables' ? 'laborables' : '30';
  return {
    async sueldos() {
      return db.all(`SELECT s.*, t.nombres FROM trabajador_sueldo s LEFT JOIN trabajador t ON t.dni = s.dni ORDER BY t.nombres, s.vigente_desde DESC`);
    },
    async registrarSueldo({ dni, monto, vigente_desde, nota }, usuario) {
      if (!(await db.get('SELECT dni FROM trabajador WHERE dni = ?', [dni || '']))) throw new ErrorHttp(400, 'Elija un trabajador del padrón');
      const n = Number(monto);
      if (!Number.isFinite(n) || n <= 0 || n > 100000) throw new ErrorHttp(400, 'El sueldo debe ser un monto mayor que cero');
      if (!FECHA.test(vigente_desde || '') || Number.isNaN(Date.parse(vigente_desde))) throw new ErrorHttp(400, 'Indique desde cuándo rige el sueldo');
      await db.tx(async (t) => {
        await t.run('DELETE FROM trabajador_sueldo WHERE dni = ? AND vigente_desde = ?', [dni, vigente_desde]);
        const r = await t.run('INSERT INTO trabajador_sueldo (dni, monto, vigente_desde, nota, creado_por, creado_en) VALUES (?,?,?,?,?,?)',
          [dni, Math.round(n * 100) / 100, vigente_desde, (nota || '').trim(), usuario, ahora()]);
        // El historial no guarda el monto: basta con saber que se registró y desde cuándo rige
        await auditoria.registrar(usuario, 'SUELDO_REGISTRADO', { id: r.id, dni, vigente_desde }, t);
      });
    },
    async quitarSueldo(id, usuario) {
      const s = await db.get('SELECT * FROM trabajador_sueldo WHERE id = ?', [id]);
      if (!s) throw new ErrorHttp(404, 'Sueldo no encontrado');
      await db.tx(async (t) => {
        await t.run('DELETE FROM trabajador_sueldo WHERE id = ?', [id]);
        await auditoria.registrar(usuario, 'SUELDO_QUITADO', { id, dni: s.dni, vigente_desde: s.vigente_desde }, t);
      });
    },
    async parametros() { return { base: await base(), bases: BASES }; },
    async guardarBase(valor, usuario) {
      if (!BASES[valor]) throw new ErrorHttp(400, 'Base de cálculo inválida');
      await db.tx(async (t) => {
        await t.run("DELETE FROM parametro WHERE clave = 'descuento_base'");
        await t.run("INSERT INTO parametro (clave, valor) VALUES ('descuento_base', ?)", [String(valor)]);
        await auditoria.registrar(usuario, 'DESCUENTO_BASE', { base: valor }, t);
      });
    },
    /** Descuento referencial de cada trabajador con cálculo automático en el mes. */
    async delMes(mes) {
      if (!MES.test(mes || '')) throw new ErrorHttp(400, 'Mes inválido');
      const [desde, hasta] = limites(mes);
      const [b, { ctx }, sueldos] = await Promise.all([base(), reglas.contexto(), db.all('SELECT dni, monto, vigente_desde FROM trabajador_sueldo')]);
      const porDni = new Map(); for (const s of sueldos) { if (!porDni.has(s.dni)) porDni.set(s.dni, []); porDni.get(s.dni).push({ ...s, monto: Number(s.monto) }); }
      const filas = [];
      for (const r of await asistencia.porTrabajador(desde, hasta)) {
        if (!r.saldo || !r.dias.length) continue;
        const s = sueldoVigente(porDni.get(r.trabajador.dni) || [], hasta);
        const d = descuentoDelMes(r.saldo, s?.monto ?? null, r.grupo, { base: b, laborables: diasLaborables(mes, r.grupo, ctx.feriados) });
        filas.push({ dni: r.trabajador.dni, nombres: r.trabajador.nombres, grupo: r.trabajador.grupo, cerrado: r.saldo.cerrado, ...d });
      }
      const suma = (k) => Math.round(filas.reduce((a, f) => a + (f[k] || 0), 0) * 100) / 100;
      return { mes, base: b, trabajadores: filas, sinSueldo: filas.filter((f) => f.sueldo === null).length,
        totales: { tardanza_monto: suma('tardanza_monto'), horas_monto: suma('horas_monto'), faltas_monto: suma('faltas_monto'), total: suma('total'),
          tardanza_min: suma('tardanza_min'), horas_min: suma('horas_min'), faltas: suma('faltas') } };
    },
  };
}
