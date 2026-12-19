# Contexto (C4 nivel 1)

```mermaid
flowchart LR
  TRAB(["Trabajador de la GRED"])
  RESP(["Responsable de Control de Personal<br/>(única usuaria)"])
  DEV(["Equipo de desarrollo"])
  BIO["Reloj biométrico"]
  SIGA[("SIGA Regional<br/>sistema oficial, no modificable")]
  SISGEDO[("SISGEDO<br/>trámite documentario")]
  JEFE(["Jefe inmediato"])
  PLA[("Planillas / AIRHSP")]
  SIS["Sistema de Control Interno<br/>de Asistencia"]

  TRAB -- "marca entrada y salida" --> BIO
  BIO --> SIGA
  RESP -- "registra marcas manuales con motivo" --> SIGA
  SIGA -- "exporta reportes .xls (a mano)" --> RESP
  RESP -- "importa, revisa y ajusta" --> SIS
  SIS -- "asistencia calculada, comparación y CSV" --> RESP
  RESP -. "consulta expedientes (sin integración)" .-> SISGEDO
  SIS -. "copia anonimizada por USB" .-> DEV
  JEFE -. "papeleta firmada (la registra la responsable)" .-> RESP
  PLA -. "sueldo, referencial (módulo Descuentos)" .-> RESP
  SIS -- "memorando de llamado de atención (impreso)" --> TRAB

  classDef propio fill:#1f4e79,color:#fff,stroke:#16365a
  classDef externo fill:#eceff1,color:#222,stroke:#90a4ae
  class SIS propio
  class BIO,SIGA,SISGEDO,PLA externo
```

- Los datos entran en una sola dirección: del SIGA al sistema, mediante archivos exportados. No hay conexión con su base.
- El sistema no se conecta con el SISGEDO: del expediente solo se guarda el número como sustento.
- Desde la v0.7.0: papeletas del jefe inmediato, memorando de llamado de atención y sueldos para el descuento referencial, todo registrado a mano por la responsable.
- Versión formal para presentar: [diagramas/02-contexto.svg](diagramas/02-contexto.svg).
- El servidor escucha en `127.0.0.1` por defecto (`config.js`), así que solo se abre desde la misma PC.
