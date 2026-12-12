// Historial encadenado (ADR-011). Cada registro lleva un sello calculado con su contenido y con el sello del anterior,
// así que cambiar, borrar o insertar uno rompe la cadena desde ese punto. Funciones puras, sin base de datos.
import crypto from 'node:crypto';

/** El id no entra en el sello: el orden ya queda fijado por el sello anterior. */
export function sello(registro, previo) {
  return crypto.createHash('sha256').update(JSON.stringify([previo, registro.ts, registro.usuario, registro.accion, registro.detalle])).digest('hex');
}

/** Código corto para anotar o comparar a simple vista: "A1B2-C3D4-E5F6". */
export const codigoCorto = (hash) => (hash ? hash.slice(0, 12).toUpperCase().match(/.{4}/g).join('-') : '');

/**
 * Recorre los registros en orden. ultimoId es el mayor id que llegó a usarse, si la base lo recuerda.
 * Devuelve los problemas encontrados: [{ tipo, id, mensaje }].
 */
export function revisarCadena(registros, ultimoId = null) {
  const problemas = []; let previo = ''; let anterior = null;
  for (const r of registros) {
    if (!r.hash) problemas.push({ tipo: 'SIN_SELLO', id: r.id, mensaje: `El registro ${r.id} no tiene sello: se agregó por fuera del sistema.` });
    else {
      if (r.hash_previo !== previo) {
        problemas.push({ tipo: 'FALTAN', id: r.id, mensaje: anterior ? `Falta o cambió algo entre los registros ${anterior} y ${r.id}.` : 'Faltan los primeros registros del historial.' });
      }
      if (sello(r, r.hash_previo) !== r.hash) problemas.push({ tipo: 'ALTERADO', id: r.id, mensaje: `El contenido del registro ${r.id} fue modificado.` });
      previo = r.hash;
    }
    anterior = r.id;
  }
  if (ultimoId !== null && ultimoId > (anterior || 0)) {
    const n = ultimoId - (anterior || 0);
    problemas.push({ tipo: 'FALTAN', id: ultimoId, mensaje: n === 1 ? 'Se borró el último registro.' : `Se borraron los últimos ${n} registros.` });
  }
  return problemas;
}

/**
 * Compara la cadena actual con la de un respaldo. Un respaldo guarda el sello que había ese día: si alguien rehace toda la cadena para
 * ocultar un cambio, deja de coincidir. Devuelve { estado: 'COINCIDE' | 'RESTAURADO' | 'DISTINTO' | 'VACIO', id }.
 */
export function compararConRespaldo(actual, respaldo) {
  if (!respaldo.length) return { estado: 'VACIO' };
  const ultimo = respaldo.at(-1); const posicion = new Map(actual.map((r, i) => [r.id, i]));
  const igual = (r) => posicion.has(r.id) && actual[posicion.get(r.id)].hash === r.hash;
  if (igual(ultimo)) return { estado: 'COINCIDE' };
  // Si después de ese respaldo se restauró otro más antiguo, es normal que la historia se separe. La restauración queda en el propio
  // historial, justo después de lo último que ambos tienen en común.
  const comun = respaldo.findLastIndex(igual); const desde = comun < 0 ? 0 : posicion.get(respaldo[comun].id) + 1;
  const siguiente = actual.slice(desde).find((r) => r.accion !== 'AUDITORIA_SELLADA');
  if (siguiente?.accion === 'RESPALDO_RESTAURADO' && siguiente.ts >= ultimo.ts) return { estado: 'RESTAURADO' };
  return { estado: 'DISTINTO', id: comun < 0 ? respaldo[0].id : respaldo[comun + 1].id };
}
