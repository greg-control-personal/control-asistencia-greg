"""Lectura de los reportes exportados por el SIGA (archivos .xls que en realidad son tablas HTML).

Tipos reconocidos por sus columnas:
  MARCACIONES -> "Reporte de marcaciones": una fila por marca, con tipo (0 biométrico / 1 manual) y motivo.
  HORAS       -> "Horas laboradas vs horas por recuperar": una fila por día con el cálculo del SIGA.
  DETALLE     -> "Detalle de marcaciones": una fila por día con las marcas separadas por espacios.
"""
from dataclasses import dataclass
from datetime import date, time, datetime
import io
import pandas as pd


@dataclass
class Marca:
    dni: str
    empleado: str
    fecha: date
    hora: time
    manual: bool
    motivo: str
    fuente: str


@dataclass
class DiaSiga:
    dni: str
    empleado: str
    fecha: date
    jornada_min: int
    marcaciones: str
    laborado_min: int | None
    por_recuperar_min: int  # positivo = debe; negativo = tiempo de más


def _texto(path):
    crudo = open(path, "rb").read()
    try:
        return crudo.decode("utf-8")
    except UnicodeDecodeError:
        return crudo.decode("latin-1")


def _arreglar(s):
    """Corrige textos con doble codificación (p. ej. 'biomÃ©trico' -> 'biométrico')."""
    if not isinstance(s, str):
        return ""
    if "Ã" in s or "Â" in s:
        try:
            return s.encode("latin-1").decode("utf-8")
        except (UnicodeEncodeError, UnicodeDecodeError):
            return s
    return s.strip()


def _dni(v):
    return str(int(float(v))).zfill(8)


def _min(hhmmss):
    """'08:00:00' -> 480 ; '-01:25:06' -> -85 ; vacío -> None"""
    if not isinstance(hhmmss, str) or not hhmmss.strip():
        return None
    s = hhmmss.strip()
    signo = -1 if s.startswith("-") else 1
    h, m, sec = (int(x) for x in s.lstrip("-").split(":"))
    return signo * round(h * 60 + m + sec / 60)


def leer(path):
    """Devuelve (tipo, lista) donde lista es [Marca] o [DiaSiga]."""
    df = pd.read_html(io.StringIO(_texto(path)), header=0)[0]
    cols = set(df.columns)
    if {"pema_hora", "pema_tipo"} <= cols:
        out = []
        for r in df.itertuples(index=False):
            if pd.isna(r.pers_dni) or pd.isna(r.pema_hora):
                continue
            out.append(Marca(_dni(r.pers_dni), _arreglar(r.empleado),
                             datetime.strptime(r.pema_fecha, "%Y-%m-%d").date(),
                             datetime.strptime(r.pema_hora, "%H:%M:%S").time(),
                             int(r.pema_tipo) == 1, _arreglar(r.pema_autorizacion), "SIGA-marcaciones"))
        return "MARCACIONES", out
    if "horasxdia_trabajado_empleado" in cols:
        out = []
        for r in df.itertuples(index=False):
            if pd.isna(r.pers_dni):
                continue
            out.append(DiaSiga(_dni(r.pers_dni), _arreglar(r.empleado),
                               datetime.strptime(r.fecha, "%Y-%m-%d").date(),
                               _min(r.jornada) or 0,
                               r.marcaciones if isinstance(r.marcaciones, str) else "",
                               _min(r.horasxdia_trabajado_empleado),
                               _min(r.por_recuperar) or 0))
        return "HORAS", out
    if {"pema_fecha", "marcaciones"} <= cols:
        out = []
        for r in df.itertuples(index=False):
            if pd.isna(r.pers_dni) or not isinstance(r.marcaciones, str):
                continue
            f = datetime.strptime(r.pema_fecha, "%Y-%m-%d").date()
            for h in r.marcaciones.split():
                out.append(Marca(_dni(r.pers_dni), _arreglar(r.empleado), f,
                                 datetime.strptime(h, "%H:%M:%S").time(), False, "", "SIGA-detalle"))
        return "DETALLE", out
    raise ValueError(f"No se reconoce el tipo de reporte de {path}: columnas {sorted(cols)}")


def marcas_desde_horas(dias):
    """Si solo se tiene el reporte de horas, se rescatan la primera y la última marca de cada día."""
    out = []
    for d in dias:
        if not d.marcaciones:
            continue
        a, b = d.marcaciones.split("-")
        horas = [a] if a == b else [a, b]
        for h in horas:
            out.append(Marca(d.dni, d.empleado, d.fecha, datetime.strptime(h, "%H:%M:%S").time(),
                             False, "", "SIGA-horas (solo primera y última)"))
    return out
