import { useEffect, useState, createContext, useContext } from 'react';
import { limitesMes, hoy } from './util.js';

// ---------- Navegación por hash: #/ruta/parametro?clave=valor ----------
export function useRuta() {
  const leer = () => {
    const [ruta, consulta = ''] = (window.location.hash.slice(1) || '/inicio').split('?');
    return { partes: ruta.split('/').filter(Boolean), consulta: Object.fromEntries(new URLSearchParams(consulta)) };
  };
  const [r, setR] = useState(leer);
  useEffect(() => { const f = () => setR(leer()); window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f); }, []);
  return r;
}
export const ir = (destino) => { window.location.hash = destino; };

// ---------- Periodo de trabajo (mes) compartido por todas las pantallas ----------
const PeriodoCtx = createContext(null);
export const usePeriodo = () => useContext(PeriodoCtx);
export function ProveedorPeriodo({ children, sugerido }) {
  const guardado = (() => { try { return localStorage.getItem('periodo'); } catch { return null; } })();
  const [mes, setMesBase] = useState(guardado || sugerido || hoy().slice(0, 7));
  // En la demo, si nadie eligió un mes, se abre en el último mes con datos
  useEffect(() => { if (!guardado && sugerido) setMesBase(sugerido); }, [sugerido]); // eslint-disable-line react-hooks/exhaustive-deps
  const setMes = (m) => { setMesBase(m); try { localStorage.setItem('periodo', m); } catch { /* sin almacenamiento */ } };
  return <PeriodoCtx.Provider value={{ mes, setMes, ...limitesMes(mes) }}>{children}</PeriodoCtx.Provider>;
}


// ---------- Módulos opcionales activos (ADR-012) ----------
const ModulosCtx = createContext({ estado: {}, catalogo: [], recargar: () => {} });
export const useModulos = () => useContext(ModulosCtx);
export function ProveedorModulos({ valor, children }) { return <ModulosCtx.Provider value={valor}>{children}</ModulosCtx.Provider>; }
