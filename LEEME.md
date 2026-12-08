# Cambios (sobre tu GeoMetrics-limpio__2_.zip)
Copia estos 3 archivos en `js/` y ejecuta `herramientas/actualizar-app.bat`; recarga con Ctrl+F5.

- `js/civix-planos.js`  → marco estructural desde los muros (viga bajo cada muro, columna en cada extremo/cruce, luz máx. 4.8 m);
                          plano estructural, planta y 3D usan ese mismo marco; prompt de render «futurista».
- `js/civix-3d.js`      → arquitectura contemporánea: cubierta plana con pretil, revestimiento de piedra (planta baja) y listones
                          de madera (pisos altos), ventanales con baranda de vidrio, terrazas con baranda donde no hay piso encima,
                          portón de lamas con LED, mobiliario por ambiente, auto, piscina con luz, seto, jardineras y árboles.
- `js/civix-3d-babylon.js` → materiales PBR de las piezas nuevas, luces LED de la piscina y del portón; captura de 512 px para FLUX.2.

## Actualización: visor 3D más realista (js/civix-3d-babylon.js)
- Relieve real (mapas de normales) en estuco, concreto, piedra, madera, césped y asfalto.
- Luz cálida interior por ambiente (hasta 5 por piso) y luminarias empotradas en el cielorraso: en «Hora azul» y «Noche» los interiores se ven encendidos a través del vidrio.
- Arboleda de fondo que rodea el lote (menos el frente) y grano de película leve.
- La ventana del render IA aclara que es una imagen 2D y trae el botón «Volver al 3D y girar».
