// Motor de cálculo diario. Funciones puras: reciben marcas y reglas, devuelven el resultado del día.
export const DIAS = ['LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB', 'DOM'];

const seg = (hhmmss) => { const [h, m, s = 0] = hhmmss.split(':').map(Number); return h * 3600 + m * 60 + s; };
const r2 = (x) => Math.round(x * 100) / 100;
export const diaSemana = (fecha) => (new Date(`${fecha}T00:00:00Z`).getUTCDay() + 6) % 7; // 0 = lunes

export function* rangoFechas(desde, hasta) {
  const d = new Date(`${desde}T00:00:00Z`); const fin = new Date(`${hasta}T00:00:00Z`);
  while (d <= fin) { yield d.toISOString().slice(0, 10); d.setUTCDate(d.getUTCDate() + 1); }
}

const sinTildes = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** reglasMotivo: [{ palabra, categoria, justifica_dia }] en orden de prioridad */
export function categoriaMotivo(texto, reglasMotivo) {
  if (!texto) return '';
  const t = sinTildes(texto);
  for (const r of reglasMotivo) if (t.includes(sinTildes(r.palabra))) return r.categoria;
  return 'OTRO';
}

export function depurar(marcas, reboteSeg) {
  const orden = [...marcas].sort((a, b) => seg(a.hora) - seg(b.hora));
  const limpias = []; let rebotes = 0;
  for (const m of orden) {
    const prev = limpias[limpias.length - 1];
    if (prev && seg(m.hora) - seg(prev.hora) <= reboteSeg) {
      rebotes++;
      if (m.manual && !prev.manual) limpias[limpias.length - 1] = m; // se conserva la marca manual (tiene motivo)
      continue;
    }
    limpias.push(m);
  }
  return { limpias, rebotes };
}

/**
 * Calcula un día.
 * grupo: { entrada, salida, jornada_min, tolerancia_min, refrigerio_min, refrigerio_ini, refrigerio_fin, dias_laborables:[0..6], fin_semana }
 * ctx:   { reboteSeg, maxMarcas, feriados: Map(fecha -> nombre), vacaciones?: Map(fecha -> expediente), reglasMotivo, justifican: Set(categoria) }
 */
export function calcularDia(fecha, marcas, grupo, ctx) {
  const { limpias, rebotes } = depurar(marcas, ctx.reboteSeg);
  const manuales = limpias.filter((m) => m.manual);
  const categorias = [...new Set(manuales.filter((m) => m.motivo).map((m) => categoriaMotivo(m.motivo, ctx.reglasMotivo)))].sort();
  const laborable = grupo.dias_laborables.includes(diaSemana(fecha));
  const obs = [];
  if (rebotes) obs.push(`${rebotes} rebote(s) del biométrico eliminado(s)`);
  const d = {
    fecha, dia: DIAS[diaSemana(fecha)], marcas: limpias.map((m) => ({ hora: m.hora, manual: !!m.manual, motivo: m.motivo || '' })),
    rebotes, manuales: manuales.length, motivos: categorias, estado: '', revisar: false,
    efectivo_min: null, tardanza_min: 0, salida_ant_min: 0, deuda_min: null, exceso_min: 0, compensable_min: 0, observaciones: obs,
  };
  const justifica = categorias.find((c) => ctx.justifican.has(c));
  if (justifica) { d.estado = justifica; d.deuda_min = 0; obs.push('Registrado en el SIGA como marca manual'); return d; }
  if (ctx.feriados.has(fecha)) {
    d.estado = 'FERIADO'; d.deuda_min = 0;
    if (limpias.length) obs.push('Marcó en feriado');
    obs.push(ctx.feriados.get(fecha)); return d;
  }
  if (!limpias.length) {
    if (laborable && ctx.vacaciones?.has(fecha)) { d.estado = 'VACACIONES'; d.deuda_min = 0; obs.push(`Goce registrado con el expediente ${ctx.vacaciones.get(fecha)}; el SIGA no lo tiene`); }
    else if (laborable) { d.estado = 'SIN MARCAS'; d.deuda_min = grupo.jornada_min; d.revisar = true; obs.push('¿Falta, licencia o vacaciones no registradas?'); }
    else { d.estado = 'DESCANSO'; d.deuda_min = 0; }
    return d;
  }
  const n = limpias.length;
  if (n % 2 === 1 || n > ctx.maxMarcas) {
    d.estado = 'A REVISAR'; d.revisar = true;
    obs.push(n === 1 ? 'Una sola marca' : n % 2 ? `${n} marcas (impar)` : `${n} marcas (más de ${ctx.maxMarcas})`);
    return d;
  }
  const pares = [];
  for (let i = 0; i < n; i += 2) pares.push([seg(limpias[i].hora), seg(limpias[i + 1].hora)]);
  let efectivo = pares.reduce((s, [a, b]) => s + (b - a), 0) / 60;
  if (grupo.refrigerio_min && pares.length === 1 && grupo.refrigerio_ini && grupo.refrigerio_fin) {
    const [a, b] = pares[0];
    if (a <= seg(`${grupo.refrigerio_ini}:00`) && b >= seg(`${grupo.refrigerio_fin}:00`)) {
      efectivo -= grupo.refrigerio_min; obs.push(`Se descontaron ${grupo.refrigerio_min} min de refrigerio (no marcado)`);
    }
  }
  if (pares.length > 1) obs.push(`${pares.length - 1} salida(s) intermedia(s) descontada(s)`);
  d.efectivo_min = r2(efectivo);
  if (laborable) {
    const ent = seg(`${grupo.entrada}:00`) / 60, sal = seg(`${grupo.salida}:00`) / 60;
    const primera = pares[0][0] / 60, ultima = pares[pares.length - 1][1] / 60;
    if (primera > ent + grupo.tolerancia_min) d.tardanza_min = r2(primera - ent);
    if (ultima < sal) d.salida_ant_min = r2(sal - ultima);
    d.deuda_min = r2(Math.max(0, grupo.jornada_min - efectivo));
    d.exceso_min = r2(Math.max(0, efectivo - grupo.jornada_min));
    d.estado = d.tardanza_min || d.deuda_min ? 'CON OBSERVACIÓN' : 'NORMAL';
  } else {
    d.deuda_min = 0;
    if (grupo.fin_semana === 'COMPENSABLE') { d.estado = 'DÍA A COMPENSAR'; d.compensable_min = r2(efectivo); obs.push('Genera un día libre según convenio (por confirmar)'); }
    else { d.estado = 'TRABAJO EN DÍA NO LABORABLE'; d.exceso_min = r2(efectivo); }
  }
  if (categorias.includes('FALLA DEL BIOMÉTRICO') || categorias.includes('CORTE DE ENERGÍA')) obs.push('Incluye marca manual por falla del biométrico');
  return d;
}

/**
 * Calcula todos los días del rango para un trabajador, aplicando la compensación de fin de semana.
 * cubierto(fecha) indica si hay datos importados de ese día; los que no, se omiten: no son faltas ni gastan compensaciones.
 */
export function calcularRango(marcasPorFecha, grupo, ctx, desde, hasta, cubierto = () => true) {
  const dias = []; let creditos = 0;
  for (const f of rangoFechas(desde, hasta)) {
    if (!cubierto(f)) continue;
    const d = calcularDia(f, marcasPorFecha.get(f) || [], grupo, ctx);
    if (d.estado === 'DÍA A COMPENSAR') creditos++;
    else if (d.estado === 'SIN MARCAS' && creditos > 0 && grupo.fin_semana === 'COMPENSABLE') {
      creditos--; d.estado = 'COMPENSADO (SUGERIDO)'; d.deuda_min = 0; d.revisar = false;
      d.observaciones = ['Se usa un fin de semana trabajado; confirmar con la responsable'];
    }
    dias.push(d);
  }
  return dias;
}

export const ESTADOS = ['NORMAL', 'CON OBSERVACIÓN', 'SIN MARCAS', 'A REVISAR', 'VACACIONES', 'DESCANSO MÉDICO', 'PERMISO',
  'LICENCIA', 'JUSTIFICADO', 'FALTA', 'FERIADO', 'DESCANSO', 'DÍA A COMPENSAR', 'COMPENSADO (SUGERIDO)', 'COMPENSADO',
  'TRABAJO EN DÍA NO LABORABLE'];
