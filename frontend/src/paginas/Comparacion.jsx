import { useState, Fragment } from 'react';
import { api, qs } from '../api.js';
import { usePeriodo } from '../contexto.jsx';
import { useDatos, Cargando, ErrorAviso, Vacio } from '../componentes/base.jsx';
import { hm, horas, nombreMes } from '../util.js';

export default function Comparacion() {
  const { mes, desde, hasta } = usePeriodo();
  const { datos, error, cargando } = useDatos(() => api.get('/api/comparacion' + qs({ desde, hasta })), [desde, hasta]);
  const [abierto, setAbierto] = useState(null);
  if (cargando && !datos) return <Cargando />;
  if (error) return <ErrorAviso error={error} />;
  const filas = datos.filter((d) => d.dias > 0);
  const max = Math.max(1, ...filas.map((f) => Math.max(f.deuda_siga_min, f.deuda_min)));
  const tot = filas.reduce((a, f) => ({ siga: a.siga + f.deuda_siga_min, prop: a.prop + f.deuda_min }), { siga: 0, prop: 0 });
  return (
    <div className="pagina">
      <h1 className="titulo-pagina">Comparación con el SIGA</h1>
      <p className="intro">Horas por recuperar de {nombreMes(mes)} según el SIGA (última marca menos primera, sin descontar feriados ni vacaciones) y según las reglas propuestas. Los días por revisar no suman en la propuesta hasta resolverlos.</p>
      {!filas.length ? <Vacio titulo="No hay datos importados en este mes." /> : (
        <>
          <table className="tabla tabla-clic">
            <thead><tr><th>Trabajador</th><th className="col-barras">Por recuperar</th><th className="num">SIGA</th><th className="num">Propuesta</th><th className="num">Por revisar</th><th className="num">Tardanzas</th></tr></thead>
            <tbody>
              {filas.map((f) => (
                <Fragment key={f.dni}>
                  <tr onClick={() => setAbierto(abierto === f.dni ? null : f.dni)} aria-expanded={abierto === f.dni}>
                    <td><a href={`#/asistencia/${f.dni}`} onClick={(e) => e.stopPropagation()}>{f.nombres}</a><span className="tenue bloque">{f.grupo.charAt(0) + f.grupo.slice(1).toLowerCase()}</span></td>
                    <td className="col-barras">
                      <span className="barra-comp siga" style={{ width: `${(f.deuda_siga_min / max) * 100}%` }} title={`SIGA ${horas(f.deuda_siga_min)}`} />
                      <span className="barra-comp prop" style={{ width: `${(f.deuda_min / max) * 100}%` }} title={`Propuesta ${horas(f.deuda_min)}`} />
                    </td>
                    <td className="num">{hm(f.deuda_siga_min)}</td><td className="num"><b>{hm(f.deuda_min)}</b></td>
                    <td className="num">{f.revisar || ''}</td><td className="num">{f.tardanzas || ''}</td>
                  </tr>
                  {abierto === f.dni && (
                    <tr className="fila-detalle"><td colSpan={6}>
                      <table className="tabla tabla-interna"><thead><tr><th>Estado del día</th><th className="num">Días</th><th className="num">SIGA</th><th className="num">Propuesta</th></tr></thead>
                        <tbody>{Object.keys(f.por_estado).sort((a, b) => (f.deuda_siga_por_estado[b] || 0) - (f.deuda_siga_por_estado[a] || 0)).map((e) => (
                          <tr key={e}><td>{e.charAt(0) + e.slice(1).toLowerCase()}</td><td className="num">{f.por_estado[e]}</td><td className="num">{hm(f.deuda_siga_por_estado[e] || 0)}</td><td className="num">{hm(f.deuda_por_estado[e] || 0)}</td></tr>
                        ))}</tbody></table>
                    </td></tr>
                  )}
                </Fragment>
              ))}
            </tbody>
            <tfoot><tr><th>Total</th><th className="col-barras" /><th className="num">{horas(tot.siga)}</th><th className="num">{horas(tot.prop)}</th><th /><th /></tr></tfoot>
          </table>
          <p className="leyenda-linea"><span className="muestra muestra-siga" />SIGA<span className="muestra muestra-prop" />Reglas propuestas. Pulse una fila para ver de qué días sale la diferencia, o vea <a href="#/calidad">las causas de todos</a>.</p>
          <div className="acciones-pie"><a className="boton" href={`/api/exportar/comparacion.csv${qs({ desde, hasta })}`}>Descargar comparación (CSV)</a>
            <a className="boton boton-texto" href={`/api/exportar/detalle.csv${qs({ desde, hasta })}`}>Descargar detalle de todos (CSV)</a></div>
        </>
      )}
    </div>
  );
}
