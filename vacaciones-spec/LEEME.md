# Especificación ejecutable de las reglas de vacaciones

- `motor-vacaciones.js`: motor puro, sin base de datos ni dependencias, con las reglas en
  `PARAMS_DEFECTO`.
- `vacaciones.test.js`: 26 casos que pasan y 6 `todo`. Los `todo` son reglas que se confirman con la
  resolución interna.

```bash
node --test --test-reporter=spec vacaciones.test.js
```

## Cómo llevarlo al repositorio (lo hace la sesión del programa)

1. El motor pasa a `backend/src/modulos/vacaciones/motor.js`. Si el backend usa ESM, se cambian
   `require`/`module.exports` por `import`/`export`.
2. El test pasa a `backend/test/vacaciones.test.js`.
3. Con la resolución en mano:
   - cada `todo` se convierte en una prueba real o se elimina;
   - se ajustan los parámetros por defecto.

## Lo que ya encontraron las pruebas

- **Discrepancia.** El Excel de la oficina cuenta 13–31 oct 2025 (termina en viernes) como 19 días.
  Con la lectura literal del criterio SERVIR serían 21 (sábado y domingo incluidos). Por defecto el
  motor usa `finDeSemanaSiViernes: 'solo_fraccionado'`, que reproduce el Excel. **Hay que confirmar
  con la resolución cuál es la correcta.**
- **Hueco de la regla.** Jueves y lunes pedidos por separado cuestan 2 días y el fin de semana queda
  libre, mientras que viernes + lunes cuesta 4. Si la resolución lo cierra, cambia una prueba.
