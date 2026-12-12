'use strict';
// Motor de cuenta de vacaciones (borrador ejecutable).
// Funciones puras: no tocan la base de datos ni la hora del sistema.
// Las reglas marcadas con PENDIENTE se confirman con la resolución interna de la GRED.
//
// Base normativa: D. L. 1405 y su reglamento para el sector público (D. S. 013-2019-PCM).
// Criterio SERVIR, Informe 000682-2022-SERVIR-GPGSC (conclusión 3.1): si el periodo vacacional,
// completo o fraccionado, inicia o termina un viernes, se computan el sábado y el domingo siguientes.

const PARAMS_DEFECTO = Object.freeze({
  derechoPorPeriodo: 30,          // días calendario por año de servicio
  diasHabilesFraccionables: 7,    // tope de días hábiles que se pueden gozar en fracciones cortas
  bloqueMinimoCalendario: 7,      // un goce más corto que esto cuenta como "fracción"
  // Cuándo sumar el sábado y el domingo de un goce que termina en viernes:
  //   'siempre'          -> lectura literal del criterio SERVIR (completo o fraccionado)
  //   'solo_fraccionado' -> solo si el goce es una fracción (< bloqueMinimoCalendario)
  //   'nunca'
  // PENDIENTE: el Excel de la oficina cuenta 13–31 oct 2025 (termina en viernes) como 19 días, no 21.
  // Eso coincide con 'solo_fraccionado' y no con 'siempre'. Confirmar con la resolución.
  finDeSemanaSiViernes: 'solo_fraccionado',
  finDeSemanaEnMedioDia: false,   // PENDIENTE: ¿medio día de viernes arrastra el fin de semana?
});

// ---------- fechas (todo en UTC, como 'YYYY-MM-DD') ----------
const DIA_MS = 86400000;
const aFecha = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const aTexto = (f) => f.toISOString().slice(0, 10);
const sumarDias = (s, n) => aTexto(new Date(aFecha(s).getTime() + n * DIA_MS));
const diaSemana = (s) => aFecha(s).getUTCDay(); // 0 domingo … 5 viernes, 6 sábado
const esFinDeSemana = (s) => { const d = diaSemana(s); return d === 0 || d === 6; };
function rango(desde, hasta) {
  const out = [];
  for (let s = desde; s <= hasta; s = sumarDias(s, 1)) out.push(s);
  return out;
}
const sumarAnios = (s, n) => { const f = aFecha(s); f.setUTCFullYear(f.getUTCFullYear() + n); return aTexto(f); };

// ---------- cómputo de un goce ----------
// goce: { desde, hasta?, medioDia?, diasDeclarados?, expediente?, periodo? }
function computarGoce(goce, opciones = {}) {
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

// ---------- periodos a partir de la fecha de ingreso ----------
// PENDIENTE: confirmar si el periodo se cuenta desde la fecha de ingreso o por año calendario,
// y cómo se etiqueta ("2024-2025" o "2025").
function periodosDesdeIngreso(fechaIngreso, hasta) {
  const out = [];
  for (let i = 0; ; i++) {
    const inicio = sumarAnios(fechaIngreso, i);
    if (inicio > hasta) break;
    const fin = sumarDias(sumarAnios(fechaIngreso, i + 1), -1);
    out.push({ etiqueta: `${inicio.slice(0, 4)}-${fin.slice(0, 4)}`, inicio, fin, disponibleDesde: sumarDias(fin, 1) });
  }
  return out;
}

// ---------- cuenta completa de un trabajador ----------
// datos: { fechaIngreso?, periodos?: [{etiqueta, inicio?, fin?, disponibleDesde?}], goces: [...], feriados?, fechaCorte }
function calcularCuenta(datos, params = {}) {
  const p = { ...PARAMS_DEFECTO, ...params };
  const opciones = { params: p, feriados: datos.feriados };
  const periodos = (datos.periodos || periodosDesdeIngreso(datos.fechaIngreso, datos.fechaCorte))
    .map((x) => ({ ...x, derecho: p.derechoPorPeriodo, tomados: 0, habilesFraccionados: 0, goces: [] }));
  const alertas = [];
  const ocupados = new Map(); // fecha -> expediente, para detectar solapamientos

  const goces = [...datos.goces].sort((a, b) => a.desde.localeCompare(b.desde));
  for (const g of goces) {
    const c = computarGoce(g, opciones);
    let per = g.periodo ? periodos.find((x) => x.etiqueta === g.periodo)
      : periodos.find((x) => x.tomados + c.computados <= x.derecho);
    if (!per) {
      alertas.push({ tipo: 'SIN_PERIODO', expediente: g.expediente, mensaje: `No hay periodo para el goce del ${g.desde}` });
      continue;
    }
    per.tomados += c.computados;
    if (c.esFraccion) per.habilesFraccionados += c.habiles;
    per.goces.push({ ...g, ...c });

    if (g.diasDeclarados != null && g.diasDeclarados !== c.computados) {
      alertas.push({ tipo: 'DIAS_DECLARADOS_DISTINTOS', expediente: g.expediente,
        mensaje: `Declarados ${g.diasDeclarados}, computados ${c.computados}`, declarados: g.diasDeclarados, computados: c.computados });
    }
    if (per.disponibleDesde && g.desde < per.disponibleDesde) {
      alertas.push({ tipo: 'ADELANTO', expediente: g.expediente, periodo: per.etiqueta,
        mensaje: `Goce del ${g.desde} antes de generarse el derecho (${per.disponibleDesde}); requiere acuerdo de adelanto` });
    }
    for (const d of c.dias) {
      if (ocupados.has(d)) alertas.push({ tipo: 'SOLAPAMIENTO', expediente: g.expediente, fecha: d, conExpediente: ocupados.get(d), mensaje: `El ${d} ya está en otro goce` });
      else ocupados.set(d, g.expediente);
    }
  }

  for (const per of periodos) {
    per.saldo = per.derecho - per.tomados;
    if (per.tomados > per.derecho) {
      alertas.push({ tipo: 'TOPE_EXCEDIDO', periodo: per.etiqueta, mensaje: `${per.tomados} días tomados de ${per.derecho}` });
    }
    if (per.habilesFraccionados > p.diasHabilesFraccionables) {
      alertas.push({ tipo: 'FRACCIONAMIENTO_EXCEDIDO', periodo: per.etiqueta,
        mensaje: `${per.habilesFraccionados} días hábiles en fracciones (máximo ${p.diasHabilesFraccionables})` });
    }
    // Derecho ya generado y no gozado. Si pasó un año más sin gozarlo, se marca como acumulado.
    // PENDIENTE: confirmar qué hace la entidad con el saldo acumulado (¿lo programa de oficio?).
    if (per.disponibleDesde && per.disponibleDesde <= datos.fechaCorte && per.saldo > 0) {
      const acumulado = sumarAnios(per.disponibleDesde, 1) <= datos.fechaCorte;
      alertas.push({ tipo: acumulado ? 'SALDO_ACUMULADO' : 'SALDO_PENDIENTE', periodo: per.etiqueta, saldo: per.saldo,
        mensaje: acumulado ? `Periodo ${per.etiqueta}: ${per.saldo} días sin gozar por más de un año`
          : `Periodo ${per.etiqueta}: ${per.saldo} días por gozar` });
    }
  }
  return { periodos, alertas };
}

// ---------- conciliación con el SIGA ----------
// diasSiga: [{ fecha, tipo: 'VACACIONES' | 'ASISTIO' | 'SIN_MARCA' }]
function detectarBloques(fechasVacaciones) {
  // Agrupa días consecutivos. Un fin de semana entre dos días hábiles no corta el bloque,
  // porque el SIGA no registra marcas manuales en sábado ni en domingo.
  const ord = [...new Set(fechasVacaciones)].sort();
  const bloques = [];
  for (const f of ord) {
    const ult = bloques[bloques.length - 1];
    if (ult) {
      const huecos = rango(sumarDias(ult.hasta, 1), sumarDias(f, -1));
      if (huecos.every(esFinDeSemana)) { ult.hasta = f; ult.dias.push(f); continue; }
    }
    bloques.push({ desde: f, hasta: f, dias: [f] });
  }
  return bloques;
}

function conciliar({ goces, diasSiga, params, feriados }) {
  const opciones = { params: { ...PARAMS_DEFECTO, ...(params || {}) }, feriados };
  const cubiertos = new Map();
  for (const g of goces) for (const d of computarGoce(g, opciones).dias) cubiertos.set(d, g.expediente);
  const alertas = [];
  const vacSinExpediente = diasSiga.filter((x) => x.tipo === 'VACACIONES' && !cubiertos.has(x.fecha)).map((x) => x.fecha);
  for (const b of detectarBloques(vacSinExpediente)) {
    alertas.push({ tipo: 'SIGA_SIN_EXPEDIENTE', desde: b.desde, hasta: b.hasta, dias: b.dias,
      mensaje: `El SIGA tiene vacaciones del ${b.desde} al ${b.hasta} sin expediente registrado` });
  }
  for (const x of diasSiga) {
    if (x.tipo === 'ASISTIO' && cubiertos.has(x.fecha)) {
      alertas.push({ tipo: 'EXPEDIENTE_CON_ASISTENCIA', fecha: x.fecha, expediente: cubiertos.get(x.fecha),
        mensaje: `El ${x.fecha} figura en un expediente de vacaciones, pero el trabajador marcó asistencia` });
    }
  }
  return { alertas, bloquesPropuestos: detectarBloques(vacSinExpediente) };
}

module.exports = { PARAMS_DEFECTO, computarGoce, periodosDesdeIngreso, calcularCuenta, detectarBloques, conciliar, _fechas: { diaSemana, sumarDias, rango } };
