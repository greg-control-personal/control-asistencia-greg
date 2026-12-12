import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { ahora } from '../../tiempo.js';
import { sello, revisarCadena, compararConRespaldo, codigoCorto } from './cadena.js';

/** Agrega un registro al final de la cadena. t es la conexión o la transacción en curso. */
async function agregar(t, usuario, accion, detalle) {
  const ultimo = await t.get('SELECT hash FROM auditoria ORDER BY id DESC LIMIT 1');
  const r = { ts: ahora(), usuario: usuario || 'sistema', accion, detalle: typeof detalle === 'string' ? detalle : JSON.stringify(detalle) };
  const previo = ultimo?.hash || '';
  await t.run('INSERT INTO auditoria (ts, usuario, accion, detalle, hash_previo, hash) VALUES (?, ?, ?, ?, ?, ?)', [r.ts, r.usuario, r.accion, r.detalle, previo, sello(r, previo)]);
}

/** Migración 4: sella lo que ya existía y, en SQLite, impide modificar o borrar registros. */
export async function sellarHistorial(t) {
  await t.run('ALTER TABLE auditoria ADD COLUMN hash_previo VARCHAR(64)');
  await t.run('ALTER TABLE auditoria ADD COLUMN hash VARCHAR(64)');
  const registros = await t.all('SELECT id, ts, usuario, accion, detalle FROM auditoria ORDER BY id');
  let previo = '';
  for (const r of registros) {
    const h = sello(r, previo);
    await t.run('UPDATE auditoria SET hash_previo = ?, hash = ? WHERE id = ?', [previo, h, r.id]);
    previo = h;
  }
  // Lo anterior queda sellado tal como estaba hoy; el sello no puede asegurar que no se hubiera tocado antes.
  if (registros.length) await agregar(t, 'sistema', 'AUDITORIA_SELLADA', { registros_anteriores: registros.length });
  if (t.dialecto !== 'sqlite') return;
  for (const op of ['UPDATE', 'DELETE']) {
    await t.run(`CREATE TRIGGER auditoria_sin_${op.toLowerCase()} BEFORE ${op} ON auditoria BEGIN SELECT RAISE(ABORT, 'El historial no se puede modificar'); END`);
  }
}

export function crearServicioAuditoria(db, cfg = {}) {
  const cadena = () => db.all('SELECT id, ts, usuario, accion, detalle, hash_previo, hash FROM auditoria ORDER BY id');
  async function ultimoIdUsado() {
    if (db.dialecto !== 'sqlite') return null; // en MySQL un número saltado es normal
    return Number((await db.get("SELECT seq FROM sqlite_sequence WHERE name = 'auditoria'"))?.seq || 0);
  }

  function revisarRespaldos(actual) {
    const r = { revisados: 0, coinciden: 0, restaurados: 0, sinSello: 0, ilegibles: [], problemas: [] };
    if (db.dialecto !== 'sqlite' || !cfg.respaldos || !fs.existsSync(cfg.respaldos)) return r;
    for (const nombre of fs.readdirSync(cfg.respaldos).filter((f) => f.endsWith('.sqlite')).sort()) {
      let copia;
      try {
        copia = new DatabaseSync(path.join(cfg.respaldos, nombre), { readOnly: true });
        const conSello = copia.prepare('PRAGMA table_info(auditoria)').all().some((c) => c.name === 'hash');
        if (!conSello) { r.sinSello++; continue; } // es de una versión anterior al sellado
        const c = compararConRespaldo(actual, copia.prepare('SELECT id, ts, hash FROM auditoria ORDER BY id').all());
        r.revisados++;
        if (c.estado === 'RESTAURADO') r.restaurados++;
        else if (c.estado === 'DISTINTO') r.problemas.push({ tipo: 'RESPALDO', id: c.id, mensaje: `El historial no coincide con el respaldo ${nombre} desde el registro ${c.id}.` });
        else r.coinciden++;
      } catch (e) { r.ilegibles.push(`No se pudo leer el respaldo ${nombre} (${e.message}).`); } finally { copia?.close(); }
    }
    return r;
  }

  return {
    /** Con t, el registro se guarda en la misma transacción que el cambio: o quedan los dos, o ninguno. */
    registrar: (usuario, accion, detalle, t = db) => agregar(t, usuario, accion, detalle),
    async listar(limite = 200) {
      return db.all(`SELECT id, ts, usuario, accion, detalle FROM auditoria ORDER BY id DESC LIMIT ${Number(limite) | 0}`);
    },
    /** Solo la cadena, sin abrir los respaldos: es rápida y se usa en la pantalla de inicio. */
    async estaIntegro() { return revisarCadena(await cadena(), await ultimoIdUsado()).length === 0; },
    async verificar() {
      const actual = await cadena(); const { problemas: deRespaldos, ...respaldos } = revisarRespaldos(actual);
      const problemas = [...revisarCadena(actual, await ultimoIdUsado()), ...deRespaldos];
      const ultimo = actual.at(-1); const sellada = actual.find((r) => r.accion === 'AUDITORIA_SELLADA');
      return { integro: problemas.length === 0, registros: actual.length, codigo: codigoCorto(ultimo?.hash), ultimo: ultimo ? { id: ultimo.id, ts: ultimo.ts } : null,
        selladoDesde: sellada?.ts || actual[0]?.ts || null, problemas, respaldos };
    },
  };
}
