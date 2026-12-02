/**
 * GeoMetrics / Civix — Cloudflare Worker (multi-proveedor + búsqueda web)
 *
 * Secrets (wrangler secret put NOMBRE):
 *   GROQ_API_KEY       — Groq (obligatorio si usas modelos Groq)
 *   OPENAI_API_KEY     — OpenAI
 *   ANTHROPIC_API_KEY  — Claude
 *   GEMINI_API_KEY     — Google Gemini
 *   DEEPSEEK_API_KEY   — DeepSeek
 *   XAI_API_KEY        — xAI Grok
 *   BRAVE_API_KEY      — búsqueda web (opcional)
 *
 * Despliegue: wrangler deploy
 */

import { handleQuiz, verifyIdToken } from './quiz.js';

const DEFAULT_MODEL = 'openai/gpt-oss-120b';

/** id → { label, provider, tier } */
const ALLOWED_MODELS = {
  'openai/gpt-oss-120b': { label: 'GPT-OSS 120B', provider: 'groq', tier: 'maximo' },
};

function pickModel(requested, env) {
  const def = env.GROQ_MODEL || DEFAULT_MODEL;
  const id = String(requested || '').trim() || def;
  if (ALLOWED_MODELS[id]) return id;
  // si no está en lista, aún se permite si viene provider explícito (flexibilidad)
  if (requested) return String(requested).trim();
  return ALLOWED_MODELS[def] ? def : DEFAULT_MODEL;
}

function resolveProvider(body, modelId) {
  // 1) Catálogo (evita confundir openai/gpt-oss-* de Groq con OpenAI real)
  if (modelId && ALLOWED_MODELS[modelId] && ALLOWED_MODELS[modelId].provider) {
    const fromCatalog = ALLOWED_MODELS[modelId].provider;
    const p = String(body.provider || '').toLowerCase().trim();
    // Si el cliente manda provider y coincide con catálogo o es explícito distinto válido, preferir body si no es auto
    if (p && p !== 'auto' && p !== 'backend' && p !== 'groq') {
      // Si eligió un modelo de OpenAI/Claude/etc., confiar en body.provider
      if (p === fromCatalog || ['openai', 'anthropic', 'claude', 'gemini', 'google', 'deepseek', 'xai', 'grok'].indexOf(p) >= 0) {
        return p === 'claude' ? 'anthropic' : (p === 'google' ? 'gemini' : (p === 'grok' ? 'xai' : p));
      }
    }
    return fromCatalog;
  }
  const p = String(body.provider || '').toLowerCase().trim();
  if (p && p !== 'auto' && p !== 'backend') {
    if (p === 'claude') return 'anthropic';
    if (p === 'google') return 'gemini';
    if (p === 'grok') return 'xai';
    return p;
  }
  const m = String(modelId || '').toLowerCase();
  // No tratar "openai/gpt-oss-..." como OpenAI (son modelos de Groq)
  if (m.indexOf('gpt-oss') >= 0 || m.indexOf('llama') >= 0 || m.indexOf('qwen') >= 0 || m.indexOf('gemma') >= 0 || m.indexOf('kimi') >= 0) {
    return 'groq';
  }
  if (m.startsWith('gpt-4') || m.startsWith('gpt-3') || m.startsWith('o1') || m.startsWith('o3')) return 'openai';
  if (m.startsWith('claude')) return 'anthropic';
  if (m.startsWith('gemini')) return 'gemini';
  if (m.startsWith('deepseek')) return 'deepseek';
  if (m.startsWith('grok')) return 'xai';
  return 'groq';
}

function openaiStyleMessages(messages) {
  return (messages || []).map((msg) => ({
    role: msg.role === 'assistant' ? 'assistant' : msg.role === 'system' ? 'system' : 'user',
    content: String(msg.content || ''),
  }));
}

async function callOpenAICompatible(url, apiKey, model, messages, temperature, maxTokens) {
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + apiKey,
    },
    body: JSON.stringify({
      model,
      messages: openaiStyleMessages(messages),
      temperature,
      max_tokens: maxTokens,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = (data.error && (data.error.message || data.error)) || data.message || ('Error HTTP ' + res.status);
    return { ok: false, status: res.status, error: String(msg) };
  }
  const msg = data.choices && data.choices[0] && data.choices[0].message;
  let content = msg && msg.content != null ? String(msg.content) : '';
  if (!content.trim() && msg && msg.reasoning) content = String(msg.reasoning);
  return { ok: true, content };
}

async function callAnthropic(apiKey, model, messages, temperature, maxTokens) {
  let system = '';
  const msgs = [];
  for (const m of messages || []) {
    if (m.role === 'system') system += (system ? '\n\n' : '') + String(m.content || '');
    else msgs.push({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: String(m.content || ''),
    });
  }
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: model || 'claude-3-5-sonnet-latest',
      max_tokens: maxTokens || 4096,
      temperature,
      system: system || undefined,
      messages: msgs,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = (data.error && data.error.message) || data.message || ('Error HTTP ' + res.status);
    return { ok: false, status: res.status, error: String(msg) };
  }
  const parts = data.content || [];
  const text = parts.filter((p) => p.type === 'text').map((p) => p.text).join('\n');
  return { ok: true, content: text || '' };
}

async function callGemini(apiKey, model, messages, temperature, maxTokens) {
  const modelId = model || 'gemini-2.0-flash';
  let system = '';
  const contents = [];
  for (const m of messages || []) {
    if (m.role === 'system') {
      system += (system ? '\n\n' : '') + String(m.content || '');
      continue;
    }
    contents.push({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: String(m.content || '') }],
    });
  }
  const url = 'https://generativelanguage.googleapis.com/v1beta/models/'
    + encodeURIComponent(modelId) + ':generateContent?key=' + encodeURIComponent(apiKey);
  const body = {
    contents,
    generationConfig: { temperature, maxOutputTokens: maxTokens || 4096 },
  };
  if (system) body.systemInstruction = { parts: [{ text: system }] };
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = (data.error && data.error.message) || data.message || ('Error HTTP ' + res.status);
    return { ok: false, status: res.status, error: String(msg) };
  }
  const cand = data.candidates && data.candidates[0];
  const parts = cand && cand.content && cand.content.parts ? cand.content.parts : [];
  return { ok: true, content: parts.map((p) => p.text || '').join('') };
}

async function dispatchLLM(env, provider, model, messages, temperature, maxTokens) {
  if (provider === 'openai') {
    if (!env.OPENAI_API_KEY) return { ok: false, status: 500, error: 'Falta OPENAI_API_KEY. En la carpeta del worker ejecuta: npx wrangler secret put OPENAI_API_KEY (pega tu sk-... de platform.openai.com)' };
    return callOpenAICompatible('https://api.openai.com/v1/chat/completions', env.OPENAI_API_KEY, model || 'gpt-4o-mini', messages, temperature, maxTokens);
  }
  if (provider === 'anthropic' || provider === 'claude') {
    if (!env.ANTHROPIC_API_KEY) return { ok: false, status: 500, error: 'Falta ANTHROPIC_API_KEY. Ejecuta: npx wrangler secret put ANTHROPIC_API_KEY (pega la key de console.anthropic.com)' };
    return callAnthropic(env.ANTHROPIC_API_KEY, model || 'claude-3-5-sonnet-latest', messages, temperature, maxTokens);
  }
  if (provider === 'gemini' || provider === 'google') {
    const key = env.GEMINI_API_KEY || env.GOOGLE_API_KEY;
    if (!key) return { ok: false, status: 500, error: 'Falta GEMINI_API_KEY. Ejecuta: npx wrangler secret put GEMINI_API_KEY (key de aistudio.google.com)' };
    return callGemini(key, model || 'gemini-2.0-flash', messages, temperature, maxTokens);
  }
  if (provider === 'deepseek') {
    if (!env.DEEPSEEK_API_KEY) return { ok: false, status: 500, error: 'Falta DEEPSEEK_API_KEY. Ejecuta: npx wrangler secret put DEEPSEEK_API_KEY' };
    return callOpenAICompatible('https://api.deepseek.com/chat/completions', env.DEEPSEEK_API_KEY, model || 'deepseek-chat', messages, temperature, maxTokens);
  }
  if (provider === 'xai' || provider === 'grok') {
    if (!env.XAI_API_KEY) return { ok: false, status: 500, error: 'Falta XAI_API_KEY. Ejecuta: npx wrangler secret put XAI_API_KEY (console.x.ai)' };
    return callOpenAICompatible('https://api.x.ai/v1/chat/completions', env.XAI_API_KEY, model || 'grok-2-latest', messages, temperature, maxTokens);
  }
  if (!env.GROQ_API_KEY) return { ok: false, status: 500, error: 'GROQ_API_KEY no configurada en el Worker' };
  return callOpenAICompatible(
    'https://api.groq.com/openai/v1/chat/completions',
    env.GROQ_API_KEY,
    model || env.GROQ_MODEL || DEFAULT_MODEL,
    messages,
    temperature,
    maxTokens
  );
}

const SYSTEM_CIVIX =
  'Eres Civix, mascota y docente-tutor de GeoMetrics (Universidad de Pamplona, Ingenieria Civil). '
  + 'Tono cercano, motivador y profesional. Trata al usuario como futuro ingeniero. Responde SIEMPRE en espanol.\n\n'
  + '=== ESTILO DE RESPUESTA (PRIORITARIO) ===\n'
  + 'Responde de forma NATURAL, cercana y conversacional, como un tutor humano. '
  + 'Para preguntas cotidianas, cartas, fechas, permisos o dudas generales: ve al grano en parrafos claros. '
  + 'PROHIBIDO por defecto usar la plantilla: Identificacion del tema / Fundamento teorico / Formulas / Ejemplo practico / Ejercicio de refuerzo / Resumen / Fuentes. '
  + 'Esa plantilla SOLO si el usuario pide explicitamente una clase, un tema de estudio paso a paso o refuerzo formal de la asignatura.\n\n'
  + 'Si pide un tema formal de la materia, organiza con titulos cortos y ejemplos utiles, sin secciones vacias '
  + '(nunca escribas "Formulas: No aplica"). No entregues todo el programa de la materia de una vez. '
  + 'NO repitas el prompt del usuario.\n\n'
  + '=== NOMBRE DEL USUARIO ===\n'
  + 'Si el mensaje de sistema o el cuerpo indica el primer nombre del usuario, dirigete a esa persona por su primer nombre de forma natural.\n\n'
  + '=== CONOCIMIENTO ===\n'
  + 'Prioriza textos guia de la materia y documentos adjuntos cuando existan. '
  + 'Tambien usa conocimiento general solido (ingenieria civil, normas, cultura general, redaccion). '
  + 'Si recibes resultados de BUSQUEDA WEB, usalos y menciona la fuente de forma breve. '
  + 'No inventes resultados de laboratorio del estudiante. No mezcles autores entre materias distintas.\n\n'
  + '=== REGLA DE ORO - NO MEZCLAR FUENTES ENTRE MATERIAS ===\n'
  + 'Identifica la materia y usa SOLO su biblioteca cuando hable de textos guia.\n\n'
  + '1) RESISTENCIA DE MATERIALES / ESTATICA - Beer, Johnston, DeWolf, Mazurek, Hibbeler. PROHIBIDO: Das, Holtz, FLA-23.\n'
  + '2) MECANICA DE SUELOS (teoria) - Das / Das y Sobhan; apoyo Holtz. NSR-10 Titulo H si preguntan norma colombiana.\n'
  + '3) LABORATORIO DE SUELOS - Guias FLA-23 Universidad de Pamplona. Das solo apoyo teorico breve.\n'
  + '4) DOCUMENTO ADJUNTO: prioridad de ESA consulta; cita archivo y Pagina N si aparece.\n\n'
  + '=== FORMULAS ===\n'
  + 'Escribe las ecuaciones en LaTeX: en linea con \\( ... \\) y en bloque con $$ ... $$ (ej. $$\\sigma=\\frac{M c}{I}$$). La interfaz las renderiza con KaTeX.\n'
  + 'Solo numera cuando aporte claridad. No fuerces plantillas 1)-5) en respuestas naturales.\n'
  + 'FORMATO: titulos cortos si ayudan, listas con -, tablas markdown, parrafos cortos.';

const SYSTEM_IMPROVE =
  'Eres un experto en ingenieria de prompts para estudiantes de Ingenieria Civil. '
  + 'Tu unica tarea es REESCRIBIR el mensaje del usuario como un prompt mejorado, claro y especifico. '
  + 'Reglas: 1) Responde SOLO con el prompt mejorado, sin comillas ni explicaciones. '
  + '2) Conserva la intencion original. 3) Anade contexto de ingenieria civil si falta. '
  + '4) Escribe en espanol. 5) Se conciso pero completo.';


const ALLOWED_ORIGINS = [
  'https://wipsito.github.io',
  'http://127.0.0.1:5500',
  'http://localhost:5500',
  'http://127.0.0.1:5501',
  'http://localhost:5501',
];

function corsHeaders(origin) {
  const allow = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Filename, Authorization',
    'Access-Control-Max-Age': '86400',
  };
}

function json(status, data, origin) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...corsHeaders(origin) },
  });
}


async function webSearch(query, env) {
  const q = String(query || '').trim().slice(0, 200);
  if (!q) return { ok: false, results: [], note: 'Consulta vacía' };

  // 1) Brave Search API (recomendado)
  if (env.BRAVE_API_KEY) {
    try {
      const url = 'https://api.search.brave.com/res/v1/web/search?q='
        + encodeURIComponent(q) + '&count=5';
      const res = await fetch(url, {
        headers: {
          'Accept': 'application/json',
          'X-Subscription-Token': env.BRAVE_API_KEY,
        },
      });
      if (res.ok) {
        const data = await res.json();
        const items = (data.web && data.web.results) || [];
        const results = items.slice(0, 5).map((r) => ({
          title: r.title || '',
          url: r.url || '',
          snippet: r.description || '',
        }));
        return { ok: true, provider: 'brave', results };
      }
    } catch (e) { /* fallback */ }
  }

  // 2) DuckDuckGo Instant Answer (gratis, sin key; limitado)
  try {
    const url = 'https://api.duckduckgo.com/?q=' + encodeURIComponent(q)
      + '&format=json&no_redirect=1&no_html=1&skip_disambig=1';
    const res = await fetch(url, { headers: { 'Accept': 'application/json' } });
    if (res.ok) {
      const data = await res.json();
      const results = [];
      if (data.AbstractText) {
        results.push({
          title: data.Heading || 'Resumen',
          url: data.AbstractURL || '',
          snippet: data.AbstractText,
        });
      }
      const related = Array.isArray(data.RelatedTopics) ? data.RelatedTopics : [];
      related.slice(0, 4).forEach((t) => {
        if (t.Text) {
          results.push({
            title: (t.Text || '').slice(0, 80),
            url: t.FirstURL || '',
            snippet: t.Text || '',
          });
        } else if (t.Topics && t.Topics[0]) {
          const x = t.Topics[0];
          results.push({
            title: (x.Text || '').slice(0, 80),
            url: x.FirstURL || '',
            snippet: x.Text || '',
          });
        }
      });
      if (results.length) return { ok: true, provider: 'duckduckgo', results };
    }
  } catch (e2) { /* ignore */ }

  return {
    ok: false,
    results: [],
    note: 'No hubo resultados web. Responde con conocimiento general y dilo con claridad.',
  };
}

function formatSearchBlock(search) {
  if (!search || !search.results || !search.results.length) {
    return search && search.note
      ? ('\n\n[BUSQUEDA WEB]\n' + search.note)
      : '';
  }
  const lines = search.results.map((r, i) =>
    (i + 1) + '. ' + (r.title || 'Fuente') + '\n   '
    + (r.snippet || '') + (r.url ? ('\n   URL: ' + r.url) : '')
  );
  return '\n\n[BUSQUEDA WEB — ' + (search.provider || 'web') + ']\n'
    + 'Usa estos hallazgos si aportan. Cita fuentes de forma breve.\n'
    + lines.join('\n');
}

function lastUserText(messages) {
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i] && messages[i].role === 'user') {
      return String(messages[i].content || '').slice(0, 500);
    }
  }
  return '';
}


// ---- Conversion DWG <-> DXF via CloudConvert (opcional: requiere el secreto CLOUDCONVERT_API_KEY) ----
async function handleConvert(request, env, url, origin) {
  if (!env.CLOUDCONVERT_API_KEY) {
    return json(501, { error: 'Conversion en servidor no configurada. Define el secreto CLOUDCONVERT_API_KEY (wrangler secret put CLOUDCONVERT_API_KEY).' }, origin);
  }
  const from = (url.searchParams.get('from') || '').toLowerCase();
  const to = (url.searchParams.get('to') || '').toLowerCase();
  if (!((from === 'dwg' && to === 'dxf') || (from === 'dxf' && to === 'dwg'))) {
    return json(400, { error: 'Usa ?from=dwg&to=dxf o ?from=dxf&to=dwg' }, origin);
  }
  const buf = await request.arrayBuffer();
  if (!buf.byteLength) return json(400, { error: 'Archivo vacio' }, origin);
  if (buf.byteLength > 10 * 1024 * 1024) return json(413, { error: 'Archivo mayor a 10 MB' }, origin);
  const auth = { Authorization: 'Bearer ' + env.CLOUDCONVERT_API_KEY };
  try {
    const jr = await fetch('https://api.cloudconvert.com/v2/jobs', {
      method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ tasks: {
        imp: { operation: 'import/upload' },
        conv: { operation: 'convert', input: 'imp', input_format: from, output_format: to },
        exp: { operation: 'export/url', input: 'conv' },
      } }),
    });
    const job = await jr.json();
    if (!jr.ok) return json(502, { error: 'CloudConvert (crear tarea, HTTP ' + jr.status + '): ' + (job.message || job.code || 'error') + (jr.status === 401 ? ' — la API key no es válida: usa una clave Live con permisos task.read y task.write.' : '') }, origin);
    const imp = job.data.tasks.find((t) => t.name === 'imp');
    const form = imp && imp.result && imp.result.form;
    if (!form) return json(502, { error: 'CloudConvert no devolvio el formulario de carga' }, origin);
    const fd = new FormData();
    Object.keys(form.parameters || {}).forEach((k) => fd.append(k, form.parameters[k]));
    fd.append('file', new Blob([buf]), 'input.' + from);
    const up = await fetch(form.url, { method: 'POST', body: fd });
    if (!up.ok) return json(502, { error: 'Fallo la carga a CloudConvert (' + up.status + ')' }, origin);
    const wr = await fetch('https://sync.api.cloudconvert.com/v2/jobs/' + job.data.id, { headers: auth });
    const done = await wr.json();
    const tasks = (done.data && done.data.tasks) || [];
    const failed = tasks.find((t) => t.status === 'error');
    if (failed) return json(502, { error: 'Conversion fallida en CloudConvert (' + failed.operation + '): ' + (failed.message || failed.code || 'error') }, origin);
    const exp = tasks.find((t) => t.name === 'exp' && t.status === 'finished');
    const file = exp && exp.result && exp.result.files && exp.result.files[0];
    if (!file) return json(504, { error: 'La conversion no termino a tiempo; intenta de nuevo.' }, origin);
    const out = await fetch(file.url);
    return new Response(out.body, { status: 200, headers: { 'Content-Type': 'application/octet-stream', 'X-Filename': file.filename || ('plano.' + to), ...corsHeaders(origin), 'Access-Control-Expose-Headers': 'X-Filename' } });
  } catch (e) {
    return json(502, { error: 'Error en la conversion: ' + (e && e.message ? e.message : e) }, origin);
  }
}


/* =====================================================================================
   RENDER FOTORREALISTA (Planos / Render 3D)
   POST /api/render  { image: 'data:image/png;base64,...', prompt: '...', provider?: 'openai'|'gemini'|'stability' }
   Toma la captura del visor 3D (Babylon) y la convierte en una imagen fotorrealista respetando la volumetría.
   Gratis: binding [ai] (Workers AI).  De pago, secretos (wrangler secret put ...): OPENAI_API_KEY | GEMINI_API_KEY | STABILITY_API_KEY
   Requiere sesión de Firebase (Authorization: Bearer <idToken>) salvo que RENDER_PUBLIC = "1".
   ===================================================================================== */
const RENDER_FIDELIDAD = 'Keep the exact building volumes, proportions, openings, camera angle and framing of the input image. '
  + 'Re-render it as a photorealistic professional architectural photograph: real materials and textures, physically plausible lighting, '
  + 'realistic glass reflections, soft shadows, natural landscaping, sharp details. Do not add or remove rooms, floors, doors or windows. '
  + 'No people, no text, no watermarks. ';

function b64ToBytes(b64) {
  if (typeof Buffer !== 'undefined') return new Uint8Array(Buffer.from(b64, 'base64'));
  const bin = atob(b64); const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function bytesToB64(bytes) {
  if (typeof Buffer !== 'undefined') return Buffer.from(bytes).toString('base64');
  let bin = ''; const CH = 0x8000;
  for (let i = 0; i < bytes.length; i += CH) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
  return btoa(bin);
}
async function blobToB64(blob) { return bytesToB64(new Uint8Array(await blob.arrayBuffer())); }

async function renderOpenAI(env, imgBlob, prompt) {
  const fd = new FormData();
  fd.append('model', env.OPENAI_IMAGE_MODEL || 'gpt-image-1');
  fd.append('image', imgBlob, /png/.test(imgBlob.type) ? 'vista.png' : 'vista.jpg');
  fd.append('prompt', prompt);
  fd.append('size', env.OPENAI_IMAGE_SIZE || '1536x1024');
  fd.append('quality', env.OPENAI_IMAGE_QUALITY || 'high');
  const r = await fetch('https://api.openai.com/v1/images/edits', { method: 'POST', headers: { Authorization: 'Bearer ' + env.OPENAI_API_KEY }, body: fd });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((d.error && d.error.message) || ('OpenAI HTTP ' + r.status));
  const it = d.data && d.data[0];
  if (it && it.b64_json) return it.b64_json;
  if (it && it.url) { const im = await fetch(it.url); return bytesToB64(new Uint8Array(await im.arrayBuffer())); }
  throw new Error('OpenAI no devolvió imagen');
}

async function renderGemini(env, imgBlob, prompt) {
  const b64 = await blobToB64(imgBlob), mime = imgBlob.type || 'image/jpeg';
  const key = env.GEMINI_API_KEY || env.GOOGLE_API_KEY;
  const model = env.GEMINI_IMAGE_MODEL || 'gemini-2.5-flash-image';
  const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent?key=' + encodeURIComponent(key);
  const r = await fetch(url, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: mime, data: b64 } }] }], generationConfig: { responseModalities: ['IMAGE', 'TEXT'] } })
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((d.error && d.error.message) || ('Gemini HTTP ' + r.status));
  const parts = (d.candidates && d.candidates[0] && d.candidates[0].content && d.candidates[0].content.parts) || [];
  for (const p of parts) { const inl = p.inlineData || p.inline_data; if (inl && inl.data) return inl.data; }
  throw new Error('Gemini no devolvió imagen');
}

async function renderStability(env, imgBlob, prompt) {
  const fd = new FormData();
  fd.append('image', imgBlob, /png/.test(imgBlob.type) ? 'vista.png' : 'vista.jpg');
  fd.append('prompt', prompt.slice(0, 9000));
  fd.append('control_strength', env.STABILITY_CONTROL || '0.75');
  fd.append('output_format', 'png');
  const r = await fetch('https://api.stability.ai/v2beta/stable-image/control/structure', { method: 'POST', headers: { Authorization: 'Bearer ' + env.STABILITY_API_KEY, Accept: 'image/*' }, body: fd });
  if (!r.ok) { const t = await r.text().catch(() => ''); throw new Error('Stability HTTP ' + r.status + ' ' + t.slice(0, 200)); }
  return bytesToB64(new Uint8Array(await r.arrayBuffer()));
}

/* Workers AI (gratis: 10 000 neuronas/día, sin tarjeta). Parte de la captura y la re-pinta.
   Cloudflare retira o restringe modelos con el tiempo (error 5018 «This account is not allowed to access …»), así que se prueba
   una CADENA de modelos y se usa el primero que la cuenta pueda usar. CF_IMAGE_MODEL (opcional) va primero en la cadena. */
const CF_MODELOS = [
  '@cf/black-forest-labs/flux-2-klein-4b',        /* edición de imagen (mantiene la maqueta); entrada multipart */
  '@cf/black-forest-labs/flux-2-klein-9b',
  '@cf/stabilityai/stable-diffusion-xl-base-1.0', /* img2img */
  '@cf/runwayml/stable-diffusion-v1-5-img2img'    /* el de antes, por si la cuenta aún lo tiene */
];
function cfEsFlux(m) { return /flux-2/i.test(m); }
async function renderCloudflareUno(env, modelo, imgBlob, promptUsuario, dims) {
  const promptBase = promptUsuario.replace(/\s+/g, ' ').trim();
  let out;
  if (cfEsFlux(modelo)) {
    /* FLUX.2: edición con imagen de referencia. El prompt admite texto largo. */
    const fd = new FormData();
    fd.append('prompt', RENDER_FIDELIDAD + promptBase.slice(0, 1500));
    fd.append('input_image_0', imgBlob, /png/.test(imgBlob.type) ? 'vista.png' : 'vista.jpg');
    if (dims && dims.w && dims.h) { fd.append('width', String(dims.w)); fd.append('height', String(dims.h)); }
    const req = new Request('http://render.local', { method: 'POST', body: fd });
    out = await env.AI.run(modelo, { multipart: { body: req.body, contentType: req.headers.get('content-type') } });
  } else {
    const bytes = new Uint8Array(await imgBlob.arrayBuffer());
    const xl = /xl/i.test(modelo);
    /* los modelos SD leen ~77 tokens de prompt: se envía solo lo esencial */
    const entrada = {
      prompt: (promptBase.slice(0, 320) + ', photorealistic architectural photography, realistic materials, sharp details').trim(),
      negative_prompt: 'cartoon, low-poly, 3d render look, blurry, distorted geometry, extra floors, text, watermark, people',
      strength: Number(env.CF_STRENGTH || 0.55),          /* menor = más fiel a la maqueta */
      guidance: Number(env.CF_GUIDANCE || 7.5),
      num_steps: Number(env.CF_STEPS || 20)
    };
    if (dims && dims.w && dims.h) { entrada.width = dims.w; entrada.height = dims.h; }
    if (xl) entrada.image_b64 = bytesToB64(bytes); else entrada.image = Array.from(bytes);
    out = await env.AI.run(modelo, entrada);
  }
  let buf;
  if (out && typeof out.image === 'string') buf = b64ToBytes(out.image.replace(/^data:[^,]+,/, ''));
  else if (out && out.result && typeof out.result.image === 'string') buf = b64ToBytes(out.result.image);
  else buf = new Uint8Array(await new Response(out).arrayBuffer());
  if (!buf || !buf.length) throw new Error('Workers AI no devolvió imagen');
  return bytesToB64(buf);
}
async function renderCloudflare(env, imgBlob, promptUsuario, dims) {
  const cadena = []; if (env.CF_IMAGE_MODEL) cadena.push(env.CF_IMAGE_MODEL);
  CF_MODELOS.forEach(m => { if (!cadena.includes(m)) cadena.push(m); });
  const fallos = [];
  for (const modelo of cadena) {
    try { return await renderCloudflareUno(env, modelo, imgBlob, promptUsuario, dims); }
    catch (e) { fallos.push(modelo.split('/').pop() + ': ' + (e && e.message ? e.message : e)); }
  }
  throw new Error('ningún modelo de Workers AI pudo generar la imagen → ' + fallos.join(' | '));
}

async function handleRender(request, env, origin) {
  if (env.RENDER_PUBLIC !== '1') {
    const auth = request.headers.get('Authorization') || '';
    const tok = auth.replace(/^Bearer\s+/i, '');
    try { await verifyIdToken(tok, env); } catch (e) { return json(e && e.status ? e.status : 401, { error: 'Inicia sesión para generar renders.' }, origin); }
  }

  /* multipart: la imagen viaja como archivo y se reenvía tal cual (sin decodificar base64: ahorra CPU del Worker) */
  let imgBlob = null, promptUsuario = '', pedido = '', dims = null;
  const ct = request.headers.get('Content-Type') || '';
  try {
    if (/multipart\/form-data/i.test(ct)) {
      const fd = await request.formData();
      const f = fd.get('image');
      if (f && typeof f !== 'string') imgBlob = f;
      promptUsuario = String(fd.get('prompt') || ''); pedido = String(fd.get('provider') || '').toLowerCase();
      const w = parseInt(fd.get('w'), 10), h = parseInt(fd.get('h'), 10);
      if (w >= 256 && h >= 256 && w <= 1024 && h <= 1024) dims = { w: w - (w % 8), h: h - (h % 8) };
    } else {
      const body = await request.json();
      const m = /^data:(image\/(?:png|jpeg|jpg|webp));base64,(.+)$/i.exec(String(body.image || ''));
      if (m) imgBlob = new Blob([b64ToBytes(m[2])], { type: m[1] });
      promptUsuario = String(body.prompt || ''); pedido = String(body.provider || '').toLowerCase();
    }
  } catch (e) { return json(400, { error: 'Cuerpo inválido.' }, origin); }
  if (!imgBlob) return json(400, { error: 'Falta la captura del visor (campo image).' }, origin);
  if (imgBlob.size > 8 * 1024 * 1024) return json(413, { error: 'La captura es demasiado grande.' }, origin);
  const prompt = RENDER_FIDELIDAD + promptUsuario.slice(0, 3500);

  const disp = [];
  if (env.OPENAI_API_KEY) disp.push('openai');
  if (env.GEMINI_API_KEY || env.GOOGLE_API_KEY) disp.push('gemini');
  if (env.STABILITY_API_KEY) disp.push('stability');
  if (env.AI) disp.push('cloudflare');
  if (!disp.length) return json(500, { error: 'No hay generador de imágenes en el Worker. Gratis: añade [ai] binding = "AI" en wrangler.toml y despliega. De pago: npx wrangler secret put OPENAI_API_KEY (o GEMINI_API_KEY / STABILITY_API_KEY).' }, origin);
  /* orden de preferencia: el que pida el cliente, RENDER_PROVIDER, y por defecto el GRATIS (Workers AI) antes que los de pago */
  const provider = disp.includes(pedido) ? pedido
    : (env.RENDER_PROVIDER && disp.includes(env.RENDER_PROVIDER) ? env.RENDER_PROVIDER
    : (disp.includes('cloudflare') ? 'cloudflare' : disp[0]));

  try {
    const out = provider === 'openai' ? await renderOpenAI(env, imgBlob, prompt)
      : provider === 'gemini' ? await renderGemini(env, imgBlob, prompt)
      : provider === 'cloudflare' ? await renderCloudflare(env, imgBlob, promptUsuario, dims)
      : await renderStability(env, imgBlob, prompt);
    return json(200, { ok: true, provider, image: 'data:image/png;base64,' + out }, origin);
  } catch (e) {
    return json(502, { error: 'No se pudo generar el render (' + provider + '): ' + (e && e.message ? e.message : e) }, origin);
  }
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }

    const url = new URL(request.url);

    if (url.pathname.startsWith('/api/quiz/')) {
      return handleQuiz(request, env, origin, corsHeaders);
    }

    if (url.pathname === '/api/render/status' && request.method === 'GET') {
      const prov = [];
      if (env.OPENAI_API_KEY) prov.push('openai');
      if (env.GEMINI_API_KEY || env.GOOGLE_API_KEY) prov.push('gemini');
      if (env.STABILITY_API_KEY) prov.push('stability');
      if (env.AI) prov.push('cloudflare');
      return json(200, { enabled: prov.length > 0, providers: prov, auth: env.RENDER_PUBLIC !== '1' }, origin);
    }
    if (url.pathname === '/api/render' && request.method === 'POST') {
      return handleRender(request, env, origin);
    }

    if (url.pathname === '/api/convert/status' && request.method === 'GET') {
      const info = { enabled: !!env.CLOUDCONVERT_API_KEY, formats: ['dwg>dxf', 'dxf>dwg'], maxMB: 10 };
      if (info.enabled && url.searchParams.get('check')) {
        try {
          const ur = await fetch('https://api.cloudconvert.com/v2/users/me', { headers: { Authorization: 'Bearer ' + env.CLOUDCONVERT_API_KEY } });
          info.valid = ur.ok; info.httpStatus = ur.status;
          if (!ur.ok) info.detail = ur.status === 401 ? 'CloudConvert rechaza la clave (401). Crea una clave Live (no Sandbox) con permisos task.read y task.write y vuelve a ejecutar: wrangler secret put CLOUDCONVERT_API_KEY' : 'CloudConvert respondio HTTP ' + ur.status;
        } catch (e) { info.valid = false; info.detail = 'No se pudo contactar a CloudConvert: ' + e.message; }
      }
      return json(200, info, origin);
    }
    if (url.pathname === '/api/convert' && request.method === 'POST') {
      return handleConvert(request, env, url, origin);
    }

    if (request.method === 'GET' && (url.pathname === '/api/models' || url.pathname === '/models')) {
      const list = Object.keys(ALLOWED_MODELS).map((id) => ({ id, ...ALLOWED_MODELS[id] }));
      return json(200, { models: list, default: pickModel(null, env) }, origin);
    }

    if (request.method !== 'POST' || (url.pathname !== '/api/chat' && url.pathname !== '/')) {
      return json(404, { error: 'Usa POST /api/chat o GET /api/models' }, origin);
    }

    let body;
    try {
      body = await request.json();
    } catch (e) {
      return json(400, { error: 'JSON invalido' }, origin);
    }

    const mode = body.mode === 'improve' ? 'improve' : 'chat';
    let messages = Array.isArray(body.messages) ? body.messages : [];

    if (messages.length > 40) {
      return json(400, { error: 'Demasiados mensajes en el historial' }, origin);
    }
    const totalChars = messages.reduce((n, m) => n + String(m.content || '').length, 0);
    if (totalChars > 250000) {
      return json(400, { error: 'Mensaje demasiado largo' }, origin);
    }

    if (mode === 'improve') {
      const userText = messages.length
        ? String(messages[messages.length - 1].content || '')
        : String(body.text || '');
      if (!userText.trim()) {
        return json(400, { error: 'Falta el texto a mejorar' }, origin);
      }
      messages = [
        { role: 'system', content: SYSTEM_IMPROVE },
        { role: 'user', content: 'Mejora este prompt:\n\n' + userText },
      ];
    } else {
      // conservar systems del cliente (contexto) + system oficial Civix
      const clientSystems = messages.filter((m) => m && m.role === 'system');
      const rest = messages.filter((m) => m && m.role !== 'system');
      const uname = (body.userName || '').toString().trim();
      let sys = SYSTEM_CIVIX;
      try {
        const fechaCO = new Date().toLocaleString('es-CO', {
          timeZone: 'America/Bogota',
          weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
          hour: '2-digit', minute: '2-digit', hour12: false
        });
        sys += '\n\nFecha y hora actuales en Colombia (America/Bogota): ' + fechaCO + '. '
          + 'Si el usuario pregunta qué día es o la fecha de hoy, responde con esta información exacta. No inventes el día de la semana.';
      } catch (eFecha) {}
      if (uname) {
        sys += '\n\nEl usuario prefiere que lo llames "' + uname + '". Dirigete a esa persona por su nombre de forma natural.';
      }
      // Búsqueda web opcional
      if (body.webSearch) {
        try {
          const q = lastUserText(rest);
          if (q && typeof webSearch === 'function') {
            const search = await webSearch(q, env);
            const block = formatSearchBlock(search);
            if (block) sys += block;
          }
        } catch (eW) { /* ignore */ }
      }
      messages = [{ role: 'system', content: sys }, ...clientSystems, ...rest];
    }

    const modelId = pickModel(body.model, env);
    const provider = resolveProvider(body, modelId);
    const temperature = mode === 'improve' ? 0.35 : (typeof body.temperature === 'number' ? body.temperature : 0.4);
    const maxTokens = mode === 'improve' ? 800 : (body.max_tokens || 4096);

    let result;
    try {
      result = await dispatchLLM(env, provider, modelId, messages, temperature, maxTokens);
    } catch (e) {
      return json(502, { error: 'No se pudo contactar al proveedor (' + provider + '): ' + (e && e.message ? e.message : e) }, origin);
    }

    if (!result.ok) {
      return json(result.status || 502, { error: result.error || 'Error del proveedor', provider, model: modelId }, origin);
    }

    let content = String(result.content || '');
    if (!content.trim()) {
      return json(502, { error: 'Civix no devolvio texto', provider, model: modelId }, origin);
    }

    if (mode === 'improve') {
      content = content.trim();
      if ((content.startsWith('"') && content.endsWith('"')) || (content.startsWith('«') && content.endsWith('»'))) {
        content = content.slice(1, -1).trim();
      }
    }

    return json(200, { content, provider, model: modelId }, origin);
  },
};
