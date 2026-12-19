// Panel de puntualidad (ADR-013): el mes elegido, en vista diaria y semanal, y la tendencia de los últimos 6 meses.
import { ErrorHttp } from '../../http/enrutador.js';
import { indicadoresDelMes, variacion } from './motor.js';

const MES = /^\d{4}-(0[1-9]|1[0-2])$/;
const limites = (mes) => {
  const [a, m] = mes.split('-').map(Number);
  return [`${mes}-01`, `${mes}-${String(new Date(Date.UTC(a, m, 0)).getUTCDate()).padStart(2, '0')}`];
};
const mesAnterior = (mes, n) => { const [a, m] = mes.split('-').map(Number); return new Date(Date.UTC(a, m - 1 - n, 1)).toISOString().slice(0, 7); };
export const MESES_TENDENCIA = 6;

export function crearServicioPanel(db, asistencia, reglas, descuentos, llamados) {
  return {
    async delMes(mes) {
      if (!MES.test(mes || '')) throw new ErrorHttp(400, 'Mes inválido');
      const modulos = await reglas.modulos();
      const conMonto = modulos.descuentos;
      const tendencia = [];
      for (let n = MESES_TENDENCIA - 1; n >= 0; n--) {
        const m = mesAnterior(mes, n); const [desde, hasta] = limites(m);
        const ind = indicadoresDelMes(await asistencia.porTrabajador(desde, hasta));
        if (!ind.resumen.dias_persona && m !== mes) continue; // meses sin datos importados
        const fila = { mes: m, ...ind.resumen };
        if (conMonto) fila.monto = (await descuentos.delMes(m)).totales.total;
        tendencia.push({ ...fila, _ind: m === mes ? ind : null });
      }
      const actual = tendencia.find((t) => t.mes === mes); const ind = actual._ind;
      const previo = tendencia[tendencia.indexOf(actual) - 1];
      const llamadosMes = modulos.llamados ? (await llamados.delMes(mes)).trabajadores : null;
      return {
        mes, conMonto, ...ind, monto: conMonto ? actual.monto : null,
        variacion_pct: variacion(previo?.pct, actual.pct), mes_previo: previo?.mes || null,
        llamados: llamadosMes ? { propuestos: llamadosMes.length, generados: llamadosMes.filter((t) => t.llamado).length } : null,
        tendencia: tendencia.map(({ _ind, ...t }) => t),
      };
    },
  };
}
