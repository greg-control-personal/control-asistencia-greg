// Cuenta de vacaciones: goces con su expediente, saldos por periodo y conciliación con el SIGA (ADR-009).
// Solo se guardan los goces. Periodos, saldos y avisos se calculan al consultar, como la asistencia.
import { ahora, hoyLocal } from '../../tiempo.js';
import { ErrorHttp } from '../../http/enrutador.js';
import { categoriaMotivo } from '../asistencia/motor.js';
import { unirTramos, estaCubierto } from '../asistencia/cobertura.js';
import { PARAMS_DEFECTO, computarGoce, periodosDesdeIngreso, periodosPorAnio, calcularCuenta, sugerirPeriodo, conciliar, describirDias,
  rango, esFinDeSemana } from './motor.js';

/** Avisos que piden una acción. El resto (saldos) es información para programar. */
export const AVISOS_POR_REVISAR = new Set(['SIGA_SIN_EXPEDIENTE', 'SIN_EXPEDIENTE', 'EXPEDIENTE_CON_ASISTENCIA', 'FALTA_EN_SIGA', 'DIAS_DECLARADOS_DISTINTOS',
  'TOPE_EXCEDIDO', 'FRACCIONAMIENTO_EXCEDIDO', 'SOLAPAMIENTO', 'SIN_PERIODO', 'ADELANTO']);
const MAX_DIAS = 90;

export function fechaValida(f) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f || '')) return false;
  const d = new Date(`${f}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === f;
}

// Parámetros: se guardan en la tabla "parametro" con el prefijo vac_
const numero = (min, max) => (v) => { const n = Number(v); return v !== '' && Number.isFinite(n) && n >= min && n <= max ? n : null; };
const opcion = (...lista) => (v) => (lista.includes(v) ? v : null);
const PARAMETROS = {
  derecho_dias: { defecto: PARAMS_DEFECTO.derechoPorPeriodo, leer: numero(1, 60), nombre: 'Días por periodo' },
  habiles_fraccion: { defecto: PARAMS_DEFECTO.diasHabilesFraccionables, leer: numero(0, 30), nombre: 'Días hábiles en partes cortas' },
  bloque_minimo: { defecto: PARAMS_DEFECTO.bloqueMinimoCalendario, leer: numero(1, 30), nombre: 'Días del bloque mínimo' },
  fin_semana: { defecto: PARAMS_DEFECTO.finDeSemanaSiViernes, leer: opcion('solo_fraccionado', 'siempre', 'nunca'), nombre: 'Fin de semana después de un viernes' },
  medio_dia_fin_semana: { defecto: 0, leer: (v) => (Number(v) === 1 ? 1 : 0), nombre: 'Medio día de viernes' },
  periodo_por: { defecto: 'ingreso', leer: opcion('ingreso', 'anio'), nombre: 'Forma de contar el periodo' },
  control_desde: { defecto: '2025-01-01', leer: (v) => (fechaValida(v) ? v : null), nombre: 'Inicio del control' },
};

const aGoce = (g) => ({ id: g.id, periodo: g.periodo, desde: g.desde, hasta: g.hasta, medioDia: Number(g.medio_dia) === 1,
  diasDeclarados: g.dias_declarados === null ? null : Number(g.dias_declarados), expediente: g.expediente || '', fechaRegistro: g.fecha_registro || '',
  origen: g.origen, observacion: g.observacion || '', creadoPor: g.creado_por, creadoEn: g.creado_en });
const columnas = (g) => [g.periodo, g.desde, g.hasta, g.medioDia ? 1 : 0, g.diasDeclarados, g.expediente, g.fechaRegistro, g.observacion];
const describir = (g) => describirDias(rango(g.desde, g.hasta), g.medioDia);

export function crearServicioVacaciones(db, reglas, auditoria) {
  async function parametros() {
    const guardados = new Map((await db.all("SELECT clave, valor FROM parametro WHERE clave LIKE 'vac_%'")).map((p) => [p.clave.slice(4), p.valor]));
    return Object.fromEntries(Object.entries(PARAMETROS).map(([k, d]) => [k, (guardados.has(k) ? d.leer(guardados.get(k)) : null) ?? d.defecto]));
  }

  async function contexto(corte) {
    if (corte !== undefined && !fechaValida(corte)) throw new ErrorHttp(400, 'Fecha de corte inválida');
    const [p, feriados, reglasMotivo] = await Promise.all([parametros(), reglas.feriados(), reglas.reglasMotivo()]);
    const params = { derechoPorPeriodo: p.derecho_dias, diasHabilesFraccionables: p.habiles_fraccion, bloqueMinimoCalendario: p.bloque_minimo,
      finDeSemanaSiViernes: p.fin_semana, finDeSemanaEnMedioDia: p.medio_dia_fin_semana === 1 };
    return { p, params, feriados: feriados.map((f) => f.fecha), reglasMotivo, corte: corte || hoyLocal() };
  }

  async function trabajador(dni) {
    const t = await db.get('SELECT * FROM trabajador WHERE dni = ?', [dni]);
    if (!t) throw new ErrorHttp(404, 'Trabajador no encontrado');
    return t;
  }
  const activos = () => db.all("SELECT * FROM trabajador WHERE estado = 'ACTIVO' ORDER BY nombres");
  const gocesDe = async (dni) => (await db.all('SELECT * FROM goce_vacacional WHERE dni = ? ORDER BY desde, id', [dni])).map(aGoce);
  async function goceExistente(id) {
    const g = await db.get('SELECT * FROM goce_vacacional WHERE id = ?', [id]);
    if (!g) throw new ErrorHttp(404, 'Ese goce ya no existe');
    return g;
  }

  /** Periodos que se controlan. Sin fecha de ingreso se usan años calendario, sin afirmar nada sobre saldos que no se conocen. */
  function periodosDe(trab, { p, corte }) {
    const provisional = p.periodo_por === 'ingreso' && !trab.fecha_ingreso;
    const todos = p.periodo_por === 'ingreso' && trab.fecha_ingreso ? periodosDesdeIngreso(trab.fecha_ingreso, corte)
      : periodosPorAnio(p.control_desde.slice(0, 4), corte).filter((x) => !trab.fecha_ingreso || x.fin >= trab.fecha_ingreso);
    const lista = todos.filter((x) => x.fin >= p.control_desde);
    return { provisional, periodos: provisional ? lista.map(({ disponibleDesde, ...x }) => x) : lista };
  }

  /** Lo que el SIGA dice de cada día, en el formato que espera conciliar(). */
  async function diasSiga(dni, goces, ctx) {
    const marcas = await db.all('SELECT fecha, manual, motivo FROM marcacion WHERE dni = ? ORDER BY fecha, hora', [dni]);
    const tramos = unirTramos(await db.all('SELECT desde, hasta, realizada_en FROM importacion WHERE dni = ?', [dni]));
    const conMarca = new Set(); const motivos = new Map(); const vistos = new Map();
    const agregar = (fecha, tipo) => vistos.set(`${fecha} ${tipo}`, { fecha, tipo });
    for (const m of marcas) {
      conMarca.add(m.fecha);
      if (Number(m.manual) !== 1) agregar(m.fecha, 'ASISTIO');
      else if (categoriaMotivo(m.motivo, ctx.reglasMotivo) === 'VACACIONES') { agregar(m.fecha, 'VACACIONES'); motivos.set(m.fecha, m.motivo); }
    }
    const feriados = new Set(ctx.feriados);
    for (const g of goces) {
      for (const f of rango(g.desde, g.hasta)) if (!conMarca.has(f) && !esFinDeSemana(f) && !feriados.has(f) && estaCubierto(tramos, f)) agregar(f, 'SIN_MARCA');
    }
    return { dias: [...vistos.values()], motivos };
  }

  async function cuenta(trab, ctx) {
    const reglasGoce = { params: ctx.params, feriados: ctx.feriados };
    const goces = await gocesDe(trab.dni);
    const { provisional, periodos: base } = periodosDe(trab, ctx);
    const r = calcularCuenta({ periodos: base, goces, feriados: ctx.feriados, fechaCorte: ctx.corte }, ctx.params);
    const siga = await diasSiga(trab.dni, goces, ctx);
    const c = conciliar({ goces, diasSiga: siga.dias, ...reglasGoce });
    const sinExpediente = goces.filter((g) => !g.expediente).map((g) => ({ tipo: 'SIN_EXPEDIENTE', goceId: g.id, fecha: g.desde,
      mensaje: `El goce ${describir(g)} no tiene número de expediente. Mientras falte, no justifica la asistencia.` }));
    const bloques = c.bloquesPropuestos.map((b) => {
      const k = computarGoce(b, reglasGoce);
      return { desde: b.desde, hasta: b.hasta, diasSiga: b.dias.length, computados: k.computados, texto: describirDias(k.dias),
        motivo: siga.motivos.get(b.desde) || '', periodoSugerido: sugerirPeriodo(r.periodos, k.computados, b.desde) };
    });
    const conTexto = (g) => ({ ...g, texto: describirDias(g.dias, g.medioDia) });
    const periodos = r.periodos.map((x) => ({ ...x, generado: x.disponibleDesde ? x.disponibleDesde <= ctx.corte : x.fin < ctx.corte, goces: x.goces.map(conTexto) }));
    const alertas = [...c.alertas, ...sinExpediente, ...r.alertas].map((a) => ({ ...a, revisar: AVISOS_POR_REVISAR.has(a.tipo) }));
    return { trabajador: trab, corte: ctx.corte, provisional, periodos, sinPeriodo: r.sinPeriodo.map(conTexto), bloques, alertas,
      saldo: periodos.filter((x) => x.generado).reduce((s, x) => s + x.saldo, 0) };
  }

  /** Limpia y valida un goce, y calcula los días y el periodo que le corresponderían. */
  async function evaluar(trab, g, ctx, id = null) {
    const vacio = (v) => v === '' || v === null || v === undefined;
    const limpio = { periodo: g.periodo || '', desde: g.desde, hasta: g.medioDia ? g.desde : g.hasta || g.desde, medioDia: !!g.medioDia,
      diasDeclarados: vacio(g.diasDeclarados) ? null : Number(g.diasDeclarados), expediente: String(g.expediente || '').trim().slice(0, 40),
      fechaRegistro: g.fechaRegistro || '', observacion: String(g.observacion || '').trim().slice(0, 500) };
    if (!fechaValida(limpio.desde) || !fechaValida(limpio.hasta)) throw new ErrorHttp(400, 'Indique las fechas del goce');
    if (limpio.hasta < limpio.desde) throw new ErrorHttp(400, 'La fecha final es anterior a la inicial');
    if ((Date.parse(limpio.hasta) - Date.parse(limpio.desde)) / 86400000 >= MAX_DIAS) throw new ErrorHttp(400, `El goce dura más de ${MAX_DIAS} días: revise las fechas`);
    if (limpio.fechaRegistro && !fechaValida(limpio.fechaRegistro)) throw new ErrorHttp(400, 'La fecha del expediente no es válida');
    if (limpio.diasDeclarados !== null && !(limpio.diasDeclarados > 0 && limpio.diasDeclarados <= MAX_DIAS)) throw new ErrorHttp(400, 'Los días que dice el documento deben ser un número mayor que 0');
    const otros = (await gocesDe(trab.dni)).filter((x) => x.id !== id);
    const choque = otros.find((x) => x.desde <= limpio.hasta && x.hasta >= limpio.desde && !(x.medioDia && limpio.medioDia));
    if (choque) throw new ErrorHttp(400, `Ya hay un goce registrado en esas fechas: ${describir(choque)}${choque.expediente ? ` (expediente ${choque.expediente})` : ''}`);
    const computo = computarGoce(limpio, { params: ctx.params, feriados: ctx.feriados });
    const { periodos } = calcularCuenta({ periodos: periodosDe(trab, ctx).periodos, goces: otros, feriados: ctx.feriados, fechaCorte: ctx.corte }, ctx.params);
    return { limpio, computo, periodos, sugerido: sugerirPeriodo(periodos, computo.computados, limpio.desde) };
  }
  async function evaluarParaGuardar(trab, g, id = null) {
    const v = await evaluar(trab, g, await contexto(), id);
    v.limpio.periodo ||= v.sugerido || '';
    if (!v.limpio.periodo) throw new ErrorHttp(400, `Ningún periodo tiene saldo para ${v.computo.computados} días. Elija el periodo, o registre el goce en dos partes.`);
    if (!v.periodos.some((x) => x.etiqueta === v.limpio.periodo)) throw new ErrorHttp(400, `El periodo ${v.limpio.periodo} no corresponde a este trabajador`);
    return v;
  }

  return {
    parametros,
    async guardarParametros(nuevos, usuario) {
      const limpios = {};
      for (const [k, d] of Object.entries(PARAMETROS)) {
        if (nuevos[k] === undefined) continue;
        limpios[k] = d.leer(nuevos[k]);
        if (limpios[k] === null) throw new ErrorHttp(400, `Valor inválido en "${d.nombre}"`);
      }
      await db.tx(async (t) => {
        for (const [k, v] of Object.entries(limpios)) {
          await t.run('DELETE FROM parametro WHERE clave = ?', [`vac_${k}`]);
          await t.run('INSERT INTO parametro (clave, valor) VALUES (?, ?)', [`vac_${k}`, String(v)]);
        }
        await auditoria.registrar(usuario, 'VACACIONES_PARAMETROS', limpios, t);
      });
    },
    async deTrabajador(dni, corte) { return cuenta(await trabajador(dni), await contexto(corte)); },
    /** Todos los trabajadores activos: bloques por confirmar, saldos y avisos. Es también el reporte de cierre de año. */
    async resumen(corte) {
      const ctx = await contexto(corte); const filas = [];
      for (const t of await activos()) {
        const c = await cuenta(t, ctx);
        filas.push({ dni: t.dni, nombres: t.nombres, grupo: t.grupo, fecha_ingreso: t.fecha_ingreso, provisional: c.provisional, saldo: c.saldo,
          periodos: c.periodos.map(({ goces, ...x }) => x), bloques: c.bloques, alertas: c.alertas, revisar: c.alertas.filter((a) => a.revisar).length });
      }
      return { corte: ctx.corte, trabajadores: filas };
    },
    /** Días y periodo que resultarían, para mostrarlos antes de guardar. */
    async calcular(dni, g, id = null) {
      const v = await evaluar(await trabajador(dni), g, await contexto(), id);
      return { computados: v.computo.computados, agregados: v.computo.agregados, texto: describirDias(v.computo.dias, v.limpio.medioDia), sugerido: v.sugerido,
        periodos: v.periodos.map((x) => ({ etiqueta: x.etiqueta, saldo: x.saldo, saldoDespues: x.saldo - v.computo.computados })) };
    },
    async registrar(dni, g, usuario) {
      const v = await evaluarParaGuardar(await trabajador(dni), g);
      const origen = g.origen === 'SIGA' ? 'SIGA' : 'MANUAL';
      const id = await db.tx(async (t) => {
        const r = await t.run(`INSERT INTO goce_vacacional (periodo, desde, hasta, medio_dia, dias_declarados, expediente, fecha_registro, observacion, dni, origen, creado_por, creado_en)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`, [...columnas(v.limpio), dni, origen, usuario, ahora()]);
        await auditoria.registrar(usuario, 'VACACIONES_REGISTRADAS', { id: r.id, dni, origen, ...v.limpio }, t);
        return r.id;
      });
      return { id, computados: v.computo.computados, periodo: v.limpio.periodo };
    },
    async editar(id, g, usuario) {
      const actual = await goceExistente(id);
      const v = await evaluarParaGuardar(await trabajador(actual.dni), g, actual.id);
      await db.tx(async (t) => {
        await t.run('UPDATE goce_vacacional SET periodo=?, desde=?, hasta=?, medio_dia=?, dias_declarados=?, expediente=?, fecha_registro=?, observacion=? WHERE id=?', [...columnas(v.limpio), actual.id]);
        await auditoria.registrar(usuario, 'VACACIONES_EDITADAS', { id: actual.id, dni: actual.dni, antes: aGoce(actual), despues: v.limpio }, t);
      });
      return { id: actual.id, computados: v.computo.computados, periodo: v.limpio.periodo };
    },
    async quitar(id, usuario) {
      const actual = await goceExistente(id);
      await db.tx(async (t) => {
        await t.run('DELETE FROM goce_vacacional WHERE id = ?', [actual.id]);
        await auditoria.registrar(usuario, 'VACACIONES_QUITADAS', { dni: actual.dni, ...aGoce(actual) }, t);
      });
    },
    /** Para el cálculo de asistencia: fecha -> expediente, solo de días completos con sustento. */
    async diasConSustento(dni) {
      const dias = new Map();
      for (const g of await gocesDe(dni)) if (g.expediente && !g.medioDia) for (const f of rango(g.desde, g.hasta)) dias.set(f, g.expediente);
      return dias;
    },
    async porConfirmar() {
      const ctx = await contexto(); let n = 0;
      for (const t of await activos()) n += (await cuenta(t, ctx)).bloques.length;
      return n;
    },
  };
}
