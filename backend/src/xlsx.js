// Escritor mínimo de libros de Excel (.xlsx), sin dependencias: un .xlsx es un ZIP con archivos XML.
// Alcanza para reportes: textos, números, fórmulas con su resultado, anchos de columna y unos pocos estilos.
import zlib from 'node:zlib';

const ESTILOS = { normal: 0, titulo: 1, cabecera: 2, negrita: 3, celda: 4, centro: 5, alerta: 6, decimal: 7 };
const xml = (s) => String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const columna = (i) => { let s = ''; for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };

/** Celda: texto, número, null o { v: valor, f: fórmula sin "=", e: estilo }. */
function celda(c, fila, col) {
  if (c === null || c === undefined || c === '') return '';
  const { v, f, e = 'normal' } = typeof c === 'object' ? c : { v: c };
  const ref = `r="${columna(col)}${fila}" s="${ESTILOS[e] ?? 0}"`;
  if (f) return `<c ${ref}><f>${xml(f)}</f><v>${Number(v)}</v></c>`;
  if (typeof v === 'number') return `<c ${ref}><v>${v}</v></c>`;
  return `<c ${ref} t="inlineStr"><is><t xml:space="preserve">${xml(v ?? '')}</t></is></c>`;
}

function hoja({ filas, anchos = [], fijar }) {
  const cols = anchos.length ? `<cols>${anchos.map((a, i) => `<col min="${i + 1}" max="${i + 1}" width="${a}" customWidth="1"/>`).join('')}</cols>` : '';
  const panel = fijar ? `<pane ySplit="${fijar}" topLeftCell="A${fijar + 1}" activePane="bottomLeft" state="frozen"/>` : '';
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0" showGridLines="0">${panel}</sheetView></sheetViews>${cols}<sheetData>${
  filas.map((f, i) => `<row r="${i + 1}">${f.map((c, j) => celda(c, i + 1, j)).join('')}</row>`).join('')}</sheetData><pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToHeight="0"/></worksheet>`;
}

const borde = '<border><left style="thin"><color rgb="FFC9D4D8"/></left><right style="thin"><color rgb="FFC9D4D8"/></right><top style="thin"><color rgb="FFC9D4D8"/></top><bottom style="thin"><color rgb="FFC9D4D8"/></bottom><diagonal/></border>';
const HOJA_ESTILOS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<fonts count="5"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="14"/><color rgb="FF17404A"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFA8432F"/><name val="Calibri"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF17404A"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>${borde}</borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="8"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="2" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf numFmtId="0" fontId="4" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf numFmtId="4" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf></cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

function zip(archivos) {
  const partes = []; const indice = []; let pos = 0;
  for (const [nombre, texto] of archivos) {
    const n = Buffer.from(nombre); const datos = Buffer.from(texto, 'utf8'); const comp = zlib.deflateRawSync(datos); const crc = zlib.crc32(datos);
    const comun = Buffer.alloc(26); // versión, banderas, método, hora, fecha, CRC, tamaños, largo del nombre
    comun.writeUInt16LE(20, 0); comun.writeUInt16LE(8, 4); comun.writeUInt16LE(0x21, 8); comun.writeUInt32LE(crc, 10);
    comun.writeUInt32LE(comp.length, 14); comun.writeUInt32LE(datos.length, 18); comun.writeUInt16LE(n.length, 22);
    const local = Buffer.concat([Buffer.from('PK\x03\x04', 'latin1'), comun, n, comp]);
    const fin = Buffer.alloc(14); fin.writeUInt32LE(pos, 10);
    indice.push(Buffer.concat([Buffer.from('PK\x01\x02', 'latin1'), Buffer.from([20, 0]), comun, fin, n]));
    partes.push(local); pos += local.length;
  }
  const central = Buffer.concat(indice); const cierre = Buffer.alloc(22);
  cierre.write('PK\x05\x06', 0, 'latin1'); cierre.writeUInt16LE(archivos.length, 8); cierre.writeUInt16LE(archivos.length, 10);
  cierre.writeUInt32LE(central.length, 12); cierre.writeUInt32LE(pos, 16);
  return Buffer.concat([...partes, central, cierre]);
}

/** hojas: [{ nombre, filas: [[celda]], anchos?: [n], fijar?: filas de cabecera }]. Devuelve un Buffer. */
export function crearXlsx(hojas) {
  const nombre = (h, i) => xml((h.nombre || `Hoja${i + 1}`).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31));
  const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const cab = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  return zip([
    ['[Content_Types].xml', `${cab}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${hojas.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `${cab}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${cab}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${REL}"><sheets>${hojas.map((h, i) => `<sheet name="${nombre(h, i)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${cab}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${hojas.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${hojas.length + 1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', HOJA_ESTILOS],
    ...hojas.map((h, i) => [`xl/worksheets/sheet${i + 1}.xml`, hoja(h)]),
  ]);
}
