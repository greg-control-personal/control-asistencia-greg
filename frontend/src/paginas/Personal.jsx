import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { ir } from '../contexto.jsx';
import { useDatos, Cargando, ErrorAviso, PanelLateral, Campo, useAviso } from '../componentes/base.jsx';
import { fechaLarga } from '../util.js';

export default function Personal({ consulta }) {
  const lista = useDatos(() => api.get('/api/personal'), []);
  const cat = useDatos(() => api.get('/api/catalogos'), []);
  const [buscar, setBuscar] = useState('');
  const [grupo, setGrupo] = useState('');
  const estado = consulta.estado || '';
  const editando = consulta.editar;
  if ((lista.cargando && !lista.datos) || (cat.cargando && !cat.datos)) return <Cargando />;
  if (lista.error || cat.error) return <ErrorAviso error={lista.error || cat.error} />;
  const filas = lista.datos.filter((p) => (!buscar || (p.nombres + p.dni).toLowerCase().includes(buscar.toLowerCase()))
    && (!grupo || p.grupo === grupo) && (!estado || p.estado === estado));
  const enEdicion = editando === 'nuevo' ? { dni: '', nombres: '', situacion_laboral: 'POR DEFINIR', unidad: 'GRED', grupo: '', fecha_ingreso: '' } : lista.datos.find((p) => p.dni === editando);
  const consultaBase = estado ? `?estado=${estado}` : '';
  return (
    <div className="pagina">
      <div className="cabecera-pagina">
        <h1 className="titulo-pagina">Personal</h1>
        <a className="boton boton-primario" href="#/personal?editar=nuevo">Agregar trabajador</a>
      </div>
      <p className="intro">El grupo de control define las reglas de cálculo; la situación laboral es informativa. Los trabajadores que llegan en una importación quedan pendientes hasta asignarles un grupo.</p>
      <div className="filtros">
        <input type="search" placeholder="Buscar por nombre o DNI" value={buscar} onChange={(e) => setBuscar(e.target.value)} aria-label="Buscar" />
        <select value={grupo} onChange={(e) => setGrupo(e.target.value)} aria-label="Grupo"><option value="">Todos los grupos</option>{cat.datos.grupos.map((g) => <option key={g.codigo} value={g.codigo}>{g.codigo.charAt(0) + g.codigo.slice(1).toLowerCase()}</option>)}</select>
        <select value={estado} onChange={(e) => ir(`/personal${e.target.value ? `?estado=${e.target.value}` : ''}`)} aria-label="Estado"><option value="">Todos</option><option value="ACTIVO">Activos</option><option value="PENDIENTE">Pendientes de clasificar</option><option value="INACTIVO">Inactivos</option></select>
      </div>
      <table className="tabla tabla-clic">
        <thead><tr><th>Trabajador</th><th>DNI</th><th>Grupo</th><th>Situación laboral</th><th className="num">Marcas</th><th>Última marca</th></tr></thead>
        <tbody>
          {filas.map((p) => (
            <tr key={p.dni} onClick={() => ir(`/personal?editar=${p.dni}${estado ? `&estado=${estado}` : ''}`)}>
              <td><b>{p.nombres}</b>{p.estado === 'PENDIENTE' && <span className="marca-alerta bloque">Sin grupo: no se calcula</span>}{p.estado === 'INACTIVO' && <span className="tenue bloque">Inactivo</span>}</td>
              <td>{p.dni}</td><td>{p.grupo ? p.grupo.charAt(0) + p.grupo.slice(1).toLowerCase() : '—'}</td>
              <td>{(p.situacion_laboral || '').charAt(0) + (p.situacion_laboral || '').slice(1).toLowerCase()}</td>
              <td className="num">{p.marcas}</td><td>{fechaLarga(p.ultima_marca)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <PanelLateral abierto={!!enEdicion} titulo={editando === 'nuevo' ? 'Agregar trabajador' : 'Editar trabajador'} alCerrar={() => ir(`/personal${consultaBase}`)}>
        {enEdicion && <FormTrabajador inicial={enEdicion} nuevo={editando === 'nuevo'} cat={cat.datos} alGuardar={() => { lista.recargar(); ir(`/personal${consultaBase}`); }} />}
      </PanelLateral>
    </div>
  );
}

function FormTrabajador({ inicial, nuevo, cat, alGuardar }) {
  const avisar = useAviso();
  const [t, setT] = useState(inicial);
  const [error, setError] = useState('');
  useEffect(() => setT(inicial), [inicial]);
  const cambiar = (k) => (e) => setT({ ...t, [k]: e.target.value });
  const guardar = async (e) => {
    e.preventDefault(); setError('');
    try { nuevo ? await api.post('/api/personal', t) : await api.put(`/api/personal/${t.dni}`, t); avisar('Trabajador guardado'); alGuardar(); }
    catch (err) { setError(err.message); }
  };
  return (
    <form onSubmit={guardar} className="formulario">
      <Campo etiqueta="DNI"><input value={t.dni} onChange={cambiar('dni')} disabled={!nuevo} inputMode="numeric" maxLength={8} required /></Campo>
      <Campo etiqueta="Apellidos y nombres"><input value={t.nombres} onChange={cambiar('nombres')} required /></Campo>
      <Campo etiqueta="Grupo de control" ayuda="Define horario, tolerancia y cómo se trata el trabajo en fin de semana.">
        <select value={t.grupo || ''} onChange={cambiar('grupo')}>
          <option value="">Sin asignar (no se calcula)</option>
          {cat.grupos.map((g) => <option key={g.codigo} value={g.codigo}>{g.descripcion}{g.calcula ? '' : ' (sin cálculo)'}</option>)}
        </select>
      </Campo>
      <Campo etiqueta="Situación laboral">
        <select value={t.situacion_laboral || ''} onChange={cambiar('situacion_laboral')}>{cat.situaciones.map((s) => <option key={s} value={s}>{s.charAt(0) + s.slice(1).toLowerCase()}</option>)}</select>
      </Campo>
      <Campo etiqueta="Fecha de ingreso" ayuda="Se usa para calcular los periodos de vacaciones."><input type="date" value={t.fecha_ingreso || ''} onChange={cambiar('fecha_ingreso')} /></Campo>
      <Campo etiqueta="Unidad orgánica"><input value={t.unidad || ''} onChange={cambiar('unidad')} /></Campo>
      {!nuevo && t.grupo && (
        <Campo etiqueta="Estado">
          <select value={t.estado === 'INACTIVO' ? 'INACTIVO' : 'ACTIVO'} onChange={cambiar('estado')}><option value="ACTIVO">Activo</option><option value="INACTIVO">Inactivo (ya no labora)</option></select>
        </Campo>
      )}
      <ErrorAviso error={error} />
      <div className="botones"><button className="boton boton-primario">Guardar</button>{!nuevo && <a className="boton boton-texto" href={`#/asistencia/${t.dni}`}>Ver su asistencia</a>}{!nuevo && <a className="boton boton-texto" href={`#/vacaciones/${t.dni}`}>Ver sus vacaciones</a>}</div>
    </form>
  );
}
