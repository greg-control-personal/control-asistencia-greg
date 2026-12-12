// Motor de la cuenta de vacaciones. Funciones puras: no tocan la base de datos ni la hora del sistema.
// Las reglas marcadas como PENDIENTE se confirman con la resolución interna de la GRED; mientras tanto son parámetros.
//
// Base normativa: D. Leg. 1405 y su reglamento para el sector público (D. S. 013-2019-PCM).
// Criterio SERVIR, Informe 000682-2022-SERVIR-GPGSC (conclusión 3.1): si el periodo vacacional,
// completo o fraccionado, inicia o termina un viernes, se computan el sábado y el domingo siguientes.

export const PARAMS_DEFECTO = Object.freeze({
  derechoPorPeriodo: 30,          // días calendario por año de servicio
  diasHabilesFraccionables: 7,    // tope de días hábiles que se pueden gozar en fracciones cortas
  bloqueMinimoCalendario: 7,      // un goce más corto que esto cuenta como "fracción"
  // Cuándo sumar el sábado y el domingo de un goce que termina en viernes:
  //   'siempre'          -> lectura literal del criterio SERVIR (completo o fraccionado)
  //   'solo_fraccionado' -> solo si el goce es una fracción (< bloqueMinimoCalendario)
  //   'nunca'
  // PENDIENTE: el Excel de la oficina cuenta 13–31 oct 2025 (termina en viernes) como 19 días, no 21.
  // Eso coincide con 'solo_fraccionado' y no con 'siempre'.
  finDeSemanaSiViernes: 'solo_fraccionado',
  finDeSemanaEnMedioDia: false,   // PENDIENTE: ¿medio día de viernes arrastra el fin de semana?
});

// ---------- fechas (todo en UTC, como 'YYYY-MM-DD') ----------
const DIA_MS = 86400000;
const aFecha = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const aTexto = (f) => f.toISOString().slice(0, 10);
export const sumarDias = (s, n) => aTexto(new Date(aFecha(s).getTime() + n * DIA_MS));
export const diaSemana = (s) => aFecha(s).getUTCDay(); // 0 domingo … 5 viernes, 6 sábado
export const esFinDeSemana = (s) => { const d = diaSemana(s); return d === 0 || d === 6; };
export function rango(desde, hasta) {
  const out = [];
  for (let s = desde; s <= hasta; s = sumarDias(s, 1)) out.push(s);
  return out;
}
const sumarAnios = (s, n) => { const f = aFecha(s); f.setUTCFullYear(f.getUTCFullYear() + n); return aTexto(f); };
const dmy = (s) => `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}`;
const tramo = (a, b) => (a === b ? `del ${dmy(a)}` : `del ${dmy(a)} al ${dmy(b)}`);
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];

/** Describe los días como en el consolidado de la oficina: "jue 14, vie 15, sáb 16 y dom 17 de mayo del 2026". */
export function describirDias(dias, medioDia = false) {
  const a = dias[0], b = dias[dias.length - 1];
  const fin = (s, conAnio = true) => `${Number(s.slice(8))} de ${MESES[Number(s.slice(5, 7)) - 1]}${conAnio ? ` del ${s.slice(0, 4)}` : ''}`;
  if (medioDia) return `medio día del ${DIAS[diaSemana(a)]} ${fin(a)}`;
  if (dias.length === 1) return `${DIAS[diaSemana(a)]} ${fin(a)}`;
  const mismoMes = a.slice(0, 7) === b.slice(0, 7);
  if (dias.length <= 4 && mismoMes) {
    const n = dias.map((d) => `${DIAS[diaSemana(d)]} ${Number(d.slice(8))}`);
    return `${n.slice(0, -1).join(', ')} y ${n.at(-1)} de ${MESES[Number(a.slice(5, 7)) - 1]} del ${a.slice(0, 4)}`;
  }
  return mismoMes ? `del ${Number(a.slice(8))} al ${fin(b)}` : `del ${fin(a, a.slice(0, 4) !== b.slice(0, 4))} al ${fin(b)}`;
}

// ---------- cómputo de un goce ----------
// goce: { desde, hasta?, medioDia?, diasDeclarados?, expediente?, periodo? }
export function computarGoce(goce, opciones = {}) {
  const p = { ...PARAMS_DEFECTO, ...(opciones.params || {}) };
  const feriados = new Set(opciones.feriados || []);
  const hasta = goce.hasta || goce.desde;
  if (hasta < goce.desde) throw new Error(`Goce con fechas invertidas: ${goce.desde} > ${hasta}`);
  const base = rango(goce.desde, hasta);

  if (goce.medioDia) {
    if (base.length !== 1) throw new Error('El medio día solo aplica a un día');
    const agrega = p.finDeSemanaEnMedioDia && diaSemana(hasta) === 5;
    const extra = agrega ? [sumarDias(hasta, 1), sumarDias(hasta, 2)] : [];
    return { dias: [...base, ...extra], agregados: extra, computados: 0.5 + extra.length, habiles: 0.5, esFraccion: true };
  }

  const esFraccion = base.length < p.bloqueMinimoCalendario;
  const aplicaRegla = p.finDeSemanaSiViernes === 'siempre' || (p.finDeSemanaSiViernes === 'solo_fraccionado' && esFraccion);
  const agregados = aplicaRegla && diaSemana(hasta) === 5 ? [sumarDias(hasta, 1), sumarDias(hasta, 2)] : [];
  const dias = [...base, ...agregados];
  const habiles = base.filter((d) => !esFinDeSemana(d) && !feriados.has(d)).length;
  return { dias, agregados, computados: dias.length, habiles, esFraccion };
}

// ---------- periodos ----------
// PENDIENTE: confirmar si el periodo se cuenta desde la fecha de ingreso o por año calendario, y cómo se etiqueta.
/** Un periodo por cada año de servicio. El derecho se genera al cumplirlo. */
export function periodosDesdeIngreso(fechaIngreso, hasta) {
  const out = [];
  for (let i = 0; ; i++) {
    const inicio = sumarAnios(fechaIngreso, i);
    if (inicio > hasta) break;
    const fin = sumarDias(sumarAnios(fechaIngreso, i + 1), -1);
    const [a, b] = [inicio.slice(0, 4), fin.slice(0, 4)];
    out.push({ etiqueta: a === b ? a : `${a}-${b}`, inicio, fin, disponibleDesde: sumarDias(fin, 1) });
  }
  return out;
}
/** Un periodo por año calendario ("2025"), que se goza desde el 1 de enero siguiente. */
export function periodosPorAnio(primerAnio, hasta) {
  const out = [];
  for (let a = Number(primerAnio); a <= Number(hasta.slice(0, 4)); a++) {
    out.push({ etiqueta: String(a), inicio: `${a}-01-01`, fin: `${a}-12-31`, disponibleDesde: `${a + 1}-01-01` });
  }
  return out;
}

// ---------- cuenta completa de un trabajador ----------
// datos: { fechaIngreso?, periodos?: [{etiqueta, inicio?, fin?, disponibleDesde?}], goces: [...], feriados?, fechaCorte }
export function calcularCuenta(datos, params = {}) {
  const p = { ...PARAMS_DEFECTO, ...params };
  const opciones = { params: p, feriados: datos.feriados };
  const periodos = (datos.periodos || periodosDesdeIngreso(datos.fechaIngreso, datos.fechaCorte))
    .map((x) => ({ ...x, derecho: p.derechoPorPeriodo, tomados: 0, habilesFraccionados: 0, goces: [] }));
  const alertas = []; const sinPeriodo = [];
  const ocupados = new Map(); // fecha -> expediente, para detectar solapamientos

  const goces = [...datos.goces].sort((a, b) => a.desde.localeCompare(b.desde));
  for (const g of goces) {
    const c = computarGoce(g, opciones);
    const ref = { expediente: g.expediente, goceId: g.id, fecha: g.desde };
    const cuando = tramo(g.desde, g.hasta || g.desde);
    const solapados = c.dias.filter((d) => ocupados.has(d));
    if (solapados.length) {
      alertas.push({ ...ref, tipo: 'SOLAPAMIENTO', fecha: solapados[0], dias: solapados, conExpediente: ocupados.get(solapados[0]),
        mensaje: `${plural(solapados.length, 'día está', 'días están')} en dos goces a la vez: ${solapados.map(dmy).join(', ')}.` });
    }
    for (const d of c.dias) if (!ocupados.has(d)) ocupados.set(d, g.expediente);
    if (g.diasDeclarados != null && g.diasDeclarados !== c.computados) {
      const finde = c.agregados.length ? ' La diferencia suele ser el sábado y el domingo que siguen a un viernes.' : '';
      alertas.push({ ...ref, tipo: 'DIAS_DECLARADOS_DISTINTOS', declarados: g.diasDeclarados, computados: c.computados,
        mensaje: `El goce ${cuando} dice ${plural(g.diasDeclarados, 'día', 'días')}, pero según las reglas son ${c.computados}.${finde}` });
    }

    const per = g.periodo ? periodos.find((x) => x.etiqueta === g.periodo) : periodos.find((x) => x.tomados + c.computados <= x.derecho);
    if (!per) {
      sinPeriodo.push({ ...g, ...c });
      alertas.push({ ...ref, tipo: 'SIN_PERIODO', mensaje: g.periodo
        ? `El goce ${cuando} es del periodo ${g.periodo}, que no está en la cuenta. No se descuenta de ningún saldo.`
        : `El goce ${cuando} no cabe completo en ningún periodo. Indique a cuál pertenece.` });
      continue;
    }
    per.tomados += c.computados;
    if (c.esFraccion) per.habilesFraccionados += c.habiles;
    per.goces.push({ ...g, ...c });
    if (per.disponibleDesde && g.desde < per.disponibleDesde) {
      alertas.push({ ...ref, tipo: 'ADELANTO', periodo: per.etiqueta,
        mensaje: `El goce ${cuando} es anterior al ${dmy(per.disponibleDesde)}, cuando se genera el derecho del periodo ${per.etiqueta}. Requiere acuerdo de adelanto.` });
    }
  }

  for (const per of periodos) {
    per.saldo = per.derecho - per.tomados;
    if (per.tomados > per.derecho) {
      alertas.push({ tipo: 'TOPE_EXCEDIDO', periodo: per.etiqueta, mensaje: `Periodo ${per.etiqueta}: ${per.tomados} días tomados de ${per.derecho}.` });
    }
    if (per.habilesFraccionados > p.diasHabilesFraccionables) {
      alertas.push({ tipo: 'FRACCIONAMIENTO_EXCEDIDO', periodo: per.etiqueta,
        mensaje: `Periodo ${per.etiqueta}: ${per.habilesFraccionados} días hábiles tomados en partes cortas; el máximo es ${p.diasHabilesFraccionables}.` });
    }
    // Derecho ya generado y no gozado. Si pasó un año más sin gozarlo, se marca como acumulado.
    // PENDIENTE: confirmar qué hace la entidad con el saldo acumulado (¿lo programa de oficio?).
    if (per.disponibleDesde && per.disponibleDesde <= datos.fechaCorte && per.saldo > 0) {
      const acumulado = sumarAnios(per.disponibleDesde, 1) <= datos.fechaCorte;
      alertas.push({ tipo: acumulado ? 'SALDO_ACUMULADO' : 'SALDO_PENDIENTE', periodo: per.etiqueta, saldo: per.saldo,
        mensaje: `Periodo ${per.etiqueta}: ${plural(per.saldo, 'día', 'días')} ${acumulado ? 'sin gozar desde hace más de un año' : 'por gozar'}.` });
    }
  }
  return { periodos, alertas, sinPeriodo };
}

/** Periodo más antiguo, con el derecho ya generado, donde caben completos los días. Null si no hay ninguno. */
export function sugerirPeriodo(periodos, computados, desde) {
  return periodos.find((x) => (!x.disponibleDesde || x.disponibleDesde <= desde) && x.tomados + computados <= x.derecho)?.etiqueta || null;
}

// ---------- conciliación con el SIGA ----------
/** Agrupa días consecutivos. Los fines de semana y feriados intermedios sin registro no cortan el bloque. */
export function detectarBloques(fechasVacaciones, feriados = []) {
  const libres = new Set(feriados);
  const bloques = [];
  for (const f of [...new Set(fechasVacaciones)].sort()) {
    const ult = bloques[bloques.length - 1];
    if (ult && rango(sumarDias(ult.hasta, 1), sumarDias(f, -1)).every((d) => esFinDeSemana(d) || libres.has(d))) { ult.hasta = f; ult.dias.push(f); continue; }
    bloques.push({ desde: f, hasta: f, dias: [f] });
  }
  return bloques;
}

/**
 * Compara los goces registrados con lo que tiene el SIGA.
 * diasSiga: [{ fecha, tipo }], donde tipo es VACACIONES (marca manual), ASISTIO (marcó en el biométrico) o SIN_MARCA (día laborable
 * importado y vacío). Un mismo día puede venir como VACACIONES y como ASISTIO.
 */
export function conciliar({ goces, diasSiga, params, feriados }) {
  const opciones = { params: { ...PARAMS_DEFECTO, ...(params || {}) }, feriados };
  const dueno = new Map();
  for (const g of goces) for (const d of computarGoce(g, opciones).dias) if (!dueno.has(d)) dueno.set(d, g);
  const alertas = [];
  const bloquesPropuestos = detectarBloques(diasSiga.filter((x) => x.tipo === 'VACACIONES' && !dueno.has(x.fecha)).map((x) => x.fecha), feriados);
  for (const b of bloquesPropuestos) {
    alertas.push({ tipo: 'SIGA_SIN_EXPEDIENTE', desde: b.desde, hasta: b.hasta, fecha: b.desde, dias: b.dias,
      mensaje: `El SIGA tiene vacaciones ${tramo(b.desde, b.hasta)} y falta asociar su expediente.` });
  }
  // Un aviso por goce, no uno por día. Quien goza medio día trabaja el otro medio: marcar ese día es normal.
  const avisar = (tipo, mensaje) => {
    const porGoce = new Map();
    for (const x of diasSiga) {
      const g = dueno.get(x.fecha);
      if (x.tipo !== tipo || !g || g.medioDia) continue;
      if (!porGoce.has(g)) porGoce.set(g, []);
      porGoce.get(g).push(x.fecha);
    }
    const lista = (dias) => (dias.length <= 3 ? dias.map(dmy).join(', ') : `${dias.slice(0, 3).map(dmy).join(', ')} y ${dias.length - 3} más`);
    return [...porGoce].map(([g, dias]) => ({ expediente: g.expediente, goceId: g.id, fecha: dias[0], dias,
      mensaje: mensaje(plural(dias.length, 'día', 'días'), `${tramo(g.desde, g.hasta || g.desde)}${dias.length < rango(g.desde, g.hasta || g.desde).length ? ` (${lista(dias)})` : ''}`) }));
  };
  for (const a of avisar('ASISTIO', (n, t) => `Marcó asistencia en ${n} del goce ${t}. Puede que no haya tomado esas vacaciones o que las fechas estén mal.`)) alertas.push({ ...a, tipo: 'EXPEDIENTE_CON_ASISTENCIA' });
  for (const a of avisar('SIN_MARCA', (n, t) => `Al SIGA le falta registrar ${n} del goce ${t}. El SIGA los cuenta como deuda.`)) alertas.push({ ...a, tipo: 'FALTA_EN_SIGA' });
  return { alertas, bloquesPropuestos };
}
