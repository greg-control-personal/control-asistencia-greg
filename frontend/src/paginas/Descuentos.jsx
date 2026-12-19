import { useState } from 'react';
import { api, qs } from '../api.js';
import { usePeriodo } from '../contexto.jsx';
import { useDatos, Cargando, ErrorAviso, Campo, Vacio, PanelLateral, useAviso } from '../componentes/base.jsx';
import { hm, nombreMes, fechaLarga } from '../util.js';

// Descuento referencial por tardanzas, faltas y horas no regularizadas (ADR-013). Viene apagado de fábrica.
const soles = (v) => (v === null || v === undefined ? '—' : `S/ ${v.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);

export default function Descuentos() {
  const avisar = useAviso();
  const { mes } = usePeriodo();
  const datos = useDatos(() => api.get('/api/descuentos' + qs({ mes })), [mes]);
  const param = useDatos(() => api.get('/api/descuentos/parametros'), []);
  const [sueldos, setSueldos] = useState(false);
  if ((datos.cargando && !datos.datos) || (param.cargando && !param.datos)) return <Cargando texto="Calculando el mes…" />;
  const d = datos.datos;
  const cambiarBase = async (base) => { try { await api.put('/api/descuentos/parametros', { base }); avisar('Base de cálculo guardada'); param.recargar(); datos.recargar(); } catch (x) { avisar(x.message, 'error'); } };
  return (
    <div className="pagina">
      <div className="cabecera-pagina">
        <h1 className="titulo-pagina">Descuentos</h1>
        <div className="botones-fila">
          <button className="boton" onClick={() => setSueldos(true)}>Sueldos</button>
          {d && <a className="boton boton-primario" href={`/api/exportar/descuentos.xlsx${qs({ mes })}`}>Descargar Excel</a>}
        </div>
      </div>
      <p className="provisional">Monto <b>referencial</b>. Se aplica solo si una resolución de la entidad lo dispone; mientras tanto sirve para conocer el impacto.
        Puede ocultar este módulo en Reglas y configuración, pestaña Módulos.</p>
      <ErrorAviso error={datos.error || param.error} />
      {param.datos && (
        <Campo etiqueta="Base de cálculo" ancho="26rem" ayuda="Valor del minuto = sueldo ÷ días de la base ÷ minutos de la jornada del grupo. La falta se descuenta por día.">
          <select value={param.datos.base} onChange={(e) => cambiarBase(e.target.value)}>{Object.entries(param.datos.bases).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
        </Campo>
      )}
      {d && (!d.trabajadores.length ? <Vacio titulo={`No hay días calculados en ${nombreMes(mes)}.`} /> : (
        <>
          <dl className="totales">
            <div><dt>Total del mes</dt><dd>{soles(d.totales.total)}</dd><span>{d.sinSueldo ? `${d.sinSueldo} trabajador(es) sin sueldo registrado` : 'todos con sueldo registrado'}</span></div>
            <div><dt>Por tardanzas</dt><dd>{soles(d.totales.tardanza_monto)}</dd><span>{hm(d.totales.tardanza_min)} en el mes</span></div>
            <div><dt>Por horas no regularizadas</dt><dd>{soles(d.totales.horas_monto)}</dd><span>{hm(d.totales.horas_min)}</span></div>
            <div><dt>Por faltas</dt><dd>{soles(d.totales.faltas_monto)}</dd><span>{d.totales.faltas} día(s) confirmados</span></div>
          </dl>
          <table className="tabla">
            <thead><tr><th>Trabajador</th><th className="num">Sueldo</th><th className="num">Valor del minuto</th><th className="num">Tardanza</th><th className="num">Horas no regularizadas</th>
              <th className="num">Faltas</th><th className="num">Total</th></tr></thead>
            <tbody>{d.trabajadores.map((t) => (
              <tr key={t.dni}>
                <td><a href={`#/asistencia/${t.dni}`}>{t.nombres}</a>{!t.cerrado && <span className="tenue"> (mes en curso)</span>}</td>
                <td className="num">{t.sueldo === null ? <span className="marca-alerta">Falta</span> : soles(t.sueldo)}</td>
                <td className="num">{t.valor_minuto === null ? '—' : `S/ ${t.valor_minuto.toFixed(4)}`}</td>
                <td className="num">{hm(t.tardanza_min)}<br /><span className="tenue">{soles(t.tardanza_monto)}</span></td>
                <td className="num">{hm(t.horas_min)}<br /><span className="tenue">{soles(t.horas_monto)}</span></td>
                <td className="num">{t.faltas}<br /><span className="tenue">{soles(t.faltas_monto)}</span></td>
                <td className="num"><b>{soles(t.total)}</b></td>
              </tr>))}</tbody>
          </table>
          <p className="nota">Las horas no regularizadas son las que se decidió descontar, los permisos a cuenta de descuento y, al cierre del mes, lo que nadie decidió o no se recuperó.
            En un mes en curso, la cifra todavía puede cambiar.</p>
        </>
      ))}
      <PanelLateral abierto={sueldos} titulo="Sueldos" subtitulo="Datos personales: solo en esta PC" alCerrar={() => setSueldos(false)}>
        {sueldos && <Sueldos alCambiar={datos.recargar} />}
      </PanelLateral>
    </div>
  );
}

function Sueldos({ alCambiar }) {
  const avisar = useAviso();
  const lista = useDatos(() => api.get('/api/sueldos'), []);
  const personal = useDatos(() => api.get('/api/personal'), []);
  const [s, setS] = useState({ dni: '', monto: '', vigente_desde: '', nota: '' }); const [error, setError] = useState('');
  if ((lista.cargando && !lista.datos) || (personal.cargando && !personal.datos)) return <Cargando />;
  const guardar = async (e) => {
    e.preventDefault(); setError('');
    try { await api.post('/api/sueldos', s); avisar('Sueldo registrado'); setS({ dni: '', monto: '', vigente_desde: '', nota: '' }); lista.recargar(); alCambiar(); } catch (x) { setError(x.message); }
  };
  const quitar = async (id) => { if (!window.confirm('¿Quitar este sueldo?')) return; await api.del(`/api/sueldos/${id}`); avisar('Sueldo quitado'); lista.recargar(); alCambiar(); };
  return (
    <>
      <p className="nota">El sueldo se toma de planillas o del AIRHSP. Si cambia, registre el nuevo con la fecha desde la que rige: el anterior se conserva para los meses pasados.
        No sale en la copia anonimizada y el historial no guarda el monto.</p>
      <form className="formulario" onSubmit={guardar}>
        <Campo etiqueta="Trabajador">
          <select value={s.dni} onChange={(e) => setS({ ...s, dni: e.target.value })} required>
            <option value="">Elija…</option>
            {personal.datos.filter((t) => t.estado === 'ACTIVO').map((t) => <option key={t.dni} value={t.dni}>{t.nombres}</option>)}
          </select>
        </Campo>
        <div className="fila-campos">
          <Campo etiqueta="Sueldo mensual (S/)" ancho="11rem"><input type="number" min="0" step="0.01" value={s.monto} onChange={(e) => setS({ ...s, monto: e.target.value })} required /></Campo>
          <Campo etiqueta="Rige desde" ancho="11rem"><input type="date" value={s.vigente_desde} onChange={(e) => setS({ ...s, vigente_desde: e.target.value })} required /></Campo>
        </div>
        <Campo etiqueta="Nota (opcional)"><input value={s.nota} onChange={(e) => setS({ ...s, nota: e.target.value })} /></Campo>
        <ErrorAviso error={error} />
        <button className="boton boton-primario">Registrar sueldo</button>
      </form>
      <table className="tabla">
        <thead><tr><th>Trabajador</th><th className="num">Sueldo</th><th>Rige desde</th><th /></tr></thead>
        <tbody>{lista.datos.map((x) => <tr key={x.id}><td>{x.nombres || x.dni}</td><td className="num">{soles(Number(x.monto))}</td><td>{fechaLarga(x.vigente_desde)}</td>
          <td><button className="boton boton-texto" onClick={() => quitar(x.id)}>Quitar</button></td></tr>)}</tbody>
      </table>
    </>
  );
}
