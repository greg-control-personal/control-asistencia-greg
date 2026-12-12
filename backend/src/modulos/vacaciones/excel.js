// Libros de Excel de vacaciones: el consolidado de un trabajador (mismo formato que usaba la oficina) y el cierre de año.
import { crearXlsx } from '../../xlsx.js';

const dmy = (f) => (f ? `${f.slice(8, 10)}/${f.slice(5, 7)}/${f.slice(0, 4)}` : '');
const cab = (...textos) => textos.map((v) => ({ v, e: 'cabecera' }));

export function libroConsolidado(c) {
  const goces = [...c.periodos.flatMap((p) => p.goces), ...c.sinPeriodo].sort((a, b) => a.periodo.localeCompare(b.periodo) || a.desde.localeCompare(b.desde));
  const filas = [
    [{ v: 'CONSOLIDADO DE CUENTA DE VACACIONES', e: 'titulo' }],
    [{ v: 'Trabajador:', e: 'negrita' }, null, c.trabajador.nombres],
    [{ v: 'Fecha de revisión:', e: 'negrita' }, null, dmy(c.corte)],
    [],
    [...cab('Nro', 'Fecha Reg.', 'Registro', 'Perteneciente', 'Días pedidos', 'Días total'), null, ...cab('Periodo', 'Días tomados', 'Días disponibles')],
  ];
  const periodos = c.periodos.filter((p) => p.generado || p.tomados > 0); // el periodo en curso todavía no da derecho
  const primera = filas.length + 1; const ultima = primera + Math.max(goces.length, 1) - 1;
  for (let i = 0; i < Math.max(goces.length, periodos.length); i++) {
    const g = goces[i]; const p = periodos[i]; const n = filas.length + 1;
    const izquierda = g ? [{ v: i + 1, e: 'centro' }, { v: dmy(g.fechaRegistro), e: 'centro' }, { v: g.expediente || 'SIN EXPEDIENTE', e: g.expediente ? 'centro' : 'alerta' },
      { v: g.periodo, e: 'centro' }, { v: g.texto, e: 'celda' }, { v: g.computados, e: 'centro' }] : [null, null, null, null, null, null];
    // Con fórmulas, para que los saldos se actualicen si se corrige algo en el propio Excel
    const derecha = p ? [{ v: p.etiqueta, e: 'centro' }, { v: p.tomados, f: `SUMIF($D$${primera}:$D$${ultima},H${n},$F$${primera}:$F$${ultima})`, e: 'centro' },
      { v: p.saldo, f: `${p.derecho}-I${n}`, e: p.saldo < 0 ? 'alerta' : 'centro' }] : [];
    filas.push([...izquierda, null, ...derecha]);
  }
  const avisos = c.alertas.filter((a) => a.revisar);
  if (avisos.length) filas.push([], [{ v: 'Por revisar', e: 'negrita' }], ...avisos.map((a) => [null, a.mensaje]));
  return crearXlsx([{ nombre: 'Consolidado', filas, anchos: [8, 13, 18, 15, 44, 11, 4, 14, 13, 16] }]);
}

export function situacion(p, corte) {
  if (!p.generado) return p.disponibleDesde ? `En curso, se genera el ${dmy(p.disponibleDesde)}` : 'En curso';
  if (p.saldo < 0) return 'Excedido';
  if (p.saldo === 0) return 'Completo';
  if (!p.disponibleDesde) return 'Por verificar (falta la fecha de ingreso)';
  const limite = `${Number(p.disponibleDesde.slice(0, 4)) + 1}${p.disponibleDesde.slice(4)}`;
  return limite <= corte ? 'Acumulado más de un año' : 'Por gozar';
}

export function libroCierre(r) {
  const saldos = [[{ v: `VACACIONES: SALDOS AL ${dmy(r.corte)}`, e: 'titulo' }], [], cab('Trabajador', 'Grupo', 'Fecha de ingreso', 'Periodo', 'Derecho', 'Días tomados', 'Saldo', 'Situación')];
  for (const t of r.trabajadores) {
    for (const p of t.periodos) {
      saldos.push([{ v: t.nombres, e: 'celda' }, { v: t.grupo || '', e: 'centro' }, { v: dmy(t.fecha_ingreso) || 'Falta', e: t.fecha_ingreso ? 'centro' : 'alerta' }, { v: p.etiqueta, e: 'centro' },
        { v: p.derecho, e: 'centro' }, { v: p.tomados, e: 'centro' }, { v: p.saldo, e: p.saldo < 0 ? 'alerta' : 'centro' }, { v: situacion(p, r.corte), e: 'celda' }]);
    }
  }
  const avisos = [[{ v: 'POR REVISAR', e: 'titulo' }], [], cab('Trabajador', 'Qué revisar')];
  for (const t of r.trabajadores) for (const a of t.alertas.filter((x) => x.revisar)) avisos.push([{ v: t.nombres, e: 'celda' }, { v: a.mensaje, e: 'celda' }]);
  return crearXlsx([{ nombre: 'Saldos', filas: saldos, anchos: [38, 13, 16, 13, 10, 13, 9, 40], fijar: 3 }, { nombre: 'Por revisar', filas: avisos, anchos: [38, 110], fijar: 3 }]);
}
