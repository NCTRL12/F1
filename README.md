# F1 Live Dashboard

App web estetica para visualizar datos de Formula 1 con OpenF1.

## Ejecutar

```bash
npm start
```

Abre `http://localhost:4173`.

## Datos

La app usa OpenF1 y consulta sesiones, pilotos, posiciones, intervalos, vueltas, telemetria, ubicacion, clima, race control, pit stops, stints, radio, adelantamientos y campeonatos.

OpenF1 indica en su documentacion que el historico desde 2023 es accesible sin autenticacion, mientras que el dato realmente en vivo requiere suscripcion. Si no hay una sesion activa o no tienes acceso live, el dashboard muestra la ultima sesion disponible.

Si tu suscripcion requiere token, puedes arrancar el servidor con:

```bash
OPENF1_TOKEN=tu_token npm start
```

Tambien se admite `OPENF1_API_KEY` como cabecera `x-api-key`.
