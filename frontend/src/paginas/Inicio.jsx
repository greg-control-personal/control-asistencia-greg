import { api, qs } from '../api.js';
import { usePeriodo } from '../contexto.jsx';
import { useDatos, Cargando, ErrorAviso, BarraEstados } from '../componentes/base.jsx';
import { horas, nombreMes, fechaLarga } from '../util.js';

const ORDEN = ['NORMAL', 'CON OBSERVACIÓN', 'A REVISAR', 'SIN MARCAS', 'FALTA', 'VACACIONES', 'DESCANSO MÉDICO', 'PERMISO', 'LICENCIA', 'JUSTIFICADO',
  'DÍA A COMPENSAR', 'COMPENSADO (SUGERIDO)', 'COMPENSADO', 'TRABAJO EN DÍA NO LABORABLE', 'FERIADO', 'DESCANSO'];

export default function Inicio() {
  const { mes, desde, hasta } = usePeriodo();
  const { datos: d, error, cargando } = useDatos(() => api.get('/api/inicio' + qs({ desde, hasta })), [desde, hasta]);
  if (cargando && !d) return <Cargando />;
  if (error) return <ErrorAviso error={error} />;
  const pendientes = [
    d.historialIntegro === false && { n: '!', texto: 'El historial de acciones fue alterado', detalle: 'Alguien cambió o borró registros por fuera del sistema.', accion: 'Ver qué pasó', href: '#/historial?ver=auditoria' },
    d.revisar > 0 && { n: d.revisar, texto: d.revisar === 1 ? 'día necesita revisión' : 'días necesitan revisión', detalle: 'Marcas impares, días sin marcas o ajustes que quedaron desactualizados.', accion: 'Revisar días', href: '#/revisar' },
    d.cambiosPendientes > 0 && { n: d.cambiosPendientes, texto: d.cambiosPendientes === 1 ? 'marca cambió en el SIGA' : 'marcas cambiaron en el SIGA', detalle: 'Aparecieron o desaparecieron respecto a una importación anterior.', accion: 'Ver cambios', href: '#/historial' },
    d.pendientes > 0 && { n: d.pendientes, texto: d.pendientes === 1 ? 'trabajador sin grupo de control' : 'trabajadores sin grupo de control', detalle: 'Llegaron en una importación; sin grupo no se calcula su asistencia.', accion: 'Clasificar', href: '#/personal?estado=PENDIENTE' },
    d.vacacionesPorConfirmar > 0 && { n: d.vacacionesPorConfirmar, texto: d.vacacionesPorConfirmar === 1 ? 'periodo de vacaciones sin expediente' : 'periodos de vacaciones sin expediente', detalle: 'Están en el SIGA; falta asociar el expediente del SISGEDO.', accion: 'Confirmar vacaciones', href: '#/vacaciones' },
  ].filter(Boolean);
  const totalDias = Object.values(d.estados).reduce((a, b) => a + b, 0);
  return (
    <div className="pagina">
      <h1 className="titulo-pagina">Asistencia de {nombreMes(mes)}</h1>
      <p className="intro">{d.trabajadores} trabajadores con cálculo automático{totalDias ? `, ${totalDias} días evaluados hasta la última importación` : ''}.</p>

      <section className="seccion">
        <h2>Pendientes</h2>
        {pendientes.length ? (
          <ul className="pendientes">
            {pendientes.map((p) => (
              <li key={p.accion}>
                <span className="pendiente-n">{p.n}</span>
                <div><p className="pendiente-texto">{p.texto}</p><p className="pendiente-detalle">{p.detalle}</p></div>
                <a className="boton" href={p.href}>{p.accion}</a>
              </li>
            ))}
          </ul>
        ) : <p className="nota">No hay pendientes en este periodo.</p>}
      </section>

      <section className="seccion dos-columnas">
        <div>
          <h2>Cómo se distribuyen los días</h2>
          {totalDias ? <BarraEstados porEstado={d.estados} orden={ORDEN} /> : <p className="nota">No hay marcaciones importadas para este mes. <a href="#/importar">Importar del SIGA</a></p>}
        </div>
        <div>
          <h2>Horas por recuperar</h2>
          <dl className="comparativo">
            <div><dt>Según el SIGA</dt><dd>{horas(d.deuda_siga_min)}</dd></div>
            <div><dt>Con las reglas propuestas</dt><dd className="destacado">{horas(d.deuda_min)}</dd></div>
          </dl>
          <p className="nota">El SIGA cuenta como deuda los feriados, las vacaciones y los días con una sola marca. <a href="#/comparacion">Ver la comparación</a></p>
        </div>
      </section>

      <section className="seccion dos-columnas">
        <div>
          <h2>Más días por revisar</h2>
          <table className="tabla"><thead><tr><th>Trabajador</th><th className="num">Por revisar</th><th className="num">Por recuperar</th></tr></thead>
            <tbody>{d.peores.filter((p) => p.revisar > 0).map((p) => (
              <tr key={p.dni}><td><a href={`#/asistencia/${p.dni}`}>{p.nombres}</a></td><td className="num">{p.revisar}</td><td className="num">{horas(p.deuda_min)}</td></tr>
            ))}</tbody></table>
        </div>
        <div>
          <h2>Últimas importaciones</h2>
          <table className="tabla"><thead><tr><th>Fecha</th><th>Trabajador</th><th>Reporte</th></tr></thead>
            <tbody>{d.ultimasImportaciones.map((i, k) => (
              <tr key={k}><td>{fechaLarga(i.realizada_en)}</td><td>{i.nombres}</td><td>{i.tipo === 'HORAS' ? 'Horas del SIGA' : 'Marcaciones'}{i.eliminadas ? <span className="marca-alerta"> {i.eliminadas} eliminadas</span> : ''}</td></tr>
            ))}</tbody></table>
        </div>
      </section>
    </div>
  );
}
