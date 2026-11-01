// Lectura de los reportes exportados por el SIGA. Los ".xls" del SIGA son tablas HTML.
// Tipos reconocidos por sus columnas:
//   MARCACIONES -> una fila por marca, con tipo (0 biométrico / 1 manual) y motivo.  (fuente preferida)
//   HORAS       -> "Horas laboradas vs horas por recuperar": una fila por día con el cálculo del SIGA.
//   DETALLE     -> "Detalle de marcaciones": una fila por día con las marcas separadas por espacios.

const ENTIDADES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

function decodificar(buffer) {
  const utf8 = new TextDecoder('utf-8', { fatal: true });
  try { return utf8.decode(buffer); } catch { return new TextDecoder('latin1').decode(buffer); }
}

// Corrige textos con doble codificación (p. ej. "biomÃ©trico" -> "biométrico").
export function arreglarTexto(s) {
  if (typeof s !== 'string') return '';
  s = s.trim();
  if (/[ÃÂ]/.test(s)) {
    try {
      const bytes = Uint8Array.from([...s].map((c) => c.charCodeAt(0)));
      if (bytes.every((b) => b < 256)) return new TextDecoder('utf-8', { fatal: true }).decode(bytes).trim();
    } catch { /* se deja como está */ }
  }
  return s;
}

function limpiarCelda(html) {
  return html.replace(/<[^>]*>/g, '').replace(/&(#\d+|\w+);/g, (m, e) =>
    e[0] === '#' ? String.fromCharCode(Number(e.slice(1))) : (ENTIDADES[e] ?? m)).trim();
}

export function leerTabla(texto) {
  const filas = [];
  for (const tr of texto.split(/<tr[^>]*>/i).slice(1)) {
    const celdas = [...tr.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((m) => limpiarCelda(m[1]));
    if (celdas.length) filas.push(celdas);
  }
  if (!filas.length) throw new Error('El archivo no contiene una tabla reconocible');
  const [cab, ...datos] = filas;
  return datos.map((f) => Object.fromEntries(cab.map((c, i) => [c, f[i] ?? ''])));
}

const dni = (v) => String(Math.trunc(Number(v))).padStart(8, '0');
const esHora = (h) => /^\d{2}:\d{2}:\d{2}$/.test(h);

export function minutosConSigno(hhmmss) {
  if (!hhmmss) return null;
  const neg = hhmmss.startsWith('-');
  const [h, m, s] = hhmmss.replace('-', '').split(':').map(Number);
  const v = h * 60 + m + s / 60;
  return neg ? -v : v;
}

/** Lee un reporte del SIGA y devuelve { tipo, marcas, diasSiga }. */
export function leerReporteSiga(buffer) {
  const filas = leerTabla(decodificar(buffer));
  const cols = new Set(Object.keys(filas[0] || {}));
  if (cols.has('pema_hora') && cols.has('pema_tipo')) {
    const marcas = filas.filter((r) => r.pers_dni && esHora(r.pema_hora)).map((r) => ({
      dni: dni(r.pers_dni), empleado: arreglarTexto(r.empleado), fecha: r.pema_fecha, hora: r.pema_hora,
      manual: Number(r.pema_tipo) === 1, motivo: arreglarTexto(r.pema_autorizacion).slice(0, 255),
    }));
    return { tipo: 'MARCACIONES', marcas, diasSiga: [] };
  }
  if (cols.has('horasxdia_trabajado_empleado')) {
    const diasSiga = filas.filter((r) => r.pers_dni).map((r) => ({
      dni: dni(r.pers_dni), empleado: arreglarTexto(r.empleado), fecha: r.fecha,
      jornada_min: minutosConSigno(r.jornada) ?? 0, marcaciones: r.marcaciones || '',
      laborado_min: minutosConSigno(r.horasxdia_trabajado_empleado), por_recuperar_min: minutosConSigno(r.por_recuperar) ?? 0,
    }));
    // Respaldo: si no hay reporte de marcaciones, se usan la primera y la última marca del día
    const marcas = [];
    for (const d of diasSiga) {
      if (!d.marcaciones.includes('-')) continue;
      const [a, b] = d.marcaciones.split('-');
      for (const h of a === b ? [a] : [a, b]) marcas.push({ dni: d.dni, empleado: d.empleado, fecha: d.fecha, hora: h, manual: false, motivo: '' });
    }
    return { tipo: 'HORAS', marcas, diasSiga };
  }
  if (cols.has('pema_fecha') && cols.has('marcaciones')) {
    const marcas = [];
    for (const r of filas) {
      if (!r.pers_dni) continue;
      for (const h of r.marcaciones.split(/\s+/).filter(esHora)) {
        marcas.push({ dni: dni(r.pers_dni), empleado: arreglarTexto(r.empleado), fecha: r.pema_fecha, hora: h, manual: false, motivo: '' });
      }
    }
    return { tipo: 'DETALLE', marcas, diasSiga: [] };
  }
  throw new Error(`Tipo de reporte no reconocido. Columnas: ${[...cols].join(', ')}`);
}
