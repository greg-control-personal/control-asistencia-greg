// Llamados de atención por tardanzas acumuladas en el mes (ADR-013).
// El sistema propone a quién corresponde; la responsable genera el memorando, lo entrega y deja constancia. No se envían correos:
// el sistema trabaja sin internet, así que el memorando se imprime o se adjunta a mano.
import { ahora } from '../../tiempo.js';
import { ErrorHttp } from '../../http/enrutador.js';

const MES = /^\d{4}-(0[1-9]|1[0-2])$/;
const limites = (mes) => {
  const [a, m] = mes.split('-').map(Number);
  return [`${mes}-01`, `${mes}-${String(new Date(Date.UTC(a, m, 0)).getUTCDate()).padStart(2, '0')}`];
};
export const ESTADOS_LLAMADO = ['GENERADO', 'ENTREGADO', 'ANULADO'];

/** Tardanzas que cuentan para el llamado: las que se descuentan (una tardanza cubierta por permiso del jefe no cuenta). Función pura. */
export function tardanzasDelMes(dias) {
  return dias.filter((d) => d.deuda_tardanza_min > 0)
    .map((d) => ({ fecha: d.fecha, ingreso: d.marcas[0]?.hora || '', minutos: d.tardanza_min }));
}

export function crearServicioLlamados(db, asistencia, reglas, auditoria) {
  const umbral = async () => (await reglas.parametros()).llamado_umbral_tardanzas;
  const activos = async (mes) => new Map((await db.all("SELECT * FROM llamado_atencion WHERE mes = ? AND estado <> 'ANULADO'", [mes])).map((l) => [l.dni, l]));
  const existente = async (id) => {
    const l = await db.get('SELECT l.*, t.nombres, t.unidad, t.situacion_laboral FROM llamado_atencion l LEFT JOIN trabajador t ON t.dni = l.dni WHERE l.id = ?', [id]);
    if (!l) throw new ErrorHttp(404, 'Llamado no encontrado');
    return { ...l, detalle: JSON.parse(l.detalle || '[]') };
  };
  return {
    /** Trabajadores que llegaron al límite de tardanzas en el mes, con su llamado si ya se generó. */
    async delMes(mes) {
      if (!MES.test(mes || '')) throw new ErrorHttp(400, 'Mes inválido');
      const [desde, hasta] = limites(mes); const limite = await umbral(); const hechos = await activos(mes);
      const filas = [];
      for (const { trabajador: t, dias } of await asistencia.porTrabajador(desde, hasta)) {
        const tard = tardanzasDelMes(dias);
        if (tard.length < limite && !hechos.has(t.dni)) continue;
        const l = hechos.get(t.dni);
        filas.push({ dni: t.dni, nombres: t.nombres, grupo: t.grupo, tardanzas: tard.length, minutos: Math.round(tard.reduce((s, x) => s + x.minutos, 0) * 100) / 100,
          fechas: tard, llamado: l ? { id: l.id, numero: l.numero, estado: l.estado, creado_en: l.creado_en, entregado_en: l.entregado_en } : null });
      }
      const anteriores = await db.all("SELECT l.*, t.nombres FROM llamado_atencion l LEFT JOIN trabajador t ON t.dni = l.dni WHERE l.mes = ? AND l.estado = 'ANULADO' ORDER BY l.id", [mes]);
      return { mes, umbral: limite, trabajadores: filas.sort((a, b) => b.tardanzas - a.tardanzas || a.nombres.localeCompare(b.nombres)), anulados: anteriores };
    },
    async generar(dni, mes, usuario) {
      if (!MES.test(mes || '')) throw new ErrorHttp(400, 'Mes inválido');
      const [desde, hasta] = limites(mes);
      const trab = await db.get('SELECT * FROM trabajador WHERE dni = ?', [dni]);
      if (!trab) throw new ErrorHttp(404, 'Trabajador no encontrado');
      if ((await activos(mes)).has(dni)) throw new ErrorHttp(400, 'Ya hay un llamado de atención de ese mes para este trabajador');
      const { dias } = await asistencia.deTrabajador(dni, desde, hasta);
      const tard = tardanzasDelMes(dias); const limite = await umbral();
      if (tard.length < limite) throw new ErrorHttp(400, `Tiene ${tard.length} tardanza(s) en el mes; el límite es ${limite}`);
      return db.tx(async (t) => {
        const anio = mes.slice(0, 4);
        const n = Number((await t.get('SELECT COUNT(*) AS n FROM llamado_atencion WHERE mes LIKE ?', [`${anio}-%`])).n) + 1;
        const numero = `LLA-${anio}-${String(n).padStart(3, '0')}`;
        const r = await t.run(`INSERT INTO llamado_atencion (dni, mes, numero, tardanzas, umbral, detalle, estado, creado_por, creado_en)
          VALUES (?,?,?,?,?,?,'GENERADO',?,?)`, [dni, mes, numero, tard.length, limite, JSON.stringify(tard), usuario, ahora()]);
        await auditoria.registrar(usuario, 'LLAMADO_GENERADO', { id: r.id, numero, dni, mes, tardanzas: tard.length }, t);
        return { id: r.id, numero };
      });
    },
    obtener: existente,
    async entregar(id, nota, usuario) {
      const l = await existente(id);
      if (l.estado !== 'GENERADO') throw new ErrorHttp(400, 'Solo se puede marcar como entregado un llamado generado');
      await db.tx(async (t) => {
        await t.run("UPDATE llamado_atencion SET estado = 'ENTREGADO', entregado_en = ?, nota = ? WHERE id = ?", [ahora(), (nota || '').trim(), l.id]);
        await auditoria.registrar(usuario, 'LLAMADO_ENTREGADO', { id: l.id, numero: l.numero, dni: l.dni, nota: nota || '' }, t);
      });
    },
    async anular(id, motivo, usuario) {
      const l = await existente(id);
      if (l.estado === 'ANULADO') throw new ErrorHttp(400, 'El llamado ya está anulado');
      if (!motivo?.trim()) throw new ErrorHttp(400, 'Escriba el motivo de la anulación');
      await db.tx(async (t) => {
        await t.run("UPDATE llamado_atencion SET estado = 'ANULADO', nota = ? WHERE id = ?", [motivo.trim(), l.id]);
        await auditoria.registrar(usuario, 'LLAMADO_ANULADO', { id: l.id, numero: l.numero, dni: l.dni, motivo: motivo.trim() }, t);
      });
    },
  };
}
