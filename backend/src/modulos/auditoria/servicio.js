import { ahora, hoyLocal } from '../../tiempo.js';
export function crearServicioAuditoria(db) {
  return {
    async registrar(usuario, accion, detalle) {
      await db.run('INSERT INTO auditoria (ts, usuario, accion, detalle) VALUES (?, ?, ?, ?)',
        [ahora(), usuario || 'sistema', accion, typeof detalle === 'string' ? detalle : JSON.stringify(detalle)]);
    },
    async listar(limite = 200) {
      return db.all(`SELECT id, ts, usuario, accion, detalle FROM auditoria ORDER BY id DESC LIMIT ${Number(limite) | 0}`);
    },
  };
}
