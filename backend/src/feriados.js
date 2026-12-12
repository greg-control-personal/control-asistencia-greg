// Feriados nacionales del Perú (D. Leg. 713 y leyes que lo modifican, vigentes a diciembre de 2026).
// No incluye los "días no laborables" que el Gobierno decreta cada año para el sector público: son compensables,
// cambian cada año y los agrega la responsable en Reglas y configuración > Feriados.
const FIJOS = [
  ['01-01', 'Año Nuevo'], ['05-01', 'Día del Trabajo'], ['06-07', 'Batalla de Arica y Día de la Bandera'], ['06-29', 'San Pedro y San Pablo'],
  ['07-23', 'Día de la Fuerza Aérea del Perú'], ['07-28', 'Fiestas Patrias'], ['07-29', 'Fiestas Patrias'], ['08-06', 'Batalla de Junín'],
  ['08-30', 'Santa Rosa de Lima'], ['10-08', 'Combate de Angamos'], ['11-01', 'Día de Todos los Santos'], ['12-08', 'Inmaculada Concepción'],
  ['12-09', 'Batalla de Ayacucho'], ['12-25', 'Navidad'],
];

/** Domingo de Pascua (algoritmo gregoriano anónimo). Jueves y Viernes Santo se calculan a partir de él. */
export function domingoDePascua(anio) {
  const a = anio % 19, b = Math.floor(anio / 100), c = anio % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return new Date(Date.UTC(anio, Math.floor(n / 31) - 1, (n % 31) + 1));
}

export function feriadosNacionales(anio) {
  const pascua = domingoDePascua(anio).getTime();
  const antes = (dias) => new Date(pascua - dias * 86400000).toISOString().slice(0, 10);
  return [...FIJOS.map(([md, d]) => [`${anio}-${md}`, d]), [antes(3), 'Jueves Santo'], [antes(2), 'Viernes Santo']]
    .sort((a, b) => a[0].localeCompare(b[0]));
}

/** Agrega los feriados que falten. Nunca cambia ni duplica los que ya están (pueden haber sido editados). */
export async function agregarFeriados(db, anios) {
  for (const anio of anios) {
    for (const [fecha, descripcion] of feriadosNacionales(anio)) {
      if (await db.get('SELECT fecha FROM feriado WHERE fecha = ?', [fecha])) continue;
      await db.run('INSERT INTO feriado (fecha, descripcion) VALUES (?, ?)', [fecha, descripcion]);
    }
  }
}
