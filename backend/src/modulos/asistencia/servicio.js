import { ahora, hoyLocal } from '../../tiempo.js';
import crypto from 'node:crypto';
import { ErrorHttp } from '../../http/enrutador.js';
import { unirTramos, huecosEntre, estaCubierto } from './cobertura.js';
import { calcularRango, rangoFechas, depurar, DIAS } from './motor.js';
import { aplicarPapeletas, saldoDelMes } from '../papeletas/motor.js';

export const TIPOS_AJUSTE = ['JUSTIFICADO', 'FALTA CONFIRMADA', 'COMPENSACIÓN CONFIRMADA', 'NOTA'];
const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const r2 = (x) => Math.round(x * 100) / 100;
export const firmaMarcas = (marcas) => crypto.createHash('sha1')
  .update(marcas.map((m) => `${m.hora}${m.manual ? 'M' : ''}`).sort().join(',')).digest('hex');

function validarRango(desde, hasta) {
  if (!FECHA.test(desde || '') || !FECHA.test(hasta || '') || desde > hasta) throw new ErrorHttp(400, 'Rango de fechas inválido');
}

export function crearServicioAsistencia(db, reglas, auditoria, vacaciones = null, papeletas = null) {
  async function calcular(trab, desdePedido, hastaPedido, ctxReglas) {
    const { grupos, ctx, modulos = {} } = ctxReglas || await reglas.contexto();
    // Solo se calculan los días cubiertos por alguna importación: sin datos del SIGA no se puede decir que faltó.
    // Tampoco los huecos entre dos importaciones (p. ej. enero y marzo sin febrero).
    const tramos = unirTramos(await db.all('SELECT desde, hasta, realizada_en FROM importacion WHERE dni = ?', [trab.dni]));
    const cobertura = tramos.length ? { desde: tramos[0].desde, hasta: tramos.at(-1).hasta, huecos: huecosEntre(tramos) } : null;
    const cubierto = (f) => estaCubierto(tramos, f);
    const desde = cobertura && cobertura.desde > desdePedido ? cobertura.desde : desdePedido;
    const hasta = cobertura && cobertura.hasta < hastaPedido ? cobertura.hasta : hastaPedido;
    if (!cobertura || desde > hasta) return { trabajador: trab, grupo: trab.grupo ? grupos.get(trab.grupo) : null, dias: [], totales: totalizar([]), cobertura };
    const grupo = trab.grupo ? grupos.get(trab.grupo) : null;
    const inicioLibro = `${desde.slice(0, 4)}-01-01`; // la compensación de fin de semana se acumula desde inicio de año
    const filas = await db.all('SELECT fecha, hora, manual, motivo FROM marcacion WHERE dni = ? AND fecha BETWEEN ? AND ? ORDER BY fecha, hora',
      [trab.dni, inicioLibro < desde ? inicioLibro : desde, hasta]);
    const porFecha = new Map();
    for (const f of filas) { if (!porFecha.has(f.fecha)) porFecha.set(f.fecha, []); porFecha.get(f.fecha).push({ ...f, manual: Number(f.manual) === 1 }); }
    const siga = new Map((await db.all('SELECT * FROM dia_siga WHERE dni = ? AND fecha BETWEEN ? AND ?', [trab.dni, desde, hasta])).map((d) => [d.fecha, d]));
    const ajustes = new Map((await db.all('SELECT * FROM ajuste_dia WHERE dni = ? AND fecha BETWEEN ? AND ?', [trab.dni, desde, hasta])).map((a) => [a.fecha, a]));

    let dias;
    if (!grupo || !grupo.calcula) {
      dias = [...rangoFechas(desde, hasta)].filter(cubierto).map((f) => {
        const ms = porFecha.get(f) || [];
        return { fecha: f, dia: DIAS[(new Date(`${f}T00:00:00Z`).getUTCDay() + 6) % 7], marcas: ms.map((m) => ({ hora: m.hora, manual: m.manual, motivo: m.motivo || '' })),
          rebotes: 0, manuales: ms.filter((m) => m.manual).length, motivos: [], estado: ms.length ? 'SIN CÁLCULO' : 'DESCANSO', revisar: false,
          efectivo_min: null, en_horario_min: null, tardanza_min: 0, salida_ant_min: 0, deuda_min: null, deuda_tardanza_min: 0, por_regularizar_min: 0,
          exceso_min: 0, permanencia_min: 0, compensable_min: 0,
          observaciones: [grupo ? 'Grupo sin cálculo automático' : 'Trabajador sin grupo de control asignado'] };
      });
    } else {
      const ctxTrab = vacaciones ? { ...ctx, vacaciones: await vacaciones.diasConSustento(trab.dni) } : ctx;
      dias = calcularRango(porFecha, grupo, ctxTrab, inicioLibro < desde ? inicioLibro : desde, hasta, cubierto).filter((d) => d.fecha >= desde);
    }
    // Papeletas del jefe inmediato (si el módulo está activo): van antes que los ajustes, que deciden el día completo
    const conPapeletas = papeletas && modulos.papeletas && grupo?.calcula;
    if (conPapeletas) {
      const pap = await papeletas.porFecha(trab.dni, desde, hasta);
      dias = dias.map((d) => aplicarPapeletas(d, pap.get(d.fecha) || [], grupo, ctx.margenPermanencia));
    }
    for (const d of dias) {
      const s = siga.get(d.fecha);
      const pr = s ? Number(s.por_recuperar_min) : null;
      d.siga = s ? { marcaciones: s.marcaciones, laborado_min: s.laborado_min === null ? null : Number(s.laborado_min),
        deuda_min: r2(Math.max(0, pr)), exceso_min: r2(Math.max(0, -pr)) } : null;
      const a = ajustes.get(d.fecha);
      if (!a) continue;
      d.ajuste = { tipo: a.tipo, nota: a.nota, usuario: a.usuario, creado_en: a.creado_en };
      d.estado_calculado = d.estado;
      if (a.marcas_firma !== firmaMarcas(d.marcas)) {
        d.ajuste.desactualizado = true; d.revisar = true;
        d.observaciones = [...d.observaciones, `Las marcas cambiaron después del ajuste del ${a.creado_en.slice(0, 10)}; revisar`];
        continue;
      }
      if (a.tipo === 'NOTA') continue;
      // Un ajuste decide el día completo: la falta se descuenta como día, no como tardanza ni como horas por regularizar
      d.deuda_tardanza_min = 0; d.por_regularizar_min = 0; d.revisar = false;
      d.goce_min = 0; d.a_recuperar_min = 0; d.a_descontar_min = 0;
      if (a.tipo === 'JUSTIFICADO') { d.estado = 'JUSTIFICADO'; d.deuda_min = 0; }
      else if (a.tipo === 'FALTA CONFIRMADA') { d.estado = 'FALTA'; d.deuda_min = grupo?.jornada_min ?? null; }
      else if (a.tipo === 'COMPENSACIÓN CONFIRMADA') { d.estado = 'COMPENSADO'; d.deuda_min = 0; }
    }
    const resultado = { trabajador: trab, grupo, dias, totales: totalizar(dias), cobertura };
    // Saldo de horas cuando se consulta un mes (corte mensual). Sin el módulo de papeletas no hay papeletas ni decisión:
    // la tardanza y las faltas se cuentan igual, y lo que queda por regularizar se descuenta al cierre.
    if (papeletas && grupo?.calcula && desdePedido.slice(0, 7) === hastaPedido.slice(0, 7)) {
      const mes = desdePedido.slice(0, 7);
      const decision = conPapeletas ? await papeletas.decision(trab.dni, mes) : null;
      resultado.saldo = { mes, ...saldoDelMes(dias, decision?.decision || null, papeletas.mesCerrado(mes)), decision_detalle: decision };
    }
    return resultado;
  }

  function totalizar(dias) {
    const t = { dias: dias.length, por_estado: {}, deuda_min: 0, deuda_siga_min: 0, exceso_min: 0, tardanzas: 0, tardanza_min: 0,
      deuda_tardanza_min: 0, por_regularizar_min: 0, permanencias: 0, permanencia_min: 0, faltas: 0,
      manuales: 0, revisar: 0, compensable_min: 0, deuda_siga_por_estado: {}, deuda_por_estado: {} };
    for (const d of dias) {
      t.por_estado[d.estado] = (t.por_estado[d.estado] || 0) + 1;
      t.deuda_min += d.deuda_min || 0; t.exceso_min += d.exceso_min || 0; t.manuales += d.manuales; t.compensable_min += d.compensable_min || 0;
      // Una tardanza cubierta por un permiso del jefe ya no cuenta como tardanza (ni para el llamado de atención)
      if (d.deuda_tardanza_min > 0) { t.tardanzas++; t.tardanza_min += d.tardanza_min; }
      t.deuda_tardanza_min += d.deuda_tardanza_min || 0; t.por_regularizar_min += d.por_regularizar_min || 0;
      if (d.permanencia_min > 0) { t.permanencias++; t.permanencia_min += d.permanencia_min; }
      if (d.estado === 'FALTA') t.faltas++;
      if (d.revisar) t.revisar++;
      t.deuda_por_estado[d.estado] = (t.deuda_por_estado[d.estado] || 0) + (d.deuda_min || 0);
      if (d.siga) { t.deuda_siga_min += d.siga.deuda_min; t.deuda_siga_por_estado[d.estado] = (t.deuda_siga_por_estado[d.estado] || 0) + d.siga.deuda_min; }
    }
    for (const k of ['deuda_min', 'deuda_siga_min', 'exceso_min', 'tardanza_min', 'compensable_min', 'deuda_tardanza_min', 'por_regularizar_min', 'permanencia_min']) t[k] = r2(t[k]);
    return t;
  }

  async function trabajadoresCalculables() {
    return db.all(`SELECT t.* FROM trabajador t JOIN grupo_control g ON g.codigo = t.grupo WHERE g.calcula = 1 AND t.estado = 'ACTIVO' ORDER BY t.nombres`);
  }

  return {
    async deTrabajador(dni, desde, hasta) {
      validarRango(desde, hasta);
      const trab = await db.get('SELECT * FROM trabajador WHERE dni = ?', [dni]);
      if (!trab) throw new ErrorHttp(404, 'Trabajador no encontrado');
      return calcular(trab, desde, hasta);
    },
    async guardarAjuste(dni, fecha, { tipo, nota }, usuario) {
      if (!TIPOS_AJUSTE.includes(tipo)) throw new ErrorHttp(400, 'Tipo de ajuste inválido');
      if (!nota?.trim()) throw new ErrorHttp(400, 'Escriba el motivo o sustento del ajuste');
      const marcas = (await db.all('SELECT hora, manual FROM marcacion WHERE dni = ? AND fecha = ?', [dni, fecha])).map((m) => ({ ...m, manual: Number(m.manual) === 1 }));
      const { limpias } = depurar(marcas, (await reglas.parametros()).rebote_segundos);
      await db.tx(async (t) => {
        await t.run('DELETE FROM ajuste_dia WHERE dni = ? AND fecha = ?', [dni, fecha]);
        await t.run('INSERT INTO ajuste_dia (dni, fecha, tipo, nota, marcas_firma, usuario, creado_en) VALUES (?,?,?,?,?,?,?)',
          [dni, fecha, tipo, nota.trim(), firmaMarcas(limpias), usuario, ahora()]);
        await auditoria.registrar(usuario, 'AJUSTE_DIA', { dni, fecha, tipo, nota }, t);
      });
    },
    async quitarAjuste(dni, fecha, usuario) {
      await db.tx(async (t) => {
        await t.run('DELETE FROM ajuste_dia WHERE dni = ? AND fecha = ?', [dni, fecha]);
        await auditoria.registrar(usuario, 'AJUSTE_QUITADO', { dni, fecha }, t);
      });
    },
    async porRevisar(desde, hasta) {
      validarRango(desde, hasta);
      const ctxReglas = await reglas.contexto(); const salida = [];
      for (const t of await trabajadoresCalculables()) {
        const { dias } = await calcular(t, desde, hasta, ctxReglas);
        for (const d of dias) if (d.revisar || d.estado === 'COMPENSADO (SUGERIDO)') {
          salida.push({ dni: t.dni, nombres: t.nombres, grupo: t.grupo, fecha: d.fecha, dia: d.dia, estado: d.estado,
            marcas: d.marcas, observaciones: d.observaciones, ajuste: d.ajuste || null });
        }
      }
      return salida.sort((a, b) => b.fecha.localeCompare(a.fecha) || a.nombres.localeCompare(b.nombres));
    },
    /** Cálculo completo de cada trabajador activo con cálculo automático: [{ trabajador, grupo, dias, totales }]. */
    async porTrabajador(desde, hasta) {
      validarRango(desde, hasta);
      const ctxReglas = await reglas.contexto(); const salida = [];
      for (const t of await trabajadoresCalculables()) salida.push(await calcular(t, desde, hasta, ctxReglas));
      return salida;
    },
    async comparacion(desde, hasta) {
      validarRango(desde, hasta);
      const ctxReglas = await reglas.contexto(); const filas = [];
      for (const t of await trabajadoresCalculables()) {
        const { totales } = await calcular(t, desde, hasta, ctxReglas);
        filas.push({ dni: t.dni, nombres: t.nombres, grupo: t.grupo, situacion_laboral: t.situacion_laboral, ...totales });
      }
      return filas;
    },
    async detalleParaExportar(desde, hasta, dni) {
      validarRango(desde, hasta);
      const ctxReglas = await reglas.contexto();
      const lista = dni ? [await db.get('SELECT * FROM trabajador WHERE dni = ?', [dni])].filter(Boolean) : await trabajadoresCalculables();
      const filas = [];
      for (const t of lista) for (const d of (await calcular(t, desde, hasta, ctxReglas)).dias) filas.push({ t, d });
      return filas;
    },
  };
}
