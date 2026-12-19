import { api, qs } from '../api.js';
import { usePeriodo, ir } from '../contexto.jsx';
import { useDatos, Cargando, ErrorAviso, Vacio, useAviso } from '../componentes/base.jsx';
import { fechaLarga, nombreMes, hm, DIAS_LARGOS, diaSemana, hoy } from '../util.js';

// Llamados de atención por tardanzas acumuladas en el mes (ADR-013).
export default function Llamados({ param }) {
  if (param) return <Memorando id={param} />;
  return <Lista />;
}

const ESTADO = { GENERADO: 'Generado, por entregar', ENTREGADO: 'Entregado', ANULADO: 'Anulado' };

function Lista() {
  const avisar = useAviso();
  const { mes } = usePeriodo();
  const { datos, error, cargando, recargar } = useDatos(() => api.get('/api/llamados' + qs({ mes })), [mes]);
  if (cargando && !datos) return <Cargando texto="Calculando las tardanzas del mes…" />;
  const accion = async (fn, texto) => { try { await fn(); avisar(texto); recargar(); } catch (x) { avisar(x.message, 'error'); } };
  const generar = (t) => accion(async () => { const r = await api.post('/api/llamados', { dni: t.dni, mes }); ir(`/llamados/${r.id}`); }, 'Llamado generado');
  const entregar = (t) => { const nota = window.prompt('Constancia de entrega (por ejemplo: recibido con cargo el día de hoy):', 'Recibido con cargo'); if (nota !== null) accion(() => api.post(`/api/llamados/${t.llamado.id}/entregar`, { nota }), 'Marcado como entregado'); };
  const anular = (t) => { const motivo = window.prompt('Motivo de la anulación:'); if (motivo) accion(() => api.post(`/api/llamados/${t.llamado.id}/anular`, { motivo }), 'Llamado anulado'); };
  return (
    <div className="pagina">
      <h1 className="titulo-pagina">Llamados de atención</h1>
      <p className="intro">Se propone un llamado de atención a quien acumula <b>{datos?.umbral ?? 3} o más tardanzas</b> en el mes (el límite se cambia en Reglas y configuración,
        pestaña Parámetros). Una tardanza cubierta por un permiso del jefe inmediato no cuenta. El memorando se imprime o se adjunta a mano: el sistema no envía correos.</p>
      <ErrorAviso error={error} />
      {!datos?.trabajadores.length ? <Vacio titulo={`Nadie llegó al límite de tardanzas en ${nombreMes(mes)}.`} /> : (
        <table className="tabla">
          <thead><tr><th>Trabajador</th><th className="num">Tardanzas</th><th className="num">Minutos</th><th>Fechas</th><th>Llamado</th><th /></tr></thead>
          <tbody>{datos.trabajadores.map((t) => (
            <tr key={t.dni}>
              <td><a href={`#/asistencia/${t.dni}`}>{t.nombres}</a></td>
              <td className="num"><b>{t.tardanzas}</b></td><td className="num">{hm(t.minutos)}</td>
              <td className="tenue">{t.fechas.map((f) => f.fecha.slice(8)).join(', ')}</td>
              <td>{t.llamado ? <><a href={`#/llamados/${t.llamado.id}`}>{t.llamado.numero}</a> <span className="tenue">{ESTADO[t.llamado.estado]}</span></> : <span className="tenue">Sin generar</span>}</td>
              <td className="botones-fila">
                {!t.llamado && <button className="boton boton-primario" onClick={() => generar(t)}>Generar memorando</button>}
                {t.llamado?.estado === 'GENERADO' && <button className="boton" onClick={() => entregar(t)}>Marcar entregado</button>}
                {t.llamado && <button className="boton boton-texto" onClick={() => anular(t)}>Anular</button>}
              </td>
            </tr>))}</tbody>
        </table>
      )}
      {datos?.anulados.length > 0 && <p className="nota">Anulados este mes: {datos.anulados.map((a) => `${a.numero} (${a.nombres || a.dni}: ${a.nota})`).join('; ')}.</p>}
    </div>
  );
}

function Memorando({ id }) {
  const { datos: l, error, cargando } = useDatos(() => api.get(`/api/llamados/${id}`), [id]);
  if (cargando && !l) return <Cargando />;
  if (error) return <ErrorAviso error={error} />;
  const total = l.detalle.reduce((s, x) => s + x.minutos, 0);
  return (
    <div className="pagina">
      <div className="cabecera-pagina no-imprimir">
        <a href="#/llamados">← Volver a los llamados</a>
        <button className="boton boton-primario" onClick={() => window.print()}>Imprimir</button>
      </div>
      <p className="nota no-imprimir">Revise el texto antes de imprimirlo. Estado: {ESTADO[l.estado]}{l.entregado_en ? ` el ${fechaLarga(l.entregado_en)}` : ''}{l.nota ? ` (${l.nota})` : ''}.</p>
      <article className="memorando">
        <p className="memo-numero">MEMORANDO N.° {l.numero}</p>
        <dl className="memo-cab">
          <dt>A</dt><dd>{l.nombres}{l.situacion_laboral ? ` (${l.situacion_laboral})` : ''}</dd>
          <dt>De</dt><dd>Oficina de Control de Personal</dd>
          <dt>Asunto</dt><dd>Llamado de atención por tardanzas reiteradas en {nombreMes(l.mes)}</dd>
          <dt>Fecha</dt><dd>{fechaLarga(l.creado_en.slice(0, 10) || hoy())}</dd>
        </dl>
        <p>Por medio del presente se le comunica que, según el registro de asistencia, en el mes de {nombreMes(l.mes)} acumuló <b>{l.tardanzas} tardanzas</b>,
          con un total de {hm(total)} (horas:minutos), con lo que alcanzó el límite de {l.umbral} tardanzas al mes establecido por la oficina:</p>
        <table className="tabla memo-tabla">
          <thead><tr><th>Fecha</th><th>Día</th><th>Hora de ingreso</th><th className="num">Tardanza</th></tr></thead>
          <tbody>{l.detalle.map((d) => <tr key={d.fecha}><td>{fechaLarga(d.fecha)}</td><td>{DIAS_LARGOS[diaSemana(d.fecha)]}</td><td>{d.ingreso.slice(0, 5)}</td><td className="num">{hm(d.minutos)}</td></tr>)}</tbody>
        </table>
        <p>En consecuencia, se le exhorta a cumplir puntualmente con el horario de trabajo. Las tardanzas se descuentan conforme a las disposiciones vigentes.
          De haber alguna tardanza que cuente con autorización del jefe inmediato, se le solicita presentar la papeleta correspondiente.</p>
        <div className="memo-firmas">
          <div><span className="memo-linea" />Responsable de Control de Personal</div>
          <div><span className="memo-linea" />Recibí conforme (firma y fecha)</div>
        </div>
      </article>
    </div>
  );
}
