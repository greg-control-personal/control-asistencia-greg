# Backend

Node.js 22.13+ sin dependencias externas (solo `mysql2` para el modo oficina).

| Comando | Qué hace |
|---|---|
| `npm run demo` | Modo demo con SQLite y datos ficticios (`datos/demo.sqlite`) |
| `npm run demo:reiniciar` | Igual, borrando antes la base de demo |
| `npm start` | Modo oficina (MySQL, configuración en `.env`) |
| `npm test` | Pruebas automáticas |
| `node src/cli.js crear-usuario <usuario> "<Nombre>"` | Crea un usuario |
| `node scripts/generar-demo.js` | Regenera `../datos-demo` |
