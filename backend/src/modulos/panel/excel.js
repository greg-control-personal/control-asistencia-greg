// Libro de Excel del panel de puntualidad: diario, semanal, tendencia mensual y trabajadores.
import { crearXlsx } from '../../xlsx.js';

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const nombreMes = (m) => `${MESES[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;
const dmy = (f) => `${f.slice(8, 10)}/${f.slice(5, 7)}/${f.slice(0, 4)}`;
const cab = (...t) => t.map((v) => ({ v, e: 'cabecera' }));
const c = (v) => ({ v, e: 'centro' });
const dec = (v) => ({ v, e: 'decimal' });

export function libroPanel(p) {
  const titulo = (t) => [{ v: `${t}, ${nombreMes(p.mes).toUpperCase()}`, e: 'titulo' }];
  const diario = [titulo('PUNTUALIDAD POR DÍA'), ['Solo días trabajados y medidos (sin feriados, descansos ni días justificados).'],
    cab('Fecha', 'Trabajadores presentes', 'Llegaron tarde', '% tarde', 'Minutos de tardanza'),
    ...p.diario.map((d) => [c(dmy(d.fecha)), c(d.presentes), c(d.tarde), dec(d.pct), dec(d.minutos)])];
  const semanal = [titulo('PUNTUALIDAD POR SEMANA'), [], cab('Semana', 'Días-persona', 'Tardanzas', 'Trabajadores con tardanza', '% tarde', 'Minutos'),
    ...p.semanal.map((s) => [c(`${dmy(s.desde)} al ${dmy(s.hasta)}`), c(s.dias_persona), c(s.tardanzas), c(s.trabajadores_tarde), dec(s.pct), dec(s.minutos)])];
  const mensual = [titulo('TENDENCIA MENSUAL'), [p.conMonto ? 'Monto: descuento referencial del módulo Descuentos.' : 'El módulo Descuentos está apagado: no se muestran montos.'],
    cab('Mes', 'Trabajadores', 'Con tardanza', 'Tardanzas', '% tarde', 'Minutos', ...(p.conMonto ? ['Monto (S/)'] : [])),
    ...p.tendencia.map((t) => [c(nombreMes(t.mes)), c(t.trabajadores), c(t.trabajadores_tarde), c(t.tardanzas), dec(t.pct), dec(t.minutos), ...(p.conMonto ? [dec(t.monto ?? 0)] : [])])];
  const trab = [titulo('TARDANZAS POR TRABAJADOR'), [], cab('Trabajador', 'Grupo', 'Días medidos', 'Tardanzas', '% tarde', 'Minutos', 'Permanencias sin papeleta'),
    ...p.trabajadores.map((t) => [{ v: t.nombres, e: 'celda' }, c(t.grupo), c(t.dias), c(t.tardanzas), dec(t.pct), dec(t.minutos), c(t.permanencias)])];
  return crearXlsx([{ nombre: 'Diario', filas: diario, anchos: [14, 14, 12, 10, 14], fijar: 3 }, { nombre: 'Semanal', filas: semanal, anchos: [26, 13, 11, 14, 10, 11], fijar: 3 },
    { nombre: 'Mensual', filas: mensual, anchos: [18, 13, 13, 11, 10, 11, 13], fijar: 3 }, { nombre: 'Trabajadores', filas: trab, anchos: [38, 11, 12, 11, 10, 11, 14], fijar: 3 }]);
}
