// Fecha y hora LOCALES de la PC (en la oficina, hora de Lima), no UTC.
const dos = (n) => String(n).padStart(2, '0');
export function ahora(d = new Date()) {
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())} ${dos(d.getHours())}:${dos(d.getMinutes())}:${dos(d.getSeconds())}`;
}
export const hoyLocal = () => ahora().slice(0, 10);
