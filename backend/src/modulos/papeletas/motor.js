// Papeletas y regularización de horas (ADR-013). Funciones puras: reciben el día calculado y las papeletas, devuelven el día nuevo.
//
// Una papeleta la firma el jefe inmediato y es de uno de estos tipos:
//   PERMISO       salir antes, salir en medio de la jornada o entrar más tarde. Dice "a cuenta de" qué va ese tiempo.
//   PERMANENCIA   quedarse después de la salida (documentos urgentes). Solo deja constancia: no se paga ni compensa.
//   RECUPERACION  quedarse después de la salida para recuperar horas que se deben a cuenta de recuperación.
export const TIPOS = {
  PERMISO: 'Permiso (salida, ingreso tarde o salida en la jornada)',
  PERMANENCIA: 'Permanencia después de la salida',
  RECUPERACION: 'Recuperación de horas',
};
export const A_CUENTA = {
  CON_GOCE: 'Con goce: no se descuenta ni se recupera',
  RECUPERAR: 'A recuperar',
  DESCONTAR: 'A descontar',
};

const seg = (h) => { const [a, b, c = 0] = String(h).split(':').map(Number); return a * 3600 + b * 60 + c; };
const r2 = (x) => Math.round(x * 100) / 100;
const solape = (a, b, c, e) => Math.max(0, Math.min(b, e) - Math.max(a, c)) / 60;
const CALCULADOS = new Set(['NORMAL', 'CON OBSERVACIÓN']);

/**
 * Aplica las papeletas vigentes de un día.
 * d: día del motor de asistencia. grupo: reglas del grupo. margen: minutos después de la salida que no se señalan.
 * Devuelve el día con: goce_min (deuda cubierta con goce), a_recuperar_min, a_descontar_min (por papeleta) y recuperado_min.
 */
export function aplicarPapeletas(d, papeletas, grupo, margen = 60) {
  const r = { ...d, papeletas: papeletas.map((p) => ({ id: p.id, tipo: p.tipo, desde: p.desde, hasta: p.hasta, a_cuenta: p.a_cuenta || '', autoriza: p.autoriza,
    documento: p.documento || '' })), observaciones: [...d.observaciones], goce_min: 0, a_recuperar_min: 0, a_descontar_min: 0, recuperado_min: 0 };
  if (!papeletas.length || !grupo) return r;
  const ent = seg(`${grupo.entrada}:00`), sal = seg(`${grupo.salida}:00`);
  const cuenta = (p, min) => {
    if (p.a_cuenta === 'CON_GOCE') { r.goce_min += min; r.deuda_min = r2(r.deuda_min - min); }
    else if (p.a_cuenta === 'RECUPERAR') r.a_recuperar_min += min;
    else r.a_descontar_min += min;
  };
  const quien = (p) => `${p.autoriza}${p.documento ? `, ${p.documento}` : ''}`;

  if (d.estado === 'SIN MARCAS') {
    // Un permiso puede cubrir un día sin marcas (por ejemplo, una diligencia todo el día)
    for (const p of papeletas.filter((x) => x.tipo === 'PERMISO')) {
      const min = r2(Math.min(r.deuda_min, solape(seg(p.desde), seg(p.hasta), ent, sal)));
      if (!min) continue;
      cuenta(p, min); r.observaciones.push(`Permiso de ${Math.round(min)} min ${A_CUENTA[p.a_cuenta].toLowerCase()} (${quien(p)})`);
    }
    if (r.goce_min + r.a_recuperar_min + r.a_descontar_min >= d.deuda_min) { r.revisar = false; r.estado = 'PERMISO'; }
    return fin(r);
  }
  if (!CALCULADOS.has(d.estado)) return r;

  const horas = d.marcas.map((m) => seg(m.hora));
  const primera = horas[0], ultima = horas.at(-1);
  let autorizadoDespues = 0;
  for (const p of papeletas) {
    const a = seg(p.desde), b = seg(p.hasta);
    if (p.tipo === 'PERMISO') {
      // Las papeletas se escriben al minuto: un ingreso "hasta las 08:05" cubre también una marca de las 08:05:22
      const bFin = primera <= b + 59 && primera > b ? primera : b;
      // La parte antes de la primera marca cubre la tardanza; el resto, lo que quedó por regularizar
      const alInicio = solape(a, bFin, ent, primera);
      const tard = r2(Math.min(r.deuda_tardanza_min, alInicio));
      const reg = r2(Math.min(r.por_regularizar_min, solape(a, b, ent, sal) - solape(a, b, ent, primera)));
      r.deuda_tardanza_min = r2(r.deuda_tardanza_min - tard); r.por_regularizar_min = r2(r.por_regularizar_min - reg);
      if (tard + reg > 0) { cuenta(p, r2(tard + reg)); r.observaciones.push(`Permiso de ${Math.round(tard + reg)} min ${A_CUENTA[p.a_cuenta].toLowerCase()} (${quien(p)})`); }
    } else {
      const despues = solape(a, b, Math.max(sal, primera), ultima);
      autorizadoDespues += despues;
      if (p.tipo === 'RECUPERACION') { r.recuperado_min += despues; r.observaciones.push(`Recuperó ${Math.round(despues)} min después de la salida (${quien(p)})`); }
      else if (despues) r.observaciones.push(`Permanencia autorizada de ${Math.round(despues)} min (${quien(p)}): solo constancia, no se paga`);
    }
  }
  if (autorizadoDespues) {
    const sinPermiso = r2(Math.max(0, d.exceso_min - autorizadoDespues));
    r.permanencia_min = sinPermiso > margen ? sinPermiso : 0;
    r.observaciones = r.observaciones.filter((o) => !o.startsWith('Se quedó'));
    if (r.permanencia_min) r.observaciones.push(`Se quedó ${Math.round(sinPermiso)} min después de la salida fuera de lo autorizado: no se paga ni compensa`);
  }
  if (!r.deuda_min && !r.deuda_tardanza_min) r.estado = 'NORMAL';
  return fin(r);
}
const fin = (r) => { for (const k of ['goce_min', 'a_recuperar_min', 'a_descontar_min', 'recuperado_min']) r[k] = r2(r[k]); return r; };

/**
 * Saldo de horas de un mes. decision: 'RECUPERAR' | 'DESCONTAR' | null, para las horas por regularizar sin papeleta.
 * cerrado: el mes ya terminó. Al cierre, lo que nadie decidió y lo que no se recuperó a tiempo se descuenta.
 * Todo en minutos. La falta confirmada se cuenta aparte, en días.
 */
export function saldoDelMes(dias, decision = null, cerrado = false) {
  const s = { tardanza_min: 0, permisos_descontar_min: 0, permisos_recuperar_min: 0, sin_papeleta_min: 0, recuperado_min: 0, goce_min: 0, faltas: 0, tardanzas: 0 };
  for (const d of dias) {
    s.tardanza_min += d.deuda_tardanza_min || 0; s.permisos_descontar_min += d.a_descontar_min || 0; s.permisos_recuperar_min += d.a_recuperar_min || 0;
    s.sin_papeleta_min += d.por_regularizar_min || 0; s.recuperado_min += d.recuperado_min || 0; s.goce_min += d.goce_min || 0;
    if (d.estado === 'FALTA') s.faltas++;
    if (d.deuda_tardanza_min > 0) s.tardanzas++;
  }
  const sinDecidir = decision ? 0 : s.sin_papeleta_min;
  const aRecuperar = s.permisos_recuperar_min + (decision === 'RECUPERAR' ? s.sin_papeleta_min : 0);
  const pendienteRecuperar = Math.max(0, aRecuperar - s.recuperado_min);
  let descontar = s.tardanza_min + s.permisos_descontar_min + (decision === 'DESCONTAR' ? s.sin_papeleta_min : 0);
  if (cerrado) descontar += sinDecidir + pendienteRecuperar;
  const salida = { ...s, decision, cerrado, a_recuperar_min: aRecuperar, pendiente_recuperar_min: cerrado ? 0 : pendienteRecuperar,
    recuperado_de_mas_min: Math.max(0, s.recuperado_min - aRecuperar), sin_decidir_min: cerrado ? 0 : sinDecidir,
    no_recuperado_min: cerrado ? pendienteRecuperar : 0, descontar_min: descontar };
  for (const k of Object.keys(salida)) if (typeof salida[k] === 'number' && k.endsWith('_min')) salida[k] = r2(salida[k]);
  return salida;
}
