# Contenedores y módulos (C4 nivel 2)

> Versión formal para presentar: [diagramas/03-contenedores-y-despliegue.svg](diagramas/03-contenedores-y-despliegue.svg) y [diagramas/04-modulos.svg](diagramas/04-modulos.svg).

```mermaid
flowchart TB
  RESP(["Responsable"])
  subgraph PC["PC de la oficina (Windows, sin administrador)"]
    NAV["Navegador<br/>React 19, 15 secciones"]
    subgraph NODE["Proceso Node.js 22.13+ (node:http, sin dependencias)"]
      ENR["enrutador.js + rutas.js<br/>71 endpoints /api<br/>403 si el módulo está apagado"]
      SEG["seguridad"]
      PER["personal"]
      REG["reglas"]
      IMP["importacion<br/>lectorSiga.js"]
      ASI["asistencia<br/>motor.js"]
      VAC["vacaciones<br/>motor.js, excel.js"]
      CAL["calidad<br/>motor.js, excel.js"]
      INC["incidencias"]
      REP["reportes"]
      AUD["auditoria"]
      PAP["papeletas (opcional)<br/>motor.js"]
      LLA["llamados (opcional)"]
      DES["descuentos (opcional, apagado)<br/>motor.js, excel.js"]
      PAN["panel (opcional)<br/>motor.js, excel.js"]
      RES["respaldo.js<br/>diario"]
    end
    CLI["cli.js<br/>crear-usuario, respaldar, restaurar,<br/>verificar-auditoria, version"]
    BD[("SQLite<br/>asistencia.sqlite")]
    COP[("respaldos/<br/>30 copias diarias")]
  end

  RESP --> NAV
  NAV -- "HTTP 127.0.0.1, JSON + cookie de sesión" --> ENR
  ENR --> SEG & PER & REG & IMP & ASI & VAC & CAL & INC & REP & AUD & PAP & LLA & DES & PAN
  ASI -- "papeletas del día" --> PAP
  LLA & DES & PAN -- "días calculados y saldo" --> ASI
  PAN --> DES & LLA
  IMP -- "alta de DNI nuevos" --> PER
  ASI -- "reglas y feriados" --> REG
  ASI -- "días con expediente" --> VAC
  VAC -- "feriados y motivos" --> REG
  REP -- "por confirmar" --> VAC
  CAL -- "días calculados" --> ASI
  CAL -- "motivos" --> REG
  INC -- "catálogo de motivos" --> REG
  INC -- "categoriaMotivo()" --> ASI
  REP -- "días calculados" --> ASI
  PER & REG & IMP & ASI & VAC & PAP & LLA & DES --> AUD
  NODE -- "consultas SQL" --> BD
  BD -- "VACUUM INTO" --> COP
  COP -. "testigo del historial" .-> AUD
  CLI --> BD
```

`rutas.js` registra en la auditoría los inicios de sesión y los cambios de contraseña; los demás cambios los registra cada módulo.

## Qué tablas toca cada módulo

| Módulo | Tablas | ¿Toca tablas de otro módulo? |
|---|---|---|
| seguridad | `usuario` | No |
| personal | `trabajador`, `marcacion` | Sí, lee `marcacion` |
| reglas | `grupo_control`, `feriado`, `motivo_regla`, `parametro` | No |
| importacion | `importacion`, `marcacion`, `cambio_importacion`, `dia_siga`, `trabajador` | Sí, lee `trabajador` |
| asistencia | `ajuste_dia`, `marcacion`, `dia_siga`, `importacion`, `trabajador`, `grupo_control` | Sí, solo lee |
| vacaciones | `goce_vacacional`, `parametro` (claves `vac_`), `marcacion`, `importacion`, `trabajador` | Sí, solo lee |
| calidad | `marcacion`, `importacion` | Sí, solo lee (no tiene tablas propias) |
| incidencias | `marcacion`, `trabajador` | Sí, solo lee (no tiene tablas propias) |
| reportes | `importacion`, `cambio_importacion`, `marcacion`, `trabajador` | Sí, solo lee (no tiene tablas propias) |
| auditoria | `auditoria` | No |
| papeletas | `papeleta`, `regularizacion` | No |
| llamados | `llamado_atencion` | No (usa el servicio de asistencia) |
| descuentos | `trabajador_sueldo`, `parametro` (clave `descuento_base`) | No (usa el servicio de asistencia) |
| panel | — | No tiene tablas; usa asistencia, descuentos y llamados |

La regla del ADR-001 ("un módulo no lee tablas de otro") no se cumple en las **lecturas**. Las escrituras sí son del módulo
dueño. Conviene corregir el texto del ADR, no el código.
