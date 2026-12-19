// Calidad de datos y conciliación con el SIGA. Funciones puras sobre los días que calcula el módulo de asistencia (ADR-010).
import { categoriaMotivo } from '../asistencia/motor.js';

// ---------- conciliación por causa ----------
/**
 * Causas de la diferencia entre lo que cobra el SIGA y lo que calcula el sistema.
 * pendiente: el sistema todavía no calculó esos días, así que esas horas no están resueltas.
 */
export const CAUSAS = [
  { clave: 'feriados', nombre: 'Feriados', detalle: 'El SIGA cuenta el feriado como día no trabajado.' },
  { clave: 'vacaciones', nombre: 'Vacaciones', detalle: 'Están registradas, pero el SIGA igual cobra la jornada.' },
  { clave: 'descanso_medico', nombre: 'Descansos médicos', detalle: 'Están registrados como marca manual y el SIGA cobra la jornada.' },
  { clave: 'permisos', nombre: 'Permisos y licencias', detalle: 'Tienen un motivo que justifica el día completo, o una papeleta con goce del jefe inmediato.' },
  { clave: 'compensacion', nombre: 'Fines de semana compensados', detalle: 'Se usa un día libre ganado por trabajar en fin de semana.' },
  { clave: 'ajustes', nombre: 'Ajustes de la responsable', detalle: 'Días que la responsable justificó o confirmó como falta.' },
  { clave: 'refrigerio', nombre: 'Refrigerio', detalle: 'El SIGA lo cuenta como tiempo trabajado; el sistema lo descuenta.' },
  { clave: 'fuera_horario', nombre: 'Tiempo fuera del horario', detalle: 'El SIGA cuenta lo trabajado antes de la entrada o después de la salida; el sistema solo cuenta la jornada dentro del horario y perdona la tolerancia.' },
  { clave: 'salidas', nombre: 'Salidas intermedias', detalle: 'El SIGA solo mira la primera y la última marca; el sistema descuenta las salidas.' },
  { clave: 'jornada', nombre: 'Horario o marcas distintas', detalle: 'La jornada del grupo o las marcas no son las que usó el SIGA.' },
  { clave: 'no_laborable', nombre: 'Días no laborables', detalle: 'El SIGA esperaba trabajo en un día que el grupo no labora.' },
  { clave: 'sin_siga', nombre: 'Sin cálculo del SIGA', detalle: 'Falta importar el reporte de horas de esos días.' },
  { clave: 'por_revisar', nombre: 'Días por revisar', detalle: 'Marcas impares o más de las permitidas. El sistema no los calcula hasta que alguien decida.', pendiente: true },
];
const CAUSA_DE_ESTADO = { FERIADO: 'feriados', VACACIONES: 'vacaciones', 'DESCANSO MÉDICO': 'descanso_medico', 'COMPENSADO (SUGERIDO)': 'compensacion', COMPENSADO: 'compensacion',
  'DÍA A COMPENSAR': 'compensacion', 'A REVISAR': 'por_revisar', DESCANSO: 'no_laborable', 'TRABAJO EN DÍA NO LABORABLE': 'no_laborable',
  'SIN MARCAS': 'jornada', FALTA: 'jornada' };
const CALCULADOS = new Set(['NORMAL', 'CON OBSERVACIÓN']);

const seg = (h) => { const [a, b, c = 0] = h.split(':').map(Number); return a * 3600 + b * 60 + c; };
// Se trabaja en centésimas de minuto enteras: así la suma de las causas es exacta y no arrastra decimales.
const cent = (min) => Math.round((min || 0) * 100);
const min = (c) => c / 100;

/**
 * Reparte la diferencia de un día (SIGA menos sistema) entre sus causas. Devuelve Map(causa -> centésimas de minuto).
 * En un día calculado se aplica una corrección a la vez (jornada, salidas, tiempo fuera del horario, refrigerio) y se anota cuánto cambia la deuda en cada paso;
 * por construcción, los pasos suman la diferencia del día.
 */
export function causasDelDia(d, grupo) {
  const causas = new Map();
  const anotar = (k, v) => { if (v) causas.set(k, (causas.get(k) || 0) + v); };
  const propia = cent(d.deuda_min);
  if (!d.siga) { anotar('sin_siga', -propia); return causas; }
  const siga = cent(d.siga.deuda_min);
  const ajustado = d.ajuste && !d.ajuste.desactualizado && (d.ajuste.tipo === 'JUSTIFICADO' || d.ajuste.tipo === 'FALTA CONFIRMADA');
  // Lo que cubre una papeleta con goce es un permiso; el resto del día se reparte como siempre
  const goce = ajustado ? 0 : cent(d.goce_min);
  anotar('permisos', goce);
  if (ajustado) anotar('ajustes', siga - propia);
  else if (CALCULADOS.has(d.estado)) {
    const s = d.marcas.map((m) => seg(m.hora)); const jornada = grupo.jornada_min;
    const bruto = (s.at(-1) - s[0]) / 60;
    let enPares = 0; for (let i = 0; i + 1 < s.length; i += 2) enPares += (s[i + 1] - s[i]) / 60;
    const conBruto = cent(Math.max(0, jornada - bruto)); const conPares = cent(Math.max(0, jornada - enPares));
    // El refrigerio se aplica antes que el recorte al horario: así el tiempo fuera del horario aparece aunque la persona pase la jornada
    const conRefrigerio = cent(Math.max(0, jornada - (enPares - (d.refrigerio_desc_min || 0))));
    const pasos = [['jornada', siga - conBruto], ['salidas', conBruto - conPares], ['refrigerio', conPares - conRefrigerio], ['fuera_horario', conRefrigerio - propia - goce]];
    // Una centésima suelta es redondeo: se suma al paso siguiente en vez de aparecer como una causa propia
    if (Math.abs(pasos[0][1]) === 1) { const sig = pasos.slice(1).find(([, v]) => v); if (sig) { sig[1] += pasos[0][1]; pasos[0][1] = 0; } }
    for (const [k, v] of pasos) anotar(k, v);
  } else anotar(CAUSA_DE_ESTADO[d.estado] || 'permisos', siga - propia - goce);
  return causas;
}

/** resultados: [{ trabajador, grupo, dias }] del módulo de asistencia. Todos los valores de salida están en minutos. */
export function conciliarConSiga(resultados) {
  const total = new Map(CAUSAS.map((c) => [c.clave, { min: 0, dias: 0 }])); let siga = 0, propia = 0;
  const trabajadores = resultados.map(({ trabajador: t, grupo, dias }) => {
    const w = { dni: t.dni, nombres: t.nombres, grupo: t.grupo, siga: 0, propia: 0, causas: {} };
    for (const d of dias) {
      w.siga += cent(d.siga?.deuda_min); w.propia += cent(d.deuda_min);
      for (const [k, v] of causasDelDia(d, grupo)) { w.causas[k] = (w.causas[k] || 0) + v; const c = total.get(k); c.min += v; c.dias++; }
    }
    siga += w.siga; propia += w.propia;
    const suma = Object.values(w.causas).reduce((a, b) => a + b, 0);
    return { ...w, siga: min(w.siga), propia: min(w.propia), diferencia: min(w.siga - w.propia), cuadra: suma === w.siga - w.propia,
      causas: Object.fromEntries(Object.entries(w.causas).map(([k, v]) => [k, min(v)])) };
  });
  const causas = CAUSAS.map((c) => ({ ...c, pendiente: !!c.pendiente, min: min(total.get(c.clave).min), dias: total.get(c.clave).dias,
    redondeo: Math.abs(total.get(c.clave).min) < 100 })).filter((c) => c.dias);
  // redondeo: menos de un minuto en todo el periodo. Suma en el total, pero no es una causa que haya que mirar.
  causas.sort((a, b) => a.pendiente - b.pendiente || b.min - a.min);
  const suma = [...total.values()].reduce((a, c) => a + c.min, 0);
  return { siga: min(siga), propia: min(propia), diferencia: min(siga - propia), pendiente: min(total.get('por_revisar').min), cuadra: suma === siga - propia, causas, trabajadores };
}

// ---------- indicadores ----------
const SIN_EVALUAR = new Set(['DESCANSO', 'FERIADO']);
const JUSTIFICAN = new Set(['VACACIONES', 'DESCANSO MÉDICO', 'PERMISO', 'LICENCIA']);
const original = (d) => d.estado_calculado || d.estado;
/** Marcas manuales que reemplazan al biométrico. Las de vacaciones o descansos son un registro normal, no un problema de datos. */
export const manualesDeReemplazo = (d) => (JUSTIFICAN.has(original(d)) ? 0 : d.manuales);

export function indicadores(dias, reglasMotivo) {
  const r = { dias: 0, sinAyuda: 0, revisar: 0, impares: 0, sinMarcas: 0, marcas: 0, manuales: 0, rebotes: 0, sinClasificar: 0 };
  for (const d of dias) {
    r.marcas += d.marcas.length; r.manuales += manualesDeReemplazo(d); r.rebotes += d.rebotes;
    for (const m of d.marcas) if (m.manual && ['', 'OTRO'].includes(categoriaMotivo(m.motivo, reglasMotivo))) r.sinClasificar++;
    if (SIN_EVALUAR.has(d.estado)) continue;
    r.dias++;
    if (original(d) === 'A REVISAR') r.impares++; if (original(d) === 'SIN MARCAS') r.sinMarcas++;
    if (d.revisar) r.revisar++; else if (!d.ajuste || d.ajuste.tipo === 'NOTA') r.sinAyuda++;
  }
  const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : null);
  return { ...r, pctSinAyuda: pct(r.sinAyuda, r.dias), pctManuales: pct(r.manuales, r.marcas) };
}

// ---------- casos que conviene revisar ----------
// Reglas simples y explicables. Señalan dónde mirar; no prueban una falta de nadie.
export const UMBRALES = Object.freeze({
  minTrabajadores: 3,        // una fecha se señala solo si afecta al menos a estos trabajadores
  proporcionFalla: 0.25,     // ... y al menos a esta parte de los evaluados ese día
  proporcionSinMarcas: 0.5,  // más de la mitad sin marcas: puede ser un día no laborable sin registrar
  repeticiones: 3,           // veces que se repite la misma hora, al segundo ...
  ventanaDias: 30,           // ... dentro de estos días
  minManuales: 5,            // menos marcas manuales que esto no se señala
  minParaComparar: 5,        // trabajadores necesarios para comparar entre ellos
  minMeses: 4,               // meses necesarios para comparar a un trabajador consigo mismo
  desviaciones: 2,
});

export function cuartil(valores, q) {
  const v = [...valores].sort((a, b) => a - b); const p = (v.length - 1) * q; const i = Math.floor(p);
  return v[i] + (v[Math.min(i + 1, v.length - 1)] - v[i]) * (p - i);
}
/** Límite superior de Tukey: por encima se considera fuera de lo común. */
export const limiteAtipico = (valores) => { const a = cuartil(valores, 0.25), b = cuartil(valores, 0.75); return b + 1.5 * (b - a); };

const dmy = (f) => `${f.slice(8, 10)}/${f.slice(5, 7)}/${f.slice(0, 4)}`;
const dec = (n) => String(Math.round(n * 10) / 10); // punto decimal, como se escribe en el Perú
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const dias = (a, b) => (Date.parse(b) - Date.parse(a)) / 86400000;

/**
 * resultados: [{ trabajador, dias }]. marcasBiometrico: [{ dni, fecha, hora }], solo de reportes que distinguen las marcas manuales.
 */
export function detectarCasos(resultados, marcasBiometrico, umbrales = {}) {
  const u = { ...UMBRALES, ...umbrales }; const casos = [];
  const persona = new Map(resultados.map(({ trabajador: t }) => [t.dni, { dni: t.dni, nombres: t.nombres }]));

  // 1 y 2. Fechas con problemas en varios trabajadores a la vez
  const fechas = new Map();
  for (const { trabajador: t, dias: ds } of resultados) {
    for (const d of ds) {
      if (SIN_EVALUAR.has(d.estado) || original(d) === 'DÍA A COMPENSAR' || original(d) === 'TRABAJO EN DÍA NO LABORABLE') continue;
      if (!fechas.has(d.fecha)) fechas.set(d.fecha, { evaluados: 0, sinMarcas: [], falla: [] });
      const f = fechas.get(d.fecha); f.evaluados++;
      const ref = { ...persona.get(t.dni), fecha: d.fecha };
      if (original(d) === 'SIN MARCAS' || original(d) === 'COMPENSADO (SUGERIDO)') f.sinMarcas.push(ref);
      else if (original(d) === 'A REVISAR' || d.motivos.includes('FALLA DEL BIOMÉTRICO') || d.motivos.includes('CORTE DE ENERGÍA')) f.falla.push(ref);
    }
  }
  const limiteFalla = fechas.size ? limiteAtipico([...fechas.values()].map((f) => f.falla.length / f.evaluados)) : 0;
  for (const [fecha, f] of fechas) {
    if (f.sinMarcas.length >= u.minTrabajadores && f.sinMarcas.length / f.evaluados >= u.proporcionSinMarcas) {
      casos.push({ tipo: 'DIA_SIN_MARCAS', fecha, titulo: `Casi nadie marcó el ${dmy(fecha)}`, trabajadores: f.sinMarcas,
        mensaje: `${f.sinMarcas.length} de ${f.evaluados} trabajadores no tienen marcas. Puede ser un día no laborable que falta agregar en Feriados.`,
        regla: `Al menos ${u.minTrabajadores} trabajadores y la mitad de los evaluados sin marcas el mismo día.` });
    } else if (f.falla.length >= u.minTrabajadores && f.falla.length / f.evaluados >= u.proporcionFalla && f.falla.length / f.evaluados > limiteFalla) {
      casos.push({ tipo: 'FALLA_COMUN', fecha, titulo: `Posible falla del biométrico el ${dmy(fecha)}`, trabajadores: f.falla,
        mensaje: `${f.falla.length} de ${f.evaluados} trabajadores tienen marcas incompletas o manuales por falla. Cuando pasa a varios a la vez, suele ser el equipo.`,
        regla: `Al menos ${u.minTrabajadores} trabajadores y el ${Math.round(u.proporcionFalla * 100)} % de los evaluados, y más que en un día común.` });
    }
  }

  // 3. La misma hora, al segundo, varios días cercanos
  const horas = new Map();
  for (const m of marcasBiometrico) {
    if (!persona.has(m.dni)) continue;
    const k = `${m.dni} ${m.hora}`; if (!horas.has(k)) horas.set(k, new Set()); horas.get(k).add(m.fecha);
  }
  for (const [k, conjunto] of horas) {
    if (conjunto.size < u.repeticiones) continue;
    const fs = [...conjunto].sort(); let mejor = [];
    for (let i = 0; i < fs.length; i++) { const v = fs.filter((f, j) => j >= i && dias(fs[i], f) < u.ventanaDias); if (v.length > mejor.length) mejor = v; }
    if (mejor.length < u.repeticiones) continue;
    const [dni, hora] = k.split(' ');
    casos.push({ tipo: 'MISMA_HORA', fecha: mejor[0], titulo: `${persona.get(dni).nombres}: la misma hora ${mejor.length} días`,
      trabajadores: mejor.map((fecha) => ({ ...persona.get(dni), fecha })), mensaje: `Marcó exactamente a las ${hora} en ${mejor.map(dmy).join(', ')}. Coincidir al segundo es raro: conviene ver cómo se registraron.`,
      regla: `${u.repeticiones} o más marcas del biométrico a la misma hora, con segundos, dentro de ${u.ventanaDias} días.` });
  }

  // 4. Muchas marcas manuales frente a los demás
  const porTrabajador = resultados.map(({ trabajador: t, dias: ds }) => {
    const meses = new Map(); let total = 0, marcas = 0;
    for (const d of ds) { const n = manualesDeReemplazo(d); const mes = d.fecha.slice(0, 7); total += n; marcas += d.marcas.length; meses.set(mes, (meses.get(mes) || 0) + n); }
    return { dni: t.dni, total, pct: marcas ? (total / marcas) * 100 : 0, meses };
  });
  if (porTrabajador.length >= u.minParaComparar) {
    const limite = limiteAtipico(porTrabajador.map((w) => w.pct));
    for (const w of porTrabajador) {
      if (w.total < u.minManuales || w.pct <= limite) continue;
      casos.push({ tipo: 'MANUALES_ALTAS', titulo: `${persona.get(w.dni).nombres}: muchas marcas manuales`, trabajadores: [persona.get(w.dni)],
        mensaje: `${w.total} marcas manuales (${dec(w.pct)} % de las suyas). ${limite > 0 ? `Para sus compañeros, hasta ${dec(limite)} % es lo común` : 'Sus compañeros casi no tienen'}. Puede tener problemas con el lector.`,
        regla: 'Más que el tercer cuartil más 1.5 veces el rango entre cuartiles. No cuenta vacaciones, descansos, permisos ni licencias.' });
    }
  }
  // 5. Un mes fuera de lo común para el propio trabajador
  for (const w of porTrabajador) {
    if (w.meses.size < u.minMeses) continue;
    for (const [mes, n] of w.meses) {
      if (n < u.minManuales) continue;
      const otros = [...w.meses].filter(([m]) => m !== mes).map(([, v]) => v);
      const media = otros.reduce((a, b) => a + b, 0) / otros.length;
      const ds = Math.sqrt(otros.reduce((a, b) => a + (b - media) ** 2, 0) / otros.length);
      if (n <= media + u.desviaciones * Math.max(ds, 1)) continue;
      casos.push({ tipo: 'PICO_MENSUAL', fecha: `${mes}-01`, titulo: `${persona.get(w.dni).nombres}: pico de marcas manuales en ${MESES[Number(mes.slice(5)) - 1]}`,
        trabajadores: [{ ...persona.get(w.dni), fecha: `${mes}-01` }], mensaje: `${n} marcas manuales en el mes; en los demás meses tiene ${dec(media)} en promedio.`,
        regla: `Más que su promedio más ${u.desviaciones} desviaciones estándar, con ${u.minManuales} marcas o más.` });
    }
  }
  const orden = ['DIA_SIN_MARCAS', 'FALLA_COMUN', 'MISMA_HORA', 'MANUALES_ALTAS', 'PICO_MENSUAL'];
  return casos.sort((a, b) => orden.indexOf(a.tipo) - orden.indexOf(b.tipo) || (b.fecha || '').localeCompare(a.fecha || ''));
}
