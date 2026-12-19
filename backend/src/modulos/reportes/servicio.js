// Reportes y exportación. CSV con BOM UTF-8 para que Excel muestre bien las tildes.
const hm = (min) => {
  if (min === null || min === undefined || min === '') return '';
  const s = min < 0 ? '-' : ''; const t = Math.round(Math.abs(min));
  return `${s}${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};
const celda = (v) => { const s = String(v ?? ''); return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const csv = (filas) => '﻿' + filas.map((f) => f.map(celda).join(',')).join('\r\n');

export function crearServicioReportes(db, asistencia, vacaciones = null, auditoria = null, { anonimizar = false } = {}) {
  return {
    async inicio(desde, hasta) {
      const [trab, pend, imp, cambios, manuales, vacacionesPorConfirmar, historialIntegro] = await Promise.all([
        db.get("SELECT COUNT(*) AS n FROM trabajador WHERE estado = 'ACTIVO'"),
        db.get("SELECT COUNT(*) AS n FROM trabajador WHERE estado = 'PENDIENTE'"),
        db.all('SELECT i.realizada_en, i.archivo, i.tipo, i.dni, t.nombres, i.marcas, i.agregadas, i.eliminadas FROM importacion i LEFT JOIN trabajador t ON t.dni = i.dni ORDER BY i.id DESC LIMIT 5'),
        db.get('SELECT COUNT(*) AS n FROM cambio_importacion WHERE revisado = 0'),
        db.get('SELECT COUNT(*) AS n FROM marcacion WHERE manual = 1 AND fecha BETWEEN ? AND ?', [desde, hasta]),
        vacaciones ? vacaciones.porConfirmar() : 0,
        auditoria ? auditoria.estaIntegro() : true,
      ]);
      const comp = await asistencia.comparacion(desde, hasta);
      const suma = (k) => comp.reduce((s, c) => s + (c[k] || 0), 0);
      const estados = {};
      for (const c of comp) for (const [e, n] of Object.entries(c.por_estado)) estados[e] = (estados[e] || 0) + n;
      return { trabajadores: Number(trab.n), pendientes: Number(pend.n), cambiosPendientes: Number(cambios.n), marcasManuales: Number(manuales.n), vacacionesPorConfirmar, historialIntegro,
        revisar: suma('revisar'), tardanzas: suma('tardanzas'), deuda_min: suma('deuda_min'), deuda_siga_min: suma('deuda_siga_min'),
        estados, ultimasImportaciones: imp, peores: comp.sort((a, b) => b.revisar - a.revisar).slice(0, 5).map((c) => ({ dni: c.dni, nombres: c.nombres, revisar: c.revisar, deuda_min: c.deuda_min })) };
    },
    async detalleCsv(desde, hasta, dni) {
      const filas = await asistencia.detalleParaExportar(desde, hasta, dni);
      const cab = ['DNI', 'Trabajador', 'Grupo', 'Fecha', 'Día', 'Marcas (M = manual)', 'Motivos', 'Estado', 'Revisar', 'Tardanza', 'Salida anticipada',
        'Tiempo efectivo', 'Por recuperar (propuesta)', 'De eso, por tardanza', 'De eso, por regularizar', 'Después de la salida', 'Permanencia sin papeleta', 'SIGA laborado', 'SIGA por recuperar', 'Ajuste', 'Observaciones'];
      return csv([cab, ...filas.map(({ t, d }) => [anonimizar ? '' : t.dni, t.nombres, t.grupo, d.fecha, d.dia,
        d.marcas.map((m) => m.hora + (m.manual ? ' (M)' : '')).join(' '), d.motivos.join(' / '), d.estado, d.revisar ? 'SÍ' : '',
        hm(d.tardanza_min), hm(d.salida_ant_min), hm(d.efectivo_min), hm(d.deuda_min), hm(d.deuda_tardanza_min), hm(d.por_regularizar_min), hm(d.exceso_min), hm(d.permanencia_min),
        hm(d.siga?.laborado_min), hm(d.siga?.deuda_min), d.ajuste ? `${d.ajuste.tipo}: ${d.ajuste.nota}` : '', d.observaciones.join('; ')])]);
    },
    async comparacionCsv(desde, hasta) {
      const comp = await asistencia.comparacion(desde, hasta);
      const cab = ['DNI', 'Trabajador', 'Grupo', 'Situación laboral', 'Días', 'A revisar', 'Días con tardanza', 'Marcas manuales',
        'Por recuperar SIGA', 'Por recuperar propuesta', 'Diferencia'];
      return csv([cab, ...comp.map((c) => [c.dni, c.nombres, c.grupo, c.situacion_laboral, c.dias, c.revisar, c.tardanzas, c.manuales,
        hm(c.deuda_siga_min), hm(c.deuda_min), hm(c.deuda_min - c.deuda_siga_min)])]);
    },
  };
}
