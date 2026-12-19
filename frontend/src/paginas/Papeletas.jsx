import { useEffect, useState } from 'react';
import { api, qs } from '../api.js';
import { usePeriodo, ir } from '../contexto.jsx';
import { useDatos, Cargando, ErrorAviso, Campo, Vacio, PanelLateral, useAviso } from '../componentes/base.jsx';
import { fechaLarga, nombreMes, DIAS_LARGOS, diaSemana } from '../util.js';

// Papeletas firmadas por el jefe inmediato: permisos, permanencias y recuperaciones (ADR-013).
const CORTO = { PERMISO: 'Permiso', PERMANENCIA: 'Permanencia', RECUPERACION: 'Recuperación' };
export default function Papeletas({ consulta }) {
  const avisar = useAviso();
  const { mes, desde, hasta } = usePeriodo();
  const lista = useDatos(() => api.get('/api/papeletas' + qs({ desde, hasta })), [desde, hasta]);
  const cat = useDatos(() => api.get('/api/papeletas/catalogos'), []);
  const abierta = consulta.nueva === '1';
  const cerrar = () => ir('/papeletas');
  if ((lista.cargando && !lista.datos) || (cat.cargando && !cat.datos)) return <Cargando />;
  const error = lista.error || cat.error;
  const anular = async (p) => {
    const motivo = window.prompt(`Motivo para anular la papeleta de ${p.nombres || p.dni} del ${fechaLarga(p.fecha)}:`);
    if (!motivo) return;
    try { await api.post(`/api/papeletas/${p.id}/anular`, { motivo }); avisar('Papeleta anulada'); lista.recargar(); } catch (x) { avisar(x.message, 'error'); }
  };
  return (
    <div className="pagina">
      <div className="cabecera-pagina">
        <h1 className="titulo-pagina">Papeletas</h1>
        <button className="boton boton-primario" onClick={() => ir('/papeletas?nueva=1')}>Registrar papeleta</button>
      </div>
      <p className="intro">Las firma el jefe inmediato. Un <b>permiso</b> cubre una salida antes de hora, una salida en la jornada o un ingreso tarde, y dice a cuenta de qué va
        (con goce, a recuperar o a descontar). La <b>permanencia</b> solo deja constancia de que se quedó: no se paga ni compensa la tardanza. La <b>recuperación</b> devuelve
        horas que se deben a cuenta de recuperación. Una papeleta no se borra: se anula con un motivo.</p>
      <ErrorAviso error={error} />
      {!lista.datos?.length ? <Vacio titulo={`No hay papeletas en ${nombreMes(mes)}.`} /> : (
        <table className="tabla">
          <thead><tr><th>Fecha</th><th>Trabajador</th><th>Tipo</th><th>Horas</th><th>A cuenta de</th><th>Autoriza</th><th>Documento</th><th /></tr></thead>
          <tbody>{lista.datos.map((p) => (
            <tr key={p.id} className={Number(p.anulada) ? 'anulada' : ''}>
              <td>{fechaLarga(p.fecha)} <span className="tenue">{DIAS_LARGOS[diaSemana(p.fecha)]}</span></td>
              <td><a href={`#/asistencia/${p.dni}`}>{p.nombres || p.dni}</a></td>
              <td>{CORTO[p.tipo]}</td><td>{p.desde} a {p.hasta}</td>
              <td>{p.a_cuenta ? cat.datos.aCuenta[p.a_cuenta] : '—'}</td><td>{p.autoriza}</td><td>{p.documento || '—'}</td>
              <td>{Number(p.anulada) ? <span className="tenue" title={p.motivo_anulacion}>Anulada</span> : <button className="boton boton-texto" onClick={() => anular(p)}>Anular</button>}</td>
            </tr>))}</tbody>
        </table>
      )}
      <PanelLateral abierto={abierta} titulo="Registrar papeleta" subtitulo="Firmada por el jefe inmediato" alCerrar={cerrar}>
        {abierta && <FormPapeleta catalogos={cat.datos} inicial={consulta} alGuardar={() => { avisar('Papeleta registrada'); cerrar(); lista.recargar(); }} />}
      </PanelLateral>
    </div>
  );
}

function FormPapeleta({ catalogos, inicial, alGuardar }) {
  const personal = useDatos(() => api.get('/api/personal'), []);
  const [p, setP] = useState({ dni: inicial.dni || '', fecha: inicial.fecha || '', tipo: inicial.tipo || 'PERMISO', desde: inicial.desde || '', hasta: inicial.hasta || '',
    a_cuenta: 'RECUPERAR', autoriza: '', documento: '', nota: '' });
  const [error, setError] = useState('');
  useEffect(() => { if (p.tipo !== 'PERMISO') setP((x) => ({ ...x, a_cuenta: '' })); else if (!p.a_cuenta) setP((x) => ({ ...x, a_cuenta: 'RECUPERAR' })); }, [p.tipo]);
  const c = (k) => (e) => setP({ ...p, [k]: e.target.value });
  const guardar = async (e) => {
    e.preventDefault(); setError('');
    try { await api.post('/api/papeletas', p); alGuardar(); } catch (x) { setError(x.message); }
  };
  if (personal.cargando && !personal.datos) return <Cargando />;
  return (
    <form className="formulario" onSubmit={guardar}>
      <Campo etiqueta="Trabajador">
        <select value={p.dni} onChange={c('dni')} required>
          <option value="">Elija…</option>
          {personal.datos.filter((t) => t.estado !== 'INACTIVO').map((t) => <option key={t.dni} value={t.dni}>{t.nombres}</option>)}
        </select>
      </Campo>
      <div className="fila-campos">
        <Campo etiqueta="Fecha" ancho="11rem"><input type="date" value={p.fecha} onChange={c('fecha')} required /></Campo>
        <Campo etiqueta="Desde" ancho="8rem"><input type="time" value={p.desde} onChange={c('desde')} required /></Campo>
        <Campo etiqueta="Hasta" ancho="8rem"><input type="time" value={p.hasta} onChange={c('hasta')} required /></Campo>
      </div>
      <Campo etiqueta="Tipo">
        <select value={p.tipo} onChange={c('tipo')}>{Object.entries(catalogos.tipos).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
      </Campo>
      {p.tipo === 'PERMISO' && (
        <Campo etiqueta="A cuenta de" ayuda="Con goce: comisión de servicio, salud u otro motivo que no se recupera ni se descuenta.">
          <select value={p.a_cuenta} onChange={c('a_cuenta')}>{Object.entries(catalogos.aCuenta).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
        </Campo>
      )}
      <Campo etiqueta="Jefe inmediato que autoriza"><input value={p.autoriza} onChange={c('autoriza')} required maxLength={120} /></Campo>
      <Campo etiqueta="N.° de papeleta o expediente" ayuda="Opcional. Sirve de sustento."><input value={p.documento} onChange={c('documento')} maxLength={40} /></Campo>
      <Campo etiqueta="Motivo u observación"><input value={p.nota} onChange={c('nota')} /></Campo>
      <ErrorAviso error={error} />
      <button className="boton boton-primario">Guardar papeleta</button>
    </form>
  );
}
