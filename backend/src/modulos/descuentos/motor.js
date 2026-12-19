// Descuento referencial por tardanzas, faltas y horas no regularizadas (ADR-013). Funciones puras.
// El monto es REFERENCIAL: el módulo viene apagado y solo se activa si una resolución de la entidad lo dispone.
//
// Valor del minuto = sueldo ÷ días de la base ÷ minutos de la jornada del grupo.
//   base '30'         -> 30 días (remuneración diaria = mensual ÷ 30, como se acostumbra en el sector público)
//   base 'laborables' -> días laborables del mes según el grupo, sin feriados
// Valor del día (falta confirmada) = sueldo ÷ días de la base.
export const BASES = { 30: 'Sueldo ÷ 30 días', laborables: 'Sueldo ÷ días laborables del mes' };
const r2 = (x) => Math.round(x * 100) / 100;

/** sueldos: [{ monto, vigente_desde }] de un trabajador. Devuelve el vigente en la fecha (el último que empezó antes o ese día). */
export function sueldoVigente(sueldos, fecha) {
  return [...sueldos].filter((s) => s.vigente_desde <= fecha).sort((a, b) => b.vigente_desde.localeCompare(a.vigente_desde))[0] || null;
}

/** Días laborables del mes para el grupo, sin feriados. feriados: Set o Map de fechas. */
export function diasLaborables(mes, grupo, feriados) {
  const [a, m] = mes.split('-').map(Number); const fin = new Date(Date.UTC(a, m, 0)).getUTCDate(); let n = 0;
  for (let d = 1; d <= fin; d++) {
    const f = `${mes}-${String(d).padStart(2, '0')}`;
    const dia = (new Date(`${f}T00:00:00Z`).getUTCDay() + 6) % 7;
    if (grupo.dias_laborables.includes(dia) && !feriados.has(f)) n++;
  }
  return n;
}

/**
 * saldo: el saldo del mes (módulo de papeletas). sueldo: número o null.
 * Devuelve los minutos y montos de cada concepto y el total. Sin sueldo, los montos quedan en null.
 */
export function descuentoDelMes(saldo, sueldo, grupo, { base = '30', laborables = 22 } = {}) {
  const dias = base === 'laborables' ? laborables : 30;
  const valorDia = sueldo && dias ? sueldo / dias : null;
  const valorMinuto = valorDia && grupo?.jornada_min ? valorDia / grupo.jornada_min : null;
  const otras = Math.max(0, saldo.descontar_min - saldo.tardanza_min); // permisos a descontar, horas sin regularizar y no recuperadas
  const monto = (min) => (valorMinuto === null ? null : r2(min * valorMinuto));
  const r = {
    base, dias_base: dias, sueldo: sueldo ?? null, valor_dia: valorDia === null ? null : r2(valorDia), valor_minuto: valorMinuto === null ? null : Math.round(valorMinuto * 10000) / 10000,
    tardanza_min: saldo.tardanza_min, tardanza_monto: monto(saldo.tardanza_min),
    horas_min: r2(otras), horas_monto: monto(otras),
    faltas: saldo.faltas, faltas_monto: valorDia === null ? null : r2(saldo.faltas * valorDia),
  };
  r.total = valorDia === null ? null : r2(r.tardanza_monto + r.horas_monto + r.faltas_monto);
  return r;
}
