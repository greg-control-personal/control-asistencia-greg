import { useEffect, useState } from 'react';
import { api, qs } from '../api.js';
import { usePeriodo, useModulos } from '../contexto.jsx';
import { useDatos, Cargando, ErrorAviso, Campo, useAviso } from '../componentes/base.jsx';
import { fechaLarga, DIAS_LARGOS, diaSemana } from '../util.js';
import { ReglasVacaciones } from './Vacaciones.jsx';

const PESTANAS = [['grupos', 'Grupos y horarios'], ['feriados', 'Feriados'], ['motivos', 'Motivos de marcas manuales'], ['vacaciones', 'Vacaciones'], ['parametros', 'Parámetros'], ['modulos', 'Módulos'], ['clave', 'Mi contraseña']];

export default function Configuracion() {
  const [pest, setPest] = useState('grupos');
  return (
    <div className="pagina">
      <h1 className="titulo-pagina">Reglas y configuración</h1>
      <div className="pestanas" role="tablist">
        {PESTANAS.map(([k, t]) => <button key={k} role="tab" aria-selected={pest === k} className={pest === k ? 'activa' : ''} onClick={() => setPest(k)}>{t}</button>)}
      </div>
      {pest === 'grupos' && <Grupos />}{pest === 'feriados' && <Feriados />}{pest === 'motivos' && <Motivos />}{pest === 'vacaciones' && <ReglasVacaciones />}{pest === 'parametros' && <Parametros />}{pest === 'modulos' && <Modulos />}{pest === 'clave' && <Clave />}
    </div>
  );
}

function Grupos() {
  const { datos, error, cargando, recargar } = useDatos(() => api.get('/api/reglas/grupos'), []);
  if (cargando && !datos) return <Cargando />;
  if (error) return <ErrorAviso error={error} />;
  return (
    <>
      <p className="intro">Cada trabajador pertenece a un grupo. Al cambiar una regla, el cálculo de todos los días se actualiza al instante; las marcas importadas no cambian.</p>
      {datos.map((g) => <FormGrupo key={g.codigo} g={g} alGuardar={recargar} />)}
    </>
  );
}

function FormGrupo({ g: inicial, alGuardar }) {
  const avisar = useAviso();
  const [g, setG] = useState(inicial); const [error, setError] = useState('');
  useEffect(() => setG(inicial), [inicial]);
  const c = (k, num) => (e) => setG({ ...g, [k]: num ? Number(e.target.value) : e.target.value });
  const dia = (i) => setG({ ...g, dias_laborables: g.dias_laborables.includes(i) ? g.dias_laborables.filter((d) => d !== i) : [...g.dias_laborables, i].sort() });
  const guardar = async (e) => {
    e.preventDefault(); setError('');
    try { await api.put(`/api/reglas/grupos/${g.codigo}`, g); avisar(`Reglas de ${g.descripcion.toLowerCase()} guardadas`); alGuardar(); } catch (err) { setError(err.message); }
  };
  return (
    <form className="seccion grupo" onSubmit={guardar}>
      <div className="grupo-cab"><h2>{g.descripcion}</h2>
        <label className="interruptor"><input type="checkbox" checked={g.calcula} onChange={(e) => setG({ ...g, calcula: e.target.checked })} /> Calcular asistencia automáticamente</label></div>
      {g.provisional && <p className="provisional">Por validar: {g.provisional}</p>}
      <div className="fila-campos">
        <Campo etiqueta="Entrada" ancho="8rem"><input type="time" value={g.entrada} onChange={c('entrada')} required /></Campo>
        <Campo etiqueta="Salida" ancho="8rem"><input type="time" value={g.salida} onChange={c('salida')} required /></Campo>
        <Campo etiqueta="Jornada (min)" ancho="8rem"><input type="number" min="0" value={g.jornada_min} onChange={c('jornada_min', 1)} /></Campo>
        <Campo etiqueta="Tolerancia de ingreso (min)" ancho="11rem"><input type="number" min="0" value={g.tolerancia_min} onChange={c('tolerancia_min', 1)} /></Campo>
      </div>
      <div className="fila-campos">
        <Campo etiqueta="Refrigerio que se descuenta si no se marca (min)" ancho="18rem" ayuda="0 si el grupo no tiene refrigerio."><input type="number" min="0" value={g.refrigerio_min} onChange={c('refrigerio_min', 1)} /></Campo>
        <Campo etiqueta="Refrigerio desde" ancho="9rem"><input type="time" value={g.refrigerio_ini || ''} onChange={c('refrigerio_ini')} /></Campo>
        <Campo etiqueta="Refrigerio hasta" ancho="9rem"><input type="time" value={g.refrigerio_fin || ''} onChange={c('refrigerio_fin')} /></Campo>
      </div>
      <fieldset className="dias"><legend>Días laborables</legend>
        {DIAS_LARGOS.map((d, i) => <label key={d}><input type="checkbox" checked={g.dias_laborables.includes(i)} onChange={() => dia(i)} /> {d}</label>)}
      </fieldset>
      <Campo etiqueta="Trabajo en días no laborables" ancho="30rem">
        <select value={g.fin_semana} onChange={c('fin_semana')}>
          <option value="INFORMATIVO">Solo se informa como tiempo adicional</option>
          <option value="COMPENSABLE">Genera un día libre a compensar (convenio)</option>
        </select>
      </Campo>
      <Campo etiqueta="Notas sobre valores por validar"><input value={g.provisional || ''} onChange={c('provisional')} /></Campo>
      <ErrorAviso error={error} />
      <button className="boton boton-primario">Guardar reglas</button>
    </form>
  );
}

function Feriados() {
  const avisar = useAviso();
  const { datos, error, cargando, recargar } = useDatos(() => api.get('/api/reglas/feriados'), []);
  const [f, setF] = useState({ fecha: '', descripcion: '' }); const [err, setErr] = useState('');
  if (cargando && !datos) return <Cargando />;
  if (error) return <ErrorAviso error={error} />;
  const agregar = async (e) => { e.preventDefault(); setErr(''); try { await api.post('/api/reglas/feriados', f); setF({ fecha: '', descripcion: '' }); avisar('Feriado agregado'); recargar(); } catch (x) { setErr(x.message); } };
  const quitar = async (fecha) => { await api.del(`/api/reglas/feriados/${fecha}`); avisar('Feriado quitado'); recargar(); };
  return (
    <>
      <p className="intro">Feriados nacionales de 2025 a 2027 según la ley vigente. Agregue aquí los días no laborables del sector público que decrete el Gobierno, y corrija los de 2027 si cambia la norma.</p>
      <form className="fila-campos" onSubmit={agregar}>
        <Campo etiqueta="Fecha" ancho="11rem"><input type="date" value={f.fecha} onChange={(e) => setF({ ...f, fecha: e.target.value })} required /></Campo>
        <Campo etiqueta="Descripción" ancho="22rem"><input value={f.descripcion} onChange={(e) => setF({ ...f, descripcion: e.target.value })} required /></Campo>
        <button className="boton boton-primario alinear-abajo">Agregar</button>
      </form>
      <ErrorAviso error={err} />
      <table className="tabla tabla-angosta"><thead><tr><th>Fecha</th><th>Día</th><th>Descripción</th><th /></tr></thead>
        <tbody>{datos.map((x) => <tr key={x.fecha}><td>{fechaLarga(x.fecha)}</td><td>{DIAS_LARGOS[diaSemana(x.fecha)]}</td><td>{x.descripcion}</td>
          <td><button className="boton boton-texto" onClick={() => quitar(x.fecha)}>Quitar</button></td></tr>)}</tbody></table>
    </>
  );
}

function Motivos() {
  const avisar = useAviso();
  const { desde, hasta } = usePeriodo();
  const anio = { desde: `${desde.slice(0, 4)}-01-01`, hasta };
  const reglas = useDatos(() => api.get('/api/reglas/motivos'), []);
  const vistos = useDatos(() => api.get('/api/incidencias/motivos' + qs(anio)), [anio.desde, anio.hasta]);
  const [n, setN] = useState({ palabra: '', categoria: '', justifica_dia: false }); const [err, setErr] = useState('');
  if ((reglas.cargando && !reglas.datos) || (vistos.cargando && !vistos.datos)) return <Cargando />;
  const recargar = () => { reglas.recargar(); vistos.recargar(); };
  const agregar = async (e) => { e.preventDefault(); setErr(''); try { await api.post('/api/reglas/motivos', n); setN({ palabra: '', categoria: '', justifica_dia: false }); avisar('Regla agregada'); recargar(); } catch (x) { setErr(x.message); } };
  const quitar = async (id) => { await api.del(`/api/reglas/motivos/${id}`); avisar('Regla quitada'); recargar(); };
  return (
    <div className="dos-columnas">
      <section>
        <h2>Motivos escritos en el SIGA</h2>
        <p className="nota">Desde el 01/01/{desde.slice(0, 4)}. El SIGA guarda el motivo como texto libre; cada uno se clasifica con las reglas de la derecha.</p>
        <table className="tabla"><thead><tr><th>Motivo tal como se escribió</th><th>Categoría</th><th className="num">Marcas</th></tr></thead>
          <tbody>{vistos.datos.map((m) => <tr key={m.motivo}><td>{m.motivo || <span className="tenue">(sin motivo)</span>}</td>
            <td className={m.categoria === 'OTRO' ? 'marca-alerta' : ''}>{m.categoria.charAt(0) + m.categoria.slice(1).toLowerCase()}</td><td className="num">{m.marcas}</td></tr>)}</tbody></table>
      </section>
      <section>
        <h2>Reglas de clasificación</h2>
        <p className="nota">Si el motivo contiene la palabra clave (sin importar tildes ni mayúsculas), se asigna la categoría. Se aplica la primera que coincida.</p>
        <table className="tabla"><thead><tr><th>Palabra clave</th><th>Categoría</th><th>Justifica el día</th><th /></tr></thead>
          <tbody>{reglas.datos.map((r) => <tr key={r.id}><td>{r.palabra}</td><td>{r.categoria.charAt(0) + r.categoria.slice(1).toLowerCase()}</td><td>{Number(r.justifica_dia) ? 'Sí' : 'No'}</td>
            <td><button className="boton boton-texto" onClick={() => quitar(r.id)}>Quitar</button></td></tr>)}</tbody></table>
        <form className="formulario" onSubmit={agregar}>
          <div className="fila-campos">
            <Campo etiqueta="Palabra clave" ancho="12rem"><input value={n.palabra} onChange={(e) => setN({ ...n, palabra: e.target.value })} required /></Campo>
            <Campo etiqueta="Categoría" ancho="14rem"><input value={n.categoria} onChange={(e) => setN({ ...n, categoria: e.target.value })} required /></Campo>
          </div>
          <label className="interruptor"><input type="checkbox" checked={n.justifica_dia} onChange={(e) => setN({ ...n, justifica_dia: e.target.checked })} /> Justifica el día completo (no genera horas por recuperar)</label>
          <ErrorAviso error={err} />
          <button className="boton boton-primario">Agregar regla</button>
        </form>
      </section>
    </div>
  );
}

function Parametros() {
  const avisar = useAviso();
  const { datos, cargando, recargar } = useDatos(() => api.get('/api/reglas/parametros'), []);
  const [p, setP] = useState(null);
  useEffect(() => setP(datos), [datos]);
  if (cargando || !p) return <Cargando />;
  const guardar = async (e) => { e.preventDefault(); await api.put('/api/reglas/parametros', p); avisar('Parámetros guardados'); recargar(); };
  return (
    <form className="formulario" onSubmit={guardar}>
      <Campo etiqueta="Marcas repetidas: segundos para considerarlas una sola" ancho="24rem" ayuda="El biométrico a veces registra varias marcas seguidas al mismo toque."><input type="number" min="0" value={p.rebote_segundos} onChange={(e) => setP({ ...p, rebote_segundos: Number(e.target.value) })} /></Campo>
      <Campo etiqueta="Máximo de marcas por día" ancho="24rem" ayuda="Más marcas que este número, o un número impar, deja el día por revisar."><input type="number" min="2" step="2" value={p.max_marcas_dia} onChange={(e) => setP({ ...p, max_marcas_dia: Number(e.target.value) })} /></Campo>
      <Campo etiqueta="Minutos después de la salida que no se señalan" ancho="24rem" ayuda="Pasado este margen, quedarse sin papeleta se señala como permanencia no autorizada. No se paga ni compensa la tardanza."><input type="number" min="0" value={p.margen_permanencia_min} onChange={(e) => setP({ ...p, margen_permanencia_min: Number(e.target.value) })} /></Campo>
      <Campo etiqueta="Tardanzas al mes para proponer un llamado de atención" ancho="24rem" ayuda="Se usa en el módulo Llamados de atención."><input type="number" min="1" value={p.llamado_umbral_tardanzas} onChange={(e) => setP({ ...p, llamado_umbral_tardanzas: Number(e.target.value) })} /></Campo>
      <button className="boton boton-primario">Guardar parámetros</button>
    </form>
  );
}

function Modulos() {
  const avisar = useAviso();
  const { estado, catalogo, recargar } = useModulos();
  const [err, setErr] = useState('');
  const cambiar = async (clave, activo) => {
    setErr('');
    try { await api.put('/api/modulos', { [clave]: activo }); avisar(activo ? 'Módulo activado' : 'Módulo ocultado'); recargar(); } catch (x) { setErr(x.message); }
  };
  return (
    <section className="formulario">
      <p className="intro">Estas herramientas están listas, pero cada una se puede ocultar hasta que la oficina decida usarla (por ejemplo, cuando
        una resolución lo disponga). Ocultar un módulo no borra sus datos: al activarlo otra vez, todo sigue ahí. Cada cambio queda en el historial.</p>
      {catalogo.map((m) => (
        <label key={m.clave} className="interruptor modulo">
          <input type="checkbox" checked={!!estado[m.clave]} onChange={(e) => cambiar(m.clave, e.target.checked)} />
          <span><strong>{m.nombre}</strong><br /><span className="nota">{m.detalle}</span></span>
        </label>
      ))}
      <ErrorAviso error={err} />
    </section>
  );
}

function Clave() {
  const avisar = useAviso();
  const [c, setC] = useState({ actual: '', nueva: '', repetir: '' }); const [err, setErr] = useState('');
  const guardar = async (e) => {
    e.preventDefault(); setErr('');
    if (c.nueva !== c.repetir) return setErr('Las contraseñas nuevas no coinciden');
    try { await api.post('/api/sesion/clave', c); setC({ actual: '', nueva: '', repetir: '' }); avisar('Contraseña cambiada'); } catch (x) { setErr(x.message); }
  };
  return (
    <form className="formulario" onSubmit={guardar} style={{ maxWidth: '24rem' }}>
      <Campo etiqueta="Contraseña actual"><input type="password" value={c.actual} onChange={(e) => setC({ ...c, actual: e.target.value })} autoComplete="current-password" required /></Campo>
      <Campo etiqueta="Nueva contraseña" ayuda="Mínimo 8 caracteres."><input type="password" value={c.nueva} onChange={(e) => setC({ ...c, nueva: e.target.value })} autoComplete="new-password" required /></Campo>
      <Campo etiqueta="Repita la nueva contraseña"><input type="password" value={c.repetir} onChange={(e) => setC({ ...c, repetir: e.target.value })} autoComplete="new-password" required /></Campo>
      <ErrorAviso error={err} />
      <button className="boton boton-primario">Cambiar contraseña</button>
    </form>
  );
}
