import { useState } from 'react';
import { api } from '../api.js';
import { useDatos, Cargando, ErrorAviso, Vacio, useAviso } from '../componentes/base.jsx';
import { fechaLarga } from '../util.js';

const PESTANAS = [['cambios', 'Cambios detectados en el SIGA'], ['importaciones', 'Importaciones'], ['auditoria', 'Registro de acciones']];

export default function Historial() {
  const [pest, setPest] = useState('cambios');
  return (
    <div className="pagina">
      <h1 className="titulo-pagina">Historial y cambios</h1>
      <div className="pestanas" role="tablist">
        {PESTANAS.map(([k, t]) => <button key={k} role="tab" aria-selected={pest === k} className={pest === k ? 'activa' : ''} onClick={() => setPest(k)}>{t}</button>)}
      </div>
      {pest === 'cambios' && <Cambios />}{pest === 'importaciones' && <Importaciones />}{pest === 'auditoria' && <Auditoria />}
    </div>
  );
}

function Cambios() {
  const avisar = useAviso();
  const { datos, error, cargando, recargar } = useDatos(() => api.get('/api/importaciones/cambios'), []);
  if (cargando && !datos) return <Cargando />;
  if (error) return <ErrorAviso error={error} />;
  const pendientes = datos.filter((c) => !Number(c.revisado));
  const marcar = async () => { await api.post('/api/importaciones/cambios/revisados', { ids: pendientes.map((c) => c.id) }); avisar('Cambios marcados como revisados'); recargar(); };
  if (!datos.length) return <Vacio titulo="No se han detectado cambios.">Cuando una importación trae marcas distintas a las ya importadas para las mismas fechas, aparecen aquí.</Vacio>;
  return (
    <>
      <p className="intro">Marcas que aparecieron o desaparecieron en el SIGA para fechas que ya se habían importado. Pueden deberse a correcciones hechas directamente en el SIGA.</p>
      <table className="tabla">
        <thead><tr><th>Trabajador</th><th>Fecha de la marca</th><th>Hora</th><th>Qué pasó</th><th>Detectado</th><th /></tr></thead>
        <tbody>{datos.map((c) => (
          <tr key={c.id} className={Number(c.revisado) ? 'tenue' : ''}>
            <td><a href={`#/asistencia/${c.dni}?dia=${c.fecha}`}>{c.nombres}</a></td><td>{fechaLarga(c.fecha)}</td><td>{c.hora}{Number(c.manual) ? ' (manual)' : ''}</td>
            <td>{c.accion === 'ELIMINADA' ? <span className="marca-alerta">Desapareció del SIGA</span> : <span className="marca-aviso">Apareció en el SIGA</span>}</td>
            <td>{fechaLarga(c.realizada_en)}</td><td>{Number(c.revisado) ? 'Revisado' : ''}</td>
          </tr>
        ))}</tbody>
      </table>
      {pendientes.length > 0 && <div className="botones"><button className="boton" onClick={marcar}>Marcar {pendientes.length} como revisados</button></div>}
    </>
  );
}

function Importaciones() {
  const { datos, error, cargando } = useDatos(() => api.get('/api/importaciones'), []);
  if (cargando && !datos) return <Cargando />;
  if (error) return <ErrorAviso error={error} />;
  if (!datos.length) return <Vacio titulo="Aún no hay importaciones."><a href="#/importar">Importar del SIGA</a></Vacio>;
  return (
    <table className="tabla">
      <thead><tr><th>Realizada</th><th>Archivo</th><th>Trabajador</th><th>Rango</th><th className="num">Marcas</th><th className="num">Aparecieron</th><th className="num">Desaparecieron</th></tr></thead>
      <tbody>{datos.map((i) => (
        <tr key={i.id}><td className="nowrap">{fechaLarga(i.realizada_en)} {i.realizada_en.slice(11, 16)}</td><td>{i.archivo}<span className="tenue bloque">{i.tipo === 'HORAS' ? 'Horas del SIGA' : 'Marcaciones'}</span></td>
          <td>{i.nombres}</td><td className="nowrap">{fechaLarga(i.desde)} al {fechaLarga(i.hasta)}</td><td className="num">{i.marcas}</td>
          <td className="num">{i.agregadas || ''}</td><td className="num">{i.eliminadas ? <span className="marca-alerta">{i.eliminadas}</span> : ''}</td></tr>
      ))}</tbody>
    </table>
  );
}

function Auditoria() {
  const { datos, error, cargando } = useDatos(() => api.get('/api/auditoria'), []);
  if (cargando && !datos) return <Cargando />;
  if (error) return <ErrorAviso error={error} />;
  const ACC = { INICIO_SESION: 'Inició sesión', IMPORTACION_SIGA: 'Importó reportes del SIGA', AJUSTE_DIA: 'Ajustó un día', AJUSTE_QUITADO: 'Quitó un ajuste',
    TRABAJADOR_CREADO: 'Agregó un trabajador', TRABAJADOR_EDITADO: 'Editó un trabajador', REGLAS_GRUPO: 'Cambió las reglas de un grupo', FERIADO_AGREGADO: 'Agregó un feriado',
    FERIADO_QUITADO: 'Quitó un feriado', MOTIVO_REGLA: 'Cambió el catálogo de motivos', MOTIVO_REGLA_QUITADA: 'Quitó una regla de motivos', PARAMETROS: 'Cambió parámetros',
    CAMBIOS_REVISADOS: 'Marcó cambios como revisados', CAMBIO_CLAVE: 'Cambió su contraseña' };
  const resumen = (a) => { try { const d = JSON.parse(a.detalle); return d.dni ? `DNI ${d.dni}${d.fecha ? `, ${fechaLarga(d.fecha)}` : ''}${d.tipo ? `, ${d.tipo.toLowerCase()}` : ''}` : d.codigo || d.archivos?.length && `${d.archivos.length} archivo(s), ${fechaLarga(d.desde)} al ${fechaLarga(d.hasta)}` || ''; } catch { return ''; } };
  return (
    <table className="tabla">
      <thead><tr><th>Fecha y hora</th><th>Usuario</th><th>Acción</th><th>Detalle</th></tr></thead>
      <tbody>{datos.map((a) => <tr key={a.id}><td className="nowrap">{fechaLarga(a.ts)} {a.ts.slice(11, 16)}</td><td>{a.usuario}</td><td>{ACC[a.accion] || a.accion}</td><td className="tenue">{resumen(a)}</td></tr>)}</tbody>
    </table>
  );
}
