"""Escritura del libro Excel de comparación (prototipo)."""
from collections import Counter
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.table import Table, TableStyleInfo
from calculo import DIAS, categoria_motivo
from reglas import GRUPOS, FERIADOS, PARAMETROS_GENERALES

F = "Arial"
H1 = Font(name=F, bold=True, size=14, color="1F3B73")
B = Font(name=F, bold=True)
N = Font(name=F)
NOTA = Font(name=F, italic=True, size=9, color="555555")
AZUL = Font(name=F, color="0000FF")
HDR_FILL = PatternFill("solid", fgColor="1F3B73")
HDR_FONT = Font(name=F, bold=True, color="FFFFFF")
THIN = Side(style="thin", color="BFBFBF")
BOX = Border(left=THIN, right=THIN, top=THIN, bottom=THIN)
HORA = '[h]:mm;-[h]:mm;"-"'
COLOR_ESTADO = {
    "NORMAL": "E2F0D9", "CON OBSERVACIÓN": "FFF2CC", "SIN MARCAS": "F8CBAD", "A REVISAR": "F4B183",
    "VACACIONES": "DDEBF7", "DESCANSO MÉDICO": "DDEBF7", "PERMISO": "DDEBF7", "LICENCIA": "DDEBF7",
    "FERIADO": "EDEDED", "DESCANSO": "F2F2F2", "DÍA A COMPENSAR": "E4DFEC", "COMPENSADO (SUGERIDO)": "E4DFEC",
    "TRABAJO EN DÍA NO LABORABLE": "E4DFEC",
}
ESTADOS = list(COLOR_ESTADO)


def _t(minutos):
    return None if minutos is None else minutos / 1440


def _hdr(ws, fila, titulos, anchos=None):
    for j, t in enumerate(titulos, 1):
        c = ws.cell(fila, j, t)
        c.font, c.fill, c.border = HDR_FONT, HDR_FILL, BOX
        c.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
    if anchos:
        for j, w in enumerate(anchos, 1):
            ws.column_dimensions[get_column_letter(j)].width = w


def escribir(ruta, dias, db, padron, anonimizar=False):
    dnis = sorted({d.dni for d in dias})
    alias = {dni: (f"T{i:02d}", f"Trabajador {i:02d}") for i, dni in enumerate(dnis, 1)}
    cod = (lambda dni: alias[dni][0]) if anonimizar else (lambda dni: dni)
    nom = (lambda dni, n: alias[dni][1]) if anonimizar else (lambda dni, n: n)
    siga = db.dias_siga()
    wb = Workbook()

    # ---------------- Léame ----------------
    ws = wb.active; ws.title = "Léame"
    ws.column_dimensions["A"].width = 110
    lineas = [
        ("Prototipo: comparación SIGA vs. reglas propuestas de control de asistencia", H1),
        ("GRED Lambayeque · Oficina de Control de Personal · Prueba de concepto (no es el sistema final)", NOTA),
        ("", N),
        ("Qué muestra este libro", B),
        ("Para cada trabajador y cada día, compara las horas por recuperar que calcula el SIGA con las que resultarían de aplicar las reglas propuestas.", N),
        ("Las marcas se importaron del 'Reporte de marcaciones' del SIGA (incluye si la marca fue manual y su motivo). Si de un trabajador solo había 'Horas laboradas vs horas por recuperar', se usaron la primera y la última marca de cada día.", N),
        ("", N),
        ("Cómo calcula el SIGA (observado en los reportes)", B),
        ("• Horas laboradas = última marca − primera marca. Las marcas intermedias (salidas durante el día) se ignoran.", N),
        ("• Un día con una sola marca cuenta como 0 horas laboradas: se debe la jornada completa.", N),
        ("• Las vacaciones se registran como marcas manuales a las 05:00 y el reporte las muestra como 8 horas por recuperar.", N),
        ("• No descuenta feriados ni el refrigerio.", N),
        ("", N),
        ("Reglas propuestas (ver hoja 'Reglas')", B),
        ("• Se eliminan los rebotes del biométrico (marcas a 60 segundos o menos de la anterior).", N),
        ("• Las marcas se emparejan entrada-salida; las salidas intermedias se descuentan.", N),
        ("• Número impar de marcas o más de 6: el día queda 'A REVISAR' y no se calcula (no se adivina).", N),
        ("• Tolerancia de ingreso de 5 minutos; pasada la tolerancia, la tardanza se cuenta desde la hora de entrada.", N),
        ("• Vacaciones, descanso médico y permisos registrados como marca manual no generan deuda; tampoco los feriados.", N),
        ("• Limpieza: el sábado o domingo trabajado genera un 'día a compensar', que se sugiere aplicar al siguiente día laborable sin marcas.", N),
        ("• Valores PROVISIONALES pendientes de validar: refrigerio (60 min descontados si no se marca), tolerancia de limpieza y la regla de compensación.", N),
        ("", N),
        ("Hojas", B),
        ("Resumen · Detalle (un día por fila, con filtros) · Marcas manuales · Motivos · Importaciones · Reglas · Feriados", N),
        ("", N),
        ("Confidencialidad", B),
        ("Este libro contiene datos personales (Ley N.° 29733). No subirlo a repositorios ni compartirlo fuera del área." if not anonimizar
         else "Versión anonimizada: los DNI y nombres se reemplazaron por códigos (T01, T02...). Apta para informes y repositorios.", N),
    ]
    for i, (t, f) in enumerate(lineas, 1):
        c = ws.cell(i, 1, t); c.font = f; c.alignment = Alignment(wrap_text=True, vertical="top")

    # ---------------- Detalle ----------------
    wd = wb.create_sheet("Detalle")
    cols = ["DNI", "Trabajador", "Grupo", "Fecha", "Día", "Marcas (depuradas; M = manual)", "N° manuales", "Motivo (categoría)",
            "Estado", "¿Revisar?", "Tardanza", "Salida anticipada", "Tiempo efectivo", "Por recuperar (propuesta)",
            "Exceso (propuesta)", "Día a compensar", "SIGA: laborado", "SIGA: por recuperar", "SIGA: exceso",
            "Diferencia (propuesta − SIGA)", "Observación"]
    _hdr(wd, 1, cols, [11, 30, 11, 11, 6, 34, 9, 22, 22, 9, 9, 9, 10, 11, 10, 10, 10, 11, 10, 12, 60])
    wd.row_dimensions[1].height = 45
    for i, d in enumerate(dias, 2):
        lab, pr = siga.get((d.dni, d.fecha), (None, None))
        fila = [cod(d.dni), nom(d.dni, d.empleado), d.grupo, d.fecha, DIAS[d.fecha.weekday()], "  ".join(d.marcas),
                d.manuales, d.motivos, d.estado, "SÍ" if d.revisar else "", _t(d.tardanza_min), _t(d.salida_ant_min),
                _t(d.efectivo_min), _t(d.deuda_min), _t(d.exceso_min), _t(d.compensable_min),
                _t(lab), _t(max(0, pr)) if pr is not None else None, _t(max(0, -pr)) if pr is not None else None,
                f'=IF(OR(N{i}="",R{i}=""),"",N{i}-R{i})', d.observacion]
        for j, v in enumerate(fila, 1):
            c = wd.cell(i, j, v); c.font = N; c.border = BOX
            if j == 4: c.number_format = "dd/mm/yyyy"
            if 11 <= j <= 20: c.number_format = HORA
        wd.cell(i, 9).fill = PatternFill("solid", fgColor=COLOR_ESTADO.get(d.estado, "FFFFFF"))
    last = len(dias) + 1
    wd.freeze_panes = "F2"
    wd.auto_filter.ref = f"A1:U{last}"
    R = lambda col: f"Detalle!${col}$2:${col}${last}"

    # ---------------- Resumen ----------------
    wr = wb.create_sheet("Resumen", 1)
    wr["A1"] = "Resumen por trabajador"; wr["A1"].font = H1
    desde, hasta = min(d.fecha for d in dias), max(d.fecha for d in dias)
    wr["A2"] = f"Periodo: {desde:%d/%m/%Y} al {hasta:%d/%m/%Y}. Todas las cifras se calculan con fórmulas sobre la hoja Detalle."
    wr["A2"].font = NOTA
    rcols = ["DNI", "Trabajador", "Grupo", "Situación laboral", "Días en el periodo", "Normales", "Con observación",
             "Sin marcas", "A revisar", "Vacaciones / desc. médico / permiso", "Feriados", "Días a compensar",
             "Compensados (sugerido)", "Días con tardanza", "Marcas manuales", "Por recuperar SIGA",
             "Por recuperar propuesta", "Diferencia"]
    _hdr(wr, 4, rcols, [11, 30, 11, 15, 10, 10, 11, 10, 10, 14, 9, 11, 13, 11, 10, 13, 13, 12])
    wr.row_dimensions[4].height = 48
    for k, dni in enumerate(dnis, 5):
        p = padron.get(dni, {})
        emp = next(d.empleado for d in dias if d.dni == dni)
        a = f"$A{k}"
        cnt = lambda est: f'=COUNTIFS({R("A")},{a},{R("I")},"{est}")'
        vals = [cod(dni), nom(dni, emp), p.get("grupo", ""), p.get("situacion_laboral", ""),
                f"=COUNTIFS({R('A')},{a})", cnt("NORMAL"), cnt("CON OBSERVACIÓN"), cnt("SIN MARCAS"), cnt("A REVISAR"),
                f'=COUNTIFS({R("A")},{a},{R("I")},"VACACIONES")+COUNTIFS({R("A")},{a},{R("I")},"DESCANSO MÉDICO")+COUNTIFS({R("A")},{a},{R("I")},"PERMISO")+COUNTIFS({R("A")},{a},{R("I")},"LICENCIA")',
                cnt("FERIADO"), cnt("DÍA A COMPENSAR"), cnt("COMPENSADO (SUGERIDO)"),
                f'=COUNTIFS({R("A")},{a},{R("K")},">0")', f"=SUMIFS({R('G')},{R('A')},{a})",
                f"=SUMIFS({R('R')},{R('A')},{a})", f"=SUMIFS({R('N')},{R('A')},{a})", f"=Q{k}-P{k}"]
        for j, v in enumerate(vals, 1):
            c = wr.cell(k, j, v); c.font = N; c.border = BOX
            if j >= 16: c.number_format = HORA
    fin = 4 + len(dnis)
    nota = fin + 1
    wr.cell(nota, 1, "Diferencia negativa = el SIGA atribuye más horas por recuperar que las reglas propuestas. "
                     "Los días 'A REVISAR' no se calculan en la propuesta hasta corregir sus marcas.").font = NOTA

    # Desglose por estado: ¿de dónde sale la diferencia?
    b0 = nota + 2
    wr.cell(b0, 1, "¿De dónde sale la diferencia? Horas por recuperar según el estado del día").font = B
    _hdr(wr, b0 + 1, ["Estado del día"] + sum([[f"{cod(d)} SIGA", f"{cod(d)} propuesta"] for d in dnis], []))
    for e_i, est in enumerate(ESTADOS, b0 + 2):
        wr.cell(e_i, 1, est).font = N; wr.cell(e_i, 1).border = BOX
        for j, dni in enumerate(dnis):
            for off, col in ((0, "R"), (1, "N")):
                c = wr.cell(e_i, 2 + 2 * j + off,
                            f'=SUMIFS({R(col)},{R("A")},"{cod(dni)}",{R("I")},"{est}")')
                c.number_format = HORA; c.font = N; c.border = BOX
    tot = b0 + 2 + len(ESTADOS)
    wr.cell(tot, 1, "Total").font = B
    for j in range(len(dnis) * 2):
        L = get_column_letter(2 + j)
        c = wr.cell(tot, 2 + j, f"=SUM({L}{b0 + 2}:{L}{tot - 1})"); c.number_format = HORA; c.font = B; c.border = BOX
    wr.freeze_panes = "C5"

    # ---------------- Marcas manuales ----------------
    wm = wb.create_sheet("Marcas manuales")
    _hdr(wm, 1, ["DNI", "Trabajador", "Fecha", "Hora", "Motivo registrado en el SIGA", "Categoría propuesta"], [11, 30, 11, 9, 60, 24])
    manuales = sorted([m for m in db.marcas() if m.manual], key=lambda m: (m.dni, m.fecha, m.hora))
    for i, m in enumerate(manuales, 2):
        for j, v in enumerate([cod(m.dni), nom(m.dni, m.empleado), m.fecha, m.hora, m.motivo, categoria_motivo(m.motivo)], 1):
            c = wm.cell(i, j, v); c.font = N; c.border = BOX
            if j == 3: c.number_format = "dd/mm/yyyy"
            if j == 4: c.number_format = "hh:mm:ss"
    wm.auto_filter.ref = f"A1:F{len(manuales) + 1}"; wm.freeze_panes = "A2"

    # ---------------- Motivos ----------------
    wmo = wb.create_sheet("Motivos")
    wmo["A1"] = "Normalización de motivos de marcas manuales"; wmo["A1"].font = H1
    wmo["A2"] = "El SIGA guarda el motivo como texto libre. Se propone un catálogo de categorías para poder contarlas."; wmo["A2"].font = NOTA
    _hdr(wmo, 4, ["Motivo tal como se escribió", "Categoría propuesta", "N° de marcas"], [62, 24, 13])
    textos = sorted({m.motivo for m in manuales if m.motivo})
    lm = len(manuales) + 1
    for i, t in enumerate(textos, 5):
        wmo.cell(i, 1, t).font = N; wmo.cell(i, 2, categoria_motivo(t)).font = N
        wmo.cell(i, 3, f"=COUNTIFS('Marcas manuales'!$E$2:$E${lm},A{i})").font = N
        for j in (1, 2, 3): wmo.cell(i, j).border = BOX
    r0 = 6 + len(textos)
    wmo.cell(r0, 1, "Total por categoría").font = B
    cats = sorted({categoria_motivo(t) for t in textos})
    for i, cat in enumerate(cats, r0 + 1):
        wmo.cell(i, 2, cat).font = N
        wmo.cell(i, 3, f"=COUNTIFS('Marcas manuales'!$F$2:$F${lm},B{i})").font = N

    # ---------------- Importaciones ----------------
    wi = wb.create_sheet("Importaciones")
    wi["A1"] = "Historial de importaciones y cambios detectados"; wi["A1"].font = H1
    wi["A2"] = ("Regla: el SIGA es la fuente de verdad. Cada importación reemplaza las marcas del trabajador en el rango indicado; "
                "antes de reemplazar se registra qué marcas aparecieron o desaparecieron respecto a la importación anterior."); wi["A2"].font = NOTA
    _hdr(wi, 4, ["ID", "Realizada en", "Archivo", "Tipo de reporte", "DNI", "Desde", "Hasta", "Marcas", "Agregadas", "Eliminadas"],
         [6, 20, 34, 14, 11, 11, 11, 9, 10, 10])
    imps = db.importaciones()
    for i, row in enumerate(imps, 5):
        row = list(row); row[4] = cod(row[4])
        if anonimizar: row[2] = f"reporte_{row[3].lower()}_{row[4]}.xls" + (" [SIMULACIÓN: marcas borradas]" if "SIMULACION" in row[2].upper() else "")
        for j, v in enumerate(row, 1):
            c = wi.cell(i, j, v); c.font = N; c.border = BOX
    c0 = 6 + len(imps)
    wi.cell(c0, 1, "Cambios detectados entre importaciones").font = B
    _hdr(wi, c0 + 1, ["Import.", "DNI", "Fecha", "Hora", "Manual", "Motivo", "Acción"])
    for i, row in enumerate(db.cambios(), c0 + 2):
        row = list(row); row[1] = cod(row[1]); row[4] = "SÍ" if row[4] else ""
        for j, v in enumerate(row, 1):
            c = wi.cell(i, j, v); c.font = N; c.border = BOX

    # ---------------- Reglas ----------------
    wg = wb.create_sheet("Reglas")
    wg["A1"] = "Parámetros usados en el cálculo"; wg["A1"].font = H1
    wg["A2"] = ("Texto azul = valor provisional, pendiente de validar con la responsable. Esta hoja documenta los valores; "
                "el cálculo del prototipo los toma del archivo reglas.py."); wg["A2"].font = NOTA
    _hdr(wg, 4, ["Parámetro"] + list(GRUPOS), [34, 22, 22])
    filas = [("Descripción", "descripcion"), ("Hora de entrada", "entrada"), ("Hora de salida", "salida"),
             ("Jornada (min)", "jornada_min"), ("Tolerancia de ingreso (min)", "tolerancia_ingreso_min"),
             ("Refrigerio descontado (min)", "refrigerio_min"), ("Días laborables", "dias_laborables"),
             ("Trabajo en fin de semana", "trabajo_fin_de_semana")]
    provisional = {("OFICINA", "refrigerio_min"), ("LIMPIEZA", "tolerancia_ingreso_min"), ("LIMPIEZA", "trabajo_fin_de_semana")}
    for i, (et, key) in enumerate(filas, 5):
        wg.cell(i, 1, et).font = N; wg.cell(i, 1).border = BOX
        for j, g in enumerate(GRUPOS, 2):
            v = GRUPOS[g][key]
            if key == "dias_laborables": v = ", ".join(DIAS[x] for x in v)
            c = wg.cell(i, j, v); c.border = BOX
            c.font = AZUL if (g, key) in provisional else N
    k = 6 + len(filas)
    wg.cell(k, 1, "Rebote del biométrico (segundos)").font = N; wg.cell(k, 2, PARAMETROS_GENERALES["rebote_segundos"]).font = AZUL
    wg.cell(k + 1, 1, "Máximo de marcas por día").font = N; wg.cell(k + 1, 2, PARAMETROS_GENERALES["max_marcas_por_dia"]).font = N
    wg.cell(k + 3, 1, "Fuera del alcance del prototipo: seguridad (turnos rotativos de 12 h) y funcionarios (control en cuaderno).").font = NOTA

    # ---------------- Feriados ----------------
    wf = wb.create_sheet("Feriados")
    wf["A1"] = "Feriados nacionales 2026"; wf["A1"].font = H1
    wf["A2"] = ("Fuente: La República, 'Feriados 2026 en Perú: calendario oficial' (26/12/2025). "
                "Agregar aquí los días no laborables del sector público que decrete el Gobierno."); wf["A2"].font = NOTA
    _hdr(wf, 4, ["Fecha", "Día", "Feriado"], [12, 8, 40])
    for i, (f, n) in enumerate(sorted(FERIADOS.items()), 5):
        for j, v in enumerate([f, DIAS[f.weekday()], n], 1):
            c = wf.cell(i, j, v); c.font = N; c.border = BOX
            if j == 1: c.number_format = "dd/mm/yyyy"

    wb.save(ruta)
