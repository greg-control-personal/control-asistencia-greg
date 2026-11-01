"""Motor de cálculo diario (prototipo). Aplica las reglas de reglas.py a las marcas importadas."""
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta
import unicodedata
from reglas import PARAMETROS_GENERALES as PG, GRUPOS, FERIADOS, MOTIVOS, JUSTIFICAN_DIA

DIAS = ["LUN", "MAR", "MIÉ", "JUE", "VIE", "SÁB", "DOM"]


def _m(t):
    return t.hour * 60 + t.minute + t.second / 60


def _hm(s):
    h, m = s.split(":")
    return int(h) * 60 + int(m)


def categoria_motivo(texto):
    if not texto:
        return ""
    t = "".join(c for c in unicodedata.normalize("NFD", texto.lower()) if unicodedata.category(c) != "Mn")
    for clave, cat in MOTIVOS:
        if clave in t:
            return cat
    return "OTRO"


@dataclass
class Dia:
    dni: str
    empleado: str
    grupo: str
    fecha: date
    marcas: list = field(default_factory=list)      # horas depuradas (texto)
    rebotes: int = 0
    manuales: int = 0
    motivos: str = ""
    estado: str = ""
    efectivo_min: float | None = None
    tardanza_min: float = 0
    salida_ant_min: float = 0
    deuda_min: float | None = None
    exceso_min: float = 0
    compensable_min: float = 0
    revisar: bool = False
    observacion: str = ""


def depurar(marcas):
    """Ordena y elimina rebotes: marcas a <= rebote_segundos de la anterior."""
    marcas = sorted(marcas, key=lambda m: m.hora)
    limpias, rebotes = [], 0
    for m in marcas:
        if limpias and (_m(m.hora) - _m(limpias[-1].hora)) * 60 <= PG["rebote_segundos"]:
            rebotes += 1
            if m.manual and not limpias[-1].manual:   # si una de las dos es manual, se conserva su motivo
                limpias[-1] = m
            continue
        limpias.append(m)
    return limpias, rebotes


def calcular_dia(dni, empleado, grupo, fecha, marcas):
    g = GRUPOS[grupo]
    d = Dia(dni, empleado, grupo, fecha)
    limpias, d.rebotes = depurar(marcas)
    d.marcas = [m.hora.strftime("%H:%M:%S") + (" (M)" if m.manual else "") for m in limpias]
    man = [m for m in limpias if m.manual]
    d.manuales = len(man)
    cats = sorted({categoria_motivo(m.motivo) for m in man if m.motivo})
    d.motivos = " / ".join(cats)
    laborable = fecha.weekday() in g["dias_laborables"]
    obs = []
    if d.rebotes:
        obs.append(f"{d.rebotes} rebote(s) del biométrico eliminado(s)")

    # 1) Días justificados por una marca manual (vacaciones, descanso médico, permiso...)
    just = [c for c in cats if c in JUSTIFICAN_DIA]
    if just:
        d.estado = just[0]
        d.deuda_min = 0
        d.observacion = "; ".join(obs + ["Registrado en el SIGA como marca manual"])
        return d
    # 2) Feriados
    if fecha in FERIADOS:
        d.estado = "FERIADO"
        d.deuda_min = 0
        if limpias:
            obs.append("Marcó en feriado")
        d.observacion = "; ".join(obs + [FERIADOS[fecha]])
        return d
    # 3) Sin marcas
    if not limpias:
        if laborable:
            d.estado, d.deuda_min, d.revisar = "SIN MARCAS", g["jornada_min"], True
            obs.append("¿Falta, licencia o vacaciones no registradas?")
        else:
            d.estado, d.deuda_min = "DESCANSO", 0
        d.observacion = "; ".join(obs)
        return d
    # 4) Marcas incompletas o excesivas
    n = len(limpias)
    if n % 2 == 1 or n > PG["max_marcas_por_dia"]:
        d.estado, d.revisar = "A REVISAR", True
        obs.append("Una sola marca" if n == 1 else (f"{n} marcas (impar)" if n % 2 else f"{n} marcas (más de {PG['max_marcas_por_dia']})"))
        d.observacion = "; ".join(obs)
        return d
    # 5) Pares entrada-salida
    pares = [(limpias[i], limpias[i + 1]) for i in range(0, n, 2)]
    efectivo = sum(_m(b.hora) - _m(a.hora) for a, b in pares)
    if g["refrigerio_min"] and len(pares) == 1 and g["refrigerio_ventana"]:
        ini, fin = (_hm(x) for x in g["refrigerio_ventana"])
        a, b = pares[0]
        if _m(a.hora) <= ini and _m(b.hora) >= fin:
            efectivo -= g["refrigerio_min"]
            obs.append(f"Se descontaron {g['refrigerio_min']} min de refrigerio (no marcado)")
    if len(pares) > 1:
        obs.append(f"{len(pares) - 1} salida(s) intermedia(s) descontada(s)")
    d.efectivo_min = round(efectivo, 2)
    if laborable:
        ent, sal = _hm(g["entrada"]), _hm(g["salida"])
        primera, ultima = _m(limpias[0].hora), _m(limpias[-1].hora)
        if primera > ent + g["tolerancia_ingreso_min"]:
            d.tardanza_min = round(primera - ent, 2)
        if ultima < sal:
            d.salida_ant_min = round(sal - ultima, 2)
        d.deuda_min = round(max(0, g["jornada_min"] - efectivo), 2)
        d.exceso_min = round(max(0, efectivo - g["jornada_min"]), 2)
        d.estado = "CON OBSERVACIÓN" if (d.tardanza_min or d.deuda_min) else "NORMAL"
    else:
        d.deuda_min = 0
        if g["trabajo_fin_de_semana"] == "COMPENSABLE":
            d.estado, d.compensable_min = "DÍA A COMPENSAR", round(efectivo, 2)
            obs.append("Genera un día libre según convenio (por confirmar)")
        else:
            d.estado, d.exceso_min = "TRABAJO EN DÍA NO LABORABLE", round(efectivo, 2)
    if "FALLA DEL BIOMÉTRICO" in cats or "CORTE DE ENERGÍA" in cats:
        obs.append("Incluye marca manual por falla del biométrico")
    d.observacion = "; ".join(obs)
    return d


def calcular(marcas, asignacion, desde, hasta):
    """marcas: [Marca]; asignacion: {dni: grupo}. Devuelve [Dia] para cada trabajador y cada día del rango."""
    por_dni = {}
    for m in marcas:
        por_dni.setdefault(m.dni, {}).setdefault(m.fecha, []).append(m)
    nombres = {m.dni: m.empleado for m in marcas}
    dias = []
    for dni, por_fecha in sorted(por_dni.items()):
        grupo = asignacion.get(dni)
        if not grupo:
            raise ValueError(f"El DNI {dni} no tiene grupo de control asignado en el padrón")
        f = desde
        creditos = 0
        while f <= hasta:
            d = calcular_dia(dni, nombres[dni], grupo, f, por_fecha.get(f, []))
            # Compensación (solo grupos COMPENSABLE): un día laborable sin marcas consume un día a compensar
            if d.estado == "DÍA A COMPENSAR":
                creditos += 1
            elif d.estado == "SIN MARCAS" and creditos > 0 and GRUPOS[grupo]["trabajo_fin_de_semana"] == "COMPENSABLE":
                creditos -= 1
                d.estado, d.deuda_min = "COMPENSADO (SUGERIDO)", 0
                d.observacion = "Se usa un fin de semana trabajado; confirmar con la responsable"
            dias.append(d)
            f += timedelta(days=1)
    return dias
