import { useState } from 'react';
import { api, qs } from '../api.js';
import { usePeriodo } from '../contexto.jsx';
import { useDatos, Cargando, ErrorAviso, Estado, Vacio } from '../componentes/base.jsx';
import { fechaLarga, DIAS_LARGOS, diaSemana } from '../util.js';

export default function PorRevisar() {
  const { desde, hasta } = usePeriodo();
  const { datos, error, cargando } = useDatos(() => api.get('/api/revisar' + qs({ desde, hasta })), [desde, hasta]);
  const [filtro, setFiltro] = useState('');
  if (cargando && !datos) return <Cargando />;
  if (error) return <ErrorAviso error={error} />;
  const estados = [...new Set(datos.map((d) => d.estado))];
  const lista = filtro ? datos.filter((d) => d.estado === filtro) : datos;
  return (
    <div className="pagina">
      <h1 className="titulo-pagina">Días por revisar</h1>
      <p className="intro">Días que el sistema no puede calcular solo o que conviene confirmar. Al abrir uno puede justificarlo, confirmarlo como falta o dejar una nota.</p>
      <div className="filtros">
        <button className={`chip${!filtro ? ' activo' : ''}`} onClick={() => setFiltro('')}>Todos ({datos.length})</button>
        {estados.map((e) => <button key={e} className={`chip${filtro === e ? ' activo' : ''}`} onClick={() => setFiltro(e)}>{e.charAt(0) + e.slice(1).toLowerCase()} ({datos.filter((d) => d.estado === e).length})</button>)}
      </div>
      {!lista.length ? <Vacio titulo="No hay días por revisar en este mes." /> : (
        <table className="tabla tabla-clic">
          <thead><tr><th>Fecha</th><th>Trabajador</th><th>Estado</th><th>Marcas</th><th>Por qué</th></tr></thead>
          <tbody>
            {lista.map((d) => (
              <tr key={d.dni + d.fecha} onClick={() => { window.location.hash = `#/asistencia/${d.dni}?dia=${d.fecha}`; }}>
                <td className="nowrap">{fechaLarga(d.fecha)} <span className="tenue">{DIAS_LARGOS[diaSemana(d.fecha)]}</span></td>
                <td><a href={`#/asistencia/${d.dni}?dia=${d.fecha}`}>{d.nombres}</a><span className="tenue bloque">{d.grupo}</span></td>
                <td><Estado estado={d.estado} pequeno /></td>
                <td><span className="horas-lista">{d.marcas.length ? d.marcas.map((m) => <span key={m.hora} className={m.manual ? 'hora-manual' : ''}>{m.hora.slice(0, 5)}</span>) : <span className="tenue">ninguna</span>}</span></td>
                <td className="tenue">{d.observaciones.join('. ')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
