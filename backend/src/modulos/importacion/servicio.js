// Importación de reportes del SIGA. Regla (ADR-002): el SIGA es la fuente de verdad de las marcaciones.
import { ahora, hoyLocal } from '../../tiempo.js';
// Cada importación REEMPLAZA las marcas del trabajador en el rango indicado y registra lo que cambió
// respecto a importaciones anteriores (marcas que aparecieron o desaparecieron en fechas ya importadas).
import { ErrorHttp } from '../../http/enrutador.js';
import { leerReporteSiga } from './lectorSiga.js';

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const clave = (m) => [m.fecha, m.hora, m.manual ? 1 : 0, m.motivo || ''].join('|');

function leerArchivos(archivos) {
  if (!Array.isArray(archivos) || !archivos.length) throw new ErrorHttp(400, 'No se recibieron archivos');
  return archivos.map((a) => {
    try { return { nombre: a.nombre, ...leerReporteSiga(Buffer.from(a.contenido, 'base64')) }; }
    catch (e) { return { nombre: a.nombre, error: e.message }; }
  });
}

export function crearServicioImportacion(db, personal, auditoria) {
  async function planificar(t, leidos, desde, hasta, lote = leidos) {
    if (!FECHA.test(desde || '') || !FECHA.test(hasta || '') || desde > hasta) throw new ErrorHttp(400, 'Indique un rango de fechas válido');
    const dentro = (f) => f >= desde && f <= hasta;
    const dnisConDetalle = new Set(lote.filter((l) => !l.error && l.tipo !== 'HORAS').flatMap((l) => l.marcas.map((m) => m.dni)));
    const plan = [];
    for (const l of leidos) {
      if (l.error) { plan.push({ nombre: l.nombre, error: l.error, trabajadores: [] }); continue; }
      const porDni = new Map();
      for (const m of l.marcas.filter((m) => dentro(m.fecha))) { if (!porDni.has(m.dni)) porDni.set(m.dni, { empleado: m.empleado, marcas: new Map() }); porDni.get(m.dni).marcas.set(clave(m), m); }
      const siga = l.diasSiga.filter((d) => dentro(d.fecha));
      for (const d of siga) if (!porDni.has(d.dni)) porDni.set(d.dni, { empleado: d.empleado, marcas: new Map() });
      const trabajadores = [];
      for (const [dni, info] of porDni) {
        const trab = await t.get('SELECT dni, grupo, estado FROM trabajador WHERE dni = ?', [dni]);
        let usaMarcas = true; let nota = '';
        if (l.tipo === 'HORAS') {
          const detalleEnBd = await t.get(`SELECT COUNT(*) AS n FROM marcacion m JOIN importacion i ON i.id = m.importacion_id
            WHERE m.dni = ? AND m.fecha BETWEEN ? AND ? AND i.tipo <> 'HORAS'`, [dni, desde, hasta]);
          if (dnisConDetalle.has(dni) || Number(detalleEnBd.n) > 0) {
            usaMarcas = false; nota = 'Se guarda solo el cálculo del SIGA; las marcas se toman del Reporte de marcaciones';
          } else nota = 'Sin Reporte de marcaciones: se usan la primera y la última marca de cada día';
        }
        let agregadas = [], eliminadas = [], nuevasFuera = 0;
        if (usaMarcas) {
          const actuales = new Map((await t.all('SELECT fecha, hora, manual, motivo FROM marcacion WHERE dni = ? AND fecha BETWEEN ? AND ?', [dni, desde, hasta]))
            .map((m) => [clave({ ...m, manual: Number(m.manual) === 1 }), { ...m, manual: Number(m.manual) === 1 }]));
          const cubierto = await t.all(`SELECT desde, hasta FROM importacion WHERE dni = ? AND marcas > 0`, [dni]);
          const enCubierto = (f) => cubierto.some((c) => f >= c.desde && f <= c.hasta);
          for (const [k, m] of info.marcas) if (!actuales.has(k)) { if (enCubierto(m.fecha)) agregadas.push(m); else nuevasFuera++; }
          for (const [k, m] of actuales) if (!info.marcas.has(k)) eliminadas.push(m);
        }
        const ordenar = (a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora);
        trabajadores.push({ dni, empleado: info.empleado, existe: !!trab, grupo: trab?.grupo || null, estado: trab?.estado || 'NUEVO',
          marcas: usaMarcas ? info.marcas.size : 0, usaMarcas, nota, nuevasFuera,
          agregadas: agregadas.sort(ordenar), eliminadas: eliminadas.sort(ordenar),
          diasSiga: siga.filter((d) => d.dni === dni).length, _marcas: [...info.marcas.values()], _siga: siga.filter((d) => d.dni === dni) });
      }
      plan.push({ nombre: l.nombre, tipo: l.tipo, trabajadores });
    }
    return plan;
  }
  const publico = (plan) => plan.map((p) => ({ ...p, trabajadores: p.trabajadores.map(({ _marcas, _siga, ...r }) => r) }));

  return {
    async analizar({ archivos, desde, hasta }) {
      return { desde, hasta, archivos: publico(await planificar(db, leerArchivos(archivos), desde, hasta)) };
    },
    async aplicar({ archivos, desde, hasta }, usuario) {
      const leidos = leerArchivos(archivos).sort((a, b) => (a.tipo === 'HORAS') - (b.tipo === 'HORAS'));
      const resultado = await db.tx(async (t) => {
        const resumen = [];
        for (const l of leidos) {
          // Se planifica archivo por archivo dentro de la transacción, para que cada uno vea lo aplicado por el anterior
          const [p] = await planificar(t, [l], desde, hasta, leidos);
          if (p.error) { resumen.push({ nombre: p.nombre, error: p.error }); continue; }
          for (const w of p.trabajadores) {
            const nuevo = await personal.asegurar(t, w.dni, w.empleado, '');
            const imp = await t.run(`INSERT INTO importacion (realizada_en, usuario, archivo, tipo, dni, desde, hasta, marcas, agregadas, eliminadas)
              VALUES (?,?,?,?,?,?,?,?,?,?)`, [ahora(), usuario, p.nombre, p.tipo, w.dni, desde, hasta, w.marcas, w.agregadas.length, w.eliminadas.length]);
            for (const [lista, accion] of [[w.agregadas, 'AGREGADA'], [w.eliminadas, 'ELIMINADA']]) {
              for (const m of lista) await t.run('INSERT INTO cambio_importacion (importacion_id, dni, fecha, hora, manual, motivo, accion, revisado) VALUES (?,?,?,?,?,?,?,0)',
                [imp.id, w.dni, m.fecha, m.hora, m.manual ? 1 : 0, m.motivo || '', accion]);
            }
            if (w.usaMarcas) {
              await t.run('DELETE FROM marcacion WHERE dni = ? AND fecha BETWEEN ? AND ?', [w.dni, desde, hasta]);
              for (const m of w._marcas) await t.run('INSERT INTO marcacion (dni, fecha, hora, manual, motivo, importacion_id) VALUES (?,?,?,?,?,?)',
                [w.dni, m.fecha, m.hora, m.manual ? 1 : 0, m.motivo || '', imp.id]);
            }
            for (const d of w._siga) {
              await t.run('DELETE FROM dia_siga WHERE dni = ? AND fecha = ?', [d.dni, d.fecha]);
              await t.run('INSERT INTO dia_siga (dni, fecha, jornada_min, marcaciones, laborado_min, por_recuperar_min) VALUES (?,?,?,?,?,?)',
                [d.dni, d.fecha, d.jornada_min, d.marcaciones, d.laborado_min, d.por_recuperar_min]);
            }
            resumen.push({ nombre: p.nombre, tipo: p.tipo, dni: w.dni, empleado: w.empleado, nuevoTrabajador: nuevo, marcas: w.marcas,
              agregadas: w.agregadas.length, eliminadas: w.eliminadas.length, diasSiga: w.diasSiga, importacion: imp.id });
          }
        }
        await auditoria.registrar(usuario, 'IMPORTACION_SIGA', { desde, hasta, archivos: archivos.map((a) => a.nombre), resultado: resumen.map(({ empleado, ...r }) => r) }, t);
        return resumen;
      });
      return resultado;
    },
    async historial() {
      return db.all(`SELECT i.*, t.nombres FROM importacion i LEFT JOIN trabajador t ON t.dni = i.dni ORDER BY i.id DESC LIMIT 300`);
    },
    async cambios({ soloPendientes } = {}) {
      return db.all(`SELECT c.*, t.nombres, i.realizada_en, i.archivo FROM cambio_importacion c
        LEFT JOIN trabajador t ON t.dni = c.dni LEFT JOIN importacion i ON i.id = c.importacion_id
        ${soloPendientes ? 'WHERE c.revisado = 0' : ''} ORDER BY c.importacion_id DESC, c.fecha, c.hora`);
    },
    async marcarCambiosRevisados(ids, usuario) {
      await db.tx(async (t) => {
        for (const id of ids || []) await t.run('UPDATE cambio_importacion SET revisado = 1 WHERE id = ?', [id]);
        await auditoria.registrar(usuario, 'CAMBIOS_REVISADOS', { ids }, t);
      });
    },
  };
}
