import { useEffect, useState } from 'react';
import { api, qs } from '../api.js';
import { usePeriodo, ir, useModulos } from '../contexto.jsx';
import { useDatos, Cargando, ErrorAviso, Estado, Vacio, PanelLateral, Campo, useAviso } from '../componentes/base.jsx';
import { LineaTiempo, EscalaHoras } from '../componentes/LineaTiempo.jsx';
import { hm, horas, fechaLarga, DIAS_LARGOS, diaSemana, nombreMes } from '../util.js';

const DIAS_CORTOS = ['LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB', 'DOM'];

export default function Asistencia({ param: dni, consulta }) {
  const { mes, desde, hasta, setMes } = usePeriodo();
  const personal = useDatos(() => api.get('/api/personal'), []);
  const [diaAbierto, setDiaAbierto] = useState(consulta.dia || null);
  useEffect(() => {
    setDiaAbierto(consulta.dia || null);
    if (consulta.dia && consulta.dia.slice(0, 7) !== mes) setMes(consulta.dia.slice(0, 7));
  }, [consulta.dia]); // eslint-disable-line react-hooks/exhaustive-deps
  const asis = useDatos(() => (dni ? api.get(`/api/asistencia/${dni}` + qs({ desde, hasta })) : Promise.resolve(null)), [dni, desde, hasta]);

  const lista = (personal.datos || []).filter((p) => p.marcas > 0);
  const elegir = (e) => ir(`/asistencia/${e.target.value}`);
  return (
    <div className="pagina">
      <div className="cabecera-pagina">
        <h1 className="titulo-pagina">Asistencia por trabajador</h1>
        <select className="selector-trabajador" value={dni || ''} onChange={elegir} aria-label="Trabajador">
          <option value="" disabled>Elegir trabajador…</option>
          {lista.map((p) => <option key={p.dni} value={p.dni}>{p.nombres}{p.grupo ? '' : ' (sin grupo)'}</option>)}
        </select>
      </div>
      {!dni ? <Vacio titulo="Elija un trabajador para ver su mes.">Se muestran sus marcas día por día, el cálculo con las reglas de su grupo y lo que calculó el SIGA.</Vacio>
        : asis.cargando && !asis.datos ? <Cargando /> : asis.error ? <ErrorAviso error={asis.error} />
        : <Mes datos={asis.datos} mes={mes} desde={desde} hasta={hasta} diaAbierto={diaAbierto}
            abrir={(f) => ir(`/asistencia/${dni}?dia=${f}`)} cerrar={() => ir(`/asistencia/${dni}`)} recargar={asis.recargar} />}
    </div>
  );
}

function Mes({ datos, mes, desde, hasta, diaAbierto, abrir, cerrar, recargar }) {
  const { trabajador: t, grupo: g, dias, totales: tot, cobertura } = datos;
  const dia = dias.find((d) => d.fecha === diaAbierto);
  const huecos = (cobertura?.huecos || []).filter((h) => h.desde <= hasta && h.hasta >= desde);
  return (
    <>
      <section className="ficha">
        <div>
          <h2 className="ficha-nombre">{t.nombres}</h2>
          <p className="tenue">DNI {t.dni}, {t.situacion_laboral || 'situación por definir'}</p>
        </div>
        <div className="ficha-horario">
          {g ? <><b>{g.descripcion}</b><span>{g.calcula ? `${g.entrada} a ${g.salida}, ${hm(g.jornada_min)} h de jornada, ${g.tolerancia_min} min de tolerancia` : 'Sin cálculo automático'}</span></>
            : <><b>Sin grupo de control</b><a href={`#/personal?editar=${t.dni}`}>Asignar grupo</a></>}
        </div>
      </section>
      {!dias.length ? <Vacio titulo={`No hay marcaciones importadas para ${nombreMes(mes)}.`}>{cobertura ? `Los datos importados van del ${fechaLarga(cobertura.desde)} al ${fechaLarga(cobertura.hasta)}${huecos.length ? ', pero falta este periodo' : ''}.` : <a href="#/importar">Importar sus reportes del SIGA</a>}</Vacio> : (
        <>
          <dl className="totales">
            <div><dt>Por recuperar</dt><dd>{horas(tot.deuda_min)}</dd><span>SIGA: {horas(tot.deuda_siga_min)}</span></div>
            <div><dt>Días con tardanza</dt><dd>{tot.tardanzas}</dd><span>{hm(tot.deuda_tardanza_min)} a descontar (no se compensan)</span></div>
            <div><dt>Por regularizar</dt><dd className={tot.por_regularizar_min ? 'alerta' : ''}>{hm(tot.por_regularizar_min)}</dd><span>salidas antes de hora o en la jornada</span></div>
            {tot.permanencias > 0 && <div><dt>Permanencias sin papeleta</dt><dd>{tot.permanencias}</dd><span>{hm(tot.permanencia_min)} no se pagan ni compensan</span></div>}
            <div><dt>Por revisar</dt><dd className={tot.revisar ? 'alerta' : ''}>{tot.revisar}</dd><span>días</span></div>
            <div><dt>Marcas manuales</dt><dd>{tot.manuales}</dd><span>registradas en el SIGA</span></div>
            {tot.compensable_min > 0 && <div><dt>Fines de semana trabajados</dt><dd>{tot.por_estado['DÍA A COMPENSAR'] || 0}</dd><span>{tot.por_estado['COMPENSADO (SUGERIDO)'] || 0} días libres sugeridos (cuenta desde enero)</span></div>}
          </dl>
          {datos.saldo && <SaldoMes saldo={datos.saldo} dni={t.dni} recargar={recargar} />}
          {cobertura && cobertura.hasta < hasta && <p className="nota">Datos importados hasta el {fechaLarga(cobertura.hasta)}. Los días siguientes aparecerán al importar un reporte más reciente.</p>}
          {huecos.map((h) => <p className="nota" key={h.desde}>Del {fechaLarga(h.desde)} al {fechaLarga(h.hasta)} no hay reportes importados. Esos días no se muestran ni generan horas por recuperar. <a href="#/importar">Importar</a></p>)}
          <div className="tabla-mes" role="table" aria-label={`Días de ${nombreMes(mes)}`}>
            <div className="fila-mes cabecera" role="row">
              <span role="columnheader">Día</span><span role="columnheader" className="col-linea"><EscalaHoras /></span>
              <span role="columnheader">Estado</span><span role="columnheader" className="num">Efectivo</span>
              <span role="columnheader" className="num">Por recuperar</span><span role="columnheader" className="num">SIGA</span>
            </div>
            {dias.map((d) => {
              const lab = g?.dias_laborables?.includes(diaSemana(d.fecha));
              const emparejable = d.estado !== 'A REVISAR' && d.marcas.length % 2 === 0;
              return (
                <button key={d.fecha} role="row" className={`fila-mes${lab ? '' : ' no-laborable'}${d.revisar ? ' por-revisar' : ''}${diaAbierto === d.fecha ? ' abierta' : ''}`} onClick={() => abrir(d.fecha)}>
                  <span role="cell" className="col-dia"><b>{d.fecha.slice(8)}</b> {DIAS_CORTOS[diaSemana(d.fecha)]}{d.ajuste && <i className="sello-ajuste" title={`Ajuste: ${d.ajuste.tipo}`}>a</i>}</span>
                  <span role="cell" className="col-linea"><LineaTiempo marcas={d.marcas} grupo={g} laborable={lab} emparejable={emparejable} /></span>
                  <span role="cell"><Estado estado={d.estado} pequeno /></span>
                  <span role="cell" className="num">{hm(d.efectivo_min)}</span>
                  <span role="cell" className="num">{d.deuda_min ? hm(d.deuda_min) : d.deuda_min === 0 ? '' : '—'}</span>
                  <span role="cell" className="num tenue">{d.siga ? (d.siga.deuda_min ? hm(d.siga.deuda_min) : d.siga.exceso_min ? hm(-d.siga.exceso_min) : '') : ''}</span>
                </button>
              );
            })}
          </div>
          <p className="leyenda-linea"><span className="muestra muestra-horario" />Horario del grupo<span className="muestra muestra-presencia" />Tiempo presente<span className="muestra muestra-marca" />Marca del biométrico<span className="muestra muestra-manual" />Marca manual<span className="muestra muestra-suelta" />Marca sin pareja. En la columna SIGA, el signo menos indica tiempo de más.</p>
          <div className="acciones-pie">
            <a className="boton" href={`/api/exportar/detalle.csv${qs({ desde, hasta, dni: t.dni })}`}>Descargar el mes (CSV para Excel)</a>
          </div>
        </>
      )}
      <PanelLateral abierto={!!dia} alCerrar={cerrar} titulo={dia ? `${DIAS_LARGOS[diaSemana(dia.fecha)]} ${fechaLarga(dia.fecha)}` : ''} subtitulo={t.nombres}>
        {dia && <DetalleDia dia={dia} dni={t.dni} grupo={g} recargar={recargar} />}
      </PanelLateral>
    </>
  );
}

function DetalleDia({ dia, dni, grupo, recargar }) {
  const avisar = useAviso();
  const [tipo, setTipo] = useState(dia.ajuste?.tipo || (dia.estado === 'SIN MARCAS' || dia.estado === 'A REVISAR' ? 'JUSTIFICADO' : 'NOTA'));
  const [nota, setNota] = useState(dia.ajuste?.nota || '');
  const [error, setError] = useState('');
  const guardar = async (e) => {
    e.preventDefault(); setError('');
    try { await api.put(`/api/asistencia/${dni}/${dia.fecha}/ajuste`, { tipo, nota }); avisar('Ajuste guardado'); recargar(); }
    catch (err) { setError(err.message); }
  };
  const quitar = async () => { await api.del(`/api/asistencia/${dni}/${dia.fecha}/ajuste`); avisar('Ajuste quitado'); recargar(); };
  return (
    <div className="detalle-dia">
      <p><Estado estado={dia.estado} />{dia.estado_calculado && dia.estado_calculado !== dia.estado && <span className="tenue"> (calculado: {dia.estado_calculado.toLowerCase()})</span>}</p>
      <h3>Marcas del día</h3>
      {dia.marcas.length ? (
        <ol className="lista-marcas">
          {dia.marcas.map((m, i) => (
            <li key={i}><span className="hora">{m.hora}</span>{m.manual ? <span>Manual: {m.motivo || 'sin motivo'}</span> : <span className="tenue">Biométrico</span>}</li>
          ))}
        </ol>
      ) : <p className="tenue">No hay marcas este día.</p>}
      {dia.rebotes > 0 && <p className="tenue">{dia.rebotes} marca(s) repetida(s) en segundos no se cuentan.</p>}
      {dia.observaciones.length > 0 && <><h3>Qué consideró el cálculo</h3><ul className="lista-simple">{dia.observaciones.map((o, i) => <li key={i}>{o}</li>)}</ul></>}
      <h3>Resultado</h3>
      <dl className="pares">
        <dt>Tiempo efectivo</dt><dd>{hm(dia.efectivo_min)}</dd>
        <dt>Tardanza</dt><dd>{dia.tardanza_min ? hm(dia.tardanza_min) : '—'}</dd>
        <dt>Salida anticipada</dt><dd>{dia.salida_ant_min ? hm(dia.salida_ant_min) : '—'}</dd>
        <dt>Por recuperar</dt><dd><b>{dia.deuda_min === null ? 'Sin calcular' : hm(dia.deuda_min)}</b></dd>
        {dia.deuda_tardanza_min > 0 && <><dt>De eso, por tardanza</dt><dd>{hm(dia.deuda_tardanza_min)} a descontar</dd></>}
        {dia.por_regularizar_min > 0 && <><dt>De eso, por regularizar</dt><dd>{hm(dia.por_regularizar_min)} (recuperar o descontar)</dd></>}
        {dia.exceso_min > 0 && <><dt>Después de la salida</dt><dd>{hm(dia.exceso_min)}{dia.permanencia_min > 0 ? ', sin papeleta: no se paga ni compensa' : ''}</dd></>}
      </dl>
      {dia.siga && (
        <>
          <h3>Lo que calculó el SIGA</h3>
          <dl className="pares">
            <dt>Marcas que usa</dt><dd>{dia.siga.marcaciones || '—'}</dd>
            <dt>Laborado</dt><dd>{hm(dia.siga.laborado_min)}</dd>
            <dt>Por recuperar</dt><dd>{dia.siga.deuda_min ? hm(dia.siga.deuda_min) : dia.siga.exceso_min ? `${hm(dia.siga.exceso_min)} de más` : '0:00'}</dd>
          </dl>
        </>
      )}
      <Papeletas dia={dia} dni={dni} />
      <h3>Ajuste de la responsable</h3>
      {dia.ajuste?.desactualizado && <p className="error">Las marcas de este día cambiaron después del ajuste. Revíselo y vuelva a guardarlo.</p>}
      {dia.ajuste && !dia.ajuste.desactualizado && <p className="tenue">Guardado por {dia.ajuste.usuario} el {fechaLarga(dia.ajuste.creado_en)}.</p>}
      <form onSubmit={guardar} className="form-ajuste">
        <Campo etiqueta="Decisión">
          <select value={tipo} onChange={(e) => setTipo(e.target.value)}>
            <option value="JUSTIFICADO">Justificar el día (no genera horas por recuperar)</option>
            <option value="FALTA CONFIRMADA">Confirmar como falta</option>
            {grupo?.fin_semana === 'COMPENSABLE' && <option value="COMPENSACIÓN CONFIRMADA">Confirmar compensación de fin de semana</option>}
            <option value="NOTA">Solo dejar una nota</option>
          </select>
        </Campo>
        <Campo etiqueta="Sustento" ayuda="Por ejemplo: papeleta N° 125, informe del SISGEDO, coordinación con el jefe inmediato.">
          <textarea rows={3} value={nota} onChange={(e) => setNota(e.target.value)} required />
        </Campo>
        {error && <p className="error">{error}</p>}
        <div className="botones">
          <button className="boton boton-primario">Guardar ajuste</button>
          {dia.ajuste && <button type="button" className="boton boton-texto" onClick={quitar}>Quitar ajuste</button>}
        </div>
      </form>
    </div>
  );
}

/** Saldo de horas del mes (corte mensual): qué se descuenta, qué falta recuperar y qué falta decidir (ADR-013). */
function SaldoMes({ saldo: s, dni, recargar }) {
  const avisar = useAviso();
  const { estado: modulos } = useModulos();
  const decidir = async (decision) => {
    try { await api.put(`/api/regularizacion/${dni}/${s.mes}`, { decision }); avisar(decision ? 'Decisión guardada' : 'Decisión quitada'); recargar(); }
    catch (x) { avisar(x.message, 'error'); }
  };
  const hayRegularizar = s.sin_papeleta_min > 0;
  return (
    <section className="seccion saldo-mes">
      <h2>Saldo de horas del mes {s.cerrado ? '(mes cerrado)' : ''}</h2>
      <dl className="totales">
        <div><dt>A descontar</dt><dd className={s.descontar_min ? 'alerta' : ''}>{hm(s.descontar_min)}</dd><span>tardanzas {hm(s.tardanza_min)}{s.permisos_descontar_min ? `, permisos ${hm(s.permisos_descontar_min)}` : ''}{s.no_recuperado_min ? `, no recuperado ${hm(s.no_recuperado_min)}` : ''}</span></div>
        <div><dt>Por regularizar sin papeleta</dt><dd>{hm(s.sin_papeleta_min)}</dd><span>{s.decision ? (s.decision === 'RECUPERAR' ? 'se recuperan' : 'se descuentan') : s.cerrado ? 'sin decisión: se descontó al cierre' : 'falta decidir'}</span></div>
        <div><dt>Por recuperar</dt><dd>{hm(s.pendiente_recuperar_min)}</dd><span>de {hm(s.a_recuperar_min)}; recuperado {hm(s.recuperado_min)}</span></div>
        {s.faltas > 0 && <div><dt>Faltas confirmadas</dt><dd>{s.faltas}</dd><span>se descuentan por día</span></div>}
        {s.goce_min > 0 && <div><dt>Permisos con goce</dt><dd>{hm(s.goce_min)}</dd><span>no se descuentan</span></div>}
      </dl>
      {hayRegularizar && !s.cerrado && modulos.papeletas && (
        <div className="botones">
          <span className="tenue">Las {hm(s.sin_papeleta_min)} sin papeleta:</span>
          <button className={`boton${s.decision === 'RECUPERAR' ? ' boton-primario' : ''}`} onClick={() => decidir('RECUPERAR')}>Se recuperan</button>
          <button className={`boton${s.decision === 'DESCONTAR' ? ' boton-primario' : ''}`} onClick={() => decidir('DESCONTAR')}>Se descuentan</button>
          {s.decision && <button className="boton boton-texto" onClick={() => decidir(null)}>Quitar decisión</button>}
        </div>
      )}
      <p className="nota">La tardanza se descuenta siempre y no se compensa quedándose después. Lo que no se decida ni se recupere dentro del mes se descuenta al cierre.</p>
    </section>
  );
}

function Papeletas({ dia, dni }) {
  const { estado } = useModulos();
  if (!estado.papeletas) return null;
  const primera = dia.marcas[0]?.hora?.slice(0, 5); const ultima = dia.marcas.at(-1)?.hora?.slice(0, 5);
  const nueva = qs({ nueva: 1, dni, fecha: dia.fecha, desde: dia.salida_ant_min ? ultima : undefined, hasta: undefined });
  return (
    <>
      <h3>Papeletas</h3>
      {dia.papeletas?.length ? <ul className="lista-simple">{dia.papeletas.map((p) => <li key={p.id}>{p.tipo.toLowerCase()} de {p.desde} a {p.hasta}{p.a_cuenta ? `, ${p.a_cuenta.replace('_', ' ').toLowerCase()}` : ''}. Autoriza {p.autoriza}{p.documento ? ` (${p.documento})` : ''}</li>)}</ul>
        : <p className="tenue">Ninguna{(dia.por_regularizar_min > 0 || dia.permanencia_min > 0 || dia.deuda_tardanza_min > 0) ? '. Si el jefe inmediato firmó una, regístrela.' : '.'}</p>}
      <a className="boton" href={`#/papeletas${nueva}`}>Registrar papeleta de este día</a>
    </>
  );
}
