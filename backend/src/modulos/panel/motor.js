// Panel de puntualidad: indicadores diarios, semanales y mensuales (ADR-013). Funciones puras.
// No hay vista anual a propósito: el corte de pago es mensual.
const r1 = (x) => Math.round(x * 10) / 10;
const r2 = (x) => Math.round(x * 100) / 100;
/** Días en los que la persona trabajó y el sistema pudo medir su puntualidad. */
const medido = (d) => d.efectivo_min !== null && ['NORMAL', 'CON OBSERVACIÓN'].includes(d.estado_calculado || d.estado) && d.dia !== 'SÁB' && d.dia !== 'DOM';
const lunes = (f) => { const d = new Date(`${f}T00:00:00Z`); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); };

/** resultados: [{ trabajador, dias }] del módulo de asistencia, para un mes. */
export function indicadoresDelMes(resultados) {
  const porDia = new Map(); const trab = [];
  for (const { trabajador: t, dias } of resultados) {
    let tardanzas = 0, minutos = 0, medidos = 0, permanencias = 0;
    for (const d of dias) {
      if (!medido(d)) continue;
      medidos++;
      const x = porDia.get(d.fecha) || { fecha: d.fecha, presentes: 0, tarde: 0, minutos: 0, quienes: [] };
      x.presentes++;
      if (d.deuda_tardanza_min > 0) { x.tarde++; x.minutos += d.tardanza_min; x.quienes.push(t.dni); tardanzas++; minutos += d.tardanza_min; }
      if (d.permanencia_min > 0) permanencias++;
      porDia.set(d.fecha, x);
    }
    if (medidos) trab.push({ dni: t.dni, nombres: t.nombres, grupo: t.grupo, dias: medidos, tardanzas, minutos: r2(minutos), pct: r1((tardanzas / medidos) * 100), permanencias });
  }
  const diario = [...porDia.values()].sort((a, b) => a.fecha.localeCompare(b.fecha))
    .map(({ quienes, ...x }) => ({ ...x, minutos: r2(x.minutos), pct: r1((x.tarde / x.presentes) * 100), _quienes: quienes }));
  const semanas = new Map();
  for (const d of diario) {
    const k = lunes(d.fecha);
    const s = semanas.get(k) || { semana: k, desde: d.fecha, hasta: d.fecha, dias_persona: 0, tardanzas: 0, minutos: 0, personas: new Set(), con_tardanza: new Set() };
    s.hasta = d.fecha; s.dias_persona += d.presentes; s.tardanzas += d.tarde; s.minutos += d.minutos;
    for (const q of d._quienes) s.con_tardanza.add(q);
    semanas.set(k, s);
  }
  const semanal = [...semanas.values()].map(({ personas, con_tardanza, ...s }) => ({ ...s, minutos: r2(s.minutos), trabajadores_tarde: con_tardanza.size,
    pct: s.dias_persona ? r1((s.tardanzas / s.dias_persona) * 100) : 0 }));
  const diasPersona = diario.reduce((a, d) => a + d.presentes, 0); const tardanzas = diario.reduce((a, d) => a + d.tarde, 0);
  const resumen = { trabajadores: trab.length, trabajadores_tarde: trab.filter((t) => t.tardanzas > 0).length, dias_persona: diasPersona, tardanzas,
    minutos: r2(diario.reduce((a, d) => a + d.minutos, 0)), pct: diasPersona ? r1((tardanzas / diasPersona) * 100) : 0,
    permanencias: trab.reduce((a, t) => a + t.permanencias, 0) };
  return { resumen, diario: diario.map(({ _quienes, ...d }) => d), semanal, trabajadores: trab.sort((a, b) => b.tardanzas - a.tardanzas || b.minutos - a.minutos) };
}

/** Variación entre dos porcentajes, en puntos. Negativo = mejora (menos tardanzas). */
export const variacion = (antes, ahora) => (antes === null || antes === undefined ? null : r1(ahora - antes));
