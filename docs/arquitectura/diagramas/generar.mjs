// Genera los diagramas formales de la arquitectura (SVG) en esta carpeta. Sin dependencias:
//   node docs/arquitectura/diagramas/generar.mjs
// Para obtener PNG (para Word o diapositivas), con Google Chrome o Microsoft Edge:
//   node docs/arquitectura/diagramas/generar.mjs --png
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const VERSION = 'v0.7.0';
const C = {
  tinta: '#1c2b36', tenue: '#5e6e79', linea: '#7d8b94', acento: '#0f6e6a', acentoOsc: '#0b524f', acentoClaro: '#e3f1ef',
  ext: '#f1f3f5', extBorde: '#8a979f', opc: '#fbf5e8', opcBorde: '#b08a3a', dec: '#fff4dc', decBorde: '#c08a1e', nota: '#fffbea', notaBorde: '#d9c36a',
  siga: '#e6eef7', sigaBorde: '#4f6f94', conf: '#f5efe2', confBorde: '#a08c5b', segu: '#efeaf7', seguBorde: '#6b55a0', blanco: '#ffffff',
};
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const ancho = (s, px) => String(s).length * px * 0.53; // aproximación para fondos de etiquetas

function lienzo(n, w, h, titulo, sub, cuerpo) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="Segoe UI, Arial, sans-serif">
<defs>
  <marker id="f" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="${C.linea}"/></marker>
  <marker id="fa" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="${C.acento}"/></marker>
</defs>
<rect width="${w}" height="${h}" fill="#ffffff"/>
<rect x="0" y="0" width="${w}" height="8" fill="${C.acento}"/>
<text x="60" y="62" font-size="30" font-weight="700" fill="${C.tinta}">${esc(titulo)}</text>
<text x="60" y="94" font-size="17" fill="${C.tenue}">${esc(sub)}</text>
${cuerpo}
<line x1="60" y1="${h - 44}" x2="${w - 60}" y2="${h - 44}" stroke="#dde3e6"/>
<text x="60" y="${h - 20}" font-size="14" fill="${C.tenue}">Sistema de Control Interno de Asistencia · Oficina de Control de Personal · GRED Lambayeque · ${VERSION}</text>
<text x="${w - 60}" y="${h - 20}" font-size="14" fill="${C.tenue}" text-anchor="end">Figura ${n}</text>
</svg>`;
}

const ESTILO = {
  normal: [C.blanco, C.linea, C.tinta], sistema: [C.acento, C.acentoOsc, '#ffffff'], claro: [C.acentoClaro, C.acento, C.tinta], externo: [C.ext, C.extBorde, C.tinta],
  opcional: [C.opc, C.opcBorde, C.tinta], decision: [C.dec, C.decBorde, C.tinta], nota: [C.nota, C.notaBorde, C.tinta], siga: [C.siga, C.sigaBorde, C.tinta],
  conf: [C.conf, C.confBorde, C.tinta], segu: [C.segu, C.seguBorde, C.tinta],
};
/** Caja con estereotipo opcional, título y líneas. */
function caja({ x, y, w, h, titulo, lineas = [], tipo = 'normal', etiqueta, discontinua, tam = 19, alinear = 'centro', marca }) {
  const [fondo, borde, texto] = ESTILO[tipo];
  const cx = alinear === 'centro' ? x + w / 2 : x + 18; const anc = alinear === 'centro' ? 'middle' : 'start';
  const tenue = tipo === 'sistema' ? '#cfe7e4' : C.tenue;
  let yy = y + (etiqueta ? 26 : 8);
  let s = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="${fondo}" stroke="${borde}" stroke-width="${tipo === 'sistema' ? 2 : 1.6}"${discontinua ? ' stroke-dasharray="8 6"' : ''}/>`;
  if (etiqueta) s += `<text x="${cx}" y="${yy}" font-size="13" font-style="italic" fill="${tenue}" text-anchor="${anc}">${esc(etiqueta)}</text>`;
  yy += tam + 10;
  if (titulo) s += `<text x="${cx}" y="${yy}" font-size="${tam}" font-weight="700" fill="${texto}" text-anchor="${anc}">${esc(titulo)}</text>`;
  yy += 6;
  for (const l of lineas) { yy += 21; s += `<text x="${cx}" y="${yy}" font-size="15" fill="${tipo === 'sistema' ? '#ffffff' : (l.startsWith('→') ? C.tenue : texto)}" text-anchor="${anc}">${esc(l)}</text>`; }
  if (marca) s += `<rect x="${x + w - 118}" y="${y - 12}" width="108" height="24" rx="12" fill="${C.acento}"/><text x="${x + w - 64}" y="${y + 5}" font-size="12.5" font-weight="700" fill="#fff" text-anchor="middle">${esc(marca)}</text>`;
  return s;
}
/** Flecha por puntos, con etiqueta opcional (texto o lista de líneas) sobre fondo blanco. */
function flecha(puntos, { texto, en, discontinua, acento, doble } = {}) {
  const d = puntos.map(([x, y], i) => `${i ? 'L' : 'M'}${x},${y}`).join(' ');
  let s = `<path d="${d}" fill="none" stroke="${acento ? C.acento : C.linea}" stroke-width="2"${discontinua ? ' stroke-dasharray="7 6"' : ''} marker-end="url(#${acento ? 'fa' : 'f'})"${doble ? ` marker-start="url(#${acento ? 'fa' : 'f'})"` : ''}/>`;
  if (texto) {
    const lineas = Array.isArray(texto) ? texto : [texto];
    const [a, b] = [puntos[0], puntos.at(-1)];
    const [tx, ty] = en || [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const w = Math.max(...lineas.map((l) => ancho(l, 14))) + 14; const h = lineas.length * 18 + 8;
    s += `<rect x="${tx - w / 2}" y="${ty - h / 2}" width="${w}" height="${h}" rx="4" fill="#ffffff" opacity="0.95"/>`;
    lineas.forEach((l, i) => { s += `<text x="${tx}" y="${ty - h / 2 + 18 + i * 18}" font-size="14" fill="${C.tenue}" text-anchor="middle">${esc(l)}</text>`; });
  }
  return s;
}
function persona(cx, cy, nombre, sub) {
  return `<circle cx="${cx}" cy="${cy - 38}" r="22" fill="${C.acentoClaro}" stroke="${C.acento}" stroke-width="2"/>
<path d="M${cx - 42},${cy + 30} Q${cx - 42},${cy - 12} ${cx},${cy - 12} Q${cx + 42},${cy - 12} ${cx + 42},${cy + 30} Z" fill="${C.acentoClaro}" stroke="${C.acento}" stroke-width="2"/>
${(Array.isArray(nombre) ? nombre : [nombre]).map((n, i) => `<text x="${cx}" y="${cy + 56 + i * 21}" font-size="17" font-weight="700" fill="${C.tinta}" text-anchor="middle">${esc(n)}</text>`).join('')}
${sub ? `<text x="${cx}" y="${cy + 77 + (Array.isArray(nombre) ? (nombre.length - 1) * 21 : 0)}" font-size="13" font-style="italic" fill="${C.tenue}" text-anchor="middle">${esc(sub)}</text>` : ''}`;
}
function cilindro(x, y, w, h, titulo, sub) {
  const r = 14;
  return `<path d="M${x},${y + r} L${x},${y + h - r} A${w / 2},${r} 0 0 0 ${x + w},${y + h - r} L${x + w},${y + r}" fill="${C.acentoClaro}" stroke="${C.acento}" stroke-width="1.8"/>
<ellipse cx="${x + w / 2}" cy="${y + r}" rx="${w / 2}" ry="${r}" fill="#ffffff" stroke="${C.acento}" stroke-width="1.8"/>
<text x="${x + w / 2}" y="${y + h / 2 + 10}" font-size="18" font-weight="700" fill="${C.tinta}" text-anchor="middle">${esc(titulo)}</text>
<text x="${x + w / 2}" y="${y + h / 2 + 32}" font-size="14" fill="${C.tenue}" text-anchor="middle">${esc(sub)}</text>`;
}
function leyenda(x, y, items) {
  let s = `<text x="${x}" y="${y}" font-size="14" font-weight="700" fill="${C.tinta}">Leyenda</text>`;
  items.forEach(([tipo, texto], i) => {
    const yy = y + 16 + i * 28;
    if (tipo === 'flecha') s += `<line x1="${x}" y1="${yy + 9}" x2="${x + 44}" y2="${yy + 9}" stroke="${C.linea}" stroke-width="2" marker-end="url(#f)"/>`;
    else if (tipo === 'manual') s += `<line x1="${x}" y1="${yy + 9}" x2="${x + 44}" y2="${yy + 9}" stroke="${C.linea}" stroke-width="2" stroke-dasharray="7 6" marker-end="url(#f)"/>`;
    else { const [f, b] = ESTILO[tipo]; s += `<rect x="${x}" y="${yy}" width="44" height="18" rx="4" fill="${f}" stroke="${b}"${tipo === 'opcional' ? ' stroke-dasharray="6 4"' : ''}/>`; }
    s += `<text x="${x + 56}" y="${yy + 14}" font-size="14" fill="${C.tenue}">${esc(texto)}</text>`;
  });
  return s;
}

const FIG = {};

// ---------- Figura 1: problema y solución ----------
FIG['01-problema-y-solucion'] = () => {
  const filas = [
    ['Cálculo del día', 'Última marca menos la primera', 'Pares entrada–salida dentro del horario del grupo'],
    ['Refrigerio y salidas en la jornada', 'Se cuentan como tiempo trabajado', 'Se descuentan'],
    ['Feriados', 'Se cobran como horas por recuperar', 'No generan deuda'],
    ['Vacaciones y descansos médicos', 'Se cobran (llegan como marca manual)', 'Se reconocen por el motivo o el expediente'],
    ['Días con una sola marca', 'Se cobran completos', 'Quedan "por revisar": decide la responsable'],
    ['Motivos de las marcas manuales', 'Texto libre', 'Catálogo por palabra clave'],
    ['Grupos de trabajadores', 'No los distingue', 'Reglas por grupo: oficina, limpieza…'],
    ['Tardanza', 'Se tapa quedándose más tarde', 'Se descuenta; el tiempo extra no compensa'],
    ['Correcciones', 'No hay dónde registrarlas', 'Ajustes y papeletas con sustento; historial protegido'],
  ];
  const x0 = 60, y0 = 140, w = [400, 500, 580], hf = 52;
  let s = `<rect x="${x0}" y="${y0}" width="${w[0]}" height="56" fill="${C.tinta}"/><rect x="${x0 + w[0]}" y="${y0}" width="${w[1]}" height="56" fill="${C.extBorde}"/><rect x="${x0 + w[0] + w[1]}" y="${y0}" width="${w[2]}" height="56" fill="${C.acento}"/>`;
  [['Situación', x0], ['SIGA Regional (hoy)', x0 + w[0]], ['Con el Sistema de Control Interno', x0 + w[0] + w[1]]].forEach(([t, x]) => { s += `<text x="${x + 20}" y="${y0 + 36}" font-size="19" font-weight="700" fill="#fff">${esc(t)}</text>`; });
  filas.forEach((f, i) => {
    const y = y0 + 56 + i * hf;
    s += `<rect x="${x0}" y="${y}" width="${w[0] + w[1] + w[2]}" height="${hf}" fill="${i % 2 ? '#ffffff' : '#f6f8f9'}"/>`;
    s += `<text x="${x0 + 20}" y="${y + 33}" font-size="17" font-weight="600" fill="${C.tinta}">${esc(f[0])}</text>`;
    s += `<text x="${x0 + w[0] + 20}" y="${y + 33}" font-size="17" fill="#93301a">✗  ${esc(f[1])}</text>`;
    s += `<text x="${x0 + w[0] + w[1] + 20}" y="${y + 33}" font-size="17" fill="${C.acentoOsc}">✓  ${esc(f[2])}</text>`;
  });
  const yb = y0 + 56 + filas.length * hf;
  s += `<rect x="${x0}" y="${y0}" width="${w[0] + w[1] + w[2]}" height="${yb - y0}" fill="none" stroke="#c9d3d8"/>`;
  const yc = yb + 40;
  s += caja({ x: 60, y: yc, w: 720, h: 110, tipo: 'claro', titulo: 'Caso medido (datos reales anonimizados)', lineas: ['Trabajador de limpieza: 454 h por recuperar según el SIGA;', '96 h con las reglas de su grupo.'], alinear: 'izq' });
  s += caja({ x: 820, y: yc, w: 720, h: 110, tipo: 'claro', titulo: 'Demostración (7 trabajadores ficticios, ene–oct 2026)', lineas: ['SIGA: 1 441,6 h · Sistema: 332,5 h. Cada hora de diferencia se', 'explica por su causa y la suma cuadra al minuto.'], alinear: 'izq' });
  return lienzo(1, 1600, yc + 190, 'Por qué el sistema: el SIGA calcula mal las horas por recuperar',
    'El SIGA no se puede modificar. El sistema lee sus reportes y vuelve a calcular con las reglas de la oficina.', s);
};

// ---------- Figura 2: contexto ----------
FIG['02-contexto'] = () => {
  let s = '';
  s += caja({ x: 90, y: 150, w: 260, h: 110, tipo: 'externo', etiqueta: '[Dispositivo]', titulo: 'Biométrico', lineas: ['Registra entradas y salidas'] });
  s += caja({ x: 560, y: 130, w: 480, h: 150, tipo: 'externo', etiqueta: '[Sistema externo · solo lectura]', titulo: 'SIGA Regional', lineas: ['Guarda las marcas y calcula las horas.', 'Cálculo con errores; nadie lo puede modificar.'] });
  s += flecha([[350, 205], [556, 205]], { texto: 'marcas' });
  s += caja({ x: 500, y: 420, w: 600, h: 210, tipo: 'sistema', etiqueta: '[Aplicación web local · Node.js + SQLite]', titulo: 'Sistema de Control Interno de Asistencia',
    lineas: ['Calcula la asistencia con las reglas de cada grupo,', 'concilia con el SIGA, controla la puntualidad', 'y guarda cada decisión con su sustento.'], tam: 22 });
  s += flecha([[800, 280], [800, 416]], { texto: ['Reportes .xls exportados a mano', '(marcaciones y horas) · una sola dirección'], en: [800, 348] });
  s += persona(150, 470, ['Responsable de', 'Control de Personal'], '[Usuaria única]');
  s += flecha([[230, 500], [496, 500]], { texto: ['Importa, revisa, ajusta,', 'registra papeletas', 'y emite reportes'], en: [365, 450] });
  s += persona(1410, 190, 'Jefe inmediato', '[Firma papeletas]');
  s += flecha([[1350, 260], [1104, 440]], { texto: ['Papeleta firmada', '(la registra la responsable)'], discontinua: true, en: [1240, 345] });
  s += caja({ x: 1280, y: 440, w: 260, h: 110, tipo: 'externo', etiqueta: '[Sistema externo]', titulo: 'SISGEDO', lineas: ['Trámite documentario'] });
  s += flecha([[1280, 495], [1104, 495]], { texto: ['N.° de expediente', 'como sustento'], discontinua: true, en: [1192, 530] });
  s += caja({ x: 1280, y: 620, w: 260, h: 110, tipo: 'externo', etiqueta: '[Fuente manual]', titulo: 'Planillas / AIRHSP', lineas: ['Remuneraciones'] });
  s += flecha([[1280, 675], [1104, 600]], { texto: ['Sueldo (referencial,', 'módulo Descuentos)'], discontinua: true, en: [1190, 668] });
  s += persona(640, 800, 'Trabajador', '[Recibe el memorando]');
  s += flecha([[680, 630], [650, 735]], { texto: 'Memorando por tardanzas (impreso)', en: [520, 688] });
  s += caja({ x: 880, y: 760, w: 330, h: 110, tipo: 'externo', etiqueta: '[Destinatario]', titulo: 'Jefatura y planillas', lineas: ['Reportes en Excel y CSV'] });
  s += flecha([[960, 630], [1030, 756]], { texto: 'Reportes', en: [1010, 690] });
  s += leyenda(60, 720, [['flecha', 'Uso o flujo de datos'], ['manual', 'Paso manual, sin integración'], ['sistema', 'El sistema'], ['externo', 'Persona o sistema externo (no se modifica)']]);
  return lienzo(2, 1600, 960, 'Diagrama de contexto (modelo C4, nivel 1)', 'Quién usa el sistema y con qué otros sistemas se relaciona. La integración con el SIGA es en una sola dirección.', s);
};

// ---------- Figura 3: contenedores y despliegue ----------
FIG['03-contenedores-y-despliegue'] = () => {
  let s = `<rect x="300" y="160" width="1010" height="720" rx="14" fill="#fafbfb" stroke="${C.linea}" stroke-width="1.6" stroke-dasharray="10 7"/>
<text x="322" y="192" font-size="16" font-weight="700" fill="${C.tinta}">PC de la oficina · Windows sin permisos de administrador · sin Docker · sin nube</text>`;
  s += persona(150, 400, 'Responsable', '[Usuaria única]');
  s += caja({ x: 60, y: 560, w: 200, h: 120, tipo: 'externo', etiqueta: '[Archivos]', titulo: 'Reportes .xls', lineas: ['descargados del SIGA'] });
  s += caja({ x: 340, y: 230, w: 400, h: 170, tipo: 'claro', etiqueta: '[Contenedor · React 19 compilado]', titulo: 'Interfaz en el navegador', lineas: ['Edge o Chrome · 15 pantallas', 'el menú muestra solo los módulos activos'] });
  s += flecha([[250, 390], [336, 330]], { texto: 'usa' });
  s += flecha([[260, 600], [380, 404]]);
  s += `<text x="160" y="705" font-size="14" fill="${C.tenue}" text-anchor="middle">se suben al importar</text>`;
  s += caja({ x: 800, y: 230, w: 480, h: 170, tipo: 'externo', etiqueta: '[Herramientas · Windows .bat + cli.js]', titulo: 'Instalación y mantenimiento',
    lineas: ['instalar.bat · actualizar.bat · restaurar.bat', 'cli.js: crear-usuario, respaldar, restaurar,', 'verificar-auditoria, exportar-anonimizado'] });
  s += caja({ x: 340, y: 480, w: 940, h: 250, tipo: 'sistema', etiqueta: '[Contenedor · proceso Node.js 22 · node:http, sin dependencias de terceros]', titulo: 'Servidor de aplicación' });
  s += caja({ x: 365, y: 570, w: 280, h: 135, tipo: 'normal', titulo: 'API REST', lineas: ['71 endpoints /api', 'sesión obligatoria', 'control de módulos (403)'], tam: 17 });
  s += caja({ x: 670, y: 570, w: 280, h: 135, tipo: 'normal', titulo: 'Módulos de negocio', lineas: ['14 módulos, 4 opcionales', 'motores de reglas', 'como funciones puras'], tam: 17 });
  s += caja({ x: 975, y: 570, w: 280, h: 135, tipo: 'normal', titulo: 'Tareas internas', lineas: ['respaldo diario', 'migraciones con', 'respaldo previo'], tam: 17 });
  s += flecha([[540, 400], [540, 476]], { texto: 'HTTP + JSON · solo 127.0.0.1 · cookie HttpOnly', en: [760, 438], doble: true });
  s += flecha([[1040, 400], [1040, 476]], { discontinua: true });
  s += cilindro(400, 760, 300, 100, 'asistencia.sqlite', '18 tablas · 7 migraciones');
  s += flecha([[550, 730], [550, 756]]);
  s += caja({ x: 800, y: 765, w: 260, h: 90, tipo: 'claro', titulo: 'respaldos/', lineas: ['30 copias diarias'], tam: 17 });
  s += flecha([[1100, 730], [930, 761]], { texto: 'VACUUM INTO', en: [1110, 748] });
  s += caja({ x: 1370, y: 770, w: 200, h: 90, tipo: 'externo', titulo: 'Copia semanal', lineas: ['fuera de la PC (USB)'], tam: 17 });
  s += flecha([[1060, 815], [1366, 815]], { texto: 'recomendado', discontinua: true, en: [1213, 815] });
  s += caja({ x: 1350, y: 230, w: 220, h: 360, tipo: 'nota', titulo: 'Restricciones', tam: 17, alinear: 'izq',
    lineas: ['Ley N.° 29733: los datos', 'personales no salen', 'de esta PC.', '', 'Escucha solo en', '127.0.0.1 (un usuario).', '', 'Sin Docker: su licencia', 'exige pago a entidades', 'públicas.', '', 'Sin servicios en la nube.'] });
  return lienzo(3, 1600, 960, 'Contenedores y despliegue (modelo C4, nivel 2)', 'Todo corre en una sola PC de la oficina: navegador, servidor Node.js y base SQLite, sin instalar servicios ni pedir administrador.', s);
};

// ---------- Figura 4: módulos ----------
FIG['04-modulos'] = () => {
  let s = caja({ x: 60, y: 130, w: 1480, h: 90, tipo: 'sistema', titulo: 'API REST · enrutador.js + rutas.js (71 endpoints)', lineas: ['toda ruta exige sesión · la de un módulo apagado responde 403 (ADR-012)'], tam: 20 });
  s += `<rect x="60" y="250" width="1480" height="330" rx="12" fill="#f7f9f9" stroke="#d3dcdf"/><text x="80" y="278" font-size="16" font-weight="700" fill="${C.tinta}">Núcleo · lo que la oficina usa todos los días</text>`;
  const nucleo = [
    ['seguridad', ['Inicio de sesión (scrypt)', 'sesión que vence a las 8 h']], ['personal', ['Padrón y grupo de control', 'de cada trabajador']],
    ['reglas', ['Grupos, horarios, feriados,', 'motivos, parámetros, módulos']], ['importacion', ['Lee 3 formatos del SIGA, reemplaza', 'por rango y detecta cambios', '→ personal']],
    ['asistencia', ['motor.js: cálculo diario puro;', 'tardanza, por regularizar, ajustes', '→ reglas, vacaciones, papeletas']], ['incidencias', ['Días por revisar y motivos', 'de marcas manuales', '→ reglas']],
    ['reportes', ['Inicio, comparación con el SIGA,', 'CSV para Excel', '→ asistencia, vacaciones']], ['auditoria', ['Historial encadenado SHA-256,', 'en la misma transacción', '← todos los módulos']],
  ];
  nucleo.forEach(([t, l], i) => { s += caja({ x: 80 + (i % 4) * 365, y: 295 + Math.floor(i / 4) * 140, w: 345, h: 125, titulo: t, lineas: l, tam: 18 }); });
  s += `<rect x="60" y="610" width="720" height="210" rx="12" fill="#f7f9f9" stroke="#d3dcdf"/><text x="80" y="638" font-size="16" font-weight="700" fill="${C.tinta}">Conciliación entre fuentes</text>`;
  s += caja({ x: 80, y: 655, w: 330, h: 145, tipo: 'claro', titulo: 'vacaciones', lineas: ['Goces con expediente, saldos', 'por periodo, avisos, Excel', '→ reglas'], tam: 18 });
  s += caja({ x: 430, y: 655, w: 330, h: 145, tipo: 'claro', titulo: 'calidad', lineas: ['Diferencia con el SIGA por causa', '(cuadra al minuto), indicadores', '→ asistencia, reglas'], tam: 18 });
  s += `<rect x="820" y="610" width="720" height="210" rx="12" fill="#fffcf4" stroke="${C.opcBorde}" stroke-dasharray="9 6"/><text x="840" y="638" font-size="16" font-weight="700" fill="${C.tinta}">Opcionales · se activan u ocultan (ADR-012)</text>`;
  [['papeletas', ['Permisos y', 'saldo del mes', '→ asistencia']], ['llamados', ['Memorando con', '3 tardanzas', '→ asistencia']], ['descuentos', ['Monto referencial', '(apagado)', '→ asistencia']], ['panel', ['Diario, semanal', 'y mensual', '→ los tres']]]
    .forEach(([t, l], i) => { s += caja({ x: 840 + i * 172, y: 655, w: 160, h: 145, tipo: 'opcional', titulo: t, lineas: l, tam: 17 }); });
  s += caja({ x: 60, y: 860, w: 1480, h: 100, tipo: 'externo', titulo: 'Persistencia y operación',
    lineas: ['db/: SQLite en producción (MySQL opcional) · esquema v1 congelado + migraciones 2–7 · respaldo.js · restaurar.js · xlsx.js (Excel sin dependencias)'], tam: 18 });
  for (const x of [420, 1180]) s += flecha([[x, 220], [x, 246]]);
  s += flecha([[800, 824], [800, 856]]);
  s += `<text x="60" y="${990}" font-size="14" fill="${C.tenue}">→ indica de qué otros módulos toma datos. Cada módulo vive en backend/src/modulos/&lt;nombre&gt;/; los cálculos están en motor.js, sin acceso a la base, y se prueban solos.</text>`;
  return lienzo(4, 1600, 1060, 'Módulos del servidor (modelo C4, nivel 3)', 'Monolito modular: un solo programa y una sola base, dividido en 14 módulos con responsabilidades separadas (ADR-001).', s);
};

// ---------- Figura 5: modelo de datos ----------
FIG['05-modelo-de-datos'] = () => {
  const tabla = (x, y, w, nombre, cols, tipo) => {
    const [f, b] = ESTILO[tipo]; const h = 40 + cols.length * 23 + 10;
    let s = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="#ffffff" stroke="${b}" stroke-width="1.6"/><path d="M${x},${y + 8} Q${x},${y} ${x + 8},${y} L${x + w - 8},${y} Q${x + w},${y} ${x + w},${y + 8} L${x + w},${y + 38} L${x},${y + 38} Z" fill="${f}" stroke="${b}" stroke-width="1.6"/>`;
    s += `<text x="${x + 14}" y="${y + 26}" font-size="17" font-weight="700" fill="${C.tinta}">${esc(nombre)}</text>`;
    cols.forEach((c, i) => {
      const pk = c.startsWith('PK '), fk = c.startsWith('FK ');
      s += `<text x="${x + 14}" y="${y + 62 + i * 23}" font-size="14.5" fill="${pk ? C.tinta : C.tenue}"${pk ? ' font-weight="700"' : ''}>${pk ? '🔑 ' : fk ? '↗ ' : '· '}${esc(c.replace(/^(PK|FK) /, ''))}</text>`;
    });
    return { s, x, y, w, h };
  };
  const T = {};
  const add = (k, ...a) => { T[k] = tabla(...a); };
  add('importacion', 60, 140, 270, 'importacion', ['PK id', 'FK dni', 'archivo · tipo', 'desde · hasta', 'agregadas · eliminadas'], 'siga');
  add('marcacion', 60, 350, 270, 'marcacion', ['PK id', 'FK dni', 'fecha · hora', 'manual · motivo', 'FK importacion_id'], 'siga');
  add('cambio', 60, 560, 270, 'cambio_importacion', ['PK id', 'FK importacion_id', 'FK dni', 'fecha · hora · accion'], 'siga');
  add('dia_siga', 60, 750, 270, 'dia_siga', ['PK dni · fecha', 'laborado_min', 'por_recuperar_min'], 'siga');
  add('grupo', 665, 120, 270, 'grupo_control', ['PK codigo', 'entrada · salida', 'jornada · tolerancia', 'refrigerio', 'días laborables · fin de semana'], 'conf');
  add('trabajador', 665, 420, 270, 'trabajador', ['PK dni', 'nombres', 'FK grupo', 'situacion_laboral · estado', 'fecha_ingreso'], 'claro');
  add('ajuste', 1000, 120, 270, 'ajuste_dia', ['PK dni · fecha', 'tipo · nota (sustento)', 'marcas_firma'], 'claro');
  add('papeleta', 1000, 300, 270, 'papeleta', ['PK id', 'FK dni', 'fecha · tipo · desde · hasta', 'a_cuenta · autoriza', 'anulada · motivo'], 'claro');
  add('regul', 1000, 520, 270, 'regularizacion', ['PK dni · mes', 'decision · nota'], 'claro');
  add('goce', 1310, 120, 250, 'goce_vacacional', ['PK id', 'FK dni', 'periodo · desde · hasta', 'expediente · origen'], 'claro');
  add('llamado', 1310, 320, 250, 'llamado_atencion', ['PK id', 'FK dni', 'mes · numero', 'tardanzas · estado'], 'claro');
  add('sueldo', 1310, 520, 250, 'trabajador_sueldo', ['PK id', 'FK dni', 'monto · vigente_desde'], 'claro');
  const abajo = [['feriado', ['PK fecha', 'descripcion'], 'conf'], ['motivo_regla', ['palabra', 'categoria · justifica'], 'conf'], ['parametro', ['PK clave', 'valor'], 'conf'],
    ['usuario', ['usuario', 'clave_hash (scrypt)'], 'segu'], ['auditoria', ['ts · usuario · accion', 'hash_previo · hash'], 'segu'], ['esquema_version', ['PK version', 'aplicada_en'], 'segu']];
  abajo.forEach(([n, c, t], i) => add(n, 560 + i * 172, 800, 165, n, c, t));
  let s = '';
  const rel = (a, b, puntos, txt) => { s += `<path d="${puntos.map(([x, y], i) => `${i ? 'L' : 'M'}${x},${y}`).join(' ')}" fill="none" stroke="${C.linea}" stroke-width="1.8"/>`;
    if (txt) { const [x, y] = puntos.at(-1); s += `<text x="${x + txt[0]}" y="${y + txt[1]}" font-size="14" font-weight="700" fill="${C.tenue}">N</text>`; } };
  const tr = T.trabajador; const ym = tr.y + 70;
  rel(0, 0, [[tr.x + tr.w / 2, tr.y], [tr.x + tr.w / 2, T.grupo.y + T.grupo.h]], null);
  s += `<text x="${tr.x + tr.w / 2 + 8}" y="${tr.y - 10}" font-size="14" font-weight="700" fill="${C.tenue}">N</text><text x="${tr.x + tr.w / 2 + 8}" y="${T.grupo.y + T.grupo.h + 18}" font-size="14" font-weight="700" fill="${C.tenue}">1</text>`;
  // izquierda: bus vertical en x=500
  for (const k of ['importacion', 'marcacion', 'cambio', 'dia_siga']) { const t = T[k]; rel(0, 0, [[500, t.y + 50], [t.x + t.w, t.y + 50]], [6, -6]); }
  rel(0, 0, [[tr.x, ym], [500, ym]], null); s += `<path d="M500,${T.importacion.y + 50} L500,${T.dia_siga.y + 50}" stroke="${C.linea}" stroke-width="1.8"/>`;
  s += `<text x="${tr.x - 18}" y="${ym - 8}" font-size="14" font-weight="700" fill="${C.tenue}">1</text>`;
  // derecha: bus vertical en x=975 y en x=1290
  for (const k of ['ajuste', 'papeleta', 'regul']) { const t = T[k]; rel(0, 0, [[975, t.y + 50], [t.x, t.y + 50]], [-16, -6]); }
  for (const k of ['goce', 'llamado', 'sueldo']) { const t = T[k]; rel(0, 0, [[1290, t.y + 60], [t.x, t.y + 60]], [-16, -6]); }
  s += `<path d="M${tr.x + tr.w},${ym} L975,${ym} M975,${T.ajuste.y + 50} L975,${T.regul.y + 50} M975,${ym + 40} L1290,${ym + 40} M1290,${T.goce.y + 60} L1290,${T.sueldo.y + 60}" stroke="${C.linea}" stroke-width="1.8" fill="none"/>`;
  s += `<text x="${tr.x + tr.w + 8}" y="${ym - 8}" font-size="14" font-weight="700" fill="${C.tenue}">1</text>`;
  // importación -> marcas y cambios
  s += `<path d="M75,${T.importacion.y + T.importacion.h} L75,${T.marcacion.y}" stroke="${C.sigaBorde}" stroke-width="1.8" stroke-dasharray="5 4"/><path d="M45,${T.importacion.y + 30} L40,${T.importacion.y + 30} L40,${T.cambio.y + 30} L60,${T.cambio.y + 30}" stroke="${C.sigaBorde}" stroke-width="1.8" stroke-dasharray="5 4" fill="none"/>`;
  s += Object.values(T).map((t) => t.s).join('');
  s += leyenda(60, 930, [['siga', 'Datos leídos del SIGA (se reemplazan al reimportar)'], ['claro', 'Padrón y decisiones de la responsable (nunca las pisa una importación)']]);
  s += leyenda(760, 930, [['conf', 'Reglas y configuración'], ['segu', 'Seguridad y trazabilidad']]).replace('>Leyenda<', '><');
  s += `<text x="1100" y="${960}" font-size="14" fill="${C.tenue}">🔑 clave primaria · ↗ referencia a otra tabla · N: muchas filas por trabajador</text>`;
  return lienzo(5, 1600, 1060, 'Modelo de datos (18 tablas)', 'Las marcas del SIGA y las decisiones de la responsable se guardan por separado: reimportar nunca borra un ajuste, una papeleta ni un goce.', s);
};

// ---------- Figura 6: flujo del cálculo ----------
FIG['06-flujo-del-calculo'] = () => {
  const W = 225, G = 30, x0 = 50;
  const fila1 = [
    ['normal', '1. Marcas del día', ['del reporte del SIGA', '(biométricas y manuales)']],
    ['normal', '2. Depurar', ['marcas repetidas en', 'menos de 60 s = una']],
    ['decision', '3. ¿Justificado?', ['motivo que justifica', 'el día completo']],
    ['decision', '4. ¿Feriado o', ['día no laborable?', '']],
    ['decision', '5. ¿Sin marcas', ['o número impar?', '']],
    ['normal', '6. Emparejar', ['entrada–salida;', 'descontar refrigerio']],
  ];
  let s = '';
  fila1.forEach(([t, ti, l], i) => { s += caja({ x: x0 + i * (W + G), y: 150, w: W, h: 140, tipo: t, titulo: ti, lineas: l, tam: 18 }); if (i) s += flecha([[x0 + i * (W + G) - G, 220], [x0 + i * (W + G) - 2, 220]]); });
  const salidas = [[2, 'Día justificado', ['vacaciones, descanso', 'médico: sin deuda']], [3, 'Sin deuda', ['feriado o', 'descanso']], [4, 'Por revisar', ['decide la responsable', '(o goce con expediente)']]];
  for (const [i, t, l] of salidas) { const x = x0 + i * (W + G); s += flecha([[x + W / 2, 290], [x + W / 2, 346]], { texto: 'sí', en: [x + W / 2 + 18, 318] }); s += caja({ x: x + 10, y: 350, w: W - 20, h: 110, tipo: 'externo', titulo: t, lineas: l, tam: 16 }); }
  const fila2 = [
    ['claro', '7. Recortar al horario', ['solo cuenta el tiempo', 'dentro del horario;', 'tolerancia perdonada'], 'v0.7.0'],
    ['claro', '8. Repartir la deuda', ['tardanza → se descuenta', 'salida antes → por regularizar', 'quedarse > 60 min → aviso'], 'v0.7.0'],
    ['opcional', '9. Papeletas', ['permiso con goce, a recuperar', 'o a descontar; permanencia;', 'recuperación'], 'opcional'],
    ['normal', '10. Ajustes', ['justificar, falta o', 'compensación, siempre', 'con sustento']],
    ['normal', '11. Saldo del mes', ['a descontar, por recuperar,', 'sin decidir; al cierre', 'se descuenta lo pendiente']],
  ];
  const y2 = 560;
  s += flecha([[x0 + 5 * (W + G) + W / 2, 290], [x0 + 5 * (W + G) + W / 2, 500], [x0 + W / 2, 500], [x0 + W / 2, y2 - 4]], { texto: 'no: el día se calcula', en: [x0 + 3 * (W + G), 500] });
  fila2.forEach(([t, ti, l, m], i) => { s += caja({ x: x0 + i * (W + G), y: y2, w: W, h: 160, tipo: t, titulo: ti, lineas: l, tam: 17, marca: m, discontinua: t === 'opcional' }); if (i) s += flecha([[x0 + i * (W + G) - G, y2 + 80], [x0 + i * (W + G) - 2, y2 + 80]]); });
  const xs = x0 + 5 * (W + G);
  const usos = [['Descuento referencial', 'opcional'], ['Llamado de atención', 'opcional'], ['Panel de puntualidad', 'opcional'], ['Conciliación con el SIGA', 'claro']];
  usos.forEach(([t, tipo], i) => { s += caja({ x: xs, y: y2 - 40 + i * 62, w: W, h: 50, tipo, titulo: t, tam: 15, discontinua: tipo === 'opcional' }); });
  s += flecha([[xs - G, y2 + 80], [xs - 2, y2 + 80]]);
  s += caja({ x: 50, y: 800, w: 1480, h: 120, tipo: 'nota', alinear: 'izq', titulo: 'El cálculo no se guarda: se hace al consultar', tam: 17,
    lineas: ['Cambiar una regla (horario, tolerancia, margen) actualiza todos los días al instante. Solo se calculan los días que cubre alguna importación.', 'Los pasos 1 a 8 son funciones puras (motor.js) y tienen pruebas propias; las papeletas y los ajustes se superponen sin tocar las marcas del SIGA.'] });
  s += leyenda(50, 960, [['decision', 'Decisión'], ['externo', 'Resultado sin cálculo de horas']]);
  s += leyenda(520, 960, [['claro', 'Regla de puntualidad (v0.7.0, ADR-013)'], ['opcional', 'Módulo opcional (ADR-012)']]).replace('>Leyenda<', '><');
  return lienzo(6, 1600, 1080, 'Cómo se calcula un día y el saldo del mes', 'Del reporte del SIGA a las horas por recuperar, la tardanza a descontar y los avisos, con las reglas de cada grupo.', s);
};

// ---------- Figura 7: integridad y protección de datos ----------
FIG['07-integridad-y-seguridad'] = () => {
  const filas = [
    ['Datos personales', 'Ley N.° 29733 y D. S. 016-2024-JUS', ['Los datos no salen de la PC: el servidor escucha solo en 127.0.0.1; sin nube ni Docker.', 'Para desarrollar hay una copia anonimizada; sueldos, expedientes y papeletas no se copian.']],
    ['Acceso', 'una sola usuaria', ['Contraseña guardada con scrypt y sal; la sesión vence a las 8 horas.', 'Cookie HttpOnly y SameSite=Strict; sin sesión la API responde 401, y un módulo apagado, 403.']],
    ['Trazabilidad', 'historial encadenado (ADR-011)', ['Cada registro lleva un sello SHA-256 que incluye el del anterior; la base impide cambiarlo o borrarlo.', 'La verificación compara también con los respaldos: una alteración se nota y se sabe desde dónde.']],
    ['Disponibilidad', 'respaldos (ADR-008)', ['Respaldo diario con 30 copias, y otro automático antes de cada actualización de la base.', 'La restauración se verifica y guarda la base anterior por si hay que deshacerla.']],
    ['Exactitud', 'reglas probadas', ['El SIGA solo se lee y las marcas originales no se tocan; ajustes y papeletas van aparte, con sustento.', 'La diferencia con el SIGA se explica por causa y cuadra al minuto; 150 pruebas automáticas (97 % de las líneas).']],
  ];
  let s = '';
  filas.forEach(([t, sub, l], i) => {
    const y = 140 + i * 142;
    s += caja({ x: 60, y, w: 360, h: 120, tipo: 'sistema', titulo: t, lineas: [sub], tam: 22 });
    s += caja({ x: 440, y, w: 1100, h: 120, tipo: 'normal', alinear: 'izq', lineas: l, tam: 1 });
  });
  return lienzo(7, 1600, 900, 'Protección de los datos e integridad', 'Cinco controles que responden a las restricciones de la oficina y a la Ley de Protección de Datos Personales.', s);
};

const soloPng = process.argv.includes('--png');
const nombres = Object.keys(FIG);
for (const n of nombres) fs.writeFileSync(path.join(AQUI, `${n}.svg`), FIG[n]());
console.log(`${nombres.length} diagramas SVG en ${AQUI}`);
if (soloPng) {
  // Chrome primero: en algunas PC, Edge sin interfaz no escribe la captura
  const edge = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find((p) => fs.existsSync(p));
  if (!edge) { console.error('No se encontró Chrome ni Edge para generar los PNG'); process.exit(1); }
  const perfil = fs.mkdtempSync(path.join(os.tmpdir(), 'edge-diagramas-')); // perfil aparte: no interfiere con un Edge abierto
  for (const n of nombres) {
    const svgTxt = fs.readFileSync(path.join(AQUI, `${n}.svg`), 'utf8');
    const [, w, h] = svgTxt.match(/width="(\d+)" height="(\d+)"/);
    const html = path.join(AQUI, `${n}.tmp.html`);
    fs.writeFileSync(html, `<!doctype html><html><body style="margin:0">${svgTxt}</body></html>`);
    execFileSync(edge, ['--headless=new', '--disable-gpu', `--user-data-dir=${perfil}`, '--no-first-run', '--hide-scrollbars', '--force-device-scale-factor=2', `--window-size=${w},${h}`,
      `--screenshot=${path.join(AQUI, `${n}.png`)}`, pathToFileURL(html).href], { stdio: 'ignore' });
    fs.rmSync(html);
  }
  try { fs.rmSync(perfil, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 }); } catch { /* Edge puede tardar en soltar su perfil temporal */ }
  console.log('PNG generados (al doble de resolución).');
}
