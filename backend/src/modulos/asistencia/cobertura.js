// Qué días cubren realmente las importaciones de un trabajador. Funciones puras.
// Un día que ninguna importación cubre no se puede calcular: no se sabe si faltó o si falta importar el reporte.
const sumar = (fecha, dias) => new Date(Date.parse(`${fecha}T00:00:00Z`) + dias * 86400000).toISOString().slice(0, 10);

/**
 * Une los rangos de las importaciones: [{ desde, hasta, realizada_en }] -> tramos ordenados y sin solaparse.
 * Un reporte no puede traer marcas posteriores al día en que se importó, así que el rango se corta en esa fecha.
 */
export function unirTramos(importaciones) {
  const rangos = importaciones
    .map((i) => { const dia = i.realizada_en?.slice(0, 10); return { desde: i.desde, hasta: dia && dia < i.hasta ? dia : i.hasta }; })
    .filter((r) => r.desde && r.hasta && r.desde <= r.hasta)
    .sort((a, b) => a.desde.localeCompare(b.desde));
  const tramos = [];
  for (const r of rangos) {
    const ult = tramos[tramos.length - 1];
    if (ult && r.desde <= sumar(ult.hasta, 1)) { if (r.hasta > ult.hasta) ult.hasta = r.hasta; } else tramos.push({ ...r });
  }
  return tramos;
}

/** Periodos sin importar entre el primer y el último tramo. */
export const huecosEntre = (tramos) => tramos.slice(1).map((t, i) => ({ desde: sumar(tramos[i].hasta, 1), hasta: sumar(t.desde, -1) }));

export const estaCubierto = (tramos, fecha) => tramos.some((t) => fecha >= t.desde && fecha <= t.hasta);
