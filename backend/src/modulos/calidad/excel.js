// Libro de Excel del panel de calidad. Las horas van en decimales; los totales y la comprobación son fórmulas.
import { crearXlsx, columna } from '../../xlsx.js';

const dmy = (f) => `${f.slice(8, 10)}/${f.slice(5, 7)}/${f.slice(0, 4)}`;
const cab = (...textos) => textos.map((v) => ({ v, e: 'cabecera' }));
const horas = (min) => ({ v: (min || 0) / 60, e: 'decimal' });
const centro = (v) => ({ v, e: 'centro' });

export function libroCalidad(p) {
  const periodo = `del ${dmy(p.desde)} al ${dmy(p.hasta)}`;
  const c = p.conciliacion; const claves = c.causas.map((x) => x.clave);
  // Columnas: Trabajador, Grupo, SIGA, causas..., Sistema, Comprobación
  const primera = 4; const ultima = primera + c.trabajadores.length - 1;
  const [colIni, colFin, colSis] = [columna(3), columna(2 + claves.length), columna(3 + claves.length)];
  const comprobacion = (n) => ({ v: 0, f: claves.length ? `ROUND(C${n}-SUM(${colIni}${n}:${colFin}${n})-${colSis}${n},2)` : `ROUND(C${n}-${colSis}${n},2)`, e: 'decimal' });
  const filas = [[{ v: `DIFERENCIA CON EL SIGA POR CAUSA, ${periodo} (horas)`, e: 'titulo' }], ['SIGA menos las causas es igual al sistema. La comprobación debe dar 0.'],
    cab('Trabajador', 'Grupo', 'Según el SIGA', ...c.causas.map((x) => x.nombre + (x.pendiente ? ' (pendiente)' : '')), 'Según el sistema', 'Comprobación')];
  c.trabajadores.forEach((t, i) => filas.push([{ v: t.nombres, e: 'celda' }, centro(t.grupo), horas(t.siga), ...claves.map((k) => horas(t.causas[k])), horas(t.propia), comprobacion(primera + i)]));
  if (c.trabajadores.length) {
    const n = ultima + 1; const valores = [c.siga, ...c.causas.map((x) => x.min), c.propia];
    filas.push([{ v: 'TOTAL', e: 'cabecera' }, { v: '', e: 'cabecera' }, ...valores.map((v, i) => ({ v: v / 60, f: `SUM(${columna(2 + i)}${primera}:${columna(2 + i)}${ultima})`, e: 'decimal' })), comprobacion(n)]);
  }
  const ind = [[{ v: `INDICADORES DE CALIDAD, ${periodo}`, e: 'titulo' }], [],
    cab('Detalle', 'Días evaluados', 'Calculados sin ayuda (%)', 'Por revisar', 'Marcas impares', 'Sin marcas', 'Marcas', 'Manuales por falla', 'Manuales (%)', 'Repetidas', 'Motivos sin clasificar')];
  const fila = (x) => [{ v: x.clave, e: 'celda' }, ...[x.dias, x.pctSinAyuda ?? '', x.revisar, x.impares, x.sinMarcas, x.marcas, x.manuales, x.pctManuales ?? '', x.rebotes, x.sinClasificar].map(centro)];
  for (const [titulo, lista] of [['Por mes', p.porMes], ['Por grupo', p.porGrupo], ['Por trabajador', p.porTrabajador]]) ind.push([{ v: titulo, e: 'negrita' }], ...lista.map(fila));
  const casos = [[{ v: `CONVIENE REVISAR, ${periodo}`, e: 'titulo' }], ['Señalan dónde mirar. No prueban una falta de nadie.'], cab('Caso', 'Qué se encontró', 'Regla'),
    ...p.casos.map((x) => [{ v: x.titulo, e: 'celda' }, { v: x.mensaje, e: 'celda' }, { v: x.regla, e: 'celda' }])];
  return crearXlsx([{ nombre: 'Diferencia con el SIGA', filas, anchos: [38, 12, 13, ...claves.map(() => 15), 14, 14], fijar: 3 },
    { nombre: 'Indicadores', filas: ind, anchos: [38, 11, 14, 10, 10, 10, 10, 12, 11, 11, 13], fijar: 3 }, { nombre: 'Conviene revisar', filas: casos, anchos: [50, 80, 60], fijar: 3 }]);
}
