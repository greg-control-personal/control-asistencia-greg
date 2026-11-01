import { segundos } from '../util.js';

const INI = 4 * 60, FIN = 21 * 60, ANCHO = FIN - INI; // escala de 04:00 a 21:00, en minutos
const x = (min) => ((Math.min(Math.max(min, INI), FIN) - INI) / ANCHO) * 100;
const minDe = (h) => segundos(h) / 60;
const hhmm = (h) => h.slice(0, 5);

/**
 * Dibuja el día: franja del horario esperado, tramos de presencia (entrada-salida) y cada marca.
 * Si el día no se puede emparejar (marcas impares), solo se dibujan las marcas.
 */
export function LineaTiempo({ marcas, grupo, laborable, emparejable, conEscala }) {
  const pares = [];
  if (emparejable) for (let i = 0; i + 1 < marcas.length; i += 2) pares.push([minDe(marcas[i].hora), minDe(marcas[i + 1].hora)]);
  const titulo = marcas.length ? marcas.map((m) => hhmm(m.hora) + (m.manual ? ' (manual)' : '')).join(', ') : 'Sin marcas';
  return (
    <svg className="linea" viewBox="0 0 100 10" preserveAspectRatio="none" role="img" aria-label={titulo}>
      <title>{titulo}</title>
      {[6, 8, 10, 12, 14, 16, 18, 20].map((h) => <line key={h} className="linea-hora" x1={x(h * 60)} x2={x(h * 60)} y1="0" y2="10" />)}
      {grupo && laborable && (
        <rect className="linea-horario" x={x(minDe(grupo.entrada))} width={x(minDe(grupo.salida)) - x(minDe(grupo.entrada))} y="2.5" height="5" />
      )}
      {grupo && laborable && grupo.refrigerio_min > 0 && grupo.refrigerio_ini && (
        <rect className="linea-refrigerio" x={x(minDe(grupo.refrigerio_ini))} width={x(minDe(grupo.refrigerio_fin)) - x(minDe(grupo.refrigerio_ini))} y="2.5" height="5" />
      )}
      {pares.map(([a, b], i) => <rect key={i} className="linea-presencia" x={x(a)} width={Math.max(x(b) - x(a), 0.3)} y="3.5" height="3" rx="0.4" />)}
      {marcas.map((m, i) => (
        <line key={i} className={m.manual ? 'linea-marca linea-manual' : emparejable ? 'linea-marca' : 'linea-marca linea-suelta'}
          x1={x(minDe(m.hora))} x2={x(minDe(m.hora))} y1="1" y2="9" vectorEffect="non-scaling-stroke" />
      ))}
    </svg>
  );
}

export function EscalaHoras() {
  return (
    <div className="escala" aria-hidden="true">
      {[6, 8, 10, 12, 14, 16, 18, 20].map((h) => <span key={h} style={{ left: `${x(h * 60)}%` }}>{h}:00</span>)}
    </div>
  );
}
