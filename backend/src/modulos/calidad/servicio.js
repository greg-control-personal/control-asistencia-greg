// Panel de calidad de datos: de dónde sale la diferencia con el SIGA, qué tan limpias están las marcas y qué conviene revisar.
// No guarda nada: todo se calcula al consultar a partir del módulo de asistencia.
import { ErrorHttp } from '../../http/enrutador.js';
import { CAUSAS, conciliarConSiga, causasDelDia, indicadores, detectarCasos } from './motor.js';

const MAX_DIAS_LISTADOS = 500;

export function crearServicioCalidad(db, asistencia, reglas) {
  const agrupar = (resultados, clave) => {
    const grupos = new Map();
    for (const r of resultados) for (const d of r.dias) { const k = clave(r, d); if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(d); }
    return [...grupos].sort((a, b) => a[0].localeCompare(b[0]));
  };
  return {
    async panel(desde, hasta) {
      const resultados = (await asistencia.porTrabajador(desde, hasta)).filter((r) => r.dias.length);
      const motivos = await reglas.reglasMotivo();
      // Solo el Reporte de marcaciones distingue las marcas manuales; con los otros dos no se puede saber si una hora repetida es del biométrico.
      const biometrico = await db.all(`SELECT m.dni, m.fecha, m.hora FROM marcacion m JOIN importacion i ON i.id = m.importacion_id
        WHERE m.manual = 0 AND i.tipo = 'MARCACIONES' AND m.fecha BETWEEN ? AND ?`, [desde, hasta]);
      const datos = (lista) => lista.map(([clave, dias]) => ({ clave, ...indicadores(dias, motivos) }));
      return {
        desde, hasta, resumen: { trabajadores: resultados.length, ...indicadores(resultados.flatMap((r) => r.dias), motivos) },
        conciliacion: conciliarConSiga(resultados),
        casos: detectarCasos(resultados, biometrico),
        porMes: datos(agrupar(resultados, (r, d) => d.fecha.slice(0, 7))),
        porGrupo: datos(agrupar(resultados, (r) => r.trabajador.grupo)),
        porTrabajador: resultados.map((r) => ({ dni: r.trabajador.dni, clave: r.trabajador.nombres, grupo: r.trabajador.grupo, ...indicadores(r.dias, motivos) })),
      };
    },
    /** Días que explican una causa, de mayor a menor. */
    async diasDeCausa(causa, desde, hasta) {
      const c = CAUSAS.find((x) => x.clave === causa);
      if (!c) throw new ErrorHttp(400, 'Causa desconocida');
      const dias = [];
      for (const { trabajador: t, grupo, dias: ds } of await asistencia.porTrabajador(desde, hasta)) {
        for (const d of ds) {
          const v = causasDelDia(d, grupo).get(causa);
          if (v) dias.push({ dni: t.dni, nombres: t.nombres, fecha: d.fecha, estado: d.estado, siga: d.siga?.deuda_min ?? null, propia: d.deuda_min, min: v / 100 });
        }
      }
      dias.sort((a, b) => Math.abs(b.min) - Math.abs(a.min) || b.fecha.localeCompare(a.fecha));
      return { ...c, total: dias.length, dias: dias.slice(0, MAX_DIAS_LISTADOS) };
    },
  };
}
