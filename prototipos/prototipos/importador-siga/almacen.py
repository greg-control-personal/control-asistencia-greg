"""Almacén local (SQLite) del prototipo. Implementa la regla de importación:
el SIGA es la fuente de verdad de las marcaciones y cada importación REEMPLAZA las marcas
del trabajador dentro del rango importado, registrando qué cambió respecto a lo que había."""
import sqlite3
from datetime import datetime, date, time

ESQUEMA = """
CREATE TABLE IF NOT EXISTS importacion (
  id INTEGER PRIMARY KEY, realizada_en TEXT, archivo TEXT, tipo TEXT, dni TEXT,
  desde TEXT, hasta TEXT, marcas INTEGER, agregadas INTEGER, eliminadas INTEGER);
CREATE TABLE IF NOT EXISTS marcacion (
  dni TEXT, empleado TEXT, fecha TEXT, hora TEXT, manual INTEGER, motivo TEXT, fuente TEXT,
  importacion_id INTEGER REFERENCES importacion(id));
CREATE INDEX IF NOT EXISTS ix_marca ON marcacion(dni, fecha);
CREATE TABLE IF NOT EXISTS cambio (
  importacion_id INTEGER, dni TEXT, fecha TEXT, hora TEXT, manual INTEGER, motivo TEXT, accion TEXT);
CREATE TABLE IF NOT EXISTS dia_siga (
  dni TEXT, fecha TEXT, jornada_min INTEGER, marcaciones TEXT, laborado_min INTEGER, por_recuperar_min INTEGER,
  PRIMARY KEY (dni, fecha));
"""


class Almacen:
    def __init__(self, ruta):
        self.c = sqlite3.connect(ruta)
        self.c.executescript(ESQUEMA)

    def importar_marcas(self, archivo, tipo, marcas, desde, hasta):
        resumen = []
        for dni in sorted({m.dni for m in marcas}):
            nuevas = {(m.fecha.isoformat(), m.hora.isoformat(), int(m.manual), m.motivo): m
                      for m in marcas if m.dni == dni and desde <= m.fecha <= hasta}
            actuales = {(f, h, man, mot) for f, h, man, mot in self.c.execute(
                "SELECT fecha, hora, manual, motivo FROM marcacion WHERE dni=? AND fecha BETWEEN ? AND ?",
                (dni, desde.isoformat(), hasta.isoformat()))}
            # Rango ya cubierto por importaciones anteriores: solo ahí una diferencia es un "cambio" en el SIGA
            cubierto = list(self.c.execute("SELECT desde, hasta FROM importacion WHERE dni=?", (dni,)))
            en_cubierto = lambda f: any(a <= f <= b for a, b in cubierto)
            agregadas = {k for k in set(nuevas) - actuales if en_cubierto(k[0])}
            eliminadas = actuales - set(nuevas)
            cur = self.c.execute(
                "INSERT INTO importacion (realizada_en, archivo, tipo, dni, desde, hasta, marcas, agregadas, eliminadas) "
                "VALUES (?,?,?,?,?,?,?,?,?)",
                (datetime.now().isoformat(timespec="seconds"), archivo, tipo, dni, desde.isoformat(),
                 hasta.isoformat(), len(nuevas), len(agregadas), len(eliminadas)))
            imp = cur.lastrowid
            # Solo se registran como "cambio" las diferencias cuando ya existían datos en ese rango
            if True:
                for k in sorted(agregadas):
                    self.c.execute("INSERT INTO cambio VALUES (?,?,?,?,?,?,?)", (imp, dni, *k, "AGREGADA"))
                for k in sorted(eliminadas):
                    self.c.execute("INSERT INTO cambio VALUES (?,?,?,?,?,?,?)", (imp, dni, *k, "ELIMINADA"))
            self.c.execute("DELETE FROM marcacion WHERE dni=? AND fecha BETWEEN ? AND ?",
                           (dni, desde.isoformat(), hasta.isoformat()))
            self.c.executemany("INSERT INTO marcacion VALUES (?,?,?,?,?,?,?,?)",
                               [(dni, m.empleado, k[0], k[1], k[2], k[3], m.fuente, imp) for k, m in nuevas.items()])
            resumen.append((dni, len(nuevas), len(agregadas), len(eliminadas)))
        self.c.commit()
        return resumen

    def guardar_dias_siga(self, dias):
        self.c.executemany("INSERT OR REPLACE INTO dia_siga VALUES (?,?,?,?,?,?)",
                           [(d.dni, d.fecha.isoformat(), d.jornada_min, d.marcaciones, d.laborado_min,
                             d.por_recuperar_min) for d in dias])
        self.c.commit()

    def marcas(self):
        from siga_lector import Marca
        return [Marca(dni, emp, date.fromisoformat(f), time.fromisoformat(h), bool(man), mot, fu)
                for dni, emp, f, h, man, mot, fu in self.c.execute(
                    "SELECT dni, empleado, fecha, hora, manual, motivo, fuente FROM marcacion")]

    def dias_siga(self):
        return {(dni, date.fromisoformat(f)): (lab, pr) for dni, f, lab, pr in self.c.execute(
            "SELECT dni, fecha, laborado_min, por_recuperar_min FROM dia_siga")}

    def importaciones(self):
        return list(self.c.execute("SELECT id, realizada_en, archivo, tipo, dni, desde, hasta, marcas, agregadas, eliminadas FROM importacion ORDER BY id"))

    def cambios(self):
        return list(self.c.execute("SELECT importacion_id, dni, fecha, hora, manual, motivo, accion FROM cambio ORDER BY importacion_id, fecha, hora"))
