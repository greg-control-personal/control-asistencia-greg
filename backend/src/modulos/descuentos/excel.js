// Libro de Excel del descuento referencial del mes. Los montos de cada fila y los totales son fórmulas.
import { crearXlsx } from '../../xlsx.js';
import { BASES } from './motor.js';

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const cab = (...t) => t.map((v) => ({ v, e: 'cabecera' }));
const num = (v) => (v === null || v === undefined ? { v: '', e: 'celda' } : { v, e: 'decimal' });

export function libroDescuentos(d) {
  const nombreMes = `${MESES[Number(d.mes.slice(5, 7)) - 1]} ${d.mes.slice(0, 4)}`;
  const filas = [[{ v: `DESCUENTO REFERENCIAL, ${nombreMes.toUpperCase()}`, e: 'titulo' }],
    [`Referencial: se aplica solo si una resolución de la entidad lo dispone. Base: ${BASES[d.base]}. Valor del minuto = sueldo ÷ días ÷ minutos de la jornada.`],
    cab('Trabajador', 'Grupo', 'Sueldo (S/)', 'Valor del minuto (S/)', 'Tardanza (min)', 'Tardanza (S/)', 'Horas no regularizadas (min)', 'Horas (S/)',
      'Faltas (días)', 'Valor del día (S/)', 'Faltas (S/)', 'Total (S/)')];
  const ini = 4;
  d.trabajadores.forEach((t, i) => {
    const n = ini + i; const con = t.sueldo !== null;
    filas.push([{ v: t.nombres, e: 'celda' }, { v: t.grupo, e: 'centro' }, num(t.sueldo), num(t.valor_minuto),
      num(t.tardanza_min), con ? { v: t.tardanza_monto, f: `ROUND(D${n}*E${n},2)`, e: 'decimal' } : num(null),
      num(t.horas_min), con ? { v: t.horas_monto, f: `ROUND(D${n}*G${n},2)`, e: 'decimal' } : num(null),
      { v: t.faltas, e: 'centro' }, num(t.valor_dia), con ? { v: t.faltas_monto, f: `ROUND(I${n}*J${n},2)`, e: 'decimal' } : num(null),
      con ? { v: t.total, f: `F${n}+H${n}+K${n}`, e: 'decimal' } : { v: 'Falta el sueldo', e: 'alerta' }]);
  });
  if (d.trabajadores.length) {
    const fin = ini + d.trabajadores.length - 1; const s = (c, v) => ({ v, f: `SUM(${c}${ini}:${c}${fin})`, e: 'decimal' });
    filas.push([{ v: 'TOTAL', e: 'cabecera' }, { v: '', e: 'cabecera' }, { v: '', e: 'cabecera' }, { v: '', e: 'cabecera' }, s('E', d.totales.tardanza_min), s('F', d.totales.tardanza_monto),
      s('G', d.totales.horas_min), s('H', d.totales.horas_monto), s('I', d.totales.faltas), { v: '', e: 'cabecera' }, s('K', d.totales.faltas_monto), s('L', d.totales.total)]);
  }
  return crearXlsx([{ nombre: 'Descuento referencial', filas, anchos: [38, 11, 11, 12, 11, 11, 14, 11, 9, 11, 11, 12], fijar: 3 }]);
}
