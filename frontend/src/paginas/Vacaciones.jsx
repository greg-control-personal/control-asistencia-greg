import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { ir } from '../contexto.jsx';
import { useDatos, Cargando, ErrorAviso, Vacio, PanelLateral, Campo, useAviso } from '../componentes/base.jsx';
import { fechaLarga } from '../util.js';

const dias = (n) => `${n} ${n === 1 ? 'día' : 'días'}`;

export default function Vacaciones({ param: dni, consulta }) {
  return dni ? <Cuenta dni={dni} consulta={consulta} /> : <Resumen />;
}

// ---------- todos los trabajadores ----------
function Resumen() {
  const { datos, error, cargando } = useDatos(() => api.get('/api/vacaciones'), []);
  const [buscar, setBuscar] = useState('');
  if (cargando && !datos) return <Cargando />;
  if (error) return <ErrorAviso error={error} />;
  const bloques = datos.trabajadores.flatMap((t) => t.bloques.map((b) => ({ ...b, dni: t.dni, nombres: t.nombres })));
  const sinIngreso = datos.trabajadores.filter((t) => t.provisional).length;
  const filas = datos.trabajadores.filter((t) => t.nombres.toLowerCase().includes(buscar.toLowerCase()));
  return (
    <div className="pagina">
      <div className="cabecera-pagina">
        <h1 className="titulo-pagina">Vacaciones</h1>
        <a className="boton" href="/api/exportar/vacaciones.xlsx">Descargar cierre (Excel)</a>
      </div>
      <p className="intro">El sistema encuentra las vacaciones que ya están en el SIGA. Solo falta asociarles el expediente del SISGEDO; los días y los saldos se calculan solos.</p>

      <section className="seccion">
        <h2>Por confirmar ({bloques.length})</h2>
        {!bloques.length ? <p className="nota">No hay vacaciones del SIGA pendientes de expediente.</p> : (
          <table className="tabla">
            <thead><tr><th>Trabajador</th><th>Vacaciones en el SIGA</th><th className="num">Días</th><th>Periodo sugerido</th><th /></tr></thead>
            <tbody>{bloques.map((b) => (
              <tr key={b.dni + b.desde}>
                <td><a href={`#/vacaciones/${b.dni}`}>{b.nombres}</a></td>
                <td>{b.texto}<span className="tenue bloque">{b.motivo}</span></td>
                <td className="num">{b.computados}</td><td>{b.periodoSugerido || <span className="marca-alerta">Sin saldo suficiente</span>}</td>
                <td className="num"><a className="boton" href={`#/vacaciones/${b.dni}?confirmar=${b.desde}`}>Confirmar</a></td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </section>

      <section className="seccion">
        <h2>Saldos al {fechaLarga(datos.corte)}</h2>
        <p className="nota">Solo cuentan las vacaciones registradas aquí. Si un trabajador ya tomó días de un periodo, regístrelos para que su saldo sea correcto.</p>
        {sinIngreso > 0 && <p className="provisional">A {sinIngreso === 1 ? 'un trabajador le falta' : `${sinIngreso} trabajadores les falta`} la fecha de ingreso. Mientras tanto se usan años calendario y su saldo no es definitivo.</p>}
        <div className="filtros"><input type="search" placeholder="Buscar por nombre" value={buscar} onChange={(e) => setBuscar(e.target.value)} aria-label="Buscar" /></div>
        <table className="tabla tabla-clic">
          <thead><tr><th>Trabajador</th><th>Ingreso</th><th>Saldo por periodo</th><th className="num">Días por gozar</th><th className="num">Por revisar</th></tr></thead>
          <tbody>{filas.map((t) => (
            <tr key={t.dni} onClick={() => ir(`/vacaciones/${t.dni}`)}>
              <td><a href={`#/vacaciones/${t.dni}`}>{t.nombres}</a></td>
              <td>{t.fecha_ingreso ? fechaLarga(t.fecha_ingreso) : <a className="marca-alerta" href={`#/personal?editar=${t.dni}`} onClick={(e) => e.stopPropagation()}>Falta</a>}</td>
              <td><span className="saldos">{t.periodos.filter((p) => p.generado).map((p) => <span key={p.etiqueta}><span className="tenue">{p.etiqueta}:</span> <b className={p.saldo < 0 ? 'marca-alerta' : ''}>{p.saldo}</b></span>)}</span></td>
              <td className="num">{t.provisional ? <span className="tenue" title="Falta la fecha de ingreso">{t.saldo}?</span> : <b>{t.saldo}</b>}</td>
              <td className="num">{t.revisar ? <span className="marca-alerta">{t.revisar}</span> : ''}</td>
            </tr>
          ))}</tbody>
        </table>
      </section>
    </div>
  );
}

// ---------- cuenta de un trabajador ----------
function Cuenta({ dni, consulta }) {
  const { datos: c, error, cargando, recargar } = useDatos(() => api.get(`/api/vacaciones/${dni}`), [dni]);
  if (cargando && !c) return <Cargando />;
  if (error) return <ErrorAviso error={error} />;
  const t = c.trabajador;
  const volver = `/vacaciones/${dni}`;
  const goces = [...c.periodos.flatMap((p) => p.goces), ...c.sinPeriodo];
  const bloque = c.bloques.find((b) => b.desde === consulta.confirmar);
  const enEdicion = goces.find((g) => String(g.id) === consulta.goce);
  const inicial = bloque ? { desde: bloque.desde, hasta: bloque.hasta, origen: 'SIGA' } : enEdicion || (consulta.nuevo ? {} : null);
  const avisos = c.alertas.filter((a) => a.revisar && a.tipo !== 'SIGA_SIN_EXPEDIENTE');
  return (
    <div className="pagina">
      <div className="cabecera-pagina">
        <h1 className="titulo-pagina">Cuenta de vacaciones</h1>
        <div className="botones sin-margen">
          <a className="boton boton-texto" href="#/vacaciones">Ver todos</a>
          <a className="boton" href={`/api/exportar/vacaciones/${dni}`}>Descargar (Excel)</a>
          <a className="boton boton-primario" href={`#${volver}?nuevo=1`}>Registrar vacaciones</a>
        </div>
      </div>
      <section className="ficha">
        <div><h2 className="ficha-nombre">{t.nombres}</h2><p className="tenue">{t.fecha_ingreso ? `Ingresó el ${fechaLarga(t.fecha_ingreso)}` : 'Sin fecha de ingreso'}, {t.situacion_laboral || 'situación por definir'}</p></div>
        <div className="ficha-horario"><b>{c.provisional ? 'Saldo sin confirmar' : `${dias(c.saldo)} por gozar`}</b><span>al {fechaLarga(c.corte)}</span></div>
      </section>
      {c.provisional && <p className="provisional">Falta la fecha de ingreso, así que los periodos se muestran por año calendario y el saldo no es definitivo. <a href={`#/personal?editar=${dni}`}>Agregarla</a></p>}

      {c.bloques.length > 0 && (
        <section className="seccion">
          <h2>Vacaciones del SIGA sin expediente</h2>
          <ul className="pendientes">{c.bloques.map((b) => (
            <li key={b.desde}><span className="pendiente-n">{b.computados}</span>
              <div><p className="pendiente-texto">{b.texto}</p><p className="pendiente-detalle">{b.motivo}</p></div>
              <a className="boton" href={`#${volver}?confirmar=${b.desde}`}>Confirmar</a></li>
          ))}</ul>
        </section>
      )}

      {avisos.length > 0 && (
        <section className="seccion">
          <h2>Por revisar</h2>
          <ul className="avisos-lista">{avisos.map((a, i) => (
            <li key={i}><span>{a.mensaje}</span>
              <span className="nowrap">{a.goceId && <a href={`#${volver}?goce=${a.goceId}`}>Ver goce</a>}{['EXPEDIENTE_CON_ASISTENCIA', 'FALTA_EN_SIGA'].includes(a.tipo) && <> · <a href={`#/asistencia/${dni}?dia=${a.fecha}`}>Ver el día</a></>}</span></li>
          ))}</ul>
        </section>
      )}

      {[...c.periodos].reverse().map((p) => <Periodo key={p.etiqueta} p={p} volver={volver} />)}
      {c.sinPeriodo.length > 0 && (
        <section className="seccion"><h2>Sin periodo asignado</h2><TablaGoces goces={c.sinPeriodo} volver={volver} /></section>
      )}

      <PanelLateral abierto={!!inicial} alCerrar={() => ir(volver)} subtitulo={t.nombres}
        titulo={bloque ? 'Confirmar vacaciones' : enEdicion ? 'Editar vacaciones' : 'Registrar vacaciones'}>
        {inicial && <FormGoce key={bloque?.desde || enEdicion?.id || 'nuevo'} dni={dni} inicial={inicial} bloque={bloque} alTerminar={() => { recargar(); ir(volver); }} />}
      </PanelLateral>
    </div>
  );
}

function Periodo({ p, volver }) {
  const usado = Math.max(0, Math.min(100, (p.tomados / p.derecho) * 100));
  return (
    <section className="seccion">
      <div className="periodo-cab">
        <h2>Periodo {p.etiqueta}</h2>
        <div className="periodo-barra" role="img" aria-label={`${p.tomados} de ${p.derecho} días usados`}><span className={p.saldo < 0 ? 'excedido' : ''} style={{ width: `${usado}%` }} /></div>
        <p>{p.tomados} de {p.derecho} días. {p.generado ? <b className={p.saldo < 0 ? 'marca-alerta' : ''}>Saldo: {p.saldo}</b> : <span className="tenue">{p.disponibleDesde ? `El derecho se genera el ${fechaLarga(p.disponibleDesde)}` : 'En curso'}</span>}</p>
      </div>
      {p.goces.length ? <TablaGoces goces={p.goces} volver={volver} /> : <p className="nota">Sin vacaciones registradas.</p>}
    </section>
  );
}

function TablaGoces({ goces, volver }) {
  return (
    <table className="tabla tabla-clic">
      <thead><tr><th>Días pedidos</th><th>Expediente</th><th>Fecha del expediente</th><th className="num">Días</th></tr></thead>
      <tbody>{goces.map((g) => (
        <tr key={g.id} onClick={() => ir(`${volver}?goce=${g.id}`)}>
          <td><a href={`#${volver}?goce=${g.id}`}>{g.texto}</a>{g.observacion && <span className="tenue bloque">{g.observacion}</span>}</td>
          <td>{g.expediente || <span className="marca-alerta">Falta</span>}</td><td>{fechaLarga(g.fechaRegistro) || '—'}</td>
          <td className="num">{g.computados}{g.diasDeclarados !== null && g.diasDeclarados !== g.computados && <span className="marca-alerta bloque">dice {g.diasDeclarados}</span>}</td>
        </tr>
      ))}</tbody>
    </table>
  );
}

function FormGoce({ dni, inicial, bloque, alTerminar }) {
  const avisar = useAviso();
  const [g, setG] = useState({ desde: '', hasta: '', medioDia: false, expediente: '', fechaRegistro: '', diasDeclarados: '', periodo: '', observacion: '', ...inicial,
    ...(inicial.diasDeclarados === null ? { diasDeclarados: '' } : {}) });
  const [calculo, setCalculo] = useState(null); const [error, setError] = useState(''); const [guardando, setGuardando] = useState(false);
  const cambiar = (k) => (e) => setG({ ...g, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  // Muestra cuántos días serían y cómo queda el saldo mientras se llena el formulario
  useEffect(() => {
    if (!g.desde) { setCalculo(null); return undefined; }
    let vigente = true;
    const t = setTimeout(() => api.post(`/api/vacaciones/${dni}/calcular`, { id: g.id, desde: g.desde, hasta: g.hasta, medioDia: g.medioDia })
      .then((r) => vigente && setCalculo(r)).catch((e) => vigente && setCalculo({ error: e.message })), 250);
    return () => { vigente = false; clearTimeout(t); };
  }, [dni, g.id, g.desde, g.hasta, g.medioDia]);

  const elegido = g.periodo || calculo?.sugerido || '';
  const saldo = calculo?.periodos?.find((p) => p.etiqueta === elegido);
  const guardar = async (e) => {
    e.preventDefault(); setError(''); setGuardando(true);
    const cuerpo = { ...g, periodo: elegido };
    try { g.id ? await api.put(`/api/vacaciones/goces/${g.id}`, cuerpo) : await api.post(`/api/vacaciones/${dni}/goces`, cuerpo); avisar('Vacaciones guardadas'); alTerminar(); }
    catch (err) { setError(err.message); setGuardando(false); }
  };
  const quitar = async () => {
    if (!window.confirm('¿Quitar estas vacaciones de la cuenta? Quedará anotado en la auditoría.')) return;
    try { await api.del(`/api/vacaciones/goces/${g.id}`); avisar('Vacaciones quitadas'); alTerminar(); } catch (err) { setError(err.message); }
  };
  return (
    <form onSubmit={guardar} className="formulario">
      {bloque && <p className="nota">En el SIGA dice: “{bloque.motivo}”. Escriba el número de expediente del SISGEDO para confirmarlas.</p>}
      <Campo etiqueta="Expediente del SISGEDO" ayuda="Sin este número, los días no se justifican en la asistencia."><input value={g.expediente} onChange={cambiar('expediente')} maxLength={40} autoFocus /></Campo>
      <Campo etiqueta="Fecha del expediente"><input type="date" value={g.fechaRegistro} onChange={cambiar('fechaRegistro')} /></Campo>
      <div className="fila-campos sin-margen">
        <Campo etiqueta="Desde" ancho="12rem"><input type="date" value={g.desde} onChange={cambiar('desde')} required /></Campo>
        {!g.medioDia && <Campo etiqueta="Hasta" ancho="12rem"><input type="date" value={g.hasta} min={g.desde} onChange={cambiar('hasta')} /></Campo>}
      </div>
      <label className="interruptor"><input type="checkbox" checked={g.medioDia} onChange={cambiar('medioDia')} /> Solo medio día</label>
      {calculo?.error ? <p className="error">{calculo.error}</p> : calculo && (
        <div className="calculo" aria-live="polite">
          <p><b>{calculo.computados === 0.5 ? 'Medio día' : dias(calculo.computados)}</b>: {calculo.texto}</p>
          {calculo.agregados.length > 0 && <p className="tenue">Termina en viernes, por eso se suman el sábado y el domingo.</p>}
          {saldo && <p className={saldo.saldoDespues < 0 ? 'marca-alerta' : 'tenue'}>Saldo del periodo {elegido}: pasa de {saldo.saldo} a {saldo.saldoDespues}.</p>}
        </div>
      )}
      <Campo etiqueta="Periodo al que pertenece" ayuda={!g.periodo && calculo?.sugerido ? 'Sugerido: el más antiguo con saldo suficiente.' : undefined}>
        <select value={elegido} onChange={cambiar('periodo')} required>
          <option value="" disabled>Elegir periodo…</option>
          {(calculo?.periodos || []).map((p) => <option key={p.etiqueta} value={p.etiqueta}>{p.etiqueta} (saldo {p.saldo})</option>)}
          {elegido && !calculo?.periodos?.some((p) => p.etiqueta === elegido) && <option value={elegido}>{elegido}</option>}
        </select>
      </Campo>
      <Campo etiqueta="Días que dice el documento (opcional)" ayuda="Si no coincide con el cálculo, el sistema avisa." ancho="18rem"><input type="number" min="0.5" step="0.5" value={g.diasDeclarados} onChange={cambiar('diasDeclarados')} /></Campo>
      <Campo etiqueta="Observación (opcional)"><textarea rows={2} value={g.observacion} onChange={cambiar('observacion')} maxLength={500} /></Campo>
      <ErrorAviso error={error} />
      <div className="botones">
        <button className="boton boton-primario" disabled={guardando || !!calculo?.error}>{bloque ? 'Confirmar' : 'Guardar'}</button>
        {g.id && <button type="button" className="boton boton-texto" onClick={quitar}>Quitar</button>}
      </div>
    </form>
  );
}

// ---------- reglas (pestaña de Configuración) ----------
export function ReglasVacaciones() {
  const avisar = useAviso();
  const { datos, error, cargando, recargar } = useDatos(() => api.get('/api/vacaciones/parametros'), []);
  const [p, setP] = useState(null); const [err, setErr] = useState('');
  useEffect(() => setP(datos), [datos]);
  if (error) return <ErrorAviso error={error} />;
  if ((cargando && !datos) || !p) return <Cargando />;
  const cambiar = (k) => (e) => setP({ ...p, [k]: e.target.type === 'checkbox' ? (e.target.checked ? 1 : 0) : e.target.value });
  const guardar = async (e) => { e.preventDefault(); setErr(''); try { await api.put('/api/vacaciones/parametros', p); avisar('Reglas de vacaciones guardadas'); recargar(); } catch (x) { setErr(x.message); } };
  return (
    <form className="formulario angosto" onSubmit={guardar}>
      <p className="provisional">Estas reglas son provisionales hasta confirmarlas con la resolución interna. Al cambiarlas, todos los saldos se recalculan.</p>
      <Campo etiqueta="El periodo se cuenta"><select value={p.periodo_por} onChange={cambiar('periodo_por')}><option value="ingreso">Desde la fecha de ingreso (2024-2025)</option><option value="anio">Por año calendario (2025)</option></select></Campo>
      <Campo etiqueta="Llevar la cuenta desde" ayuda="Los periodos que terminaron antes de esta fecha no se muestran. Al cambiarla, registre también las vacaciones de esos periodos."><input type="date" value={p.control_desde} onChange={cambiar('control_desde')} required /></Campo>
      <Campo etiqueta="Días por periodo"><input type="number" min="1" max="60" value={p.derecho_dias} onChange={cambiar('derecho_dias')} required /></Campo>
      <Campo etiqueta="Si las vacaciones terminan en viernes" ayuda="El Excel de la oficina contó 19 días del 13 al 31 de octubre de 2025, que termina en viernes. Eso corresponde a la primera opción.">
        <select value={p.fin_semana} onChange={cambiar('fin_semana')}>
          <option value="solo_fraccionado">Sumar sábado y domingo solo en pedidos cortos</option><option value="siempre">Sumar siempre sábado y domingo</option><option value="nunca">No sumar nunca</option>
        </select></Campo>
      <Campo etiqueta="Un pedido es corto si dura menos de (días calendario)"><input type="number" min="1" max="30" value={p.bloque_minimo} onChange={cambiar('bloque_minimo')} required /></Campo>
      <Campo etiqueta="Máximo de días hábiles en pedidos cortos, por periodo"><input type="number" min="0" max="30" value={p.habiles_fraccion} onChange={cambiar('habiles_fraccion')} required /></Campo>
      <label className="interruptor"><input type="checkbox" checked={!!p.medio_dia_fin_semana} onChange={cambiar('medio_dia_fin_semana')} /> Medio día de viernes también suma el sábado y el domingo</label>
      <ErrorAviso error={err} />
      <div><button className="boton boton-primario">Guardar reglas</button></div>
    </form>
  );
}
