import { ErrorHttp } from '../../http/enrutador.js';

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const FINES = ['INFORMATIVO', 'COMPENSABLE'];

/**
 * Módulos que la responsable puede ocultar o activar (ADR-012). Un módulo apagado desaparece del menú y su API no responde,
 * pero sus datos se conservan. Descuentos viene apagado: solo se activa cuando exista una resolución que lo respalde.
 */
export const MODULOS = [
  { clave: 'papeletas', nombre: 'Papeletas', detalle: 'Permisos de salida, permanencias y recuperaciones autorizadas por el jefe inmediato.', activo: true },
  { clave: 'llamados', nombre: 'Llamados de atención', detalle: 'Aviso y memorando cuando un trabajador acumula tardanzas en el mes.', activo: true },
  { clave: 'descuentos', nombre: 'Descuentos', detalle: 'Sueldos y monto referencial a descontar por tardanzas, faltas y horas no regularizadas.', activo: false },
  { clave: 'panel', nombre: 'Panel de puntualidad', detalle: 'Indicadores diarios, semanales y mensuales, descargables en Excel.', activo: true },
];

export function crearServicioReglas(db, auditoria) {
  return {
    async grupos() {
      const gs = await db.all('SELECT * FROM grupo_control ORDER BY codigo');
      return gs.map((g) => ({ ...g, jornada_min: Number(g.jornada_min), tolerancia_min: Number(g.tolerancia_min), refrigerio_min: Number(g.refrigerio_min || 0),
        calcula: Number(g.calcula) === 1, dias_laborables: String(g.dias_laborables || '').split(',').filter(Boolean).map(Number) }));
    },
    async guardarGrupo(codigo, g, usuario) {
      for (const k of ['entrada', 'salida']) if (!HORA.test(g[k] || '')) throw new ErrorHttp(400, `Hora de ${k} inválida (use HH:MM)`);
      for (const k of ['refrigerio_ini', 'refrigerio_fin']) if (g[k] && !HORA.test(g[k])) throw new ErrorHttp(400, `Hora de ${k} inválida`);
      if (!FINES.includes(g.fin_semana)) throw new ErrorHttp(400, 'Tipo de trabajo en fin de semana inválido');
      const dias = (g.dias_laborables || []).map(Number).filter((d) => d >= 0 && d <= 6);
      const valores = [g.descripcion || '', g.entrada, g.salida, Number(g.jornada_min) || 0, Number(g.tolerancia_min) || 0, Number(g.refrigerio_min) || 0,
        g.refrigerio_ini || null, g.refrigerio_fin || null, dias.join(','), g.fin_semana, g.calcula ? 1 : 0, g.provisional || ''];
      const existe = await db.get('SELECT codigo FROM grupo_control WHERE codigo = ?', [codigo]);
      await db.tx(async (t) => {
        if (existe) {
          await t.run(`UPDATE grupo_control SET descripcion=?, entrada=?, salida=?, jornada_min=?, tolerancia_min=?, refrigerio_min=?, refrigerio_ini=?,
            refrigerio_fin=?, dias_laborables=?, fin_semana=?, calcula=?, provisional=? WHERE codigo=?`, [...valores, codigo]);
        } else {
          if (!/^[A-Z_]{3,20}$/.test(codigo)) throw new ErrorHttp(400, 'Código de grupo inválido (letras mayúsculas)');
          await t.run(`INSERT INTO grupo_control (descripcion, entrada, salida, jornada_min, tolerancia_min, refrigerio_min, refrigerio_ini, refrigerio_fin,
            dias_laborables, fin_semana, calcula, provisional, codigo) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`, [...valores, codigo]);
        }
        await auditoria.registrar(usuario, 'REGLAS_GRUPO', { codigo, ...g }, t);
      });
    },
    async feriados() { return db.all('SELECT fecha, descripcion FROM feriado ORDER BY fecha'); },
    async agregarFeriado(fecha, descripcion, usuario) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha || '') || !descripcion) throw new ErrorHttp(400, 'Fecha y descripción son obligatorias');
      await db.tx(async (t) => {
        await t.run('DELETE FROM feriado WHERE fecha = ?', [fecha]);
        await t.run('INSERT INTO feriado (fecha, descripcion) VALUES (?, ?)', [fecha, descripcion]);
        await auditoria.registrar(usuario, 'FERIADO_AGREGADO', { fecha, descripcion }, t);
      });
    },
    async quitarFeriado(fecha, usuario) {
      await db.tx(async (t) => {
        await t.run('DELETE FROM feriado WHERE fecha = ?', [fecha]);
        await auditoria.registrar(usuario, 'FERIADO_QUITADO', { fecha }, t);
      });
    },
    async parametros() {
      const ps = Object.fromEntries((await db.all('SELECT clave, valor FROM parametro')).map((p) => [p.clave, p.valor]));
      return { rebote_segundos: Number(ps.rebote_segundos ?? 60), max_marcas_dia: Number(ps.max_marcas_dia ?? 6), margen_permanencia_min: Number(ps.margen_permanencia_min ?? 60),
        llamado_umbral_tardanzas: Number(ps.llamado_umbral_tardanzas ?? 3) };
    },
    async guardarParametros(p, usuario) {
      await db.tx(async (t) => {
        for (const k of ['rebote_segundos', 'max_marcas_dia', 'margen_permanencia_min', 'llamado_umbral_tardanzas']) {
          if (p[k] === undefined) continue;
          if (!Number.isFinite(Number(p[k])) || Number(p[k]) < (k === 'llamado_umbral_tardanzas' ? 1 : 0)) throw new ErrorHttp(400, `Valor inválido para ${k}`);
          await t.run('DELETE FROM parametro WHERE clave = ?', [k]);
          await t.run('INSERT INTO parametro (clave, valor) VALUES (?, ?)', [k, String(Number(p[k]))]);
        }
        await auditoria.registrar(usuario, 'PARAMETROS', p, t);
      });
    },
    /** Estado de cada módulo opcional: { papeletas: true, descuentos: false, … } */
    async modulos() {
      const ps = new Map((await db.all("SELECT clave, valor FROM parametro WHERE clave LIKE 'modulo_%'")).map((p) => [p.clave, p.valor]));
      return Object.fromEntries(MODULOS.map((m) => [m.clave, ps.has(`modulo_${m.clave}`) ? ps.get(`modulo_${m.clave}`) === '1' : m.activo]));
    },
    async guardarModulos(cambios, usuario) {
      const validos = MODULOS.filter((m) => typeof cambios?.[m.clave] === 'boolean');
      if (!validos.length) throw new ErrorHttp(400, 'Indique qué módulos activar o desactivar');
      await db.tx(async (t) => {
        for (const m of validos) {
          await t.run('DELETE FROM parametro WHERE clave = ?', [`modulo_${m.clave}`]);
          await t.run('INSERT INTO parametro (clave, valor) VALUES (?, ?)', [`modulo_${m.clave}`, cambios[m.clave] ? '1' : '0']);
        }
        await auditoria.registrar(usuario, 'MODULOS', Object.fromEntries(validos.map((m) => [m.clave, cambios[m.clave]])), t);
      });
      return this.modulos();
    },
    async reglasMotivo() { return db.all('SELECT id, palabra, categoria, justifica_dia FROM motivo_regla ORDER BY orden, id'); },
    async guardarReglaMotivo(r, usuario) {
      if (!r.palabra || !r.categoria) throw new ErrorHttp(400, 'Palabra clave y categoría son obligatorias');
      const cat = String(r.categoria).toUpperCase().trim();
      await db.tx(async (t) => {
        if (r.id) await t.run('UPDATE motivo_regla SET palabra=?, categoria=?, justifica_dia=? WHERE id=?', [r.palabra.trim(), cat, r.justifica_dia ? 1 : 0, r.id]);
        else {
          const max = await db.get('SELECT MAX(orden) AS m FROM motivo_regla');
          await t.run('INSERT INTO motivo_regla (palabra, categoria, justifica_dia, orden) VALUES (?, ?, ?, ?)', [r.palabra.trim(), cat, r.justifica_dia ? 1 : 0, Number(max?.m ?? 0) + 1]);
        }
        await auditoria.registrar(usuario, 'MOTIVO_REGLA', r, t);
      });
    },
    async quitarReglaMotivo(id, usuario) {
      await db.tx(async (t) => {
        await t.run('DELETE FROM motivo_regla WHERE id = ?', [id]);
        await auditoria.registrar(usuario, 'MOTIVO_REGLA_QUITADA', { id }, t);
      });
    },
    /** Contexto completo para el motor de cálculo */
    async contexto() {
      const [grupos, feriados, reglasMotivo, p, modulos] = await Promise.all([this.grupos(), this.feriados(), this.reglasMotivo(), this.parametros(), this.modulos()]);
      return {
        modulos,
        grupos: new Map(grupos.map((g) => [g.codigo, g])),
        ctx: { reboteSeg: p.rebote_segundos, maxMarcas: p.max_marcas_dia, margenPermanencia: p.margen_permanencia_min, feriados: new Map(feriados.map((f) => [f.fecha, f.descripcion])),
          reglasMotivo, justifican: new Set(reglasMotivo.filter((r) => Number(r.justifica_dia) === 1).map((r) => r.categoria)) },
      };
    },
  };
}
