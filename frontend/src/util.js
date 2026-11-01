export const DIAS_LARGOS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
export const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

export function hm(min, { signo = false, vacio = '—' } = {}) {
  if (min === null || min === undefined || Number.isNaN(min)) return vacio;
  const neg = min < 0; const t = Math.round(Math.abs(min));
  if (t === 0 && !signo) return '0:00';
  return `${neg ? '−' : signo && t ? '+' : ''}${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}
export const horas = (min) => (min === null || min === undefined ? '—' : `${(Math.round(min / 6) / 10).toLocaleString('es-PE')} h`);
export const fechaCorta = (f) => (f ? `${f.slice(8, 10)}/${f.slice(5, 7)}` : '');
export const fechaLarga = (f) => (f ? `${f.slice(8, 10)}/${f.slice(5, 7)}/${f.slice(0, 4)}` : '');
export const diaSemana = (f) => (new Date(`${f}T00:00:00Z`).getUTCDay() + 6) % 7;
export const nombreMes = (aaaamm) => `${MESES[Number(aaaamm.slice(5, 7)) - 1]} ${aaaamm.slice(0, 4)}`;
export function limitesMes(aaaamm) {
  const [a, m] = aaaamm.split('-').map(Number);
  const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return { desde: `${aaaamm}-01`, hasta: `${aaaamm}-${String(ultimo).padStart(2, '0')}` };
}
export function moverMes(aaaamm, delta) {
  const [a, m] = aaaamm.split('-').map(Number);
  const d = new Date(Date.UTC(a, m - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
}
export const hoy = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const segundos = (h) => { const [a, b, c = 0] = h.split(':').map(Number); return a * 3600 + b * 60 + c; };

export const CLASE_ESTADO = {
  'NORMAL': 'ok', 'CON OBSERVACIÓN': 'obs', 'SIN MARCAS': 'rev', 'A REVISAR': 'rev', 'FALTA': 'rev',
  'VACACIONES': 'just', 'DESCANSO MÉDICO': 'just', 'PERMISO': 'just', 'LICENCIA': 'just', 'JUSTIFICADO': 'just',
  'FERIADO': 'neutro', 'DESCANSO': 'neutro', 'SIN CÁLCULO': 'neutro',
  'DÍA A COMPENSAR': 'comp', 'COMPENSADO (SUGERIDO)': 'comp', 'COMPENSADO': 'comp', 'TRABAJO EN DÍA NO LABORABLE': 'comp',
};
export const etiquetaEstado = (e) => (e ? e.charAt(0) + e.slice(1).toLowerCase() : '');

export async function leerArchivoBase64(archivo) {
  const buf = await archivo.arrayBuffer();
  let s = ''; const b = new Uint8Array(buf);
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}
