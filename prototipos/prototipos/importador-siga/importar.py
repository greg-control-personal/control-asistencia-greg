"""Prototipo: importar reportes del SIGA y generar la comparación SIGA vs. reglas propuestas.

Uso:
  python importar.py importar --db asistencia.db --desde 2026-01-01 --hasta 2026-10-23 archivo1.xls [archivo2.xls ...]
  python importar.py reporte  --db asistencia.db --padron padron.csv --desde 2026-01-01 --hasta 2026-10-23 --salida comparacion.xlsx [--anonimizar]
"""
import argparse, csv, os
from datetime import date
import siga_lector as sl
from almacen import Almacen
from calculo import calcular
from excel import escribir


def cmd_importar(a):
    db = Almacen(a.db)
    desde, hasta = date.fromisoformat(a.desde), date.fromisoformat(a.hasta)
    leidos = [(f, *sl.leer(f)) for f in a.archivos]
    dnis_con_marcas = {m.dni for f, t, datos in leidos if t in ("MARCACIONES", "DETALLE") for m in datos}
    for f, tipo, datos in leidos:
        nombre = os.path.basename(f)
        if tipo == "HORAS":
            db.guardar_dias_siga(datos)
            extra = [d for d in datos if d.dni not in dnis_con_marcas]
            if extra:   # sin reporte de marcaciones: se usan la primera y la última marca del día
                for dni, n, ag, el in db.importar_marcas(nombre, "HORAS", sl.marcas_desde_horas(extra), desde, hasta):
                    print(f"{nombre}: DNI {dni[:2]}****{dni[-2:]} -> {n} marcas (solo primera/última); +{ag} / -{el}")
            print(f"{nombre}: cálculo del SIGA guardado ({len(datos)} días)")
        else:
            for dni, n, ag, el in db.importar_marcas(nombre, tipo, datos, desde, hasta):
                print(f"{nombre}: DNI {dni[:2]}****{dni[-2:]} -> {n} marcas; cambios frente a lo que había: +{ag} / -{el}")


def cmd_reporte(a):
    db = Almacen(a.db)
    padron = {r["dni"].zfill(8): r for r in csv.DictReader(open(a.padron, encoding="utf-8"))}
    dias = calcular(db.marcas(), {k: v["grupo"] for k, v in padron.items()},
                    date.fromisoformat(a.desde), date.fromisoformat(a.hasta))
    escribir(a.salida, dias, db, padron, a.anonimizar)
    print(f"Reporte generado: {a.salida} ({len(dias)} días-trabajador)")


p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
s = p.add_subparsers(dest="cmd", required=True)
i = s.add_parser("importar"); i.add_argument("--db", required=True); i.add_argument("--desde", required=True)
i.add_argument("--hasta", required=True); i.add_argument("archivos", nargs="+"); i.set_defaults(f=cmd_importar)
r = s.add_parser("reporte"); r.add_argument("--db", required=True); r.add_argument("--padron", required=True)
r.add_argument("--desde", required=True); r.add_argument("--hasta", required=True); r.add_argument("--salida", required=True)
r.add_argument("--anonimizar", action="store_true"); r.set_defaults(f=cmd_reporte)
a = p.parse_args(); a.f(a)
