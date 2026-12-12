import { useState } from 'react';
import { api, qs } from '../api.js';
import { usePeriodo, ir } from '../contexto.jsx';
import { useDatos, Cargando, ErrorAviso, Vacio, PanelLateral } from '../componentes/base.jsx';
import { hm, horas, fechaLarga, nombreMes, etiquetaEstado } from '../util.js';

const pct = (v) => (v === null ? '—' : `${v.toLocaleString('es-PE')} %`);
const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();

export default function Calidad({ consulta }) {
  const { mes, desde: inicioMes, hasta } = usePeriodo();
  const [alcance, setAlcance] = useState('anio');
  const desde = alcance === 'anio' ? `${mes.slice(0, 4)}-01-01` : inicioMes;
  const { datos: p, error, cargando } = useDatos(() => api.get('/api/calidad' + qs({ desde, hasta })), [desde, hasta]);
  const causa = p?.conciliacion.causas.find((c) => c.clave === consulta.causa);
  return (
    <div className="pagina">
      <div className="cabecera-pagina">
        <h1 className="titulo-pagina">Calidad de datos</h1>
        {p?.resumen.dias > 0 && <a className="boton" href={`/api/exportar/calidad.xlsx${qs({ desde, hasta })}`}>Descargar (Excel)</a>}
      </div>
      <p className="intro">Por qué el SIGA y el sistema dan horas distintas, qué tan completas están las marcas y qué conviene mirar primero.</p>
      <div className="filtros" role="group" aria-label="Periodo del análisis">
        <button className={`chip${alcance === 'anio' ? ' activo' : ''}`} onClick={() => setAlcance('anio')}>Enero a {nombreMes(mes)}</button>
        <button className={`chip${alcance === 'mes' ? ' activo' : ''}`} onClick={() => setAlcance('mes')}>Solo {nombreMes(mes)}</button>
      </div>
      {error ? <ErrorAviso error={error} /> : cargando && !p ? <Cargando /> : !p.resumen.dias ? <Vacio titulo="No hay datos importados en este periodo."><a href="#/importar">Importar del SIGA</a></Vacio> : (
        <div className={cargando ? 'actualizando' : undefined}>
          <Diferencia c={p.conciliacion} />
          <Casos casos={p.casos} />
          <Indicadores p={p} />
        </div>
      )}
      <PanelLateral abierto={!!causa} alCerrar={() => ir('/calidad')} titulo={causa?.nombre || ''} subtitulo={causa?.detalle}>
        {causa && <DiasDeCausa key={causa.clave} causa={causa} desde={desde} hasta={hasta} />}
      </PanelLateral>
    </div>
  );
}

// ---------- de dónde sale la diferencia ----------
function Diferencia({ c }) {
  const mayor = Math.max(0, ...c.causas.map((x) => x.min)); const menor = Math.min(0, ...c.causas.map((x) => x.min));
  const ancho = mayor - menor || 1; const cero = (-menor / ancho) * 100;
  return (
    <section className="seccion">
      <h2>De dónde sale la diferencia con el SIGA</h2>
      <dl className="comparativo">
        <div><dt>Según el SIGA</dt><dd>{horas(c.siga)}</dd></div>
        <div><dt>Según el sistema</dt><dd className="destacado">{horas(c.propia)}</dd></div>
        <div><dt>Diferencia explicada</dt><dd>{horas(c.diferencia - c.pendiente)}</dd></div>
        {c.pendiente !== 0 && <div><dt>Diferencia sin resolver</dt><dd className="sin-resolver">{horas(c.pendiente)}</dd></div>}
      </dl>
      {c.pendiente !== 0 && <p className="provisional">{horas(c.pendiente)} de la diferencia son de días por revisar. Todavía no se calculan, así que no deben contarse como horas corregidas. <a href="#/revisar">Revisar días</a></p>}
      <table className="tabla tabla-clic tabla-causas">
        <thead><tr><th>Causa</th><th className="col-causa">Horas que el SIGA cobra de más o de menos</th><th className="num">Horas</th><th className="num">Días</th></tr></thead>
        <tbody>{c.causas.filter((x) => !x.redondeo).map((x) => (
          <tr key={x.clave} onClick={() => ir(`/calidad?causa=${x.clave}`)} title={`${x.nombre}: ${hm(x.min)} h en ${x.dias} días`}>
            <td><a href={`#/calidad?causa=${x.clave}`}>{x.nombre}</a>{x.pendiente && <span className="estado estado-peq estado-obs etiqueta-pendiente">Sin resolver</span>}<span className="tenue bloque">{x.detalle}</span></td>
            <td className="col-causa">
              <div className="barra-causa" style={{ '--cero': `${cero}%` }}>
                <span className={x.pendiente ? 'pendiente' : x.min < 0 ? 'de-menos' : 'de-mas'}
                  style={{ left: `${x.min < 0 ? cero + (x.min / ancho) * 100 : cero}%`, width: `${(Math.abs(x.min) / ancho) * 100}%` }} />
              </div>
            </td>
            <td className="num nowrap">{hm(x.min)}</td><td className="num">{x.dias}</td>
          </tr>
        ))}</tbody>
        <tfoot><tr><th>Total</th><th className="col-causa" /><th className="num nowrap">{hm(c.diferencia)}</th><th /></tr></tfoot>
      </table>
      <p className="leyenda-linea"><span className="muestra muestra-demas" />El SIGA cobra de más<span className="muestra muestra-demenos" />El SIGA cobra de menos<span className="muestra muestra-pendiente" />Sin resolver. Pulse una causa para ver sus días.{c.causas.some((x) => x.redondeo) && ' El total incluye menos de un minuto de redondeo.'}</p>
      {!c.cuadra && <p className="error">La suma de las causas no coincide con la diferencia. Avise a los desarrolladores.</p>}
    </section>
  );
}

function DiasDeCausa({ causa, desde, hasta }) {
  const { datos, error, cargando } = useDatos(() => api.get(`/api/calidad/causas/${causa.clave}` + qs({ desde, hasta })), [causa.clave, desde, hasta]);
  if (cargando && !datos) return <Cargando />;
  if (error) return <ErrorAviso error={error} />;
  return (
    <>
      <p className="nota">{datos.total === 1 ? '1 día' : `${datos.total} días`}, de mayor a menor{datos.total > datos.dias.length ? `. Se muestran los primeros ${datos.dias.length}` : ''}.</p>
      <table className="tabla">
        <thead><tr><th>Día</th><th>Estado</th><th className="num">SIGA</th><th className="num">Sistema</th></tr></thead>
        <tbody>{datos.dias.map((d) => (
          <tr key={d.dni + d.fecha}><td><a href={`#/asistencia/${d.dni}?dia=${d.fecha}`}>{fechaLarga(d.fecha)}</a><span className="tenue bloque">{d.nombres}</span></td>
            <td>{etiquetaEstado(d.estado)}</td><td className="num">{hm(d.siga)}</td><td className="num">{hm(d.propia)}</td></tr>
        ))}</tbody>
      </table>
    </>
  );
}

// ---------- casos que conviene revisar ----------
function Casos({ casos }) {
  return (
    <section className="seccion">
      <h2>Conviene revisar ({casos.length})</h2>
      <p className="nota">Son situaciones poco comunes. Señalan dónde mirar; no prueban una falta de nadie.</p>
      {!casos.length ? <p className="nota">No se encontró nada fuera de lo común en este periodo.</p> : (
        <ul className="casos">{casos.map((c) => (
          <li key={c.tipo + c.titulo}>
            <p className="caso-titulo">{c.titulo}</p><p>{c.mensaje}</p>
            <div className="caso-pie">
              <details><summary>Regla usada</summary><p>{c.regla}</p></details>
              {c.tipo === 'DIA_SIN_MARCAS' && <a href="#/configuracion">Ir a Feriados</a>}
              {['DIA_SIN_MARCAS', 'FALLA_COMUN'].includes(c.tipo) ? (
                <details><summary>Ver los {c.trabajadores.length} trabajadores</summary><ul>{c.trabajadores.map((t) => <li key={t.dni}><a href={`#/asistencia/${t.dni}?dia=${t.fecha}`}>{t.nombres}</a></li>)}</ul></details>
              ) : <a href={`#/asistencia/${c.trabajadores[0].dni}${c.trabajadores[0].fecha ? `?dia=${c.trabajadores[0].fecha}` : ''}`}>Ver su asistencia</a>}
            </div>
          </li>
        ))}</ul>
      )}
    </section>
  );
}

// ---------- indicadores ----------
const VISTAS = [['porMes', 'Por mes'], ['porGrupo', 'Por grupo'], ['porTrabajador', 'Por trabajador']];
function Indicadores({ p }) {
  const [vista, setVista] = useState('porMes');
  const r = p.resumen; const filas = p[vista]; const mayor = Math.max(1, ...filas.map((f) => f.revisar));
  const nombre = (f) => (vista === 'porMes' ? capital(nombreMes(f.clave)) : vista === 'porGrupo' ? capital(f.clave) : <a href={`#/asistencia/${f.dni}`}>{f.clave}</a>);
  return (
    <section className="seccion">
      <h2>Estado de las marcas</h2>
      <dl className="totales">
        <div><dt>Días calculados sin ayuda</dt><dd>{pct(r.pctSinAyuda)}</dd><span>{r.sinAyuda} de {r.dias} días evaluados</span></div>
        <div><dt>Días por revisar</dt><dd className={r.revisar ? 'alerta' : ''}>{r.revisar}</dd><span>{r.impares} con marcas incompletas, {r.sinMarcas} sin marcas</span></div>
        <div><dt>Marcas manuales</dt><dd>{pct(r.pctManuales)}</dd><span>{r.manuales} en lugar del biométrico</span></div>
        <div><dt>Marcas repetidas</dt><dd>{r.rebotes}</dd><span>descartadas por el sistema</span></div>
        <div><dt>Motivos sin clasificar</dt><dd className={r.sinClasificar ? 'alerta' : ''}>{r.sinClasificar}</dd><span>{r.sinClasificar ? <a href="#/configuracion">Clasificarlos</a> : 'todos reconocidos'}</span></div>
      </dl>
      <div className="pestanas" role="tablist">{VISTAS.map(([k, t]) => <button key={k} role="tab" aria-selected={vista === k} className={vista === k ? 'activa' : ''} onClick={() => setVista(k)}>{t}</button>)}</div>
      <table className="tabla">
        <thead><tr><th>{VISTAS.find(([k]) => k === vista)[1].slice(4).replace(/^./, (c) => c.toUpperCase())}</th><th className="num">Días evaluados</th><th className="num">Sin ayuda</th><th className="col-revisar">Por revisar</th><th className="num">Incompletas</th><th className="num">Sin marcas</th><th className="num">Manuales</th><th className="num">Repetidas</th></tr></thead>
        <tbody>{filas.map((f) => (
          <tr key={f.dni || f.clave}><td>{nombre(f)}</td><td className="num">{f.dias}</td><td className="num nowrap">{pct(f.pctSinAyuda)}</td>
            <td className="col-revisar"><span className="barra-revisar" title={`${f.revisar} días por revisar`}><i style={{ width: `${(f.revisar / mayor) * 100}%` }} /></span>{f.revisar}</td>
            <td className="num">{f.impares}</td><td className="num">{f.sinMarcas}</td><td className="num nowrap">{f.manuales} <span className="tenue">({pct(f.pctManuales)})</span></td><td className="num">{f.rebotes}</td></tr>
        ))}</tbody>
      </table>
      <p className="nota">“Manuales” cuenta solo las que reemplazan al biométrico. Las de vacaciones, descansos, permisos y licencias son un registro normal.</p>
    </section>
  );
}
