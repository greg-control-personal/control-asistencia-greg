import { createRoot } from 'react-dom/client';
import { useEffect, useState } from 'react';
import { useRuta, usePeriodo, ProveedorPeriodo } from './contexto.jsx';
import { api, alExpirarSesion } from './api.js';
import { ProveedorAvisos, Cargando } from './componentes/base.jsx';
import { moverMes, nombreMes } from './util.js';
import Ingreso from './paginas/Ingreso.jsx';
import Inicio from './paginas/Inicio.jsx';
import PorRevisar from './paginas/PorRevisar.jsx';
import Asistencia from './paginas/Asistencia.jsx';
import Importar from './paginas/Importar.jsx';
import Personal from './paginas/Personal.jsx';
import Comparacion from './paginas/Comparacion.jsx';
import Configuracion from './paginas/Configuracion.jsx';
import Historial from './paginas/Historial.jsx';
import Vacaciones from './paginas/Vacaciones.jsx';
import Calidad from './paginas/Calidad.jsx';
import './estilos.css';

const MENU = [
  ['inicio', 'Inicio'], ['revisar', 'Días por revisar'], ['asistencia', 'Asistencia por trabajador'], ['vacaciones', 'Vacaciones'], ['importar', 'Importar del SIGA'],
  ['personal', 'Personal'], ['comparacion', 'Comparación con el SIGA'], ['calidad', 'Calidad de datos'], ['historial', 'Historial y cambios'], ['configuracion', 'Reglas y configuración'],
];

function SelectorMes() {
  const { mes, setMes } = usePeriodo();
  return (
    <div className="selector-mes" role="group" aria-label="Periodo">
      <button className="boton boton-icono" onClick={() => setMes(moverMes(mes, -1))} aria-label="Mes anterior">‹</button>
      <label className="selector-mes-nombre">
        <span>{nombreMes(mes)}</span>
        <input type="month" value={mes} onChange={(e) => e.target.value && setMes(e.target.value)} aria-label="Elegir mes" />
      </label>
      <button className="boton boton-icono" onClick={() => setMes(moverMes(mes, 1))} aria-label="Mes siguiente">›</button>
    </div>
  );
}

function Marco({ usuario, modo, version, salir, children, actual }) {
  return (
    <div className="marco">
      <nav className="lateral" aria-label="Secciones">
        <div className="marca">
          <span className="marca-sello" aria-hidden="true" />
          <div><strong>Control de asistencia</strong><span>Oficina de Control de Personal<br />GRED Lambayeque</span></div>
        </div>
        <ul>
          {MENU.map(([k, t]) => <li key={k}><a href={`#/${k}`} aria-current={actual === k ? 'page' : undefined}>{t}</a></li>)}
        </ul>
        <div className="lateral-pie">
          <span>{usuario.nombre}</span>
          <button className="boton boton-texto" onClick={salir}>Cerrar sesión</button>
          {version && <small className="version">Versión {version}{modo === 'demo' ? ', demostración' : ''}</small>}
        </div>
      </nav>
      <div className="contenido">
        {modo === 'demo' && <div className="franja-demo">Modo demostración: todos los datos son ficticios.</div>}
        {/* Las vacaciones se llevan por periodo, no por mes */}
        <header className="barra-superior">{actual !== 'vacaciones' && <SelectorMes />}</header>
        <main>{children}</main>
      </div>
    </div>
  );
}

function App() {
  const [sesion, setSesion] = useState(undefined);
  const [info, setInfo] = useState({});
  const modo = info.modo || '';
  const { partes, consulta } = useRuta();
  useEffect(() => {
    alExpirarSesion(() => setSesion(null));
    api.get('/api/info').then(setInfo).catch(() => {});
    api.get('/api/sesion').then((s) => setSesion(s.usuario)).catch(() => setSesion(null));
  }, []);
  if (sesion === undefined) return <Cargando />;
  if (!sesion) return <Ingreso modo={modo} alIngresar={setSesion} />;
  const salir = async () => { await api.del('/api/sesion').catch(() => {}); setSesion(null); };
  const [pag, param] = partes;
  const PAGINAS = { inicio: Inicio, revisar: PorRevisar, asistencia: Asistencia, vacaciones: Vacaciones, importar: Importar, personal: Personal,
    comparacion: Comparacion, calidad: Calidad, historial: Historial, configuracion: Configuracion };
  const Pagina = PAGINAS[pag] || Inicio;
  return (
    <ProveedorPeriodo>
      <Marco usuario={sesion} modo={modo} version={info.version} salir={salir} actual={pag || 'inicio'}>
        <Pagina param={param} consulta={consulta} />
      </Marco>
    </ProveedorPeriodo>
  );
}

createRoot(document.getElementById('raiz')).render(<ProveedorAvisos><App /></ProveedorAvisos>);
