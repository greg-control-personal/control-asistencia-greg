// Datos iniciales: grupos de control, feriados 2026, catálogo de motivos y parámetros.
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

// Fuente: La República, "Feriados 2026 en Perú: calendario oficial" (26/12/2025)
export const FERIADOS_2026 = [
  ['2026-01-01', 'Año Nuevo'], ['2026-04-02', 'Jueves Santo'], ['2026-04-03', 'Viernes Santo'], ['2026-05-01', 'Día del Trabajo'],
  ['2026-06-07', 'Batalla de Arica y Día de la Bandera'], ['2026-06-29', 'San Pedro y San Pablo'], ['2026-07-23', 'Día de la Fuerza Aérea del Perú'],
  ['2026-07-28', 'Fiestas Patrias'], ['2026-07-29', 'Fiestas Patrias'], ['2026-08-06', 'Batalla de Junín'], ['2026-08-30', 'Santa Rosa de Lima'],
  ['2026-10-08', 'Combate de Angamos'], ['2026-11-01', 'Día de Todos los Santos'], ['2026-12-08', 'Inmaculada Concepción'],
  ['2026-12-09', 'Batalla de Ayacucho'], ['2026-12-25', 'Navidad'],
];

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
    for (const [f, d] of FERIADOS_2026) await t.run('INSERT INTO feriado (fecha, descripcion) VALUES (?, ?)', [f, d]);
    let i = 0;
    for (const [p, c, j] of MOTIVOS) await t.run('INSERT INTO motivo_regla (palabra, categoria, justifica_dia, orden) VALUES (?, ?, ?, ?)', [p, c, j, i++]);
    await t.run('INSERT INTO parametro (clave, valor) VALUES (?, ?)', ['rebote_segundos', '60']);
    await t.run('INSERT INTO parametro (clave, valor) VALUES (?, ?)', ['max_marcas_dia', '6']);
  });
  return true;
}
