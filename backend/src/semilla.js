import { feriadosNacionales, agregarFeriados } from './feriados.js';

// Datos iniciales: grupos de control, feriados, catálogo de motivos y parámetros.
// Los valores marcados como provisionales deben validarse con la responsable del área.
export const GRUPOS = [
  { codigo: 'OFICINA', descripcion: 'Personal administrativo de oficinas', entrada: '07:30', salida: '16:30', jornada_min: 480, tolerancia_min: 5,
    refrigerio_min: 60, refrigerio_ini: '13:00', refrigerio_fin: '14:00', dias_laborables: '0,1,2,3,4', fin_semana: 'INFORMATIVO', calcula: 1,
    provisional: 'Refrigerio: 60 min descontados si no se marca (por definir)' },
  { codigo: 'LIMPIEZA', descripcion: 'Personal de limpieza', entrada: '05:30', salida: '13:30', jornada_min: 480, tolerancia_min: 5,
    refrigerio_min: 0, refrigerio_ini: null, refrigerio_fin: null, dias_laborables: '0,1,2,3,4', fin_semana: 'COMPENSABLE', calcula: 1,
    provisional: 'Tolerancia y forma de registrar la compensación por confirmar' },
  { codigo: 'SEGURIDAD', descripcion: 'Personal de seguridad (turnos rotativos de 12 h)', entrada: '07:00', salida: '19:00', jornada_min: 720, tolerancia_min: 5,
    refrigerio_min: 0, refrigerio_ini: null, refrigerio_fin: null, dias_laborables: '0,1,2,3,4,5,6', fin_semana: 'INFORMATIVO', calcula: 0,
    provisional: 'Fuera de alcance: requiere programación de turnos. Solo se muestran sus marcas.' },
];

export const FERIADOS_2026 = feriadosNacionales(2026);

export const MOTIVOS = [
  ['vacacion', 'VACACIONES', 1], ['descanso medico', 'DESCANSO MÉDICO', 1], ['medic', 'DESCANSO MÉDICO', 1],
  ['biometric', 'FALLA DEL BIOMÉTRICO', 0], ['biomtric', 'FALLA DEL BIOMÉTRICO', 0], ['fluido electrico', 'CORTE DE ENERGÍA', 0],
  ['onomastico', 'PERMISO', 1], ['permiso', 'PERMISO', 1], ['licencia', 'LICENCIA', 1], ['comision', 'COMISIÓN DE SERVICIO', 0],
];

export async function sembrar(db) {
  const hay = await db.get('SELECT COUNT(*) AS n FROM grupo_control');
  if (Number(hay.n) > 0) return false;
  await db.tx(async (t) => {
    for (const g of GRUPOS) {
      const cols = Object.keys(g);
      await t.run(`INSERT INTO grupo_control (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, Object.values(g));
    }
    await agregarFeriados(t, [2025, 2026, 2027]);
    let i = 0;
    for (const [p, c, j] of MOTIVOS) await t.run('INSERT INTO motivo_regla (palabra, categoria, justifica_dia, orden) VALUES (?, ?, ?, ?)', [p, c, j, i++]);
    await t.run('INSERT INTO parametro (clave, valor) VALUES (?, ?)', ['rebote_segundos', '60']);
    await t.run('INSERT INTO parametro (clave, valor) VALUES (?, ?)', ['max_marcas_dia', '6']);
  });
  return true;
}
