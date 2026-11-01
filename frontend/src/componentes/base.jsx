import { useEffect, useState, useCallback, createContext, useContext } from 'react';
import { CLASE_ESTADO, etiquetaEstado } from '../util.js';

export function Estado({ estado, pequeno }) {
  return <span className={`estado estado-${CLASE_ESTADO[estado] || 'neutro'}${pequeno ? ' estado-peq' : ''}`}>{etiquetaEstado(estado)}</span>;
}

export function Cargando({ texto = 'Cargando…' }) { return <p className="cargando" role="status">{texto}</p>; }

export function Vacio({ titulo, children }) {
  return <div className="vacio"><p className="vacio-titulo">{titulo}</p>{children && <div className="vacio-texto">{children}</div>}</div>;
}

export function ErrorAviso({ error }) { return error ? <p className="error" role="alert">{error}</p> : null; }

/** Carga datos de la API y vuelve a cargar cuando cambian las dependencias. */
export function useDatos(cargar, deps) {
  const [estado, setEstado] = useState({ datos: null, error: '', cargando: true });
  const recargar = useCallback(() => {
    setEstado((e) => ({ ...e, cargando: true, error: '' }));
    cargar().then((datos) => setEstado({ datos, error: '', cargando: false }))
      .catch((err) => setEstado({ datos: null, error: err.message, cargando: false }));
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { recargar(); }, [recargar]);
  return { ...estado, recargar };
}

const AvisoCtx = createContext(() => {});
export const useAviso = () => useContext(AvisoCtx);
export function ProveedorAvisos({ children }) {
  const [aviso, setAviso] = useState(null);
  useEffect(() => { if (!aviso) return; const t = setTimeout(() => setAviso(null), 3800); return () => clearTimeout(t); }, [aviso]);
  return (
    <AvisoCtx.Provider value={(texto, tipo = 'ok') => setAviso({ texto, tipo, id: Date.now() })}>
      {children}
      <div className="avisos" aria-live="polite">{aviso && <div key={aviso.id} className={`aviso aviso-${aviso.tipo}`}>{aviso.texto}</div>}</div>
    </AvisoCtx.Provider>
  );
}

export function PanelLateral({ abierto, titulo, subtitulo, alCerrar, children }) {
  useEffect(() => {
    if (!abierto) return;
    const f = (e) => e.key === 'Escape' && alCerrar();
    window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f);
  }, [abierto, alCerrar]);
  if (!abierto) return null;
  return (
    <div className="panel-fondo" onMouseDown={(e) => e.target === e.currentTarget && alCerrar()}>
      <aside className="panel" role="dialog" aria-modal="true" aria-label={titulo}>
        <header className="panel-cab">
          <div><h2>{titulo}</h2>{subtitulo && <p className="panel-sub">{subtitulo}</p>}</div>
          <button className="boton boton-texto" onClick={alCerrar} aria-label="Cerrar">Cerrar</button>
        </header>
        <div className="panel-cuerpo">{children}</div>
      </aside>
    </div>
  );
}

export function Campo({ etiqueta, ayuda, children, ancho }) {
  return (
    <label className="campo" style={ancho ? { maxWidth: ancho } : undefined}>
      <span className="campo-etiqueta">{etiqueta}</span>
      {children}
      {ayuda && <span className="campo-ayuda">{ayuda}</span>}
    </label>
  );
}

/** Barra de proporciones por estado (resumen de días). */
export function BarraEstados({ porEstado, orden }) {
  const total = Object.values(porEstado || {}).reduce((a, b) => a + b, 0);
  if (!total) return null;
  const claves = orden.filter((e) => porEstado[e]);
  return (
    <div className="barra-estados">
      <div className="barra" role="img" aria-label="Distribución de días por estado">
        {claves.map((e) => <span key={e} className={`barra-tramo estado-${CLASE_ESTADO[e] || 'neutro'}`} style={{ flexGrow: porEstado[e] }} title={`${e}: ${porEstado[e]}`} />)}
      </div>
      <ul className="leyenda">
        {claves.map((e) => <li key={e}><span className={`punto estado-${CLASE_ESTADO[e] || 'neutro'}`} />{e.charAt(0) + e.slice(1).toLowerCase()} <b>{porEstado[e]}</b></li>)}
      </ul>
    </div>
  );
}
