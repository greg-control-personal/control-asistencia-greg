import { useState } from 'react';
import { api, qs } from '../api.js';
import { usePeriodo } from '../contexto.jsx';
import { useDatos, Cargando, ErrorAviso, Vacio } from '../componentes/base.jsx';
import { hm, nombreMes, fechaCorta, fechaLarga, DIAS_LARGOS, diaSemana } from '../util.js';

// Panel de puntualidad (ADR-013): diario, semanal y mensual. No hay vista anual: el corte de pago es mensual.
const VISTAS = [['diario', 'Diario'], ['semanal', 'Semanal'], ['mensual', 'Mensual']];
const soles = (v) => `S/ ${(v || 0).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const pct = (v) => `${(v ?? 0).toLocaleString('es-PE')} %`;

export default function Panel() {
  const { mes } = usePeriodo();
  const [vista, setVista] = useState('diario');
  const { datos: p, error, cargando } = useDatos(() => api.get('/api/panel' + qs({ mes })), [mes]);
  if (cargando && !p) return <Cargando texto="Calculando la puntualidad del mes…" />;
  if (error) return <ErrorAviso error={error} />;
  const sinDatos = !p.resumen.dias_persona;
  const barras = vista === 'diario' ? p.diario.map((d) => ({ clave: d.fecha, etiqueta: fechaCorta(d.fecha), valor: d.pct,
    detalle: `${DIAS_LARGOS[diaSemana(d.fecha)]} ${fechaLarga(d.fecha)}: ${d.tarde} de ${d.presentes} llegaron tarde (${pct(d.pct)}), ${hm(d.minutos)} en total` }))
    : vista === 'semanal' ? p.semanal.map((s) => ({ clave: s.semana, etiqueta: `${fechaCorta(s.desde)}–${fechaCorta(s.hasta)}`, valor: s.pct,
      detalle: `Semana del ${fechaLarga(s.desde)} al ${fechaLarga(s.hasta)}: ${s.tardanzas} tardanzas en ${s.dias_persona} días-persona (${pct(s.pct)}), ${s.trabajadores_tarde} trabajadores` }))
      : p.tendencia.map((t) => ({ clave: t.mes, etiqueta: nombreMes(t.mes).slice(0, 3), valor: t.pct,
        detalle: `${nombreMes(t.mes)}: ${t.tardanzas} tardanzas (${pct(t.pct)}), ${t.trabajadores_tarde} de ${t.trabajadores} trabajadores${p.conMonto ? `, ${soles(t.monto)}` : ''}` }));
  const v = p.variacion_pct;
  return (
    <div className="pagina">
      <div className="cabecera-pagina">
        <h1 className="titulo-pagina">Panel de puntualidad</h1>
        {!sinDatos && <a className="boton boton-primario" href={`/api/exportar/panel.xlsx${qs({ mes })}`}>Descargar Excel</a>}
      </div>
      <p className="intro">Cuántos llegan tarde y si va bajando. Se mide sobre los días trabajados: no cuentan feriados, descansos, días sin marcas ni justificados.
        Una tardanza con permiso del jefe inmediato no cuenta.</p>
      {sinDatos ? <Vacio titulo={`No hay días calculados en ${nombreMes(mes)}.`} /> : (
        <>
          <dl className="totales">
            <div><dt>Llegaron tarde</dt><dd>{p.resumen.trabajadores_tarde} <small>de {p.resumen.trabajadores}</small></dd><span>trabajadores en {nombreMes(mes)}</span></div>
            <div><dt>Días con tardanza</dt><dd>{pct(p.resumen.pct)}</dd>
              <span>{v === null ? 'sin mes anterior para comparar' : v < 0 ? `▼ ${Math.abs(v)} puntos menos que ${nombreMes(p.mes_previo)}` : v > 0 ? `▲ ${v} puntos más que ${nombreMes(p.mes_previo)}` : `igual que ${nombreMes(p.mes_previo)}`}</span></div>
            <div><dt>Tiempo de tardanza</dt><dd>{hm(p.resumen.minutos)}</dd><span>{p.resumen.tardanzas} tardanzas</span></div>
            {p.conMonto && <div><dt>Monto descontado</dt><dd>{soles(p.monto)}</dd><span>referencial, módulo Descuentos</span></div>}
            {p.llamados && <div><dt>Llamados de atención</dt><dd>{p.llamados.propuestos}</dd><span>{p.llamados.generados} generados</span></div>}
          </dl>
          <div className="filtros" role="group" aria-label="Vista">
            {VISTAS.map(([k, t]) => <button key={k} className={`boton${vista === k ? ' boton-primario' : ''}`} aria-pressed={vista === k} onClick={() => setVista(k)}>{t}</button>)}
          </div>
          <Barras barras={barras} titulo={`Porcentaje de días con tardanza, vista ${vista}`} />
          <TablaVista vista={vista} p={p} />
          <h2>Trabajadores con más tardanzas</h2>
          <table className="tabla">
            <thead><tr><th>Trabajador</th><th className="num">Días medidos</th><th className="num">Tardanzas</th><th className="num">% tarde</th><th className="num">Minutos</th><th className="num">Permanencias sin papeleta</th></tr></thead>
            <tbody>{p.trabajadores.slice(0, 10).map((t) => <tr key={t.dni}><td><a href={`#/asistencia/${t.dni}`}>{t.nombres}</a></td><td className="num">{t.dias}</td>
              <td className="num"><b>{t.tardanzas}</b></td><td className="num">{pct(t.pct)}</td><td className="num">{hm(t.minutos)}</td><td className="num">{t.permanencias}</td></tr>)}</tbody>
          </table>
        </>
      )}
    </div>
  );
}

/** Una sola serie: barras finas con la punta redondeada sobre la línea base, ayuda al pasar el mouse y valores exactos en la tabla de abajo. */
function Barras({ barras, titulo }) {
  const [activa, setActiva] = useState(null);
  const max = Math.max(10, ...barras.map((b) => b.valor));
  const tope = Math.ceil(max / 10) * 10;
  const marcar = barras.length <= 12 ? () => true : (_, i) => i % Math.ceil(barras.length / 12) === 0;
  return (
    <figure className="grafico" aria-label={titulo}>
      <div className="grafico-eje"><span>{tope} %</span><span>{tope / 2} %</span><span>0 %</span></div>
      <div className="grafico-area" onMouseLeave={() => setActiva(null)}>
        <div className="grafico-guia" style={{ bottom: '50%' }} />
        {barras.map((b, i) => (
          <div key={b.clave} className="grafico-col" onMouseEnter={() => setActiva(i)} onFocus={() => setActiva(i)} tabIndex={0} aria-label={b.detalle}>
            <div className={`grafico-barra${activa === i ? ' activa' : ''}`} style={{ height: `${(b.valor / tope) * 100}%` }} />
            <span className="grafico-etiqueta">{marcar(b, i) ? b.etiqueta : ''}</span>
          </div>
        ))}
        {activa !== null && <div className="grafico-ayuda" style={{ left: `${((activa + 0.5) / barras.length) * 100}%` }}>{barras[activa].detalle}</div>}
      </div>
    </figure>
  );
}

function TablaVista({ vista, p }) {
  if (vista === 'diario') return (
    <details className="tabla-plegable"><summary>Ver los datos por día</summary>
      <table className="tabla"><thead><tr><th>Fecha</th><th className="num">Presentes</th><th className="num">Llegaron tarde</th><th className="num">% tarde</th><th className="num">Minutos</th></tr></thead>
        <tbody>{p.diario.map((d) => <tr key={d.fecha}><td>{fechaLarga(d.fecha)} <span className="tenue">{DIAS_LARGOS[diaSemana(d.fecha)]}</span></td><td className="num">{d.presentes}</td>
          <td className="num">{d.tarde}</td><td className="num">{pct(d.pct)}</td><td className="num">{hm(d.minutos)}</td></tr>)}</tbody></table></details>);
  if (vista === 'semanal') return (
    <details className="tabla-plegable" open><summary>Datos por semana</summary>
      <table className="tabla"><thead><tr><th>Semana</th><th className="num">Días-persona</th><th className="num">Tardanzas</th><th className="num">Trabajadores con tardanza</th><th className="num">% tarde</th><th className="num">Minutos</th></tr></thead>
        <tbody>{p.semanal.map((s) => <tr key={s.semana}><td>{fechaLarga(s.desde)} al {fechaLarga(s.hasta)}</td><td className="num">{s.dias_persona}</td><td className="num">{s.tardanzas}</td>
          <td className="num">{s.trabajadores_tarde}</td><td className="num">{pct(s.pct)}</td><td className="num">{hm(s.minutos)}</td></tr>)}</tbody></table></details>);
  return (
    <details className="tabla-plegable" open><summary>Datos por mes (últimos 6 meses con datos)</summary>
      <table className="tabla"><thead><tr><th>Mes</th><th className="num">Trabajadores</th><th className="num">Con tardanza</th><th className="num">Tardanzas</th><th className="num">% tarde</th><th className="num">Minutos</th>{p.conMonto && <th className="num">Monto</th>}</tr></thead>
        <tbody>{p.tendencia.map((t) => <tr key={t.mes}><td>{nombreMes(t.mes)}</td><td className="num">{t.trabajadores}</td><td className="num">{t.trabajadores_tarde}</td><td className="num">{t.tardanzas}</td>
          <td className="num">{pct(t.pct)}</td><td className="num">{hm(t.minutos)}</td>{p.conMonto && <td className="num">{soles(t.monto)}</td>}</tr>)}</tbody></table></details>);
}
