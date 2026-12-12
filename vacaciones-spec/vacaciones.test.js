'use strict';
// Especificación ejecutable de las reglas de vacaciones: node --test vacaciones.test.js
// Los casos "todo" son reglas PENDIENTES de confirmar con la resolución interna de la GRED.
// Todos los datos son ficticios. Los casos A y B reproducen las cifras de dos consolidados reales,
// sin nombres ni expedientes reales.
const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('./motor-vacaciones.js');

const tipos = (alertas) => alertas.map((a) => a.tipo).sort();
const FERIADOS_2026 = ['2026-01-01', '2026-04-02', '2026-04-03', '2026-05-01', '2026-06-07', '2026-06-29',
  '2026-07-23', '2026-07-28', '2026-07-29', '2026-08-06', '2026-08-30', '2026-10-08', '2026-11-01',
  '2026-12-08', '2026-12-09', '2026-12-25'];

test.describe('Cómputo de días de un goce', () => {
  test('un bloque largo cuenta días calendario (lunes 06 a jueves 16 de julio = 11)', () => {
    assert.equal(M.computarGoce({ desde: '2026-07-06', hasta: '2026-07-16' }).computados, 11);
  });

  test('los feriados dentro del goce también se cuentan (27 jul – 02 ago = 7 días, 3 hábiles)', () => {
    const c = M.computarGoce({ desde: '2026-07-27', hasta: '2026-08-02' }, { feriados: FERIADOS_2026 });
    assert.equal(c.computados, 7);
    assert.equal(c.habiles, 3); // 28 y 29 son feriados; 1 y 2 son fin de semana
  });

  test('SERVIR: jueves + viernes suman también sábado y domingo (4 días)', () => {
    const c = M.computarGoce({ desde: '2026-05-14', hasta: '2026-05-15' });
    assert.equal(c.computados, 4);
    assert.deepEqual(c.agregados, ['2026-05-16', '2026-05-17']);
    assert.equal(c.habiles, 2);
  });

  test('registrar "jue 14, vie 15, sáb 16 y dom 17" como rango da lo mismo (4 días)', () => {
    assert.equal(M.computarGoce({ desde: '2026-05-14', hasta: '2026-05-17' }).computados, 4);
  });

  test('un viernes suelto cuesta 3 días', () => {
    assert.equal(M.computarGoce({ desde: '2026-05-15' }).computados, 3);
  });

  test('un lunes suelto cuesta 1 día (la regla solo mira el viernes)', () => {
    assert.equal(M.computarGoce({ desde: '2026-05-18' }).computados, 1);
  });

  test('viernes y lunes pedidos por separado cuestan lo mismo que el puente completo (4)', () => {
    const separado = M.computarGoce({ desde: '2026-05-15' }).computados + M.computarGoce({ desde: '2026-05-18' }).computados;
    const puente = M.computarGoce({ desde: '2026-05-15', hasta: '2026-05-18' }).computados;
    assert.equal(separado, 4);
    assert.equal(puente, 4);
  });

  test('HUECO DE LA REGLA: jueves y lunes por separado cuestan 2 y el fin de semana queda libre', () => {
    // Según la regla literal es válido. Si la resolución interna lo cierra, este caso cambia.
    const total = M.computarGoce({ desde: '2026-05-14' }).computados + M.computarGoce({ desde: '2026-05-18' }).computados;
    assert.equal(total, 2);
  });

  test('medio día cuenta 0.5', () => {
    const c = M.computarGoce({ desde: '2026-05-13', medioDia: true });
    assert.equal(c.computados, 0.5);
    assert.equal(c.habiles, 0.5);
  });

  test('fechas invertidas se rechazan', () => {
    assert.throws(() => M.computarGoce({ desde: '2026-05-20', hasta: '2026-05-18' }));
  });

  test.todo('medio día de viernes: ¿arrastra el sábado y el domingo? (parámetro finDeSemanaEnMedioDia)');
  test.todo('goce que termina el jueves anterior a un viernes feriado: ¿se suma el fin de semana largo?');
  test.todo('"permiso a cuenta de vacaciones" descuenta igual que vacaciones');
});

test.describe('Regla del viernes en bloques largos (DISCREPANCIA a resolver)', () => {
  test('caso A con la configuración por defecto: 13–31 oct 2025 (termina viernes) = 19, como el Excel', () => {
    assert.equal(M.computarGoce({ desde: '2025-10-13', hasta: '2025-10-31' }).computados, 19);
  });

  test('el mismo goce con la lectura literal de SERVIR ("siempre") daría 21', () => {
    const c = M.computarGoce({ desde: '2025-10-13', hasta: '2025-10-31' }, { params: { finDeSemanaSiViernes: 'siempre' } });
    assert.equal(c.computados, 21);
  });
});

test.describe('Cuenta de un trabajador', () => {
  test('caso A (ficticio): 19 + 11 = 30 en el periodo 2024-2025, saldo 0, sin alertas', () => {
    const r = M.calcularCuenta({
      periodos: [{ etiqueta: '2024-2025' }, { etiqueta: '2025-2026' }],
      goces: [
        { desde: '2025-10-13', hasta: '2025-10-31', periodo: '2024-2025', diasDeclarados: 19, expediente: 'EXP-0001' },
        { desde: '2026-07-06', hasta: '2026-07-16', periodo: '2024-2025', diasDeclarados: 11, expediente: 'EXP-0002' },
      ],
      fechaCorte: '2026-12-03',
    });
    const p = r.periodos.find((x) => x.etiqueta === '2024-2025');
    assert.equal(p.tomados, 30);
    assert.equal(p.saldo, 0);
    assert.deepEqual(r.alertas, []);
  });

  test('caso A con la regla "siempre": avisa que los días declarados no coinciden y que se pasa del tope', () => {
    const r = M.calcularCuenta({
      periodos: [{ etiqueta: '2024-2025' }],
      goces: [
        { desde: '2025-10-13', hasta: '2025-10-31', periodo: '2024-2025', diasDeclarados: 19, expediente: 'EXP-0001' },
        { desde: '2026-07-06', hasta: '2026-07-16', periodo: '2024-2025', diasDeclarados: 11, expediente: 'EXP-0002' },
      ],
      fechaCorte: '2026-12-03',
    }, { finDeSemanaSiViernes: 'siempre' });
    assert.deepEqual(tipos(r.alertas), ['DIAS_DECLARADOS_DISTINTOS', 'TOPE_EXCEDIDO']);
  });

  test('caso B (ficticio): 1 + 4 + 1 = 6, saldo 24, 4 días hábiles en fracciones', () => {
    const r = M.calcularCuenta({
      periodos: [{ etiqueta: '2025' }],
      goces: [
        { desde: '2026-02-04', periodo: '2025', diasDeclarados: 1, expediente: 'EXP-0101' },
        { desde: '2026-05-14', hasta: '2026-05-17', periodo: '2025', diasDeclarados: 4, expediente: 'EXP-0102' },
        { desde: '2026-06-17', periodo: '2025', diasDeclarados: 1, expediente: 'EXP-0103' },
      ],
      fechaCorte: '2026-11-27',
    });
    const p = r.periodos[0];
    assert.equal(p.tomados, 6);
    assert.equal(p.saldo, 24);
    assert.equal(p.habilesFraccionados, 4);
    assert.deepEqual(r.alertas, []);
  });

  test('días declarados mal sumados (olvidaron el fin de semana) generan alerta', () => {
    const r = M.calcularCuenta({
      periodos: [{ etiqueta: '2025' }],
      goces: [{ desde: '2026-05-14', hasta: '2026-05-15', periodo: '2025', diasDeclarados: 2, expediente: 'EXP-0201' }],
      fechaCorte: '2026-12-01',
    });
    assert.deepEqual(tipos(r.alertas), ['DIAS_DECLARADOS_DISTINTOS']);
    assert.equal(r.alertas[0].computados, 4);
  });

  test('más de 30 días en un periodo genera TOPE_EXCEDIDO', () => {
    const r = M.calcularCuenta({
      periodos: [{ etiqueta: '2025' }],
      goces: [
        { desde: '2026-01-05', hasta: '2026-01-25', periodo: '2025' }, // 21
        { desde: '2026-03-02', hasta: '2026-03-12', periodo: '2025' }, // 11
      ],
      fechaCorte: '2026-12-01',
    });
    assert.equal(r.periodos[0].tomados, 32);
    assert.ok(tipos(r.alertas).includes('TOPE_EXCEDIDO'));
  });

  test('más de 7 días hábiles en fracciones genera FRACCIONAMIENTO_EXCEDIDO', () => {
    const miercoles = ['2026-03-04', '2026-03-11', '2026-03-18', '2026-03-25', '2026-04-01', '2026-04-08', '2026-04-15', '2026-04-22'];
    const r = M.calcularCuenta({ periodos: [{ etiqueta: '2025' }], goces: miercoles.map((d) => ({ desde: d, periodo: '2025' })), fechaCorte: '2026-12-01' });
    assert.equal(r.periodos[0].habilesFraccionados, 8);
    assert.deepEqual(tipos(r.alertas), ['FRACCIONAMIENTO_EXCEDIDO']);
  });

  test('dos expedientes que cubren el mismo día generan SOLAPAMIENTO', () => {
    const r = M.calcularCuenta({
      periodos: [{ etiqueta: '2025' }],
      goces: [
        { desde: '2026-05-11', hasta: '2026-05-13', periodo: '2025', expediente: 'EXP-1' },
        { desde: '2026-05-13', periodo: '2025', expediente: 'EXP-2' },
      ],
      fechaCorte: '2026-12-01',
    });
    assert.deepEqual(tipos(r.alertas), ['SOLAPAMIENTO']);
    assert.equal(r.alertas[0].fecha, '2026-05-13');
  });

  test('sin periodo indicado, el goce va al periodo más antiguo con saldo', () => {
    const r = M.calcularCuenta({
      periodos: [{ etiqueta: '2024' }, { etiqueta: '2025' }],
      goces: [{ desde: '2026-01-05', hasta: '2026-01-29' }, { desde: '2026-03-02', hasta: '2026-03-11' }], // 25 y 10
      fechaCorte: '2026-12-01',
    });
    assert.deepEqual(r.periodos.map((p) => p.tomados), [25, 10]);
  });

  test.todo('goce que cruza dos periodos: ¿se parte o va completo al primero?');
  test.todo('regímenes 276, 728 y CAS: ¿mismas reglas?');
});

test.describe('Periodos desde la fecha de ingreso', () => {
  test('cada año de servicio es un periodo y el derecho se genera al cumplirlo', () => {
    const ps = M.periodosDesdeIngreso('2023-03-15', '2026-12-12');
    assert.deepEqual(ps.map((p) => p.etiqueta), ['2023-2024', '2024-2025', '2025-2026', '2026-2027']);
    assert.equal(ps[0].fin, '2024-03-14');
    assert.equal(ps[0].disponibleDesde, '2024-03-15');
  });

  test('gozar antes de generar el derecho se marca como ADELANTO', () => {
    const r = M.calcularCuenta({
      fechaIngreso: '2023-03-15', fechaCorte: '2024-02-01',
      goces: [{ desde: '2024-01-10', hasta: '2024-01-11', periodo: '2023-2024', expediente: 'EXP-9' }],
    });
    assert.deepEqual(tipos(r.alertas), ['ADELANTO']);
  });

  test('al cierre de año distingue saldo por gozar y saldo acumulado por más de un año', () => {
    const r = M.calcularCuenta({
      fechaIngreso: '2023-03-15', fechaCorte: '2026-12-12',
      goces: [{ desde: '2024-04-08', hasta: '2024-04-14', periodo: '2023-2024' }], // 7 días
    });
    const resumen = r.alertas.map((a) => `${a.tipo}:${a.periodo}:${a.saldo}`).sort();
    assert.deepEqual(resumen, ['SALDO_ACUMULADO:2023-2024:23', 'SALDO_ACUMULADO:2024-2025:30', 'SALDO_PENDIENTE:2025-2026:30']);
  });

  test.todo('confirmar si el periodo se cuenta desde la fecha de ingreso o por año calendario y cómo se etiqueta');
});

test.describe('Conciliación con el SIGA', () => {
  const laborables = (desde, hasta) => M._fechas.rango(desde, hasta).filter((d) => ![0, 6].includes(M._fechas.diaSemana(d)));

  test('dos semanas de vacaciones en el SIGA sin expediente forman un solo bloque propuesto', () => {
    const diasSiga = laborables('2026-05-04', '2026-05-15').map((fecha) => ({ fecha, tipo: 'VACACIONES' }));
    const r = M.conciliar({ goces: [], diasSiga });
    assert.equal(r.bloquesPropuestos.length, 1);
    assert.deepEqual([r.bloquesPropuestos[0].desde, r.bloquesPropuestos[0].hasta], ['2026-05-04', '2026-05-15']);
    assert.deepEqual(tipos(r.alertas), ['SIGA_SIN_EXPEDIENTE']);
    assert.equal(r.alertas[0].dias.length, 10);
  });

  test('un día del expediente en el que el trabajador marcó asistencia genera alerta', () => {
    const diasSiga = laborables('2026-05-04', '2026-05-15').map((fecha) => ({ fecha, tipo: fecha === '2026-05-13' ? 'ASISTIO' : 'VACACIONES' }));
    const r = M.conciliar({ goces: [{ desde: '2026-05-04', hasta: '2026-05-17', expediente: 'EXP-77' }], diasSiga });
    assert.deepEqual(tipos(r.alertas), ['EXPEDIENTE_CON_ASISTENCIA']);
    assert.equal(r.alertas[0].expediente, 'EXP-77');
  });

  test('un día hábil sin vacaciones entre dos bloques sí los separa', () => {
    const b = M.detectarBloques(['2026-05-04', '2026-05-05', '2026-05-07']);
    assert.equal(b.length, 2);
  });
});
