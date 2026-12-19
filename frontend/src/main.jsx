import { createRoot } from 'react-dom/client';
import { useEffect, useState } from 'react';
import { useRuta, usePeriodo, ProveedorPeriodo, ProveedorModulos } from './contexto.jsx';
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
import Papeletas from './paginas/Papeletas.jsx';
import Llamados from './paginas/Llamados.jsx';
import Descuentos from './paginas/Descuentos.jsx';
import Panel from './paginas/Panel.jsx';
import './estilos.css';

// El tercer elemento, si existe, es el módulo opcional del que depende la sección: si está apagado, no se muestra.
const MENU = [
  ['inicio', 'Inicio'], ['panel', 'Panel de puntualidad', 'panel'], ['revisar', 'Días por revisar'], ['asistencia', 'Asistencia por trabajador'], ['papeletas', 'Papeletas', 'papeletas'], ['llamados', 'Llamados de atención', 'llamados'], ['descuentos', 'Descuentos', 'descuentos'], ['vacaciones', 'Vacaciones'], ['importar', 'Importar del SIGA'],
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

function Marco({ usuario, modo, version, salir, children, actual, modulos }) {
  return (
    <div className="marco">
      <nav className="lateral no-imprimir" aria-label="Secciones">
        <div className="marca">
          <span className="marca-sello" aria-hidden="true" />
          <div><strong>Control de asistencia</strong><span>Oficina de Control de Personal<br />GRED Lambayeque</span></div>
        </div>
        <ul>
          {MENU.filter(([, , m]) => !m || modulos[m]).map(([k, t]) => <li key={k}><a href={`#/${k}`} aria-current={actual === k ? 'page' : undefined}>{t}</a></li>)}
        </ul>
        <div className="lateral-pie">
          <span>{usuario.nombre}</span>
          <button className="boton boton-texto" onClick={salir}>Cerrar sesión</button>
          {version && <small className="version">Versión {version}{modo === 'demo' ? ', demostración' : ''}</small>}
        </div>
      </nav>
      <div className="contenido">
        {modo === 'demo' && <div className="franja-demo no-imprimir">Modo demostración: todos los datos son ficticios.</div>}
        {/* Las vacaciones se llevan por periodo, no por mes */}
        <header className="barra-superior no-imprimir">{actual !== 'vacaciones' && <SelectorMes />}</header>
        <main>{children}</main>
      </div>
    </div>
  );
}

function App() {
  const [sesion, setSesion] = useState(undefined);
  const [info, setInfo] = useState({});
  const [modulos, setModulos] = useState({ estado: {}, catalogo: [] });
  const cargarModulos = () => api.get('/api/modulos').then(setModulos).catch(() => {});
  const modo = info.modo || '';
  const { partes, consulta } = useRuta();
  useEffect(() => {
    alExpirarSesion(() => setSesion(null));
    api.get('/api/info').then(setInfo).catch(() => {});
    api.get('/api/sesion').then((s) => setSesion(s.usuario)).catch(() => setSesion(null));
  }, []);
  useEffect(() => { if (sesion) cargarModulos(); }, [sesion]);
  if (sesion === undefined) return <Cargando />;
  if (!sesion) return <Ingreso modo={modo} alIngresar={setSesion} />;
  const salir = async () => { await api.del('/api/sesion').catch(() => {}); setSesion(null); };
  const [pag, param] = partes;
  const PAGINAS = { inicio: Inicio, revisar: PorRevisar, asistencia: Asistencia, vacaciones: Vacaciones, importar: Importar, personal: Personal,
    comparacion: Comparacion, calidad: Calidad, historial: Historial, configuracion: Configuracion, papeletas: Papeletas, llamados: Llamados, descuentos: Descuentos, panel: Panel };
  const opcional = MENU.find(([k]) => k === pag)?.[2];
  const Pagina = (opcional && !modulos.estado[opcional]) ? Inicio : (PAGINAS[pag] || Inicio);
  return (
    <ProveedorModulos valor={{ ...modulos, recargar: cargarModulos }}>
      <ProveedorPeriodo sugerido={info.periodoSugerido}>
        <Marco usuario={sesion} modo={modo} version={info.version} salir={salir} actual={pag || 'inicio'} modulos={modulos.estado}>
          <Pagina param={param} consulta={consulta} />
        </Marco>
      </ProveedorPeriodo>
    </ProveedorModulos>
  );
}

createRoot(document.getElementById('raiz')).render(<ProveedorAvisos><App /></ProveedorAvisos>);
