# Visor 3D con Babylon.js + render fotorrealista con IA

## 1) Babylon.js (visor)
El visor nuevo es `js/civix-3d-babylon.js` (ya enlazado en index.html, después de civix-3d.js).
Busca Babylon en este orden:
1. `js/vendor/babylon.js`  ← recomendado (funciona sin internet y entra en el caché de la app)
2. `https://cdn.babylonjs.com/babylon.js`

Para dejarlo local: descarga https://cdn.babylonjs.com/babylon.js y guárdalo como `js/vendor/babylon.js`
(junto a three.min.js). Three.js se queda: lo siguen usando los laboratorios 3D de los ensayos.
Si Babylon no carga, se abre el visor anterior automáticamente.
Después ejecuta `herramientas/actualizar-app.bat`.

## 2) Render con IA (botón «✨ Render fotorrealista (IA)»)
La clave NUNCA va en el navegador: va como secreto en el Worker de Cloudflare.
```
cd backend/cloudflare-worker
npx wrangler secret put OPENAI_API_KEY      # o GEMINI_API_KEY  o  STABILITY_API_KEY
npx wrangler deploy
```
- Proveedores: OpenAI (gpt-image-1, edición de imagen), Gemini (gemini-2.5-flash-image) o Stability (control por estructura).
  Si hay varias claves, `RENDER_PROVIDER` (variable) elige; por defecto usa la primera disponible.
- Endpoint: `POST /api/render` y `GET /api/render/status`. Usa la URL del Worker de js/config.js (cambia /api/chat por /api/render)
  o define `AI_CONFIG.renderUrl`.
- Exige sesión iniciada (token de Firebase). Para pruebas sin sesión: variable `RENDER_PUBLIC = "1"`.

## Si el botón ✨ dice «Failed to fetch»
Abre en el navegador `https://TU-WORKER.workers.dev/api/render/status`:
- «Not found / Usa POST /api/chat…» → el Worker es la versión vieja: ejecuta `npx wrangler deploy` en `backend/cloudflare-worker`.
- `{"enabled":false…}` → falta la clave: `npx wrangler secret put OPENAI_API_KEY` (o GEMINI / STABILITY) y `npx wrangler deploy`.
- `{"enabled":true,"providers":[…]}` → todo bien; mira `npx wrangler tail` mientras generas el render.
El visor también intenta este diagnóstico solo y escribe la causa en la ventana de error.
(wrangler.toml ahora trae `compatibility_flags = ["nodejs_compat"]`; hay que volver a desplegar.)
