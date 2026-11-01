import { useState } from 'react';
import { api } from '../api.js';
import { ErrorAviso } from '../componentes/base.jsx';

export default function Ingreso({ modo, alIngresar }) {
  const [usuario, setUsuario] = useState(modo === 'demo' ? 'demo' : '');
  const [clave, setClave] = useState('');
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const enviar = async (e) => {
    e.preventDefault(); setError(''); setEnviando(true);
    try { alIngresar((await api.post('/api/sesion', { usuario, clave })).usuario); }
    catch (err) { setError(err.message); } finally { setEnviando(false); }
  };
  return (
    <div className="ingreso">
      <form className="ingreso-caja" onSubmit={enviar}>
        <span className="marca-sello grande" aria-hidden="true" />
        <h1>Control de asistencia</h1>
        <p className="ingreso-sub">Oficina de Control de Personal y del AIRHSP<br />Gerencia Regional de Educación de Lambayeque</p>
        <label className="campo"><span className="campo-etiqueta">Usuario</span>
          <input value={usuario} onChange={(e) => setUsuario(e.target.value)} autoComplete="username" required autoFocus={modo !== 'demo'} /></label>
        <label className="campo"><span className="campo-etiqueta">Contraseña</span>
          <input type="password" value={clave} onChange={(e) => setClave(e.target.value)} autoComplete="current-password" required autoFocus={modo === 'demo'} /></label>
        <ErrorAviso error={error} />
        <button className="boton boton-primario" disabled={enviando}>{enviando ? 'Ingresando…' : 'Ingresar'}</button>
        {modo === 'demo' && <p className="nota">Demostración con datos ficticios. Usuario <b>demo</b>, contraseña <b>demo1234</b>.</p>}
      </form>
    </div>
  );
}
