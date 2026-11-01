import { useRef, useState } from 'react';
import { api } from '../api.js';
import { Campo, ErrorAviso, useAviso } from '../componentes/base.jsx';
import { leerArchivoBase64, fechaLarga, hoy } from '../util.js';

export default function Importar() {
  const avisar = useAviso();
  const [archivos, setArchivos] = useState([]);
  const [desde, setDesde] = useState(`${hoy().slice(0, 4)}-01-01`);
  const [hasta, setHasta] = useState(hoy());
  const [analisis, setAnalisis] = useState(null);
  const [resultado, setResultado] = useState(null);
  const [error, setError] = useState('');
  const [trabajando, setTrabajando] = useState(false);
  const [arrastrando, setArrastrando] = useState(false);
  const entrada = useRef();

  const agregar = (lista) => {
    const nuevos = [...lista].filter((f) => /\.(xls|html?)$/i.test(f.name));
    setArchivos((a) => [...a.filter((x) => !nuevos.some((n) => n.name === x.name)), ...nuevos]);
    setAnalisis(null); setResultado(null);
  };
  const cuerpo = async () => ({ desde, hasta, archivos: await Promise.all(archivos.map(async (f) => ({ nombre: f.name, contenido: await leerArchivoBase64(f) }))) });
  const analizar = async () => {
    setError(''); setTrabajando(true); setResultado(null);
    try { setAnalisis(await api.post('/api/importaciones/analizar', await cuerpo())); } catch (e) { setError(e.message); } finally { setTrabajando(false); }
  };
  const aplicar = async () => {
    setError(''); setTrabajando(true);
    try { setResultado(await api.post('/api/importaciones/aplicar', await cuerpo())); setAnalisis(null); setArchivos([]); avisar('Importación aplicada'); }
    catch (e) { setError(e.message); } finally { setTrabajando(false); }
  };
  const conErrores = analisis?.archivos.some((a) => a.error);

  return (
    <div className="pagina">
      <h1 className="titulo-pagina">Importar del SIGA</h1>
      <p className="intro">En el SIGA, abra Reportes, elija <b>Reporte de marcaciones</b> (y, si desea comparar, <b>Horas laboradas vs horas por recuperar</b>), destino Hoja de cálculo, y descargue el archivo de cada trabajador. Puede subir varios a la vez.</p>

      <section className="seccion paso">
        <h2>1. Archivos y periodo</h2>
        <div className={`zona-archivos${arrastrando ? ' arrastrando' : ''}`}
          onDragOver={(e) => { e.preventDefault(); setArrastrando(true); }} onDragLeave={() => setArrastrando(false)}
          onDrop={(e) => { e.preventDefault(); setArrastrando(false); agregar(e.dataTransfer.files); }}>
          <p>Arrastre aquí los archivos .xls descargados del SIGA</p>
          <button className="boton" type="button" onClick={() => entrada.current.click()}>Elegir archivos</button>
          <input ref={entrada} type="file" multiple accept=".xls,.html,.htm" hidden onChange={(e) => { agregar(e.target.files); e.target.value = ''; }} />
        </div>
        {archivos.length > 0 && (
          <ul className="lista-archivos">
            {archivos.map((f) => <li key={f.name}>{f.name} <span className="tenue">{Math.round(f.size / 1024)} KB</span>
              <button className="boton boton-texto" onClick={() => { setArchivos(archivos.filter((x) => x !== f)); setAnalisis(null); }}>Quitar</button></li>)}
          </ul>
        )}
        <div className="fila-campos">
          <Campo etiqueta="Desde" ancho="12rem"><input type="date" value={desde} onChange={(e) => { setDesde(e.target.value); setAnalisis(null); }} /></Campo>
          <Campo etiqueta="Hasta" ancho="12rem"><input type="date" value={hasta} onChange={(e) => { setHasta(e.target.value); setAnalisis(null); }} /></Campo>
        </div>
        <p className="nota">Use las mismas fechas que eligió en el SIGA. Las marcas de ese rango se reemplazan por las del archivo; lo que cambió respecto a importaciones anteriores queda registrado.</p>
        <button className="boton boton-primario" disabled={!archivos.length || trabajando} onClick={analizar}>{trabajando && !analisis ? 'Analizando…' : 'Analizar archivos'}</button>
        <ErrorAviso error={error} />
      </section>

      {analisis && (
        <section className="seccion paso">
          <h2>2. Revise antes de aplicar</h2>
          <table className="tabla">
            <thead><tr><th>Archivo</th><th>Trabajador</th><th className="num">Marcas</th><th>Cambios respecto a lo importado</th></tr></thead>
            <tbody>
              {analisis.archivos.flatMap((a) => a.error
                ? [<tr key={a.nombre}><td>{a.nombre}</td><td colSpan={3} className="error">{a.error}</td></tr>]
                : a.trabajadores.map((t) => (
                  <tr key={a.nombre + t.dni}>
                    <td>{a.nombre}<span className="tenue bloque">{a.tipo === 'HORAS' ? 'Horas laboradas vs por recuperar' : a.tipo === 'MARCACIONES' ? 'Reporte de marcaciones' : 'Detalle de marcaciones'}</span></td>
                    <td>{t.empleado}<span className="tenue bloque">DNI {t.dni}{t.estado === 'NUEVO' ? '. Nuevo: se agregará sin grupo' : !t.grupo ? '. Sin grupo de control' : ''}</span></td>
                    <td className="num">{t.usaMarcas ? t.marcas : '—'}</td>
                    <td>
                      {!t.usaMarcas ? <span className="tenue">{t.nota}{t.diasSiga ? ` (${t.diasSiga} días)` : ''}</span> : (
                        <>
                          {!t.agregadas.length && !t.eliminadas.length && <span>{t.nuevasFuera === t.marcas && t.marcas ? 'Primera importación de este periodo' : `Sin cambios en lo ya importado${t.nuevasFuera ? `; ${t.nuevasFuera} marcas de fechas nuevas` : ''}`}</span>}
                          {(t.agregadas.length > 0 || t.eliminadas.length > 0) && (
                            <details className="cambios" open>
                              <summary>{t.eliminadas.length > 0 && <span className="marca-alerta">{t.eliminadas.length} desaparecieron</span>} {t.agregadas.length > 0 && <span className="marca-aviso">{t.agregadas.length} aparecieron</span>}</summary>
                              <ul>
                                {t.eliminadas.map((m) => <li key={'e' + m.fecha + m.hora}>Ya no está: {fechaLarga(m.fecha)} {m.hora}{m.manual ? ' (manual)' : ''}</li>)}
                                {t.agregadas.map((m) => <li key={'a' + m.fecha + m.hora}>Nueva: {fechaLarga(m.fecha)} {m.hora}{m.manual ? ` (manual: ${m.motivo})` : ''}</li>)}
                              </ul>
                            </details>
                          )}
                          {t.nota && <span className="tenue bloque">{t.nota}</span>}
                        </>
                      )}
                    </td>
                  </tr>
                )))}
            </tbody>
          </table>
          {conErrores && <p className="error">Hay archivos que no se pudieron leer; se omitirán al aplicar.</p>}
          <div className="botones">
            <button className="boton boton-primario" disabled={trabajando} onClick={aplicar}>{trabajando ? 'Aplicando…' : 'Aplicar importación'}</button>
            <button className="boton boton-texto" onClick={() => setAnalisis(null)}>Cancelar</button>
          </div>
        </section>
      )}

      {resultado && (
        <section className="seccion paso">
          <h2>Importación aplicada</h2>
          <ul className="lista-simple">
            {resultado.map((r, i) => <li key={i}>{r.error ? `${r.nombre}: ${r.error}` : `${r.empleado}: ${r.tipo === 'HORAS' ? `${r.diasSiga} días del cálculo del SIGA` : `${r.marcas} marcas`}${r.eliminadas ? `, ${r.eliminadas} desaparecieron` : ''}${r.agregadas ? `, ${r.agregadas} aparecieron` : ''}${r.nuevoTrabajador ? '. Trabajador nuevo, asígnele un grupo en Personal' : ''}.`}</li>)}
          </ul>
          <div className="botones"><a className="boton" href="#/revisar">Ver días por revisar</a><a className="boton boton-texto" href="#/historial">Ver historial</a></div>
        </section>
      )}
    </div>
  );
}
