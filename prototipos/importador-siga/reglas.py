"""Reglas de cálculo por grupo de control. PROPUESTA: todos los valores deben validarse con la
responsable del Área de Control de Personal antes de usarse en el sistema real."""
from datetime import date

PARAMETROS_GENERALES = {
    "rebote_segundos": 60,        # marcas a 60 s o menos de la anterior se consideran una sola (rebote del biométrico)
    "max_marcas_por_dia": 6,      # más de 6 marcas: el día queda "A REVISAR"
}

GRUPOS = {
    "OFICINA": {
        "descripcion": "Personal administrativo de oficinas",
        "entrada": "07:30", "salida": "16:30",
        "jornada_min": 480,
        "tolerancia_ingreso_min": 5,          # confirmado por el área: 7:30 a 7:35
        "refrigerio_min": 60,                 # PROVISIONAL: aún no se define cómo se trata el almuerzo
        "refrigerio_ventana": ("13:00", "14:00"),
        "dias_laborables": [0, 1, 2, 3, 4],   # lunes a viernes
        "trabajo_fin_de_semana": "INFORMATIVO",
    },
    "LIMPIEZA": {
        "descripcion": "Personal de limpieza",
        "entrada": "05:30", "salida": "13:30",
        "jornada_min": 480,
        "tolerancia_ingreso_min": 5,          # PROVISIONAL: se asume la misma tolerancia que oficina
        "refrigerio_min": 0,
        "refrigerio_ventana": None,
        "dias_laborables": [0, 1, 2, 3, 4],
        "trabajo_fin_de_semana": "COMPENSABLE",  # convenio: sábado o domingo trabajado a cambio de un día libre
    },
}

# Feriados nacionales 2026. Fuente: La República, "Feriados 2026 en Perú: calendario oficial" (26/12/2025).
# Los días no laborables del sector público que decrete el Gobierno se agregan aquí.
FERIADOS = {
    date(2026, 1, 1): "Año Nuevo",
    date(2026, 4, 2): "Jueves Santo",
    date(2026, 4, 3): "Viernes Santo",
    date(2026, 5, 1): "Día del Trabajo",
    date(2026, 6, 7): "Batalla de Arica y Día de la Bandera",
    date(2026, 6, 29): "San Pedro y San Pablo",
    date(2026, 7, 23): "Día de la Fuerza Aérea del Perú",
    date(2026, 7, 28): "Fiestas Patrias",
    date(2026, 7, 29): "Fiestas Patrias",
    date(2026, 8, 6): "Batalla de Junín",
    date(2026, 8, 30): "Santa Rosa de Lima",
    date(2026, 10, 8): "Combate de Angamos",
    date(2026, 11, 1): "Día de Todos los Santos",
    date(2026, 12, 8): "Inmaculada Concepción",
    date(2026, 12, 9): "Batalla de Ayacucho",
    date(2026, 12, 25): "Navidad",
}

# Catálogo de motivos de marcas manuales: palabra clave -> categoría (se busca sin tildes ni mayúsculas)
MOTIVOS = [
    ("vacacion", "VACACIONES"),
    ("descanso medico", "DESCANSO MÉDICO"),
    ("medic", "DESCANSO MÉDICO"),
    ("biometric", "FALLA DEL BIOMÉTRICO"),
    ("biomtric", "FALLA DEL BIOMÉTRICO"),
    ("fluido electrico", "CORTE DE ENERGÍA"),
    ("onomastico", "PERMISO"),
    ("permiso", "PERMISO"),
    ("licencia", "LICENCIA"),
    ("comision", "COMISIÓN DE SERVICIO"),
]
# Categorías que justifican el día completo (no generan deuda)
JUSTIFICAN_DIA = {"VACACIONES", "DESCANSO MÉDICO", "PERMISO", "LICENCIA"}
