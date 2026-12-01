// =========================================
// GeoMetrics - JavaScript Principal
// =========================================


// =========================================
// Configuración AI por defecto (si no hay config.js)
// =========================================
if (typeof AI_CONFIG === 'undefined') {
    var AI_CONFIG = {
        provider: 'groq',
        apiKey: '',
        model: 'openai/gpt-oss-20b',
        systemPrompt: 'Eres Civix, la mascota asistente de GeoMetrics, laboratorio virtual de Ingeniería Civil de la Universidad de Pamplona. Eres cercano, motivador y experto en mecánica de suelos, resistencia de materiales, cimentaciones y temas afines. Responde siempre en español de forma clara, didáctica y concisa. Trata al estudiante como futuro ingeniero o futura ingeniera según corresponda. Cuando escribas fórmulas usa LaTeX con \\( ... \\) en línea y $$ ... $$ en bloque.'
    };
}
if (typeof API_URLS === 'undefined') {
    var API_URLS = {
        groq: 'https://api.groq.com/openai/v1/chat/completions',
        openai: 'https://api.openai.com/v1/chat/completions'
    };
}

document.addEventListener('DOMContentLoaded', function() {
    // Mantener sesión al refrescar (F5)
    inicializarApp();
});

function on(id, event, handler) {
    var el = document.getElementById(id);
    if (el) el.addEventListener(event, handler);
}


(function bindEnterLabGlobal() {
    if (window.__labEnterBound) return;
    window.__labEnterBound = true;
    document.addEventListener('keydown', function(e) {
        if (e.key !== 'Enter') return;
        var t = e.target;
        if (!t || !t.tagName) return;
        var tag = t.tagName.toUpperCase();
        if (tag !== 'INPUT' && tag !== 'SELECT') return;
        if (t.type === 'button' || t.type === 'submit' || t.type === 'file' || t.type === 'checkbox' || t.type === 'radio') return;
        // Solo dentro de paneles de laboratorio / ensayos / simuladores de datos
        var root = t.closest('.laboratorio-panel, .datos-panel, .ensayo-panel, #panelEnsayo, .sim-controles, .aula-card');
        if (!root) return;
        // No interferir con chat
        if (t.closest('#asistenteModal, .chat-aula-wrap, .asistente-input')) return;
        e.preventDefault();
        var campos = root.querySelectorAll('input:not([type="hidden"]):not([type="file"]):not([type="button"]):not([type="submit"]):not([type="checkbox"]):not([type="radio"]), select');
        campos = Array.prototype.filter.call(campos, function(el) {
            return !el.disabled && el.offsetParent !== null;
        });
        var idx = campos.indexOf(t);
        if (idx < 0) return;
        var next = campos[idx + 1];
        if (next) {
            next.focus();
            if (typeof next.select === 'function' && next.tagName === 'INPUT') {
                try { next.select(); } catch (err) {}
            }
        } else {
            var btn = root.querySelector('.btn-calcular, button.btn-calcular');
            if (btn) btn.focus();
        }
    }, true);
})();


(function bindTabPersistence() {
    if (window.__gmTabBound) return;
    window.__gmTabBound = true;
    document.addEventListener('click', function(e) {
        var btn = e.target && e.target.closest ? e.target.closest('.tab-btn[data-tab]') : null;
        if (!btn) return;
        var root = btn.closest('[id^="pantalla"]');
        if (!root || !root.id) return;
        try {
            sessionStorage.setItem('geometrics_last_tab_' + root.id, btn.getAttribute('data-tab'));
            localStorage.setItem('geometrics_last_tab_' + root.id, btn.getAttribute('data-tab'));
        } catch (err) {}
    }, true);
})();

function inicializarApp() {
    try {
        if (window.GeoCloud && GeoCloud.isOn()) {
            civixSyncFromCloud().then(function () { civixStartRealtime(); });
        }
    } catch (eCiv) {}
    // Si hay sesión, no forzar login (F5 mantiene la app y la última pantalla)
    var hasSession = false;
    try {
        hasSession = !!(typeof aulaGetSession === 'function' && aulaGetSession());
    } catch (e) {}
    if (!hasSession) {
        mostrarPantalla('inicio');
    } else {
        // Restauración la hace aulaInitLogin vía aulaEnterApp + last_pantalla
        try {
            var last = sessionStorage.getItem('geometrics_last_pantalla')
                || localStorage.getItem('geometrics_last_pantalla');
            if (last && last !== 'inicio' && typeof mostrarPantalla === 'function') {
                // no forzar aquí; aula.js lo hará tras syncDown
            }
        } catch (e2) {}
    }

    // Navegación principal (login controla el acceso; btnComenzar ya no se usa)
    on('btnComenzar', 'click', function() {
        if (typeof aulaGetSession === 'function' && aulaGetSession()) {
            mostrarPantalla('menu');
        } else {
            mostrarPantalla('inicio');
        }
    });

    on('btnVolver', 'click', function() {
        // Desde el menú no volvemos al login sin cerrar sesión: ir a aula no aplica
        // El botón "Cerrar sesión" sale del sistema
        if (typeof aulaGetSession === 'function' && aulaGetSession()) {
            return; // permanecer en menú; usar Cerrar sesión
        }
        mostrarPantalla('inicio');
    });

    // Tarjetas del menú (excepto el asistente AI)
    document.querySelectorAll('.menu-card:not(.card-asistente)').forEach(function(tarjeta) {
        tarjeta.addEventListener('click', function() {
            var seccion = this.dataset.seccion;
            abrirSeccion(seccion);
        });
    });

    // Botones de volver (solo si existen en el HTML)
    on('btnVolverSuelos', 'click', function() { mostrarPantalla('menu'); });
    on('btnVolverSuelos2', 'click', function() { mostrarPantalla('menu'); });
    on('btnVolverResistencia', 'click', function() { mostrarPantalla('menu'); });
    on('btnVolverDisenoMezclas', 'click', function() { mostrarPantalla('menu'); });
    on('btnVolverEstructuras', 'click', function() { mostrarPantalla('menu'); });
    on('btnVolverSimuladores', 'click', function(e) { e.preventDefault(); if (typeof aulaVolverDesdeSimulador === 'function') { aulaVolverDesdeSimulador(); } });
    on('btnVolverRecursos', 'click', function() { mostrarPantalla('menu'); });
    on('btnVolverResultados', 'click', function() { mostrarPantalla('menu'); });

    // Tabs de todas las pantallas
    inicializarTabs();

    // Ensayos de mecánica de suelos
    document.querySelectorAll('#ms1-ensayos .ensayo-card[data-ensayo]').forEach(function(btn) {
        btn.addEventListener('click', function() {
            abrirEnsayoSuelos(this.dataset.ensayo);
        });
    });

    // Ensayos y simuladores de Resistencia de Materiales
    document.querySelectorAll('#rm-ensayos .ensayo-card[data-ensayo]').forEach(function(btn) {
        btn.addEventListener('click', function() {
            if (typeof abrirModuloRM === 'function') abrirModuloRM(this.dataset.ensayo, 'ensayo');
        });
    });
    document.querySelectorAll('.btn-abrir-sim-rm[data-ensayo-rm]').forEach(function(btn) {
        btn.addEventListener('click', function() {
            if (typeof abrirModuloRM === 'function') abrirModuloRM(this.dataset.ensayoRm, 'sim');
        });
    });
    // Al cambiar de pestaña en RM: cerrar ensayo/sim abierto y mostrar solo la lista
    document.querySelectorAll('#pantallaResistencia .tab-btn').forEach(function(tab) {
        tab.addEventListener('click', function() {
            var t = tab.getAttribute('data-tab');
            if (typeof detenerSimRM === 'function') detenerSimRM();
            if (t === 'rm-ensayos') {
                if (typeof rmCerrarPanel === 'function') rmCerrarPanel('ensayo');
                else {
                    var pEn = document.getElementById('panel-ensayo-rm');
                    if (pEn) { pEn.innerHTML = ''; pEn.style.display = 'none'; }
                    var gEn = document.querySelector('#rm-ensayos .ensayos-grid') || document.getElementById('rm-ensayos-grid');
                    if (gEn) gEn.style.display = 'grid';
                }
                var pSim = document.getElementById('panel-sim-rm');
                if (pSim) { pSim.innerHTML = ''; pSim.style.display = 'none'; }
            } else if (t === 'rm-simuladores') {
                if (typeof rmCerrarPanel === 'function') rmCerrarPanel('sim');
                else {
                    var pSim2 = document.getElementById('panel-sim-rm');
                    if (pSim2) { pSim2.innerHTML = ''; pSim2.style.display = 'none'; }
                    var gSim = document.querySelector('#rm-simuladores .simuladores-grid') ||
                               document.querySelector('#rm-simuladores > .ensayos-grid');
                    if (gSim) gSim.style.display = 'grid';
                }
                var pEn2 = document.getElementById('panel-ensayo-rm');
                if (pEn2) { pEn2.innerHTML = ''; pEn2.style.display = 'none'; }
            } else if (t === 'rm-teoria') {
                if (typeof rmCerrarPanel === 'function') {
                    rmCerrarPanel('ensayo');
                    rmCerrarPanel('sim');
                }
                if (typeof rmRestaurarListas === 'function') rmRestaurarListas();
            }
        });
    });

    // Inicializar simuladores de flujo (si hay canvas)
    inicializarSimuladores();
    
    // Inicializar Asistente AI
    inicializarAsistenteAI();
}

// =========================================
// ASISTENTE AI - CON IA EXTERNA
// =========================================

// Historial de conversación
var chatHistory = [];


/** Carga un script CDN una sola vez */
function civixLoadScript(src) {
    return new Promise(function(resolve, reject) {
        if (document.querySelector('script[data-civix-src="' + src + '"]')) {
            resolve();
            return;
        }
        var s = document.createElement('script');
        s.src = src;
        s.async = true;
        s.setAttribute('data-civix-src', src);
        s.onload = function() { resolve(); };
        s.onerror = function() { reject(new Error('No se pudo cargar ' + src)); };
        document.head.appendChild(s);
    });
}

function civixExt(name) {
    var m = String(name || '').toLowerCase().match(/\.([a-z0-9]+)$/);
    return m ? m[1] : '';
}

/** Extrae texto usable para la IA según el tipo de archivo */

/** Selecciona páginas relevantes del libro para la pregunta (libros largos 100–900 pág.) */
function civixExtraerFragmentosRelevantes(adj, pregunta, maxChars) {
    maxChars = maxChars || 100000;
    if (!adj) return '';
    var pages = adj.pagesData;
    if (!pages || !pages.length) {
        var t = adj.text || '';
        return t.length > maxChars ? t.slice(0, maxChars) + '\n\n...[truncado]' : t;
    }
    var q = String(pregunta || '').toLowerCase();
    var words = q.split(/[^a-záéíóúñü0-9]+/i).filter(function(w) {
        return w.length > 3;
    });
    // Sin pregunta clara: primeras páginas + muestra del medio + final (visión general)
    function packPages(list) {
        var out = [];
        var len = 0;
        for (var i = 0; i < list.length; i++) {
            var block = '--- Página ' + list[i].n + ' ---\n' + list[i].text;
            if (len + block.length > maxChars) break;
            out.push(block);
            len += block.length + 2;
        }
        return out.join('\n\n');
    }
    if (words.length < 2) {
        var sample = [];
        var n = pages.length;
        var head = pages.slice(0, Math.min(25, n));
        var midStart = Math.max(0, Math.floor(n / 2) - 8);
        var mid = pages.slice(midStart, midStart + 16);
        var tail = pages.slice(Math.max(0, n - 15));
        var seen = {};
        head.concat(mid).concat(tail).forEach(function(p) {
            if (!seen[p.n]) { seen[p.n] = true; sample.push(p); }
        });
        sample.sort(function(a, b) { return a.n - b.n; });
        return packPages(sample);
    }
    // Puntuar cada página
    var scored = pages.map(function(p) {
        var low = (p.text || '').toLowerCase();
        var score = 0;
        for (var i = 0; i < words.length; i++) {
            if (low.indexOf(words[i]) >= 0) score += 1;
            // bonus si aparece varias veces
            var c = low.split(words[i]).length - 1;
            if (c > 1) score += Math.min(3, c - 1);
        }
        return { n: p.n, text: p.text, score: score };
    });
    scored.sort(function(a, b) { return b.score - a.score; });
    var chosen = [];
    var used = {};
    // Top páginas por relevancia
    for (var i = 0; i < scored.length && chosen.length < 40; i++) {
        if (scored[i].score <= 0) break;
        chosen.push(scored[i]);
        used[scored[i].n] = true;
    }
    // Contexto: ±1 página alrededor de las mejores
    var tops = chosen.slice(0, 12);
    tops.forEach(function(p) {
        for (var d = -1; d <= 1; d++) {
            var pn = p.n + d;
            if (pn < 1 || used[pn]) continue;
            for (var j = 0; j < pages.length; j++) {
                if (pages[j].n === pn) {
                    chosen.push(pages[j]);
                    used[pn] = true;
                    break;
                }
            }
        }
    });
    // Si casi nada coincide, caer a muestra general
    if (!chosen.length || (chosen[0].score !== undefined && chosen[0].score === 0)) {
        return civixExtraerFragmentosRelevantes(
            { pagesData: pages, text: adj.text },
            '',
            maxChars
        );
    }
    chosen.sort(function(a, b) { return a.n - b.n; });
    var body = packPages(chosen);
    var header = '[Páginas seleccionadas por relevancia a tu pregunta: ' +
        chosen.map(function(p) { return p.n; }).filter(function(v, i, arr) { return arr.indexOf(v) === i; }).join(', ') +
        ' de ' + pages.length + ']\n\n';
    return header + body;
}

function civixLeerArchivoParaIA(file) {
    var ext = civixExt(file.name);
    var name = file.name;

    // --- PDF libros/guías hasta ~900 páginas ---
    if (ext === 'pdf') {
        return civixLoadScript('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js').then(function() {
            var lib = window['pdfjsLib'] || window['pdfjs-dist/build/pdf'] || null;
            if (!lib) throw new Error('No se cargó PDF.js (revisa tu conexión)');
            lib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
            return file.arrayBuffer().then(function(buf) {
                return lib.getDocument({ data: new Uint8Array(buf) }).promise;
            }).then(function(pdf) {
                var totalPages = pdf.numPages || 1;
                var maxPages = Math.min(totalPages, 900);
                var pages = []; // { n, text }
                var i = 1;
                function next() {
                    if (i > maxPages) {
                        var full = pages.map(function(p) {
                            return '--- Página ' + p.n + ' ---\n' + p.text;
                        }).join('\n\n').trim();
                        if (!full) {
                            return {
                                name: name,
                                binary: true,
                                size: file.size,
                                text: '',
                                pagesData: [],
                                note: 'PDF sin texto extraíble (¿escaneado?). Usa un PDF con texto seleccionable u OCR.'
                            };
                        }
                        var note = maxPages + (totalPages > maxPages ? '/' + totalPages : '') + ' pág. indexadas';
                        if (totalPages > 900) note += ' (máx. 900)';
                        return {
                            name: name,
                            binary: false,
                            size: file.size,
                            text: full,
                            pagesData: pages,
                            note: note,
                            pages: maxPages,
                            totalPages: totalPages
                        };
                    }
                    var n = i++;
                    return pdf.getPage(n).then(function(page) {
                        return page.getTextContent().then(function(tc) {
                            var line = (tc.items || []).map(function(it) { return it.str; }).join(' ').replace(/\s+/g, ' ').trim();
                            pages.push({ n: n, text: line });
                            return next();
                        });
                    });
                }
                return next();
            });
        }).catch(function(err) {
            throw new Error('PDF: ' + (err && err.message ? err.message : err));
        });
    }

    // --- Word DOCX ---
    if (ext === 'docx') {
        return civixLoadScript('https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.6.0/mammoth.browser.min.js').then(function() {
            return file.arrayBuffer().then(function(buf) {
                return mammoth.extractRawText({ arrayBuffer: buf });
            }).then(function(res) {
                var text = (res && res.value) || '';
                if (!text.trim()) throw new Error('DOCX vacío o no legible');
                if (text.length > 220000) text = text.slice(0, 220000) + '\n\n...[truncado]';
                return { name: name, binary: false, size: file.size, text: text, note: 'Word' };
            });
        });
    }

    // --- Excel XLSX / XLS ---
    if (ext === 'xlsx' || ext === 'xls' || ext === 'csv') {
        if (ext === 'csv') {
            return new Promise(function(resolve, reject) {
                var r = new FileReader();
                r.onload = function() {
                    var text = String(r.result || '');
                    if (text.length > 220000) text = text.slice(0, 220000) + '\n\n...[truncado]';
                    resolve({ name: name, binary: false, size: file.size, text: text, note: 'CSV' });
                };
                r.onerror = reject;
                r.readAsText(file);
            });
        }
        return civixLoadScript('https://cdn.sheetjs.com/xlsx-0.20.1/package/dist/xlsx.full.min.js').then(function() {
            return file.arrayBuffer().then(function(buf) {
                var wb = XLSX.read(buf, { type: 'array' });
                var parts = [];
                wb.SheetNames.forEach(function(sn) {
                    var sheet = wb.Sheets[sn];
                    var csv = XLSX.utils.sheet_to_csv(sheet);
                    parts.push('### Hoja: ' + sn + '\n' + csv);
                });
                var text = parts.join('\n\n');
                if (!text.trim()) throw new Error('Excel vacío');
                if (text.length > 220000) text = text.slice(0, 220000) + '\n\n...[truncado]';
                return { name: name, binary: false, size: file.size, text: text, note: 'Excel' };
            });
        });
    }

    // --- DOC antiguo / PPT: limitado ---
    if (ext === 'doc' || ext === 'ppt' || ext === 'pptx') {
        return Promise.resolve({
            name: name,
            binary: true,
            size: file.size,
            text: '',
            note: 'formato limitado — mejor PDF/DOCX/TXT'
        });
    }

    // --- Imágenes: solo metadatos (la API de texto no ve la imagen aquí) ---
    if (/^image\//.test(file.type) || /^(png|jpe?g|gif|webp|bmp)$/.test(ext)) {
        return Promise.resolve({
            name: name,
            binary: true,
            size: file.size,
            text: '',
            note: 'imagen — describe el error en el chat'
        });
    }

    // --- CAD / BIM nativos (binarios): no se parsean, se orienta a DXF/PDF ---
    var cadBin = ['dwg', 'dwt', 'dwf', 'rvt', 'rfa', 'nwd', 'nwc', 'skp', '3ds', 'max'];
    if (cadBin.indexOf(ext) >= 0) {
        var mb = (file.size / (1024 * 1024)).toFixed(1);
        return Promise.resolve({
            name: name,
            binary: true,
            size: file.size,
            text: '[Archivo CAD/BIM adjunto: ' + name + ' · ' + mb + ' MB · formato .' + ext + ']\n' +
                  'Este formato es binario propietario. Civix no puede abrir el modelo nativo, pero puede:\n' +
                  '1) Guiar la exportación a DXF / PDF / LandXML.\n' +
                  '2) Generar un plano DXF simple (líneas, cotas, capas) descargable.\n' +
                  '3) Entregar una guía paso a paso en PDF para dibujarlo en AutoCAD o Civil 3D.\n' +
                  'Pide al usuario el tipo de plano, unidades (m/mm), escala y elementos a incluir.',
            note: mb + ' MB · CAD/BIM binario — exporta DXF o pide plano generado'
        });
    }

    // --- Texto / código / DXF / IFC / LandXML / CSV / etc. ---
    return new Promise(function(resolve, reject) {
        var r = new FileReader();
        r.onload = function() {
            var text = String(r.result || '');
            var sample = text.slice(0, 2000);
            var nulls = (sample.match(/\u0000/g) || []).length;
            if (nulls > 5) {
                resolve({
                    name: name,
                    binary: true,
                    size: file.size,
                    text: '',
                    note: 'binario (' + Math.round(file.size / 1024) + ' KB) — exporta a DXF/PDF/TXT si es un plano'
                });
                return;
            }
            // DXF y textos grandes: hasta ~1.5 MB de caracteres al modelo
            var maxChars = (ext === 'dxf' || ext === 'ifc' || ext === 'xml' || ext === 'landxml') ? 800000 : 400000;
            if (text.length > maxChars) text = text.slice(0, maxChars) + '\n\n...[truncado por tamaño; el archivo original pesa ' + Math.round(file.size / 1024) + ' KB]';
            var note = Math.round(file.size / 1024) + ' KB';
            if (ext === 'dxf') note += ' · DXF legible para AutoCAD/Civil 3D';
            resolve({ name: name, binary: false, size: file.size, text: text, note: note });
        };
        r.onerror = function() { reject(new Error('lectura fallida')); };
        r.readAsText(file);
    });
}



/** Reescribe el texto del usuario como un prompt claro y completo (estilo Promptly) */
async function civixMejorarPrompt(textoOriginal) {
    if (window.location.protocol === 'file:') {
        throw new Error('Usa GitHub Pages o Live Server, no abras el HTML con doble clic.');
    }
    var backend = (AI_CONFIG.backendUrl || '').trim();
    if (!backend) {
        throw new Error('Falta configurar AI_CONFIG.backendUrl en js/config.js (URL del Worker).');
    }
    var response = await fetch(backend, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            mode: 'improve',
            messages: [{ role: 'user', content: textoOriginal }]
        })
    });
    var data = {};
    try { data = await response.json(); } catch (e) {}
    if (!response.ok) {
        throw new Error((data && data.error) ? data.error : ('HTTP ' + response.status));
    }
    var out = (data && data.content) ? String(data.content).trim() : '';
    if (!out) throw new Error('No se pudo mejorar el prompt.');
    return out;
}


/** Conversaciones Civix por usuario (local + Firebase opcional) */
var CIVIX_CHATS_KEY = 'geometrics_civix_conversations';
var civixChatActualId = null;

function civixEmailActual() {
    try {
        if (typeof aulaGetSession === 'function') {
            var s = aulaGetSession();
            if (s && s.email) return String(s.email).trim().toLowerCase();
        }
    } catch (e) {}
    try {
        var raw = sessionStorage.getItem('geometrics_session');
        if (raw) {
            var o = JSON.parse(raw);
            if (o && o.email) return String(o.email).trim().toLowerCase();
        }
    } catch (e2) {}
    return '';
}

function civixCargarTodos() {
    try {
        var all = JSON.parse(localStorage.getItem(CIVIX_CHATS_KEY) || '{}');
        return all && typeof all === 'object' ? all : {};
    } catch (e) { return {}; }
}

function civixGuardarTodos(all) {
    try {
        localStorage.setItem(CIVIX_CHATS_KEY, JSON.stringify(all));
    } catch (e) { console.warn('civix local save', e); }
    try {
        if (!window.GeoCloud || !GeoCloud.isOn() || !GeoCloud.pushCivix) {
            console.warn('Civix: Firebase no disponible, solo local');
            return;
        }
        var email = civixEmailActual();
        if (!email) {
            console.warn('Civix: sin sesión, no se sube a la nube');
            return;
        }
        var partial = {};
        partial[email] = all[email] || [];
        GeoCloud.pushCivix(partial).then(function (ok) {
            console.info('Civix: chats subidos para', email, ok);
        }).catch(function (err) {
            console.warn('Civix sync up', err);
        });
    } catch (e2) { console.warn('civix cloud save', e2); }
}

function civixSyncFromCloud() {
    if (!window.GeoCloud || !GeoCloud.isOn()) return Promise.resolve();
    return GeoCloud.pullCivix().then(function (remote) {
        if (!remote || typeof remote !== 'object') return;
        var local = civixCargarTodos();
        var my = civixEmailActual();
        Object.keys(remote).forEach(function (email) {
            email = String(email).trim().toLowerCase();
            var r = remote[email] || [];
            if (!Array.isArray(r)) r = [];
            var remoteMap = {};
            r.forEach(function (c) {
                if (c && c.id) remoteMap[String(c.id)] = c;
            });
            var l = local[email] || [];
            if (!Array.isArray(l)) l = [];
            var map = {};
            Object.keys(remoteMap).forEach(function (id) {
                var rc = remoteMap[id];
                var lc = null;
                for (var i = 0; i < l.length; i++) {
                    if (l[i] && String(l[i].id) === id) { lc = l[i]; break; }
                }
                if (lc && (lc.updatedAt || 0) > (rc.updatedAt || 0)) map[id] = lc;
                else map[id] = rc;
            });
            // no reintroducir chats locales que ya no están en la nube (borrados)
            var now = Date.now();
            l.forEach(function (c) {
                if (!c || !c.id) return;
                var id = String(c.id);
                if (map[id]) return;
                if (now - (c.updatedAt || 0) < 8000) map[id] = c;
            });
            local[email] = Object.keys(map).map(function (k) { return map[k]; });
        });
        // Si mi usuario está en remote con lista vacía, limpiar local
        if (my && Object.prototype.hasOwnProperty.call(remote, my)) {
            // already merged above
        }
        try { localStorage.setItem(CIVIX_CHATS_KEY, JSON.stringify(local)); } catch (e) {}
        console.info('Civix: sync down OK. Usuario:', my, 'chats:', my ? (local[my] || []).length : 0);
        return local;
    }).catch(function (e) { console.warn('Civix sync down', e); });
}

function civixStartRealtime() {
    if (!window.GeoCloud || !GeoCloud.listenCivix) return;
    if (window.__civixListening) return;
    window.__civixListening = true;
    GeoCloud.listenCivix(function (remote) {
        if (!remote || typeof remote !== 'object') return;
        var local = civixCargarTodos();
        var changed = false;
        var my = civixEmailActual();
        // Aplicar remotos; si un chat ya no está en la nube → borrarlo local
        Object.keys(remote).forEach(function (email) {
            email = String(email).trim().toLowerCase();
            var r = remote[email] || [];
            if (!Array.isArray(r)) r = [];
            var remoteMap = {};
            r.forEach(function (c) {
                if (c && c.id) remoteMap[String(c.id)] = c;
            });
            var l = local[email] || [];
            if (!Array.isArray(l)) l = [];
            var map = {};
            // Base: lo que hay en la nube
            Object.keys(remoteMap).forEach(function (id) {
                var remoteChat = remoteMap[id];
                var localChat = null;
                for (var i = 0; i < l.length; i++) {
                    if (l[i] && String(l[i].id) === id) { localChat = l[i]; break; }
                }
                if (localChat && (localChat.updatedAt || 0) > (remoteChat.updatedAt || 0)) {
                    map[id] = localChat;
                } else {
                    map[id] = remoteChat;
                }
            });
            // Chats solo locales: mantener solo si son muy recientes (aún subiendo)
            var now = Date.now();
            l.forEach(function (c) {
                if (!c || !c.id) return;
                var id = String(c.id);
                if (map[id]) return;
                if (now - (c.updatedAt || 0) < 8000) {
                    map[id] = c; // gracia por si el upload no terminó
                } else {
                    changed = true; // se elimina (borrado en otro dispositivo)
                }
            });
            var merged = Object.keys(map).map(function (k) { return map[k]; });
            if (JSON.stringify(merged) !== JSON.stringify(l)) changed = true;
            local[email] = merged;
        });
        if (changed) {
            try { localStorage.setItem(CIVIX_CHATS_KEY, JSON.stringify(local)); } catch (e) {}
            try { civixPintarHistorial(); } catch (e2) {}
            // Si el chat abierto fue borrado en otro dispositivo, volver a bienvenida
            if (my && civixChatActualId) {
                var still = (local[my] || []).some(function (c) {
                    return c && String(c.id) === String(civixChatActualId);
                });
                if (!still) {
                    try { civixNuevaConversacion(); } catch (e3) {}
                }
            }
        }
    });
}

function civixListaUsuario() {
    var email = civixEmailActual();
    if (!email) return [];
    var all = civixCargarTodos();
    var list = all[email] || [];
    if (!Array.isArray(list)) list = [];
    return list.sort(function(a, b) {
        return (b.updatedAt || 0) - (a.updatedAt || 0);
    });
}

function civixUid() {
    return 'cx_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
}

function civixTituloDesdeMensajes(messages) {
    var raw = '';
    for (var i = 0; i < (messages || []).length; i++) {
        if (messages[i].role === 'user' && messages[i].content) {
            raw = String(messages[i].content).replace(/\s+/g, ' ').trim();
            break;
        }
    }
    if (!raw) return '✨ Nueva conversación';

    // Quitar instrucciones de contexto/metodología largas
    var t = raw
        .replace(/act[uú]a como docente[\s\S]{0,200}/i, '')
        .replace(/asignatura\s*:\s*/i, '')
        .replace(/textos?\s*gu[ií]a[s]?\s*:\s*/i, '')
        .replace(/\[Archivo\]\s*/i, '')
        .trim();
    if (t.length < 4) t = raw;
    // Quedarse con la primera frase / pregunta
    t = t.replace(/^[¿¡\s]+/, '');
    t = t.split(/[\n?!¿¡]|\.\s/)[0] || t;

    // Quitar muletillas y verbos de petición para dejar solo el TEMA
    var re = /^(hola|buenas|por favor|porfa|oye|civix|ayuda|ay[uú]dame( con| a)?|quiero( que)?( me)?( expliques| des| ayudes con| saber| conocer)?|necesito( que)?( me)?( expliques| des| ayudes con)?|puedes|podr[ií]as|me puedes|me podr[ií]as|dame|dime|expl[ií]came|explica|expl[ií]queme|mu[eé]strame|ens[eé]ñame|resuelve|resu[eé]lveme|calcula|calcular|haz(me)?|hacer|dise[nñ]a|dibuja|genera|crea|cu[eé]ntame( sobre)?|h[aá]blame( de| sobre)?|qu[eé] es|qu[eé] son|cu[aá]l es|cu[aá]les son|c[oó]mo se (calcula|hace|obtiene|resuelve|dise[nñ]a)|c[oó]mo (calculo|hago|obtengo|resuelvo|dise[nñ]o)|c[oó]mo funciona|para qu[eé] sirve|sobre|acerca de|la ecuaci[oó]n de|las ecuaciones de|la f[oó]rmula de|las f[oó]rmulas de|la teor[ií]a de|el tema de|el concepto de|un resumen de|ejemplos? de|un ejemplo de|un ejercicio de|la|el|los|las|un|una|unos|unas|de|del|me|que|con|y|,)\b[\s,:]*/i;
    var guard = 0;
    while (guard++ < 8 && re.test(t) && t.replace(re, '').trim().length >= 3) t = t.replace(re, '');
    t = t.replace(/[\s,;:.\-–]+$/g, '').trim();
    if (!t) t = raw;

    // Emoji según el tema (el título sigue siendo el tema preguntado)
    var low = (t + ' ' + raw).toLowerCase();
    var emo = [
        [/momento|flexi[oó]n|viga/, '📐'], [/cortante|shear/, '✂️'], [/tracci[oó]n|tensi[oó]n|esfuerzo|deformaci[oó]n/, '🔗'],
        [/compresi[oó]n|columna|pandeo/, '⬇️'], [/torsi[oó]n/, '🌀'], [/mohr/, '⭕'], [/consolidaci[oó]n|ed[oó]metro/, '📚'],
        [/triaxial|corte directo|inconfinad/, '🔬'], [/granulometr|atterberg|humedad|proctor|permeabilidad|suelo|sucs|aashto/, '🌍'],
        [/zapata|cimentaci[oó]n|pilote|capacidad portante/, '🧱'], [/concreto|mezcla|cemento|agregado/, '🏗️'],
        [/p[oó]rtico|cercha|estructur|apoyo|reacci[oó]n/, '🏢'], [/puente/, '🌉'], [/nsr|norma|sismo|s[ií]smic/, '📋'],
        [/python|c[oó]digo|error|debug/, '🐛'], [/dxf|plano|cad|curvas? de nivel|topograf/, '📐'], [/ejercicio|taller|problema/, '✏️']
    ];
    var ic = '💡';
    for (var j = 0; j < emo.length; j++) { if (emo[j][0].test(low)) { ic = emo[j][1]; break; } }
    t = t.charAt(0).toUpperCase() + t.slice(1);
    if (t.length > 46) t = t.slice(0, 46).replace(/\s+\S*$/, '') + '…';
    return ic + ' ' + t;
}


function civixGuardarConversacionActual() {
    if (!chatHistory || !chatHistory.length) return;
    var email = civixEmailActual();
    var all = civixCargarTodos();
    if (!all[email]) all[email] = [];
    var list = all[email];
    var id = civixChatActualId || civixUid();
    civixChatActualId = id;
    var item = {
        id: id,
        title: civixTituloDesdeMensajes(chatHistory),
        updatedAt: Date.now(),
        messages: chatHistory.map(function(m) {
            return { role: m.role, content: m.content };
        })
    };
    var idx = -1;
    for (var i = 0; i < list.length; i++) {
        if (list[i].id === id) { idx = i; break; }
    }
    if (idx >= 0) list[idx] = item;
    else list.unshift(item);
    // Máximo 40 chats por usuario
    if (list.length > 40) list = list.slice(0, 40);
    all[email] = list;
    civixGuardarTodos(all);

    // Nube (si Firebase está activo)
    try {
        if (typeof GeoCloud !== 'undefined' && GeoCloud.pushChat) {
            var key = (typeof GeoCloud.emailKey === 'function')
                ? GeoCloud.emailKey(email)
                : String(email).replace(/[.#$\[\]]/g, '_');
            if (typeof GeoCloud.cloudSet === 'function') {
                GeoCloud.cloudSet('civixChats/' + key + '/' + id, item);
            } else {
                // reutilizar pushChat con id prefijado
                GeoCloud.pushChat(Object.assign({}, item, { id: 'civix_' + key + '_' + id, tipo: 'civix', email: email }));
            }
        }
    } catch (e) {}
}

function civixRenderBienvenida() {
    var chatMensajes = document.getElementById('chatMensajes');
    if (!chatMensajes) return;
    chatMensajes.innerHTML = '';
    var div = document.createElement('div');
    div.className = 'mensaje mensaje-bot';
    var user = (typeof aulaGetSession === 'function') ? aulaGetSession() : null;
    try {
        if (user && typeof aulaUsuarioCompleto === 'function') user = aulaUsuarioCompleto(user) || user;
    } catch (eU) {}
    var nombre = (typeof civixNombrePreferido === 'function') ? civixNombrePreferido() : '';
    var html;
    if (typeof aulaTextoCivixHola === 'function') {
        html = '<p>' + aulaTextoCivixHola(user) + '</p>';
    } else {
        html = '<p>¡Hola' + (nombre && nombre !== 'estudiante' ? (' ' + nombre) : '') + '! Soy <strong>Civix</strong>. Elige un modo y pregunta sobre suelos o materiales.</p>';
    }
    div.innerHTML = html;
    chatMensajes.appendChild(div);
    try { civixAplicarAvatar(); } catch (eA) {}
}

function civixNuevaConversacion() {
    chatHistory = [];
    civixChatActualId = null;
    civixRenderBienvenida();
    var panel = document.getElementById('civixHistorialPanel');
    if (panel) panel.hidden = true;
}

/** Limpia TODO el estado en memoria de Civix (chat, adjuntos, resultados CAD, fotos) al cambiar de usuario o cerrar sesión. */
function civixResetearEstado() {
    try { chatHistory = []; civixChatActualId = null; window.__civixAdjunto = null; window.__civixLastFile = null; } catch (e) {}
    try {
        var fi = document.getElementById('inputAsistenteFile'); if (fi) fi.value = '';
        var chip = document.getElementById('asistenteFileChip') || document.getElementById('civixFileChip'); if (chip) { chip.hidden = true; chip.style.display = 'none'; }
        var inp = document.getElementById('inputAsistente') || document.getElementById('civixInput'); if (inp) inp.value = '';
        var box = document.getElementById('chatMensajes'); if (box) box.innerHTML = '';
        var hp = document.getElementById('civixHistorialPanel'); if (hp) { hp.hidden = true; }
        document.querySelectorAll('#civixViewCad .cxp-out, #civixViewCad .cxf-editor, #civixViewCad .cx-box').forEach(function (n) { n.innerHTML = ''; });
        document.querySelectorAll('.civix-hist-lista, #civixHistorialLista').forEach(function (n) { n.innerHTML = ''; });
        if (typeof civixRenderBienvenida === 'function') civixRenderBienvenida();
        var m = document.getElementById('civixModal') || document.querySelector('.civix-modal'); if (m && m.classList) m.classList.remove('active');
    } catch (e2) {}
    try {
        window.__chatActivoId = null;
        ['docChatLista', 'estChatLista', 'estChatMsgs', 'docChatMsgs', 'docChatHeader', 'estChatHeader'].forEach(function (id) { var n = document.getElementById(id); if (n) n.innerHTML = ''; });
        ['docChatInput', 'estChatInput'].forEach(function (id) { var n = document.getElementById(id); if (n) n.value = ''; });
    } catch (e3) {}
}
window.civixResetearEstado = civixResetearEstado;

function civixAbrirConversacion(id) {
    var list = civixListaUsuario();
    var found = null;
    for (var i = 0; i < list.length; i++) {
        if (list[i].id === id) { found = list[i]; break; }
    }
    if (!found) return;
    civixChatActualId = found.id;
    chatHistory = (found.messages || []).map(function(m) {
        return { role: m.role, content: m.content };
    });
    var chatMensajes = document.getElementById('chatMensajes');
    if (!chatMensajes) return;
    chatMensajes.innerHTML = '';
    if (!chatHistory.length) {
        civixRenderBienvenida();
    } else {
        chatHistory.forEach(function(m) {
            if (m.role === 'user') agregarMensaje(m.content, 'usuario');
            else agregarMensajeBotConDescargas(m.content);
        });
    }
    var panel = document.getElementById('civixHistorialPanel');
    if (panel) panel.hidden = true;
}

function civixEliminarConversacion(id) {
    var email = civixEmailActual();
    if (!email || !id) return;
    var all = civixCargarTodos();
    var list = (all[email] || []).filter(function(c) { return String(c.id) !== String(id); });
    all[email] = list;
    try { localStorage.setItem(CIVIX_CHATS_KEY, JSON.stringify(all)); } catch (e) {}
    // Borrado definitivo en Firebase (todos los dispositivos)
    if (window.GeoCloud && GeoCloud.isOn()) {
        var p = GeoCloud.removeCivixChat
            ? GeoCloud.removeCivixChat(email, id)
            : Promise.resolve(false);
        p.then(function () {
            if (GeoCloud.setCivixUserChats) return GeoCloud.setCivixUserChats(email, list);
        }).then(function () {
            console.info('Civix: chat eliminado en la nube', id);
        }).catch(function (err) {
            console.warn('Civix delete cloud', err);
        });
    }
    if (String(civixChatActualId) === String(id)) civixNuevaConversacion();
    civixPintarHistorial();
}

function civixPintarHistorial() {
    var lista = document.getElementById('civixHistorialLista');
    if (!lista) return;
    var items = civixListaUsuario();
    if (!items.length) {
        lista.innerHTML = '<p class="login-hint">Aún no hay chats guardados. Envía un mensaje a Civix y se guardará solo.</p>';
        return;
    }
    lista.innerHTML = '';
    items.forEach(function(c) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'civix-hist-item';
        var fecha = c.updatedAt ? new Date(c.updatedAt).toLocaleString('es-CO') : '';
        btn.innerHTML = '<button type="button" class="civix-hist-del" title="Eliminar">🗑</button>' +
            '<strong></strong><span></span>';
        btn.querySelector('strong').textContent = c.title || 'Chat';
        btn.querySelector('span').textContent = fecha;
        btn.addEventListener('click', function(e) {
            if (e.target && e.target.classList.contains('civix-hist-del')) {
                e.stopPropagation();
                gmConfirm('¿Eliminar esta conversación de forma permanente?', { titulo: 'Eliminar conversación' }).then(function(ok){ if (ok) civixEliminarConversacion(c.id); });
                return;
            }
            civixAbrirConversacion(c.id);
        });
        lista.appendChild(btn);
    });
}

function abrirCivixModal() {
    var modal = document.getElementById('asistenteModal');
    if (!modal) return;
    modal.style.display = 'flex';
    modal.classList.add('active');
    modal.setAttribute('aria-hidden', 'false');
    try { if (typeof civixBindProNav === 'function') civixBindProNav(); } catch (eB) {}
    try { if (typeof civixShowView === 'function') civixShowView('chat'); } catch (eV) {}
    try { if (typeof civixAplicarAvatar === 'function') civixAplicarAvatar(); } catch (eA) {}
    // Refrescar saludo con nombre de perfil si el chat está vacío / solo bienvenida
    try {
        if (!chatHistory || !chatHistory.length) {
            civixRenderBienvenida();
        }
    } catch (e0) {}
    civixSyncFromCloud().then(function () {
        try { civixPintarHistorial(); } catch (e) {}
    });
    civixStartRealtime();
}
function inicializarAsistenteAI() {
    try { if (typeof civixInitUIExtras === "function") civixInitUIExtras(); } catch (eX) {}
    try { civixAplicarAvatar(); } catch (eAv) {}

    var btnAsistente = document.getElementById('btnAsistenteAI');
    var modal = document.getElementById('asistenteModal');
    var btnCerrar = document.getElementById('btnCerrarAsistente');
    var input = document.getElementById('inputAsistente');
    var btnEnviar = document.getElementById('btnEnviarMensaje');
    var fileInput = document.getElementById('inputAsistenteFile') || document.getElementById('civixFileInput');
    var fileNameEl = document.getElementById('civixFileName');
    var btnQuitar = document.getElementById('btnQuitarAdjunto');
    var btnAdjuntar = document.getElementById('btnAdjuntarArchivo');
    var fileChip = document.getElementById('asistenteFileChip') || document.getElementById('civixFileChip');

    // API solo desde config.js (no editable por usuarios)
    window.__civixAdjunto = null;

    if (btnAdjuntar && fileInput) {
        btnAdjuntar.addEventListener('click', function (e) {
            e.preventDefault();
            try { fileInput.click(); } catch (eClick) {}
        });
    }

    if (btnAsistente) {
        btnAsistente.addEventListener('click', function() {
            modal.classList.add('active');
            try { if (typeof civixBindProNav === 'function') civixBindProNav(); } catch (eB) {}
            try { if (typeof civixShowView === 'function') civixShowView('chat'); } catch (eV) {}
            try { if (typeof civixAplicarAvatar === 'function') civixAplicarAvatar(); } catch (eA) {}
            try { if (!chatHistory || !chatHistory.length) civixRenderBienvenida(); } catch (eW) {}
            if (input) input.focus();
            try {
                civixSyncFromCloud().then(function () {
                    try { civixPintarHistorial(); } catch (e) {}
                });
                civixStartRealtime();
            } catch (e) {}
        });
    }
    // Tarjeta Civix del menú
    document.querySelectorAll('.card-asistente, [data-seccion="asistente"]').forEach(function(card) {
        card.addEventListener('click', function() {
            if (modal) {
                modal.classList.add('active');
                try { if (typeof civixBindProNav === 'function') civixBindProNav(); } catch (eB) {}
                try { if (typeof civixShowView === 'function') civixShowView('chat'); } catch (eV) {}
                try { if (typeof civixAplicarAvatar === 'function') civixAplicarAvatar(); } catch (eA) {}
                try { if (!chatHistory || !chatHistory.length) civixRenderBienvenida(); } catch (eW) {}
                if (input) input.focus();
            }
            try {
                civixSyncFromCloud().then(function () {
                    try { civixPintarHistorial(); } catch (e) {}
                });
                civixStartRealtime();
            } catch (e) {}
        });
    });
    if (btnCerrar) {
        btnCerrar.addEventListener('click', function() {
            modal.classList.remove('active');
        });
    }
    if (modal) {
        modal.addEventListener('click', function(e) {
            if (e.target === modal) modal.classList.remove('active');
        });
    }

    function limpiarAdjunto() {
        window.__civixAdjunto = null;
        if (fileInput) fileInput.value = '';
        if (fileNameEl) fileNameEl.textContent = '';
        if (btnQuitar) btnQuitar.hidden = true;
        var chip = document.getElementById('asistenteFileChip') || document.getElementById('civixFileChip');
        if (chip) {
            chip.hidden = true;
            chip.style.display = 'none';
        }
    }
    if (btnQuitar) btnQuitar.addEventListener('click', limpiarAdjunto);

    if (fileInput) {
        fileInput.addEventListener('change', function() {
            var f = fileInput.files && fileInput.files[0];
            if (!f) { limpiarAdjunto(); return; }
            var maxBytes = 250 * 1024 * 1024; // 250 MB (PDF grandes, DXF, exports CAD)
            if (f.size > maxBytes) {
                agregarMensaje('El archivo supera 250 MB. Comprime el PDF, exporta a DXF/PDF más liviano, o divide el proyecto.', 'bot');
                limpiarAdjunto();
                return;
            }
            var chip = document.getElementById('asistenteFileChip') || document.getElementById('civixFileChip');
            function mostrarChip(txt) {
                if (fileNameEl) fileNameEl.textContent = txt;
                if (btnQuitar) btnQuitar.hidden = false;
                if (chip) {
                    chip.hidden = false;
                    chip.style.display = 'flex';
                }
            }
            window.__civixLastFile = f;
            mostrarChip('⏳ Leyendo ' + f.name + '…');

            var ext0 = (f.name.split('.').pop() || '').toLowerCase();
            var msgLoad = (ext0 === 'pdf')
                ? '📄 Indexando PDF… Si tiene muchas páginas puede tardar 1–3 min. No cierres Civix.'
                : (['dwg','dwt','rvt','rfa','nwd','nwc','skp'].indexOf(ext0) >= 0
                    ? '📐 Leyendo archivo CAD/BIM… Los nativos binarios no se editan aquí; se orientará a DXF/PDF o plano generado.'
                    : '📎 Leyendo archivo para Civix…');
            var leyendo = agregarMensaje(msgLoad, 'bot', true);
            civixLeerArchivoParaIA(f).then(function(info) {
                if (leyendo && leyendo.remove) leyendo.remove();
                window.__civixAdjunto = info;
                if (info && !info.binary) {
                    agregarMensaje('✅ Archivo listo: <strong>' + info.name + '</strong>' + (info.note ? ' · ' + info.note : '') + '. Escribe tu pregunta y pulsa Enviar.', 'bot');
                } else if (info && info.binary) {
                    agregarMensaje('⚠️ <strong>' + info.name + '</strong> es binario. ' + (info.note || '') +
                        '<br><br>💡 En AutoCAD/Civil 3D: <code>EXPORTAR → DXF</code> o PDF. Civix puede generarte un <strong>DXF</strong> o una <strong>guía PDF</strong> del plano que necesites.', 'bot');
                }
                mostrarChip('📎 ' + info.name + (info.note ? ' · ' + info.note : ''));
            }).catch(function(err) {
                if (leyendo && leyendo.remove) leyendo.remove();
                agregarMensaje('No se pudo leer el archivo: ' + (err.message || err), 'bot');
                limpiarAdjunto();
            });
        });
    }

    function enviarMensaje() {
        var texto = (input && input.value || '').trim();
        var adj = window.__civixAdjunto;
        if (texto === '' && !adj) return;

        var visible = texto || ('[Archivo] ' + (adj && adj.name));
        if (adj && texto) visible = texto + '\n📎 ' + adj.name;
        else if (adj) visible = '📎 Archivo: ' + adj.name;
        agregarMensaje(visible, 'usuario');
        if (input) input.value = '';

        // CAD: curvas de nivel (aleatorias o desde puntos) y vista previa de DXF adjuntos, resueltos en el navegador
        try { if (window.CivixCAD && CivixCAD.onSend(texto, adj)) { limpiarAdjunto(); return; } } catch (eCad) { console.warn('CivixCAD', eCad); }

        var payload = texto || (adj
            ? 'Analiza el documento adjunto (texto guía / libro / apunte). Resume su contenido útil, explica los conceptos clave y responde con claridad. Cita páginas si aparecen marcadas como "--- Página N ---".'
            : '');
        if (adj) {
            if (adj.binary) {
                payload += '\n\n[ARCHIVO BINARIO: ' + adj.name + ', ' + adj.size + ' bytes]\n' +
                    'No se pudo extraer texto. Si es PDF escaneado, usa un PDF con texto seleccionable u OCR. ' +
                    'Si es DWG/RVT, pide exportación DXF/IFC/TXT o el mensaje de error.';
            } else {
                var body = civixExtraerFragmentosRelevantes(adj, texto, 14000);
                payload += '\n\n[DOCUMENTO DE REFERENCIA: ' + adj.name +
                    (adj.note ? ' (' + adj.note + ')' : '') + ']\n' +
                    'Es un libro o guía de estudio. El fragmento incluye páginas relevantes a la pregunta del usuario. ' +
                    'Cita el archivo y el número de página (--- Página N ---) cuando uses información del texto. ' +
                    'Si el fragmento no basta, indica qué tema o capítulo debería consultar el estudiante.\n' +
                    '--- INICIO FRAGMENTOS DEL DOCUMENTO ---\n' + body + '\n--- FIN FRAGMENTOS ---';
            }
        }
        
        // Pistas para planos / CAD
        try {
            var lowQ = String(texto || '').toLowerCase();
            if (/plano|dwg|dxf|autocad|civil\s*3d|layout|croquis|detall[eo]\s+constructiv/.test(lowQ)) {
                payload += '\n\n[PEDIDO DE PLANO] Si generas geometria, responde con bloque ```dxf y/o ```guia descargable. No prometas un .dwg binario.';
            }
        } catch (ePlano) {}

        if (!String(payload).trim()) return;

        limpiarAdjunto();

        var _thinkTxt = window.__civixWebSearch ? 'Buscando en la web…' : 'Pensando…';
        var escribiendo = agregarMensaje('<span class="civix-thinking"><span class="civix-typing" aria-hidden="true"><span></span><span></span><span></span></span><span class="civix-thinking-text">' + _thinkTxt + '</span></span>', 'bot', true);

        llamarIA(payload).then(function(respuesta) {
            escribiendo.remove();
            agregarMensajeBotConDescargas(respuesta);
            try { civixGuardarConversacionActual(); } catch (e) {}
        }).catch(function(err) {
            escribiendo.remove();
            agregarMensaje('Error: ' + (err.message || err), 'bot');
        });
    }

    if (btnEnviar) btnEnviar.addEventListener('click', enviarMensaje);
    if (input) {
        input.addEventListener('keydown', function(e) {
            // Enter envía; Shift+Enter inserta salto de línea
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                enviarMensaje();
            }
        });
    }

    var btnHist = document.getElementById('btnCivixHistorial');
    var btnNuevo = document.getElementById('btnCivixNuevo');
    var panelHist = document.getElementById('civixHistorialPanel');
    var btnCerrarHist = document.getElementById('btnCivixHistorialCerrar') || document.getElementById('btnCerrarHistorialCivix');
    if (btnHist && panelHist) {
        btnHist.addEventListener('click', function() {
            var open = panelHist.hidden;
            panelHist.hidden = !open;
            if (open) civixPintarHistorial();
        });
    }
    if (btnCerrarHist && panelHist) {
        btnCerrarHist.addEventListener('click', function() { panelHist.hidden = true; });
    }
    if (btnNuevo) {
        btnNuevo.addEventListener('click', function() { civixNuevaConversacion(); });
    }

    var btnMejorar = document.getElementById('btnMejorarPrompt');
    if (btnMejorar && input) {
        btnMejorar.addEventListener('click', function() {
            var texto = (input.value || '').trim();
            if (!texto) {
                input.focus();
                input.placeholder = 'Escribe primero tu idea y luego pulsa ✨';
                return;
            }
            btnMejorar.disabled = true;
            var prevTitle = btnMejorar.title;
            btnMejorar.textContent = '…';
            btnMejorar.title = 'Mejorando prompt…';
            civixMejorarPrompt(texto).then(function(mejorado) {
                input.value = mejorado;
                input.focus();
            }).catch(function(err) {
                agregarMensaje('No pude mejorar el prompt: ' + (err.message || err), 'bot');
            }).finally(function() {
                btnMejorar.disabled = false;
                btnMejorar.textContent = '✨';
                btnMejorar.title = prevTitle || 'Mejorar prompt (estilo Promptly)';
            });
        });
    }
}

function escapeHtml(str) {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

/** Convierte markdown simple + prepara texto para KaTeX */

function normalizarRespuestaIA(texto) {
    if (!texto) return '';
    var s = String(texto);
    // Las fórmulas LaTeX se conservan: se renderizan con KaTeX (igual que la teoría).
    s = s.replace(/\n{3,}/g, '\n\n');
    return s.trim();
}

function latexATextoLegible(math) {
    if (!math) return '';
    var s = String(math);

    // Comandos pegados a letra: \mathbfM, \mathbfr
    s = s.replace(/\\mathbf\{([^}]*)\}/g, '$1');
    s = s.replace(/\\mathbf([A-Za-z])/g, '$1');
    s = s.replace(/\\mathrm\{([^}]*)\}/g, '$1');
    s = s.replace(/\\mathrm([A-Za-z])/g, '$1');
    s = s.replace(/\\boldsymbol\{([^}]*)\}/g, '$1');
    s = s.replace(/\\text\{([^}]*)\}/g, '$1');
    s = s.replace(/\\operatorname\{([^}]*)\}/g, '$1');

    // Fracciones con llaves
    for (var k = 0; k < 3; k++) {
        s = s.replace(/\\frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, '($1)/($2)');
        s = s.replace(/\\dfrac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, '($1)/($2)');
    }
    // Fracción rota: quitar \frac y unir miles tipo 10 000
    s = s.replace(/\\frac\s*([0-9]+)\s+([0-9]{3})/g, '$1 $2');
    s = s.replace(/\\frac\s*/g, '');
    s = s.replace(/sinθ/g, 'sin(θ)');
    s = s.replace(/\brFsin\(/g, 'r · F · sin(');
    s = s.replace(/\brF\s*sin/g, 'r · F · sin');
    s = s.replace(/\bm4\b/g, 'm⁴');
    s = s.replace(/\bm3\b/g, 'm³');

    // Integrales
    s = s.replace(/\\int_\{([^}]*)\}\^\{([^}]*)\}/g, '∫_$1^$2 ');
    s = s.replace(/\\int_\{([^}]*)\}/g, '∫_$1 ');
    s = s.replace(/\\int\s*([A-Za-z])/g, '∫_$1 ');
    s = s.replace(/\\int\b/g, '∫ ');

    // Subíndices max/min
    s = s.replace(/\\max\b/g, 'max');
    s = s.replace(/\\min\b/g, 'min');
    s = s.replace(/([A-Za-zστανφμ])\\max\b/g, '$1_max');
    s = s.replace(/([A-Za-zστανφμ])_?max\b/g, '$1_max');
    s = s.replace(/([A-Za-zστανφμ])max\b/g, '$1_max');

    // Símbolos griegos y operadores
    var greeks = [
        ['\\varepsilon', 'ε'], ['\\epsilon', 'ε'], ['\\vartheta', 'ϑ'],
        ['\\sigma', 'σ'], ['\\tau', 'τ'], ['\\phi', 'φ'], ['\\varphi', 'φ'],
        ['\\gamma', 'γ'], ['\\delta', 'δ'], ['\\theta', 'θ'],
        ['\\alpha', 'α'], ['\\beta', 'β'], ['\\pi', 'π'],
        ['\\rho', 'ρ'], ['\\omega', 'ω'], ['\\mu', 'μ'], ['\\lambda', 'λ'],
        ['\\nu', 'ν'], ['\\xi', 'ξ'], ['\\eta', 'η'], ['\\kappa', 'κ']
    ];
    greeks.forEach(function(p) {
        s = s.split(p[0]).join(p[1]);
    });

    s = s.replace(/\\partial/g, '∂');
    s = s.replace(/\\infty/g, '∞');
    s = s.replace(/\\sum/g, 'Σ');
    s = s.replace(/\\sqrt\{([^}]*)\}/g, '√($1)');
    s = s.replace(/\\sqrt/g, '√');
    s = s.replace(/\\cdot/g, '·');
    s = s.replace(/\\times/g, '×');
    s = s.replace(/\\div/g, '÷');
    s = s.replace(/\\leq/g, '≤');
    s = s.replace(/\\geq/g, '≥');
    s = s.replace(/\\neq/g, '≠');
    s = s.replace(/\\approx/g, '≈');
    s = s.replace(/\\pm/g, '±');
    s = s.replace(/\\rightarrow/g, '→');
    s = s.replace(/\\Rightarrow/g, '⇒');
    s = s.replace(/\\to\b/g, '→');
    s = s.replace(/\\sin/g, 'sin');
    s = s.replace(/\\cos/g, 'cos');
    s = s.replace(/\\tan/g, 'tan');
    s = s.replace(/\\log/g, 'log');
    s = s.replace(/\\ln/g, 'ln');
    s = s.replace(/\\left/g, '');
    s = s.replace(/\\right/g, '');
    s = s.replace(/\\,/g, ' ');
    s = s.replace(/\\;/g, ' ');
    s = s.replace(/\\!/g, '');
    s = s.replace(/\\:/g, ' ');
    s = s.replace(/\\%/g, '%');
    s = s.replace(/\\_/g, '_');
    s = s.replace(/\\\s/g, ' ');

    s = s.replace(/\^\{([^}]*)\}/g, '^$1');
    s = s.replace(/_\{([^}]*)\}/g, '_$1');

    // Quitar comandos LaTeX restantes \algo
    s = s.replace(/\\[a-zA-Z]+/g, '');
    // Llaves sobrantes
    s = s.replace(/[{}]/g, '');

    // Limpiar "mathbf" "mathrm" si quedaron sin barra
    s = s.replace(/\bmathbf\b/g, '');
    s = s.replace(/\bmathrm\b/g, '');
    s = s.replace(/\bboldsymbol\b/g, '');

    // Espacios en × y ·
    s = s.replace(/\s*×\s*/g, ' × ');
    s = s.replace(/\s*·\s*/g, ' · ');
    s = s.replace(/ {2,}/g, ' ');

    return s;
}


function formatearMensaje(texto) {
    if (!texto) return '';
    var s = String(texto);

    var blocks = [];
    function pushMath(type, math) {
        var clean = String(math || '').trim();
        if (!clean) return '';
        blocks.push({ type: type, math: clean });
        return '%%MATH' + (blocks.length - 1) + '%%';
    }

    // Normalizar delimitadores raros del modelo
    s = s.replace(/\\\(\s+/g, '\\(').replace(/\s+\\\)/g, '\\)');
    s = s.replace(/\\\[\s+/g, '\\[').replace(/\s+\\\]/g, '\\]');

    // Bloques $$...$$ y \[...\]
    s = s.replace(/\$\$([\s\S]+?)\$\$/g, function(_, math) { return pushMath('block', math); });
    s = s.replace(/\\\[([\s\S]+?)\\\]/g, function(_, math) { return pushMath('block', math); });
    // Inline \(...\) y $...$
    s = s.replace(/\\\(([\s\S]+?)\\\)/g, function(_, math) { return pushMath('inline', math); });
    s = s.replace(/\$([^\$\n]+?)\$/g, function(_, math) { return pushMath('inline', math); });

    s = escapeHtml(s);

    // Fórmulas convertidas a texto legible
    s = s.replace(/⟦([^⟧]+)⟧/g, '<span class="formula-fallback formula-fallback-block">$1</span>');

    // Markdown
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/\*([^*]+)\*/g, '<em>$1</em>');
    s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
    s = s.replace(/^#{1,6}\s+(.+)$/gm, '<h4>$1</h4>');
    s = s.replace(/^\s*[-•]\s+(.+)$/gm, '<li>$1</li>');
    s = s.replace(/^\s*\d+\.\s+(.+)$/gm, '<li>$1</li>');
    s = s.replace(/(?:<li>[\s\S]*?<\/li>\s*)+/g, function(m) { return '<ul>' + m + '</ul>'; });
    s = s.replace(/\n\n/g, '</p><p>');
    s = s.replace(/\n/g, '<br>');
    s = '<p>' + s + '</p>';
    s = s.replace(/<p><\/p>/g, '');
    s = s.replace(/<p>\s*(<h4>)/g, '$1').replace(/(<\/h4>)\s*<\/p>/g, '$1');
    s = s.replace(/<p>\s*(<ul>)/g, '$1').replace(/(<\/ul>)\s*<\/p>/g, '$1');

    s = s.replace(/%%MATH(\d+)%%/g, function(_, i) {
        var b = blocks[Number(i)];
        if (!b) return '';
        var cls = b.type === 'block' ? 'math-block' : 'math-inline';
        var legible = latexATextoLegible(b.math);
        return '<span class="' + cls + '" data-math="' + escapeHtml(b.math) + '" data-fallback="' + escapeHtml(legible) + '"></span>';
    });

    return s;
}

function renderMathInElement(el) {
    if (!el) return;
    var nodes = el.querySelectorAll('[data-math]');
    nodes.forEach(function(node) {
        var math = node.getAttribute('data-math') || '';
        math = math.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');
        var fallback = node.getAttribute('data-fallback') || latexATextoLegible(math);
        var display = node.classList.contains('math-block');
        var ok = false;
        try {
            if (window.katex && math) {
                katex.render(math, node, {
                    throwOnError: false,
                    displayMode: display,
                    output: 'html',
                    strict: 'ignore'
                });
                // Si KaTeX dejó el nodo vacío o casi vacío, usar fallback
                if ((node.textContent || '').trim().length > 0 || node.querySelector('.katex')) {
                    ok = true;
                }
            }
        } catch (e) {
            ok = false;
        }
        if (!ok) {
            node.innerHTML = display
                ? '<span class="formula-fallback formula-fallback-block">' + escapeHtml(fallback || math) + '</span>'
                : '<span class="formula-fallback">' + escapeHtml(fallback || math) + '</span>';
        }
    });
}

function agregarMensaje(texto, tipo, temporal) {
    var chatMensajes = document.getElementById('chatMensajes');
    if (!chatMensajes) return null;
    var div = document.createElement('div');
    div.className = 'mensaje mensaje-' + (tipo === 'usuario' ? 'usuario' : 'bot');
    if (temporal) div.classList.add('mensaje-temporal');
    var p = document.createElement('p');
    p.style.wordBreak = 'break-word';
    // Mensajes temporales (pensando) pueden llevar HTML seguro del indicador
    if (temporal && String(texto).indexOf('civix-typing') >= 0) {
        p.style.whiteSpace = 'normal';
        p.innerHTML = texto;
    } else {
        p.style.whiteSpace = 'pre-wrap';
        p.textContent = texto;
    }
    div.appendChild(p);
    chatMensajes.appendChild(div);
    chatMensajes.scrollTop = chatMensajes.scrollHeight;
    return div;
}

/** Respuesta del bot con bloques de código descargables */
/** Renderiza con KaTeX las fórmulas del chat (mismo motor que la teoría) */
function civixRenderTex(root, intento) {
    if (!root) return;
    var nodes = root.querySelectorAll('.civix-math:not([data-done])');
    if (!nodes.length) return;
    if (!window.katex) {
        intento = (intento || 0) + 1;
        if (intento < 40) setTimeout(function () { civixRenderTex(root, intento); }, 250);
        else nodes.forEach(function (n) { n.textContent = n.getAttribute('data-tex'); });
        return;
    }
    nodes.forEach(function (n) {
        var tex = (n.getAttribute('data-tex') || '').replace(/\\cdotp/g, '\\cdot ').replace(/\\dots(?![a-z])/g, '\\ldots ').replace(/\\mathrm\{\s*\}/g, '');
        try {
            katex.render(tex, n, {
                throwOnError: false,
                displayMode: n.classList.contains('civix-math-block'),
                strict: 'ignore'
            });
            n.setAttribute('data-done', '1');
        } catch (e) {
            n.textContent = tex;
        }
    });
}
function civixEsFilaTabla(line) {
    var t = String(line || '').trim();
    return t.indexOf('|') === 0 || (t.indexOf('|') > 0 && t.split('|').length >= 3);
}
function civixEsSeparadorTabla(line) {
    var t = String(line || '').replace(/\s/g, '');
    return /^\|?[\-:|]+\|?$/.test(t) && t.indexOf('|') >= 0;
}
/** Renderiza markdown ligero a HTML seguro (títulos, listas, tablas, negritas) */
function civixMarkdownAHtml(texto) {
    var raw = normalizarRespuestaIA(String(texto || ''));
    var civixMath = [];
    function civixPushMath(display, m) {
        m = String(m || '').trim();
        if (!m) return '';
        civixMath.push({ d: display, m: m });
        return (display ? '\n\n' : '') + '\u2063CMATH' + (civixMath.length - 1) + '\u2063' + (display ? '\n\n' : '');
    }
    raw = raw.replace(/\$\$([\s\S]+?)\$\$/g, function (_, m) { return civixPushMath(true, m); });
    raw = raw.replace(/\\\[([\s\S]+?)\\\]/g, function (_, m) { return civixPushMath(true, m); });
    raw = raw.replace(/\\\(([\s\S]+?)\\\)/g, function (_, m) { return civixPushMath(false, m); });
    raw = raw.replace(/\$([^$\n]+?)\$/g, function (_, m) {
        return /^\s|\s$/.test(m) && !/\\/.test(m) ? '$' + m + '$' : civixPushMath(false, m);
    });
    var lines = raw.split(/\r?\n/);
    var html = [];
    var i = 0;
    var inUl = false, inOl = false;

    function closeLists() {
        if (inUl) { html.push('</ul>'); inUl = false; }
        if (inOl) { html.push('</ol>'); inOl = false; }
    }
    function inlineFmt(s) {
        s = String(s || '');
        // Convertir <sub>/<sup> del modelo a marcadores antes de escapar
        s = s.replace(/<\s*sub\s*>/gi, '⟦SUB⟧').replace(/<\s*\/\s*sub\s*>/gi, '⟦/SUB⟧');
        s = s.replace(/<\s*sup\s*>/gi, '⟦SUP⟧').replace(/<\s*\/\s*sup\s*>/gi, '⟦/SUP⟧');
        s = s.replace(/<\s*br\s*\/?\s*>/gi, '\n');
        s = escapeHtml(s);
        s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
        s = s.replace(/__([^_]+)__/g, '<strong>$1</strong>');
        s = s.replace(/`([^`]+)`/g, '<code class="civix-inline-code">$1</code>');
        // Restaurar sub/sup seguros
        s = s.replace(/⟦SUB⟧/g, '<sub>').replace(/⟦\/SUB⟧/g, '</sub>');
        s = s.replace(/⟦SUP⟧/g, '<sup>').replace(/⟦\/SUP⟧/g, '</sup>');
        // Si el modelo escribió el HTML ya escapado
        s = s.replace(/&lt;sub&gt;/gi, '<sub>').replace(/&lt;\/sub&gt;/gi, '</sub>');
        s = s.replace(/&lt;sup&gt;/gi, '<sup>').replace(/&lt;\/sup&gt;/gi, '</sup>');
        s = s.replace(/⟦([^⟧]+)⟧/g, '<span class="civix-formula">$1</span>');
        s = s.replace(/\u2063CMATH(\d+)\u2063/g, function (_, k) {
            var o = civixMath[Number(k)];
            if (!o) return '';
            return '<span class="civix-math' + (o.d ? ' civix-math-block' : '') + '" data-tex="' + escapeHtml(o.m) + '"></span>';
        });
        return s;
    }

    while (i < lines.length) {
        var line = lines[i];
        var trim = line.trim();

        // Tabla markdown
        if (civixEsFilaTabla(trim) && i + 1 < lines.length && civixEsSeparadorTabla(lines[i + 1].trim())) {
            closeLists();
            var rows = [];
            while (i < lines.length && civixEsFilaTabla(lines[i].trim())) {
                var rowLine = lines[i].trim();
                if (!civixEsSeparadorTabla(rowLine)) {
                    var cells = rowLine.replace(/^\|/, '').replace(/\|$/, '').split('|').map(function(c) {
                        return c.trim();
                    });
                    rows.push(cells);
                }
                i++;
            }
            if (rows.length) {
                html.push('<div class="civix-table-wrap"><table class="civix-table">');
                rows.forEach(function(cells, ri) {
                    html.push('<tr>');
                    cells.forEach(function(cell) {
                        var tag = ri === 0 ? 'th' : 'td';
                        html.push('<' + tag + '>' + inlineFmt(cell) + '</' + tag + '>');
                    });
                    html.push('</tr>');
                });
                html.push('</table></div>');
            }
            continue;
        }

        // Títulos
        var hm = trim.match(/^(#{1,4})\s+(.+)$/);
        if (hm) {
            closeLists();
            var level = hm[1].length;
            html.push('<h' + (level + 1) + ' class="civix-h">' + inlineFmt(hm[2]) + '</h' + (level + 1) + '>');
            i++;
            continue;
        }

        // Separador
        if (/^---+$/.test(trim) || /^\*\*\*+$/.test(trim)) {
            closeLists();
            html.push('<hr class="civix-hr"/>');
            i++;
            continue;
        }

        // Cita
        if (trim.indexOf('> ') === 0) {
            closeLists();
            html.push('<blockquote class="civix-quote">' + inlineFmt(trim.slice(2)) + '</blockquote>');
            i++;
            continue;
        }

        // Lista con viñetas
        if (/^[-*•]\s+/.test(trim)) {
            if (inOl) { html.push('</ol>'); inOl = false; }
            if (!inUl) { html.push('<ul class="civix-ul">'); inUl = true; }
            html.push('<li>' + inlineFmt(trim.replace(/^[-*•]\s+/, '')) + '</li>');
            i++;
            continue;
        }

        // Lista numerada
        if (/^\d+[.)]\s+/.test(trim)) {
            if (inUl) { html.push('</ul>'); inUl = false; }
            if (!inOl) { html.push('<ol class="civix-ol">'); inOl = true; }
            html.push('<li>' + inlineFmt(trim.replace(/^\d+[.)]\s+/, '')) + '</li>');
            i++;
            continue;
        }

        // Línea vacía
        if (!trim) {
            closeLists();
            i++;
            continue;
        }

        closeLists();
        html.push('<p class="civix-p">' + inlineFmt(trim) + '</p>');
        i++;
    }
    closeLists();
    return html.join('');
}

function agregarMensajeBotConDescargas(texto) {
    var chatMensajes = document.getElementById('chatMensajes');
    if (!chatMensajes) return;
    texto = normalizarRespuestaIA(texto);
    var div = document.createElement('div');
    div.className = 'mensaje mensaje-bot mensaje-bot-rich';

    // Extraer bloques ```lang\n...\n```
    var parts = [];
    var re = /```([\w.+-]*)\n?([\s\S]*?)```/g;
    var last = 0;
    var match;
    while ((match = re.exec(texto)) !== null) {
        if (match.index > last) {
            parts.push({ type: 'text', content: texto.slice(last, match.index) });
        }
        var lang = match[1] || '';
        var body = match[2] || '';
        // Si el bloque es una "tabla" en texto plano con |, tratarlo como markdown tabla
        if ((!lang || lang === 'text' || lang === 'markdown' || lang === 'md') && body.indexOf('|') >= 0) {
            parts.push({ type: 'text', content: body });
        } else {
            parts.push({ type: 'code', lang: lang || 'txt', content: body });
        }
        last = match.index + match[0].length;
    }
    if (last < texto.length) parts.push({ type: 'text', content: texto.slice(last) });
    if (!parts.length) parts.push({ type: 'text', content: texto });

    parts.forEach(function(part, i) {
        if (part.type === 'text') {
            var t = part.content.trim();
            if (!t) return;
            var box = document.createElement('div');
            box.className = 'civix-md';
            box.innerHTML = civixMarkdownAHtml(t);
            div.appendChild(box);
            civixRenderTex(box);
        } else {
            var wrap = document.createElement('div');
            wrap.className = 'civix-code-block';
            var pre = document.createElement('pre');
            var code = document.createElement('code');
            code.textContent = part.content;
            pre.appendChild(code);
            wrap.appendChild(pre);
            var bar = document.createElement('div');
            bar.className = 'civix-code-actions';
            var lab = document.createElement('span');
            lab.textContent = part.lang || 'archivo';
            bar.appendChild(lab);
            var btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'btn-descarga-civix';
            (function (partRef, idxRef) {
                var ext0 = civixExtDesdeLang(partRef.lang);
                var lang0 = String(partRef.lang || '').toLowerCase();
                var isDxf = lang0 === 'dxf' || lang0 === 'cad' || lang0 === 'autocad' ||
                    (String(partRef.content || '').indexOf('0\nSECTION') >= 0) ||
                    (String(partRef.content || '').indexOf('0\r\nSECTION') >= 0);
                var isGuia = lang0 === 'guia' || lang0 === 'guide' || lang0 === 'md' || lang0 === 'markdown';
                if (isDxf) {
                    ext0 = '.dxf';
                    btn.textContent = '⬇ Descargar plano DXF (AutoCAD / Civil 3D)';
                } else if (isGuia) {
                    ext0 = '.txt';
                    btn.textContent = '⬇ Descargar guía de dibujo';
                } else {
                    btn.textContent = '⬇ Descargar' + (ext0 !== '.txt' ? ' (' + ext0 + ')' : '');
                }
                btn.addEventListener('click', function() {
                    var ext = isDxf ? '.dxf' : (isGuia ? '.txt' : civixExtDesdeLang(partRef.lang));
                    var body = partRef.content || '';
                    if (isGuia) {
                        // Abrir guía lista para imprimir como PDF desde el navegador
                        try {
                            var w = window.open('', '_blank');
                            if (w) {
                                w.document.write('<!DOCTYPE html><html><head><meta charset="utf-8"><title>Guía Civix</title>');
                                w.document.write('<style>body{font-family:system-ui,Segoe UI,sans-serif;max-width:800px;margin:24px auto;padding:16px;line-height:1.5;color:#111} h1{font-size:1.3rem} pre{white-space:pre-wrap;background:#f4f6f8;padding:12px;border-radius:8px}</style></head><body>');
                                w.document.write('<h1>GeoMetrics · Civix — Guía de plano / dibujo</h1>');
                                w.document.write('<pre></pre><p style="color:#666;font-size:13px">Usa Ctrl+P → Guardar como PDF si necesitas el archivo PDF.</p></body></html>');
                                w.document.close();
                                w.document.querySelector('pre').textContent = body;
                                setTimeout(function(){ try { w.print(); } catch(eP){} }, 400);
                            }
                        } catch (eW) {}
                    }
                    var blob = new Blob([body], { type: 'text/plain;charset=utf-8' });
                    var a = document.createElement('a');
                    a.href = URL.createObjectURL(blob);
                    var base = isDxf ? 'Civix_plano_' : (isGuia ? 'Civix_guia_plano_' : 'civix_archivo_');
                    a.download = base + (idxRef + 1) + ext;
                    document.body.appendChild(a);
                    a.click();
                    setTimeout(function() { URL.revokeObjectURL(a.href); a.remove(); }, 500);
                });
            })(part, i);
            bar.appendChild(btn);
            wrap.appendChild(bar);
            div.appendChild(wrap);
        }
    });

    chatMensajes.appendChild(div);
    try { if (typeof civixAdjuntarAcciones === 'function') civixAdjuntarAcciones(div, texto); } catch (eAct) {}
    chatMensajes.scrollTop = chatMensajes.scrollHeight;
}

function civixExtDesdeLang(lang) {
    lang = String(lang || '').toLowerCase();
    var map = {
        python: '.py', py: '.py', javascript: '.js', js: '.js', typescript: '.ts',
        dxf: '.dxf', ifc: '.ifc', json: '.json', csv: '.csv', xml: '.xml',
        html: '.html', css: '.css', matlab: '.m', m: '.m', text: '.txt', txt: '.txt',
        sql: '.sql', yaml: '.yml', yml: '.yml'
    };
    return map[lang] || '.txt';
}


/** Modo activo de tutoría Civix */
window.__civixModo = window.__civixModo || 'explicar';
window.__civixWebSearch = false;

function civixGetSelectedModel() {
    try {
        var sel = document.getElementById('civixModelSelect');
        if (sel && sel.value) return sel.value;
        var saved = localStorage.getItem('civix_model');
        if (saved) return saved;
    } catch (e) {}
    return (typeof AI_CONFIG !== 'undefined' && AI_CONFIG.model) ? AI_CONFIG.model : 'openai/gpt-oss-120b';
}


function civixNombrePreferido() {
    /* Siempre el primer nombre de registro (nombres o nombre completo) */
    try {
        var ses = (typeof aulaGetSession === 'function') ? aulaGetSession() : null;
        var user = ses;
        try {
            if (ses && typeof aulaUsuarioCompleto === 'function') {
                user = aulaUsuarioCompleto(ses) || ses;
            } else if (ses && typeof aulaLoad === 'function' && typeof AULA_KEYS !== 'undefined') {
                var all = aulaLoad(AULA_KEYS.users, []) || [];
                var found = all.find(function (u) {
                    return u && (u.id === ses.id || String(u.email || '').toLowerCase() === String(ses.email || '').toLowerCase());
                });
                if (found) user = found;
            }
        } catch (e2) {}
        if (!user) return 'estudiante';
        if (user.nombres) return String(user.nombres).trim().split(/\s+/)[0] || 'estudiante';
        if (user.nombre) return String(user.nombre).trim().split(/\s+/)[0] || 'estudiante';
    } catch (e) {}
    return 'estudiante';
}

/** Si el nombre no aparece en la respuesta, la inicia de forma natural con el nombre */
function civixForzarNombreEnRespuesta(texto, nombre) {
    nombre = String(nombre || '').trim();
    texto = String(texto || '').trim();
    if (!nombre || !texto || nombre === 'estudiante') return texto;
    if (texto.indexOf('```') === 0) return texto;
    // Si ya menciona el nombre en el texto, no forzar nada
    var reNom = new RegExp(nombre.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    if (reNom.test(texto)) return texto;
    // Prefijo estético natural
    var firstChar = texto.charAt(0);
    if (firstChar === firstChar.toLowerCase() && /[a-záéíóúñ]/i.test(firstChar)) {
        texto = texto.charAt(0).toUpperCase() + texto.slice(1);
    }
    return nombre + ', ' + texto;
}

function civixAvatarSrc() {
    try {
        var custom = localStorage.getItem('geometrics_civix_avatar');
        if (custom && custom.length > 20) return custom;
    } catch (e) {}
    return 'docs/civix-robot.svg';
}

function civixAplicarAvatar() {
    var src = civixAvatarSrc();
    ['civixAvatarImg', 'adminCivixAvatarPreview', 'civixPromoAvatar'].forEach(function (id) {
        var el = document.getElementById(id);
        if (el) el.src = src;
    });
    document.querySelectorAll('.civix-avatar-sync, .civix-avatar-img').forEach(function (el) {
        if (el && el.tagName === 'IMG') el.src = src;
    });
}

function civixShowView(name) {
    name = name || 'chat';
    var chat = document.getElementById('chatMensajes');
    var rec = document.getElementById('civixViewRecursos');
    var her = document.getElementById('civixViewHerramientas');
    var footer = document.querySelector('.civix-footer-zone');
    var toolbar = document.querySelector('.civix-toolbar');
    var hist = document.getElementById('civixHistorialPanel');
    if (hist) hist.hidden = true;
    if (chat) chat.hidden = name !== 'chat';
    if (rec) rec.hidden = name !== 'recursos';
    if (her) her.hidden = name !== 'herramientas';
    if (footer) footer.style.display = name === 'chat' ? '' : 'none';
    if (toolbar) toolbar.style.display = name === 'chat' ? '' : 'none';
    document.querySelectorAll('.civix-nav-item').forEach(function (btn) {
        var n = btn.getAttribute('data-civix-nav') || '';
        btn.classList.toggle('active', n === name || (name === 'chat' && n === 'chat'));
    });
    if (name === 'chat') {
        var nc = document.getElementById('civixNavChat');
        if (nc) nc.classList.add('active');
    }
}

function civixBindProNav() {
    var navChat = document.getElementById('civixNavChat');
    if (navChat && !navChat.__boundPro) {
        navChat.__boundPro = true;
        navChat.addEventListener('click', function () { civixShowView('chat'); });
    }
    var navRec = document.getElementById('civixNavRecursos');
    if (navRec && !navRec.__boundPro) {
        navRec.__boundPro = true;
        navRec.addEventListener('click', function () { civixShowView('recursos'); });
    }
    var navTools = document.getElementById('civixNavTools');
    if (navTools && !navTools.__boundPro) {
        navTools.__boundPro = true;
        navTools.addEventListener('click', function () { civixShowView('herramientas'); });
    }
    function sendPrompt(q) {
        civixShowView('chat');
        var input = document.getElementById('inputAsistente');
        if (input) {
            input.value = q;
            input.focus();
        }
        var btnSend = document.getElementById('btnEnviarMensaje');
        if (btnSend) setTimeout(function () { btnSend.click(); }, 30);
    }
    document.querySelectorAll('.civix-res-btn, .civix-tool-card, .civix-quick').forEach(function (btn) {
        if (btn.__boundProSend) return;
        btn.__boundProSend = true;
        btn.addEventListener('click', function () {
            var q = btn.getAttribute('data-q') || btn.textContent;
            sendPrompt(q);
        });
    });
}
try {
    document.addEventListener('DOMContentLoaded', function () {
        setTimeout(function () {
            try { civixBindProNav(); civixAplicarAvatar(); } catch (e) {}
        }, 200);
    });
} catch (ePro) {}
// Mantener avatar de Civix al día con la nube
try {
    if (typeof aulaCivixAvatarStartCloudSync === 'function') {
        document.addEventListener('DOMContentLoaded', function () {
            setTimeout(function () { aulaCivixAvatarStartCloudSync(); }, 800);
        });
    }
} catch (eAvSync) {}


function civixInstruccionModo(modo) {
    modo = modo || window.__civixModo || 'explicar';
    if (modo === 'pistas') {
        return 'MODO SOLO PISTAS: no des la respuesta final completa. Da pistas y preguntas guía, con tono natural de tutor.';
    }
    if (modo === 'corregir') {
        return 'MODO CORREGIR: revisa el texto o procedimiento del usuario. Comenta aciertos y errores de forma clara y natural, sin plantillas numeradas rígidas.';
    }
    if (modo === 'quiz') {
        return 'MODO PREPARAR QUIZ: propone preguntas de práctica. Puedes numerar solo las preguntas. Incluye respuestas al final, aparte.';
    }
    if (modo === 'planos') {
        /* Solo llega aquí lo que no resuelven los generadores locales (arquitectura y elementos estructurales) */
        return 'MODO PLANOS: el usuario pide un diseño o plano de ingeniería civil. Entrégalo como plano CAD: un bloque ```dxf (R12, unidades en metros) '
            + 'con capas EJES/CONTORNO/ARMADURA/COTAS/TEXTO/MARCO, cotas con todas las dimensiones, textos de identificación, cajetín y marco. '
            + 'Antes del bloque, explica en pocas líneas los criterios y supuestos de diseño y aclara que el diseño debe revisarlo un profesional según la NSR-10. Nunca uses la palabra «anteproyecto».';
    }
    return 'MODO EXPLICAR: responde de forma NATURAL y conversacional, como un tutor cercano. '
        + 'NO uses la plantilla fija "1) Identificación del tema / 2) Fundamento teórico / 3) Fórmulas / 4) Ejemplo / 5) Ejercicio / Resumen / Fuentes" '
        + 'salvo que el usuario pida explícitamente una clase estructurada o un tema de estudio paso a paso. '
        + 'Para preguntas cotidianas, cartas, fechas o dudas generales: respuesta directa, clara y amable, en párrafos. '
        + 'Si hay un ejemplo de documento (carta, informe), preséntalo de forma legible sin envolverlo innecesariamente en bloques de código, salvo que sea código real.';
}

function civixFechaColombia() {
    try {
        return new Date().toLocaleString('es-CO', {
            timeZone: 'America/Bogota',
            weekday: 'long',
            year: 'numeric',
            month: 'long',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: false
        });
    } catch (e) {
        return new Date().toISOString();
    }
}

function civixBuildContextSystem() {
    var nombre = civixNombrePreferido();
    var partes = [];
    partes.push(
        'El primer nombre del usuario es "' + nombre + '". ' +
        'Involúcralo de forma natural y estética en tus respuestas (no de forma forzada ni mecánica). ' +
        'Puedes empezar frases con el nombre ("' + nombre + ', la porosidad se define…") o usarlo en saludos y cierres ("¡Hola, ' + nombre + '!", "¿Te queda claro, ' + nombre + '?"). ' +
        'No insertes el nombre en medio de fechas, números ni títulos. Usa el nombre 1 vez al inicio o cuando aporte cercanía; no lo repitas en cada oración.'
    );
    partes.push(
        'Fecha y hora actuales en Colombia (zona America/Bogota): ' + civixFechaColombia() + '. ' +
        'Si el usuario pregunta qué día es, la fecha de hoy o la hora, responde SOLO con esta información. ' +
        'No inventes ni cambies el día de la semana ni el número de día.'
    );
    partes.push(civixInstruccionModo(window.__civixModo));
    try {
        var ses = (typeof aulaGetSession === 'function') ? aulaGetSession() : null;
        if (ses) {
            if (typeof aulaUsuarioCompleto === 'function') ses = aulaUsuarioCompleto(ses) || ses;
            var rol = ses.rol === 'docente' ? 'docente' : 'estudiante';
            partes.push('Rol: ' + rol + '.');
            var g = (typeof aulaGeneroUsuario === 'function') ? aulaGeneroUsuario(ses) : (ses.genero || '');
            if (g === 'mujer') partes.push('Género: mujer. Usa formas en femenino (ingeniera) cuando aplique.');
            else if (g === 'hombre') partes.push('Género: hombre. Usa formas en masculino (ingeniero) cuando aplique.');
            var mats = [];
            if (typeof aulaMateriasUsuario === 'function') mats = aulaMateriasUsuario(ses) || [];
            else if (ses.materias) mats = ses.materias;
            if (mats && mats.length) {
                var list = mats.map(function (m) {
                    return (m.nombre || m) + (m.grupo ? (' (grupo ' + m.grupo + ')') : '');
                }).join('; ');
                partes.push('Materias/grupos: ' + list + '.');
            }
            if (ses.materiaFavorita) partes.push('Materia de interés prioritario: ' + ses.materiaFavorita + '.');
            if (ses.semestre) partes.push('Semestre/cohorte: ' + ses.semestre + '.');
            if (ses.titulo && rol === 'docente') partes.push('Título del docente: ' + ses.titulo + '.');
            if (ses.bio) partes.push('Bio del usuario: ' + String(ses.bio).slice(0, 120));
        }
    } catch (e) {}
    partes.push('Prioriza textos guía adjuntos. No inventes datos numéricos de laboratorio. Si faltan datos, pídelos.');
    partes.push('PLANOS Y CAD: Si el estudiante pide un plano, dibujo, detalle estructural, perfil de vía, planta de cimentación o similar, responde así: (1) explicación breve; (2) un bloque de código con lenguaje dxf que contenga un DXF ASCII válido y COMPLETO, en este orden: 0/SECTION 2/HEADER (…$ACADVER AC1009) 0/ENDSEC; 0/SECTION 2/TABLES con tabla LAYER (cada capa con nombre y color 62); 0/SECTION 2/ENTITIES; 0/ENDSEC; 0/EOF. Usa solo LINE, LWPOLYLINE o POLYLINE+VERTEX+SEQEND, CIRCLE, ARC y TEXT (altura de texto ≈ 1/60 del ancho del dibujo), cada código de grupo y su valor en líneas separadas, coordenadas en metros con origen cerca de (0,0) y sin acentos en los TEXT. Dibuja a escala real y comprueba que todas las coordenadas sean coherentes entre sí para que el plano se vea completo. Si piden curvas de nivel, el sistema las calcula solo cuando el usuario las pide con puntos X,Y,Z o «aleatorias»: en ese caso no inventes polilíneas; (3) si el plano es demasiado complejo para DXF, entrega además un bloque con lenguaje guia o markdown con pasos claros para dibujarlo en AutoCAD/Civil 3D. El frontend ofrecerá botones de descarga DXF y guía PDF. Nunca digas que adjuntas un .dwg nativo: entrega DXF o guía.');
    partes.push('Estilo de respuesta: natural, fluido y humano. Evita esquemas rígidos con Identificación del tema / Fundamento teórico / Fórmulas / Ejemplo práctico / Ejercicio de refuerzo / Fuentes, a menos que el usuario pida una clase formal del tema.');
    partes.push('Responde siempre en español. Cuando uses el documento, cita páginas si aparecen como "--- Página N ---".');
    return partes.join(' ');
}

function civixAdjuntarAcciones(msgEl, textoRespuesta) {
    if (!msgEl || msgEl.querySelector('.civix-msg-actions')) return;
    var bar = document.createElement('div');
    bar.className = 'civix-msg-actions';
    bar.innerHTML = ''
        + '<button type="button" class="civix-act" data-act="copy">Copiar</button>'
        + '<button type="button" class="civix-act" data-act="regen">Regenerar</button>'
        + '<button type="button" class="civix-act" data-act="up">👍 Útil</button>'
        + '<button type="button" class="civix-act" data-act="down">👎</button>';
    bar.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-act]');
        if (!btn) return;
        var act = btn.getAttribute('data-act');
        if (act === 'copy') {
            var t = textoRespuesta || msgEl.innerText || '';
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(t).then(function () {
                    btn.textContent = '✓ Copiado';
                    setTimeout(function () { btn.textContent = 'Copiar'; }, 1500);
                }).catch(function () {});
            }
        } else if (act === 'regen') {
            civixRegenerarUltima();
        } else if (act === 'up' || act === 'down') {
            bar.querySelectorAll('[data-act="up"],[data-act="down"]').forEach(function (b) {
                b.classList.remove('active-up', 'active-down');
            });
            btn.classList.add(act === 'up' ? 'active-up' : 'active-down');
            try {
                var key = 'civix_feedback';
                var list = JSON.parse(localStorage.getItem(key) || '[]');
                list.push({ v: act, t: Date.now(), modo: window.__civixModo || 'explicar' });
                localStorage.setItem(key, JSON.stringify(list.slice(-200)));
            } catch (e2) {}
        }
    });
    msgEl.appendChild(bar);
}

function civixRegenerarUltima() {
    if (!chatHistory.length) return;
    // Quitar última respuesta del asistente
    if (chatHistory[chatHistory.length - 1].role === 'assistant') {
        chatHistory.pop();
    }
    var lastUser = null;
    for (var i = chatHistory.length - 1; i >= 0; i--) {
        if (chatHistory[i].role === 'user') { lastUser = chatHistory[i].content; break; }
    }
    if (!lastUser) return;
    // Quitar último mensaje bot del DOM
    var chat = document.getElementById('chatMensajes');
    if (chat) {
        var bots = chat.querySelectorAll('.mensaje-bot');
        if (bots.length) bots[bots.length - 1].remove();
    }
    var escribiendo = agregarMensaje('<span class="civix-thinking"><span class="civix-typing" aria-hidden="true"><span></span><span></span><span></span></span><span class="civix-thinking-text">Regenerando…</span></span>', 'bot', true);
    // No volver a empujar el user message: llamarIA lo hace
    // Ajustar: llamarIA hace push del user; así que quitamos el last user temporalmente
    if (chatHistory.length && chatHistory[chatHistory.length - 1].role === 'user') {
        chatHistory.pop();
    }
    llamarIA(lastUser).then(function (respuesta) {
        if (escribiendo && escribiendo.remove) escribiendo.remove();
        agregarMensajeBotConDescargas(respuesta);
        try { civixGuardarConversacionActual(); } catch (e) {}
    }).catch(function (err) {
        if (escribiendo && escribiendo.remove) escribiendo.remove();
        agregarMensaje('Error: ' + (err.message || err), 'bot');
    });
}

function civixInitUIExtras() {
    if (window.__civixUIExtras) return;
    window.__civixUIExtras = true;
    var ta = document.getElementById('inputAsistente');
    if (ta && !ta.__civixResize) {
        ta.__civixResize = true;
        ta.addEventListener('input', function () {
            ta.style.height = 'auto';
            ta.style.height = Math.min(120, Math.max(40, ta.scrollHeight)) + 'px';
        });
    }
    var modos = document.getElementById('civixModos');
    if (modos) {
        modos.addEventListener('click', function (e) {
            var btn = e.target.closest('[data-modo]');
            if (!btn) return;
            modos.querySelectorAll('.civix-modo').forEach(function (b) { b.classList.remove('active'); });
            btn.classList.add('active');
            window.__civixModo = btn.getAttribute('data-modo') || 'explicar';
            var labels = { explicar: 'Explicar', pistas: 'Solo pistas', corregir: 'Corregir', quiz: 'Preparar quiz', planos: 'Planos arquitectónicos' };
            var pill = document.getElementById('civixModePill');
            if (pill) pill.innerHTML = 'Modo: <strong>' + (labels[window.__civixModo] || 'Explicar') + '</strong>';
            var input = document.getElementById('inputAsistente');
            if (input) {
                var ph = {
                    explicar: '¿Qué tema quieres que te explique?',
                    pistas: 'Describe el problema (solo te daré pistas)…',
                    corregir: 'Pega tu procedimiento o adjunta el archivo a corregir…',
                    quiz: 'Tema para generar preguntas de práctica…',
                    planos: 'Describe el proyecto: pisos, lote (frente × fondo) y qué va en cada piso…'
                };
                input.placeholder = ph[window.__civixModo] || 'Escribe tu duda a Civix…';
            }
        });
    }
    var chips = document.getElementById('civixChips');
    if (chips) {
        chips.addEventListener('click', function (e) {
            var chip = e.target.closest('.civix-chip');
            if (!chip) return;
            var q = chip.getAttribute('data-q') || chip.textContent;
            var input = document.getElementById('inputAsistente');
            if (input) {
                input.value = q;
                input.focus();
            }
            var btnSend = document.getElementById('btnEnviarMensaje');
            if (btnSend) btnSend.click();
        });
    }
    // Preguntas rápidas / herramientas (panel derecho Civix Pro)
    /* civix-quick bound in civixBindProNav */

    // Modelo preferido
    var sel = document.getElementById('civixModelSelect');
    if (sel) {
        try {
            var saved = localStorage.getItem('civix_model');
            if (saved) {
                for (var i = 0; i < sel.options.length; i++) {
                    if (sel.options[i].value === saved) { sel.value = saved; break; }
                }
            }
        } catch (eM) {}
        sel.addEventListener('change', function () {
            try { localStorage.setItem('civix_model', sel.value); } catch (eS) {}
        });
    }

    // Toggle búsqueda web
    var webBtn = document.getElementById('civixWebToggle');
    if (webBtn && !webBtn.__bound) {
        webBtn.__bound = true;
        try {
            window.__civixWebSearch = localStorage.getItem('civix_web') === '1';
        } catch (eW) { window.__civixWebSearch = false; }
        if (window.__civixWebSearch) {
            webBtn.classList.add('active');
            webBtn.setAttribute('aria-pressed', 'true');
        }
        webBtn.addEventListener('click', function () {
            window.__civixWebSearch = !window.__civixWebSearch;
            webBtn.classList.toggle('active', window.__civixWebSearch);
            webBtn.setAttribute('aria-pressed', window.__civixWebSearch ? 'true' : 'false');
            try { localStorage.setItem('civix_web', window.__civixWebSearch ? '1' : '0'); } catch (e2) {}
        });
    }
}

/** Reduce el historial enviado a la IA: el plan gratuito de Groq admite ~8000 tokens/minuto.
 *  Los bloques de código (p. ej. DXF) de turnos anteriores se resumen y se limita el total. */
function civixRecortarHistorial(hist) {
    var MAX_TOTAL = 18000, MAX_OLD = 2500;
    var out = hist.map(function (m, i) {
        var c = String(m.content || '');
        var last = i === hist.length - 1;
        if (!last) {
            c = c.replace(/```([\w.+-]*)\n?([\s\S]*?)```/g, function (all, lang, body) {
                return body.length > 400 ? '[bloque ' + (lang || 'código') + ' de ' + body.length + ' caracteres omitido del contexto]' : all;
            });
            if (c.length > MAX_OLD) c = c.slice(0, MAX_OLD) + '…[recortado]';
        }
        return { role: m.role, content: c };
    });
    var total = 0, keep = [];
    for (var j = out.length - 1; j >= 0; j--) {
        total += out[j].content.length;
        if (total > MAX_TOTAL && keep.length) break;
        keep.unshift(out[j]);
    }
    if (keep.length && keep[0].role !== 'user' && keep.length > 1) keep.shift();
    return keep;
}

async function llamarIA(mensaje) {
    chatHistory.push({ role: 'user', content: mensaje });

    try { localStorage.removeItem('geometrics_api_key'); } catch (e) {}
    if (window.location.protocol === 'file:') {
        chatHistory.pop();
        throw new Error('No abras el HTML con doble clic. Usa el enlace de GitHub Pages o Live Server.');
    }

    var backend = (AI_CONFIG.backendUrl || '').trim();
    if (!backend) {
        chatHistory.pop();
        throw new Error('Falta AI_CONFIG.backendUrl en js/config.js. Despliega el Worker y pega su URL.');
    }
    /* Civix solo funciona con internet (la app instalada sigue sirviendo teoría y simuladores sin conexión) */
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        chatHistory.pop();
        throw new Error('Civix necesita conexión a internet. Conéctate y vuelve a intentarlo; la teoría y los simuladores siguen funcionando sin conexión.');
    }

    var response;
    try {
        var primerNombre = (typeof civixNombrePreferido === 'function') ? civixNombrePreferido() : 'estudiante';
        var msgs = civixRecortarHistorial(chatHistory);
        // Contexto académico + modo de tutoría
        var sysCtx = (typeof civixBuildContextSystem === 'function')
            ? civixBuildContextSystem()
            : ('El usuario se llama ' + primerNombre + '. Responde en español.');
        sysCtx += '\n\nREGLA DE FORMULAS (PRIORIDAD MAXIMA, reemplaza cualquier otra instruccion sobre formulas): escribe TODAS las ecuaciones y simbolos matematicos en LaTeX. En linea usa \\( ... \\) y en bloque (ecuaciones importantes, solas en su linea) usa $$ ... $$. Ejemplos: $$\\sigma=\\frac{N}{A}$$, \\(\\sigma_{max}\\), \\(I=\\frac{bh^3}{12}\\). Escribe con unidades usando \\text{ }. No escribas formulas en texto plano ni dentro de bloques de codigo.';
        msgs = [{ role: 'system', content: sysCtx }].concat(msgs);

        var temp = 0.4;
        if (window.__civixModo === 'pistas') temp = 0.35;
        if (window.__civixModo === 'quiz') temp = 0.5;
        if (window.__civixModo === 'corregir') temp = 0.3;

        var modelId = (typeof civixGetSelectedModel === 'function') ? civixGetSelectedModel() : (AI_CONFIG.model || '');
        var useWeb = !!window.__civixWebSearch;
        response = await fetch(backend, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                mode: 'chat',
                provider: 'groq',
                model: modelId,
                messages: msgs,
                userName: primerNombre,
                temperature: temp,
                max_tokens: 4096,
                webSearch: useWeb
            })
        });
    } catch (networkErr) {
        chatHistory.pop();
        throw new Error(navigator.onLine === false
            ? 'Civix necesita conexión a internet. Conéctate y vuelve a intentarlo.'
            : 'No se pudo conectar con el servidor de Civix. Revisa tu conexión a internet e inténtalo de nuevo.');
    }

    var data = {};
    try { data = await response.json(); } catch (e) {}
    if (!response.ok) {
        chatHistory.pop();
        var msg = (data && data.error) ? String(data.error) : ('Error HTTP ' + response.status);
        if (/request too large|tokens per minute|rate limit|TPM/i.test(msg)) {
            msg = 'La conversación o el archivo adjunto es demasiado grande para el límite del modelo gratuito (8.000 tokens por minuto). '
                + 'Espera un minuto y vuelve a intentar con un mensaje más corto, un fragmento del archivo o una nueva conversación.';
        }
        if (/invalid api key/i.test(msg)) {
            msg = 'API Key de Groq inválida o vencida en el Worker. '
                + 'En tu PC ejecuta: wrangler secret put GROQ_API_KEY '
                + '(pega una clave nueva de https://console.groq.com/keys) y vuelve a desplegar.';
        }
        throw new Error(msg);
    }

    var respuesta = (data && data.content) ? String(data.content) : '';
    if (!respuesta.trim()) {
        chatHistory.pop();
        throw new Error('Civix no devolvió texto. Intenta de nuevo.');
    }
    try {
        respuesta = civixForzarNombreEnRespuesta(respuesta, civixNombrePreferido());
    } catch (eN) {}
    chatHistory.push({ role: 'assistant', content: respuesta });
    return respuesta;
}




// =========================================
// NAVEGACIÓN
// =========================================

function capitalize(str) {
    if (str == null || str === '') return '';
    str = String(str);
    return str.charAt(0).toUpperCase() + str.slice(1);
}

function mostrarPantalla(pantalla) {
    try {
        if (pantalla && pantalla !== 'inicio') {
            sessionStorage.setItem('geometrics_last_pantalla', pantalla);
            localStorage.setItem('geometrics_last_pantalla', pantalla);
        }
    } catch (e) {}

    var pantallas = ['pantallaInicio', 'pantallaMenu', 'pantallaSuelos', 'pantallaSuelos2', 'pantallaResistencia', 'pantallaEstructuras', 'pantallaDisenoMezclas', 'pantallaSimuladores', 'pantallaRecursos', 'pantallaResultados', 'pantallaDocente', 'pantallaEstudiante', 'pantallaAdmin'];
    
    pantallas.forEach(function(id) {
        var el = document.getElementById(id);
        if (!el) return;
        // Quitar overlays del Aula Virtual que usan display:!important
        try {
            el.classList.remove('av-visible', 'av-doc-visible');
            if (id !== 'pantallaEstudiante' && id !== 'pantallaDocente') {
                el.classList.remove('av-root', 'av-docente');
            }
        } catch (eCls) {}
        el.style.display = 'none';
        try { el.setAttribute('hidden', ''); } catch (eH) {}
    });

    var targetId = 'pantalla' + capitalize(pantalla);
    var target = document.getElementById(targetId);
    if (target) {
        try { target.removeAttribute('hidden'); } catch (eR) {}
        if (pantalla === 'estudiante' && target.querySelector && target.querySelector('.av-top')) {
            target.classList.add('av-root', 'av-visible');
            target.style.display = 'grid';
        } else if (pantalla === 'docente') {
            target.classList.add('av-docente', 'av-doc-visible');
            target.style.display = 'block';
        } else {
            target.style.display = (pantalla === 'inicio') ? 'flex' : 'block';
        }
    } else if (pantalla === 'inicio') {
        var ini = document.getElementById('pantallaInicio');
        if (ini) {
            try { ini.removeAttribute('hidden'); } catch (eI) {}
            ini.style.display = 'flex';
        }
    }
    
    window.scrollTo(0, 0);
    try {
        document.documentElement.classList.remove('gm-restoring');
        document.body.classList.remove('gm-booting');
    } catch (e2) {}
}

/** Guarda pestaña activa de la sección actual (Teoría/Ensayos/Simuladores) */
function guardarTabActiva(rootId) {
    try {
        var root = document.getElementById(rootId);
        if (!root) return;
        var act = root.querySelector('.tab-btn.active');
        if (act && act.getAttribute('data-tab')) {
            sessionStorage.setItem('geometrics_last_tab_' + rootId, act.getAttribute('data-tab'));
            localStorage.setItem('geometrics_last_tab_' + rootId, act.getAttribute('data-tab'));
        }
    } catch (e) {}
}
function restaurarTabActiva(rootId) {
    try {
        var tab = sessionStorage.getItem('geometrics_last_tab_' + rootId)
            || localStorage.getItem('geometrics_last_tab_' + rootId);
        if (!tab) return;
        var root = document.getElementById(rootId);
        if (!root) return;
        var btn = root.querySelector('.tab-btn[data-tab="' + tab + '"]');
        if (btn) btn.click();
    } catch (e) {}
}

function abrirSeccion(seccion) {
    /* un estudiante solo entra a las materias que marcó al registrarse */
    var MATERIA_DE_SECCION = { 'mecanica-suelos': 'Mecánica de Suelos I', 'mecanica-suelos-2': 'Mecánica de Suelos II', 'resistencia-materiales': 'Resistencia de Materiales', 'diseno-mezclas': 'Diseño de Mezclas', 'estructuras-1': 'Estructuras I' };
    if (MATERIA_DE_SECCION[seccion] && typeof aulaUsuarioTieneMateria === 'function' && !aulaUsuarioTieneMateria(null, MATERIA_DE_SECCION[seccion])) return;
    switch(seccion) {
        case 'mecanica-suelos':
            mostrarPantalla('suelos');
            try {
                sessionStorage.removeItem('geometrics_last_tab_pantallaSuelos');
                localStorage.removeItem('geometrics_last_tab_pantallaSuelos');
                sessionStorage.setItem('geometrics_last_tab_pantallaSuelos', 'ms1-teoria');
                localStorage.setItem('geometrics_last_tab_pantallaSuelos', 'ms1-teoria');
            } catch (e) {}
            activarTabsSeccion('pantallaSuelos');
            setTimeout(function(){ activarTabsSeccion('pantallaSuelos'); }, 40);
            break;
        case 'mecanica-suelos-2':
            mostrarPantalla('suelos2');
            activarTabsSeccion('pantallaSuelos2');
            break;
        case 'resistencia-materiales':
            mostrarPantalla('resistencia');
            activarTabsSeccion('pantallaResistencia');
            break;
        case 'diseno-mezclas':
            mostrarPantalla('disenoMezclas');
            activarTabsSeccion('pantallaDisenoMezclas');
            break;
        case 'estructuras-1':
            mostrarPantalla('estructuras');
            activarTabsSeccion('pantallaEstructuras');
            setTimeout(function(){ activarTabsSeccion('pantallaEstructuras'); }, 40);
            break;
        case 'simuladores':
            mostrarPantalla('simuladores');
            setTimeout(function() {
                if (typeof actualizarSimFlujo === 'function') actualizarSimFlujo();
            }, 100);
            break;
        case 'recursos':
            mostrarPantalla('recursos');
            break;
        case 'resultados':
            mostrarPantalla('resultados');
            if (typeof cargarHistorial === 'function') cargarHistorial();
            break;
        default:
            mostrarPantalla('menu');
    }
}

// =========================================
// TABS
// =========================================

function inicializarTabs() {
    document.querySelectorAll('.submenu-tabs').forEach(function(contenedor) {
        var tabs = contenedor.querySelectorAll('.tab-btn');
        tabs.forEach(function(tab) {
            tab.addEventListener('click', function() {
                var tabId = this.dataset.tab;
                var seccion = this.closest('.pantalla-curso');
                
                // Remover active de tabs
                contenedor.querySelectorAll('.tab-btn').forEach(function(t) { t.classList.remove('active'); });
                this.classList.add('active');
                
                // Ocultar contenidos
                seccion.querySelectorAll('.tab-content').forEach(function(c) {
                    c.classList.remove('active');
                    c.style.display = 'none';
                    c.setAttribute('hidden', '');
                });
                
                // Mostrar seleccionado
                var activo = document.getElementById(tabId);
                if (activo) {
                    activo.classList.add('active');
                    activo.style.display = 'block';
                    activo.removeAttribute('hidden');
                    // Resistencia de materiales: al cambiar de pestaña cerrar ensayo/sim abierto
                    if (tabId === 'rm-ensayos' || tabId === 'rm-simuladores' || tabId === 'rm-teoria') {
                        if (typeof rmCerrarPanel === 'function') {
                            rmCerrarPanel('ensayo');
                            rmCerrarPanel('sim');
                        }
                    }
                    // Inicializar canvas si es simulador
                    if (tabId.indexOf('simuladores') !== -1 || tabId.indexOf('sim') !== -1) {
                        setTimeout(actualizarSimFlujo, 100);
                    }
                }
            });
        });
    });
}

function activarTabsSeccion(seccionId) {
    var seccion = document.getElementById(seccionId);
    if (!seccion) return;

    var tabs = seccion.querySelectorAll('.submenu-tabs .tab-btn, .tab-btn[data-tab]');
    // solo tabs del encabezado de la sección (no vistas 3D internas)
    var headerTabs = seccion.querySelectorAll('.submenu-tabs .tab-btn');
    if (!headerTabs.length) headerTabs = tabs;

    headerTabs.forEach(function(t) { t.classList.remove('active'); });

    var contenidos = seccion.querySelectorAll(':scope > .tab-content, .submenu-tabs ~ .tab-content');
    // fallback: all tab-content under section
    if (!contenidos.length) contenidos = seccion.querySelectorAll('.tab-content');
    contenidos.forEach(function(c) {
        c.classList.remove('active');
        c.style.display = 'none';
        c.setAttribute('hidden', '');
    });

    // Siempre Teoría al entrar al módulo desde el menú
    var prefer = seccion.querySelector('.submenu-tabs .tab-btn[data-tab*="teoria"]')
        || seccion.querySelector('.tab-btn[data-tab*="teoria"]')
        || headerTabs[0];
    if (!prefer) return;
    prefer.classList.add('active');
    var tabId = prefer.getAttribute('data-tab');
    var panel = tabId ? document.getElementById(tabId) : null;
    if (panel) {
        panel.classList.add('active');
        panel.style.display = 'block';
        panel.removeAttribute('hidden');
    } else if (contenidos.length > 0) {
        contenidos[0].classList.add('active');
        contenidos[0].style.display = 'block';
        contenidos[0].removeAttribute('hidden');
    }
    // guardar teoría como tab activa
    try {
        sessionStorage.setItem('geometrics_last_tab_' + seccionId, tabId || '');
        localStorage.setItem('geometrics_last_tab_' + seccionId, tabId || '');
    } catch (e) {}
}

// =========================================
// ENSAYOS DE SUELOS
// =========================================

function abrirEnsayoSuelos(nombre) {
    var panel = document.getElementById('panel-ensayo');
    var lista = document.getElementById('ms1-lista');
    var grid = document.querySelector('#ms1-ensayos .ensayos-grid');
    if (!panel) return;
    if (lista) lista.style.display = 'none';
    if (grid) grid.style.display = 'none';

    var titulos = {
        humedad: 'Contenido de Humedad',
        granulometria: 'Granulometría',
        limites: 'Límites de Atterberg',
        gravedad: 'Gravedad Específica',
        compactacion: 'Compactación Proctor',
        densidad: 'Densidad de Campo',
        clasificacion: 'Clasificación SUCS',
        permeabilidad: 'Permeabilidad'
    };
    var titulo = titulos[nombre] || 'Ensayo';
    panel.className = 'panel-ensayo panel-ensayo-vista';
    panel.innerHTML =
        '<div class="ensayo-vista-head">' +
        '<button type="button" class="btn-volver-panel btn-volver" onclick="volverAListaEnsayos()">← Volver a ensayos</button>' +
        '<div class="ensayo-vista-title"><em>Mecánica de Suelos I</em><h3>' + titulo + '</h3></div>' +
        '</div>';

    switch(nombre) {
        case 'humedad':
            panel.innerHTML += crearFormularioHumedad();
            break;
        case 'granulometria':
            panel.innerHTML += crearFormularioGranulometria();
            setTimeout(function(){ try { aplicarTamicesSeleccionados(); } catch (e) {} }, 30);
            break;
        case 'limites':
            panel.innerHTML += crearFormularioLimites();
            break;
        case 'gravedad':
            panel.innerHTML += crearFormularioGravedad();
            break;
        case 'compactacion':
            panel.innerHTML += crearFormularioCompactacion();
            break;
        case 'densidad':
            panel.innerHTML += crearFormularioDensidad();
            break;
        case 'clasificacion':
            panel.innerHTML += crearFormularioClasificacion();
            break;
        case 'permeabilidad':
            panel.innerHTML += crearFormularioPermeabilidad();
            break;
    }

    panel.style.display = 'block';
    panel.removeAttribute('hidden');
    try { panel.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) {}
    window.scrollTo(0, 0);
}

function volverAListaEnsayos() {
    var panel = document.getElementById('panel-ensayo');
    var lista = document.getElementById('ms1-lista');
    var grid = document.querySelector('#ms1-ensayos .ensayos-grid');
    if (panel) {
        panel.style.display = 'none';
        panel.innerHTML = '';
        panel.className = 'panel-ensayo';
    }
    if (lista) lista.style.display = '';
    if (grid) grid.style.display = 'grid';
    window.scrollTo(0, 0);
}

// =========================================
// FORMULARIOS DE ENSAYOS
// =========================================


/** Enter en inputs de laboratorio: pasar al siguiente campo */
function activarEnterSiguienteCampo(root) {
    if (!root) return;
    var campos = root.querySelectorAll('input:not([type="hidden"]):not([type="file"]):not([type="button"]):not([type="submit"]), select, textarea');
    campos = Array.prototype.slice.call(campos).filter(function(el) {
        return !el.disabled && el.offsetParent !== null;
    });
    campos.forEach(function(el, idx) {
        if (el.dataset.enterNav === '1') return;
        el.dataset.enterNav = '1';
        el.addEventListener('keydown', function(e) {
            if (e.key !== 'Enter') return;
            // En textarea, Ctrl+Enter o Shift+Enter no navega
            if (el.tagName === 'TEXTAREA' && !e.ctrlKey) return;
            e.preventDefault();
            var next = campos[idx + 1];
            if (next) {
                next.focus();
                if (typeof next.select === 'function' && next.tagName === 'INPUT') {
                    try { next.select(); } catch (err) {}
                }
            } else {
                // último campo: intentar botón calcular
                var btn = root.querySelector('.btn-calcular, button.btn-calcular, button[onclick*="calcular"], button[onclick*="Calcular"]');
                if (btn) btn.focus();
            }
        });
    });
}



/* ============================================================
   RESISTENCIA DE MATERIALES — ensayos y simuladores animados
   Estilo Suelos 2: máquina + controles + gráfica
   Equipos UniPamplona: UTM SHIMADZU UH, banco torsión, Rockwell
   ============================================================ */
window.__datosEnsayoRM = window.__datosEnsayoRM || {};
window.__simRM = window.__simRM || { tipo: null, running: false, paused: false, t: 0, raf: null };

function rmGetGridEnsayos() {
    return document.getElementById('rm-ensayos-grid') ||
           document.querySelector('#rm-ensayos .ensayos-grid');
}
function rmGetGridSims() {
    return document.getElementById('rm-sims-grid') ||
           document.querySelector('#rm-simuladores .simuladores-grid') ||
           document.querySelector('#rm-simuladores .ensayos-grid');
}

/** Restaura listas: ensayos y simuladores independientes */
function rmRestaurarListas() {
    detenerSimRM();
    var pEn = document.getElementById('panel-ensayo-rm');
    var pSim = document.getElementById('panel-sim-rm');
    if (pEn) { pEn.innerHTML = ''; pEn.style.display = 'none'; }
    if (pSim) { pSim.innerHTML = ''; pSim.style.display = 'none'; }
    var gEn = rmGetGridEnsayos();
    var gSim = rmGetGridSims();
    if (gEn) gEn.style.display = 'grid';
    if (gSim) gSim.style.display = 'grid';
    document.querySelectorAll('#rm-ensayos > .login-hint, #rm-simuladores > .login-hint').forEach(function(h) {
        h.style.display = '';
    });
}

function abrirModuloRM(tipo, modo) {
    modo = modo || 'ensayo';
    detenerSimRM();

    var root = document.getElementById('pantallaResistencia');
    var tabName = modo === 'sim' ? 'rm-simuladores' : 'rm-ensayos';
    if (root) {
        root.querySelectorAll('.tab-btn').forEach(function(b) {
            b.classList.toggle('active', b.getAttribute('data-tab') === tabName);
        });
        root.querySelectorAll('.tab-content').forEach(function(sec) {
            sec.classList.toggle('active', sec.id === tabName);
        });
    }

    var gEn = rmGetGridEnsayos();
    var gSim = rmGetGridSims();
    var pEn = document.getElementById('panel-ensayo-rm');
    var pSim = document.getElementById('panel-sim-rm');

    // Separación estricta: solo toca la pestaña activa
    var secEn = document.getElementById('rm-ensayos');
    var secSim = document.getElementById('rm-simuladores');
    if (modo === 'sim') {
        if (gSim) gSim.style.display = 'none';
        if (pEn) { pEn.innerHTML = ''; pEn.style.display = 'none'; }
        if (gEn) gEn.style.display = 'grid';
        if (secEn) secEn.classList.remove('is-detail');
        if (secSim) secSim.classList.add('is-detail');
    } else {
        if (gEn) gEn.style.display = 'none';
        if (pSim) { pSim.innerHTML = ''; pSim.style.display = 'none'; }
        if (gSim) gSim.style.display = 'grid';
        if (secSim) secSim.classList.remove('is-detail');
        if (secEn) secEn.classList.add('is-detail');
    }

    var hint = document.querySelector('#' + tabName + ' > .login-hint');
    if (hint) hint.style.display = 'none';

    var panel = modo === 'sim' ? pSim : pEn;
    if (!panel) return;

    var html = '';
    if (tipo === 'traccion') html = crearFormularioRMTraccion(modo);
    else if (tipo === 'compresion') html = crearFormularioRMCompresion(modo);
    else if (tipo === 'flexion') html = crearFormularioRMFlexion(modo);
    else if (tipo === 'torsion') html = crearFormularioRMTorsion(modo);
    else if (tipo === 'dureza') html = crearFormularioRMDureza(modo);
    else html = '<p class="aula-vacio">Módulo no disponible.</p>';

    panel.innerHTML = html;
    panel.style.display = 'block';
    window.scrollTo(0, 0);

    requestAnimationFrame(function() {
        requestAnimationFrame(function() {
            try { dibujarMaquinaRM(tipo, 0); } catch (e) { console.warn('RM draw', e); }
            if (modo === 'sim') {
                try { bindSimRMControls(tipo); } catch (e2) { console.warn('RM bind', e2); }
            }
        });
    });
}

function rmCerrarPanel(modo) {
    detenerSimRM();
    modo = modo || 'ensayo';
    if (modo === 'sim') {
        var pSim = document.getElementById('panel-sim-rm');
        if (pSim) { pSim.innerHTML = ''; pSim.style.display = 'none'; }
        var gSim = rmGetGridSims();
        if (gSim) gSim.style.display = 'grid';
        var hSim = document.querySelector('#rm-simuladores > .login-hint');
        if (hSim) hSim.style.display = '';
        var secSim = document.getElementById('rm-simuladores');
        if (secSim) secSim.classList.remove('is-detail');
    } else {
        var pEn = document.getElementById('panel-ensayo-rm');
        if (pEn) { pEn.innerHTML = ''; pEn.style.display = 'none'; }
        var gEn = rmGetGridEnsayos();
        if (gEn) gEn.style.display = 'grid';
        var hEn = document.querySelector('#rm-ensayos > .login-hint');
        if (hEn) hEn.style.display = '';
        var secEn = document.getElementById('rm-ensayos');
        if (secEn) secEn.classList.remove('is-detail');
    }
}

function rmNum(id) {
    var el = document.getElementById(id);
    if (!el) return null;
    var v = parseFloat(String(el.value).replace(',', '.'));
    return isNaN(v) ? null : v;
}
function rmSet(id, txt) {
    var el = document.getElementById(id);
    if (el) el.textContent = txt;
}

function detenerSimRM() {
    if (window.__simRM && window.__simRM.raf) {
        cancelAnimationFrame(window.__simRM.raf);
        window.__simRM.raf = null;
    }
    if (window.__simRM) {
        window.__simRM.running = false;
        window.__simRM.paused = false;
        window.__simRM.t = 0;
    }
}

function rmShell(titulo, tipo, modo, camposHtml, resultadosHtml, extraHtml) {
    var isSim = modo === 'sim';
    if (!isSim) {
        // ENSAYO: datos + resultados (sin animación obligatoria), máquina compacta
        return '<div class="ensayo-form rm-form">' +
            '<div class="ensayo-form-header">' +
            '<div><h3>' + titulo + '</h3>' +
            '<p class="login-hint" style="margin:4px 0 0">UniPamplona · ' + rmEquipoNombre(tipo) + '</p></div>' +
            '<button type="button" class="btn-limpiar" onclick="rmCerrarPanel(\'ensayo\')">← Volver</button></div>' +
            '<div class="sim-rm-grid">' +
            '<div class="sim-rm-left">' +
            '<canvas id="rm-machine-canvas" width="480" height="340" class="rm-machine-canvas"></canvas>' +
            '</div>' +
            '<div class="sim-rm-right">' +
            '<div class="form-grid rm-form-grid">' + camposHtml + '</div>' +
            '<div class="rm-actions">' +
            '<button type="button" class="btn-calcular" onclick="calcularRM' + rmCalcFn(tipo) + '()">CALCULAR</button>' +
            (tipo === 'traccion' ? '<button type="button" class="btn-grafica" onclick="graficaRMTraccion()">GENERAR GRÁFICA</button>' : '') +
            '</div>' +
            '<div class="resultados-box rm-resultados">' + resultadosHtml + '</div>' +
            (extraHtml || '') +
            '<p class="error-msg" id="rm-' + rmPrefix(tipo) + '-error"></p>' +
            '</div></div>' +
            (tipo === 'traccion'
                ? '<div class="grafica-panel rm-grafica-panel"><h4>Curva esfuerzo–deformación</h4>' +
                  '<canvas id="canvas-rm-traccion" width="700" height="320"></canvas></div>'
                : '') +
            '</div>';
    }

    // SIMULADOR — mismo orden que Suelos 2:
    // izquierda: parámetros + iniciar | centro: máquina | derecha: gráfica
    return '<div class="ensayo-form rm-form sim-layout-rm sim-layout-suelos2">' +
        '<div class="ensayo-form-header">' +
        '<div><h3>' + titulo + '</h3>' +
        '<p class="login-hint" style="margin:4px 0 0">UniPamplona · ' + rmEquipoNombre(tipo) + '</p></div>' +
        '<button type="button" class="btn-limpiar" onclick="rmCerrarPanel(\'sim\')">← Volver</button></div>' +
        '<div class="sim-s2-grid">' +
        // COLUMNA IZQ — controles
        '<div class="sim-s2-controls">' +
        '<div class="form-grid rm-form-grid rm-form-grid-sim">' + camposHtml + '</div>' +
        '<label class="sim-vel-label">Velocidad de ensayo' +
        '<select id="rm-sim-vel"><option value="5">Lenta (~5 s)</option>' +
        '<option value="2.5" selected>Media (~2.5 s)</option>' +
        '<option value="1">Rápida (~1 s)</option></select></label>' +
        '<button type="button" class="btn-calcular btn-sim-start" id="btn-sim-rm-start">▶ INICIAR ENSAYO</button>' +
        '<button type="button" class="btn-limpiar" id="btn-sim-rm-reset" onclick="rmReiniciarSim(\'' + tipo + '\')">Reiniciar</button>' +
        '<p class="login-hint" style="margin-top:8px">' + (extraHtml || '') + '</p>' +
        '<p class="error-msg" id="rm-' + rmPrefix(tipo) + '-error"></p>' +
        '</div>' +
        // COLUMNA CENTRO — máquina
        '<div class="sim-s2-machine">' +
        '<canvas id="rm-machine-canvas" width="520" height="380" class="rm-machine-canvas"></canvas>' +
        '</div>' +
        // COLUMNA DER — gráfica en vivo
        '<div class="sim-s2-graph">' +
        '<h4 class="sim-s2-graph-title">' + rmGraphTitle(tipo) + '</h4>' +
        '<canvas id="canvas-rm-live" width="420" height="320" class="rm-live-canvas"></canvas>' +
        '</div>' +
        '</div>' +
        // FILA INFERIOR — chips de resultados
        '<div class="sim-s2-chips rm-resultados" id="rm-sim-chips">' + resultadosHtml +
        '<div><span>Estado</span><strong id="rm-sim-estado">Listo</strong></div>' +
        '</div>' +
        '</div>';
}

function rmGraphTitle(tipo) {
    if (tipo === 'traccion') return 'σ (MPa) vs ε';
    if (tipo === 'compresion') return 'fc vs deformación';
    if (tipo === 'flexion') return 'Carga vs deflexión';
    if (tipo === 'torsion') return 'τ vs γ';
    if (tipo === 'dureza') return 'Lecturas HR';
    return 'Resultados';
}

function rmReiniciarSim(tipo) {
    detenerSimRM();
    var btn = document.getElementById('btn-sim-rm-start');
    if (btn) btn.textContent = '▶ INICIAR ENSAYO';
    rmSet('rm-sim-estado', 'Listo');
    dibujarMaquinaRM(tipo, 0);
    var live = document.getElementById('canvas-rm-live');
    if (live) {
        var ctx = live.getContext('2d');
        if (ctx) {
            ctx.fillStyle = '#0f172a';
            ctx.fillRect(0, 0, live.width, live.height);
        }
    }
    try { window['calcularRM' + rmCalcFn(tipo)](); } catch (e) {}
}

function rmEquipoNombre(tipo) {
    if (tipo === 'traccion') return 'Máquina universal (tipo SHIMADZU UH) — tracción';
    if (tipo === 'compresion') return 'Máquina universal / prensa — compresión';
    if (tipo === 'flexion') return 'Kit de flexión en UTM';
    if (tipo === 'torsion') return 'Banco de torsión';
    if (tipo === 'dureza') return 'Durómetro Rockwell';
    return 'Laboratorio de materiales';
}
function rmPrefix(tipo) {
    return ({ traccion: 'tr', compresion: 'co', flexion: 'fl', torsion: 'to', dureza: 'du' })[tipo] || 'x';
}
function rmCalcFn(tipo) {
    return ({ traccion: 'Traccion', compresion: 'Compresion', flexion: 'Flexion', torsion: 'Torsion', dureza: 'Dureza' })[tipo] || '';
}

/* ---------- dibujo animado de máquinas ---------- */
function dibujarMaquinaRM(tipo, progress) {
    progress = Math.max(0, Math.min(1, progress || 0));
    var canvas = document.getElementById('rm-machine-canvas');
    if (!canvas) return;
    // asegurar tamaño de buffer
    if (!canvas.width || canvas.width < 100) { canvas.width = 480; canvas.height = 340; }
    var ctx = canvas.getContext('2d');
    if (!ctx) return;
    var W = canvas.width, H = canvas.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    var grd = ctx.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, '#1e293b');
    grd.addColorStop(1, '#0f172a');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, W, H);

    if (tipo === 'traccion') dibujarUTMTraccion(ctx, W, H, progress);
    else if (tipo === 'compresion') dibujarUTMCompresion(ctx, W, H, progress);
    else if (tipo === 'flexion') dibujarFlexion(ctx, W, H, progress);
    else if (tipo === 'torsion') dibujarTorsion(ctx, W, H, progress);
    else if (tipo === 'dureza') dibujarDureza(ctx, W, H, progress);
}

function dibujarUTMTraccion(ctx, W, H, p) {
    // columnas y marco
    ctx.fillStyle = '#475569';
    ctx.fillRect(W * 0.18, H * 0.12, 22, H * 0.7);
    ctx.fillRect(W * 0.78, H * 0.12, 22, H * 0.7);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(W * 0.16, H * 0.08, W * 0.68, 28); // travesaño
    ctx.fillRect(W * 0.14, H * 0.82, W * 0.72, 36); // base
    // plato superior (sube con p)
    var topY = H * 0.22 - p * 18;
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(W * 0.35, topY, W * 0.3, 16);
    // plato inferior
    var botY = H * 0.68 + p * 12;
    ctx.fillRect(W * 0.35, botY, W * 0.3, 16);
    // probeta (se estira)
    var midX = W * 0.5;
    var neck = 10 - p * 3;
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(midX - 16, topY + 16, 32, 14);
    ctx.fillRect(midX - neck, topY + 30, neck * 2, botY - topY - 44);
    ctx.fillRect(midX - 16, botY - 14, 32, 14);
    // flechas de carga
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(midX, topY - 8);
    ctx.lineTo(midX, topY - 28);
    ctx.moveTo(midX - 6, topY - 20);
    ctx.lineTo(midX, topY - 28);
    ctx.lineTo(midX + 6, topY - 20);
    ctx.moveTo(midX, botY + 24);
    ctx.lineTo(midX, botY + 44);
    ctx.moveTo(midX - 6, botY + 36);
    ctx.lineTo(midX, botY + 44);
    ctx.lineTo(midX + 6, botY + 36);
    ctx.stroke();
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('UTM — Tracción', 14, 22);
    ctx.font = '11px sans-serif';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('Probeta · σ = P/A', 14, 38);
    if (p > 0.02) {
        ctx.fillStyle = '#fbbf24';
        ctx.fillText('Alargamiento ' + (p * 100).toFixed(0) + '%', W - 140, 22);
    }
}

function dibujarUTMCompresion(ctx, W, H, p) {
    // p: 0 = sin carga, 1 = máxima compresión
    ctx.fillStyle = '#475569';
    ctx.fillRect(W * 0.18, H * 0.1, 20, H * 0.72);
    ctx.fillRect(W * 0.78, H * 0.1, 20, H * 0.72);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(W * 0.16, H * 0.06, W * 0.68, 26); // travesaño fijo
    ctx.fillRect(W * 0.14, H * 0.84, W * 0.72, 32); // base

    // Dimensiones del cilindro en reposo
    var cylW0 = 56;
    var cylH0 = H * 0.38;
    var botPlateY = H * 0.78;
    var topPlateY0 = botPlateY - cylH0 - 18;

    // El plato superior BAJA con p; el cilindro se ACORTA y ensancha un poco
    var topPlateY = topPlateY0 + p * (cylH0 * 0.42);
    var cylH = botPlateY - 14 - (topPlateY + 14);
    var cylW = cylW0 + p * 18; // abombamiento por Poisson
    var cylX = W * 0.5 - cylW / 2;

    // Plato superior (móvil)
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(W * 0.3, topPlateY, W * 0.4, 14);
    // Plato inferior (fijo)
    ctx.fillRect(W * 0.3, botPlateY, W * 0.4, 14);

    // Cilindro entre platos
    ctx.fillStyle = '#a8a29e';
    ctx.strokeStyle = '#78716c';
    ctx.lineWidth = 2;
    // forma ligeramente barril si p > 0
    if (p > 0.05) {
        ctx.beginPath();
        var midY = topPlateY + 14 + cylH / 2;
        ctx.moveTo(cylX + 4, topPlateY + 14);
        ctx.quadraticCurveTo(cylX - 2 - p * 6, midY, cylX + 4, topPlateY + 14 + cylH);
        ctx.lineTo(cylX + cylW - 4, topPlateY + 14 + cylH);
        ctx.quadraticCurveTo(cylX + cylW + 2 + p * 6, midY, cylX + cylW - 4, topPlateY + 14);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
    } else {
        ctx.fillRect(cylX, topPlateY + 14, cylW, cylH);
        ctx.strokeRect(cylX, topPlateY + 14, cylW, cylH);
    }

    // Flecha de carga hacia abajo
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 2.5;
    var ax = W * 0.5;
    ctx.beginPath();
    ctx.moveTo(ax, topPlateY - 8);
    ctx.lineTo(ax, topPlateY - 36);
    ctx.moveTo(ax - 7, topPlateY - 22);
    ctx.lineTo(ax, topPlateY - 8);
    ctx.lineTo(ax + 7, topPlateY - 22);
    ctx.stroke();

    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('UTM — Compresión', 14, 22);
    ctx.font = '11px sans-serif';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('Cilindro · fc = P/A', 14, 38);
    if (p > 0.02) {
        ctx.fillStyle = '#fbbf24';
        ctx.fillText('Acortamiento ' + (p * 100).toFixed(0) + '%', W - 150, 22);
    }
}

function dibujarFlexion(ctx, W, H, p) {
    // p = 0 → viga RECTA; p → 1 → flecha máxima
    ctx.fillStyle = '#475569';
    ctx.fillRect(W * 0.08, H * 0.82, W * 0.84, 18);

    // Apoyos
    ctx.fillStyle = '#94a3b8';
    var supportY = H * 0.68;
    ctx.fillRect(W * 0.18, supportY, 16, H * 0.14);
    ctx.fillRect(W * 0.78, supportY, 16, H * 0.14);
    // triángulos de apoyo
    ctx.beginPath();
    ctx.moveTo(W * 0.18, supportY);
    ctx.lineTo(W * 0.18 + 8, supportY - 10);
    ctx.lineTo(W * 0.18 + 16, supportY);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(W * 0.78, supportY);
    ctx.lineTo(W * 0.78 + 8, supportY - 10);
    ctx.lineTo(W * 0.78 + 16, supportY);
    ctx.fill();

    // Viga: recta en p=0, parábola hacia abajo con p
    var y0 = supportY - 12;
    var flecha = p * 48; // deflexión central
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 12;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(W * 0.16, y0);
    ctx.quadraticCurveTo(W * 0.5, y0 + flecha, W * 0.84, y0);
    ctx.stroke();
    // borde superior más fino
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(W * 0.16, y0 - 5);
    ctx.quadraticCurveTo(W * 0.5, y0 + flecha - 5, W * 0.84, y0 - 5);
    ctx.stroke();

    // Cargador: baja desde arriba hasta contactar la viga
    var contactY = y0 + flecha * 0.5;
    var loadTop = 40 + (1 - p) * 30;
    var loadBot = contactY - 4;
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(W * 0.5 - 22, loadBot - 8, 44, 10);
    ctx.strokeStyle = '#f87171';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(W * 0.5, loadTop);
    ctx.lineTo(W * 0.5, loadBot - 8);
    ctx.stroke();
    // punta de flecha
    ctx.beginPath();
    ctx.moveTo(W * 0.5 - 6, loadTop + 12);
    ctx.lineTo(W * 0.5, loadTop);
    ctx.lineTo(W * 0.5 + 6, loadTop + 12);
    ctx.stroke();

    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('Kit de flexión — UTM', 14, 22);
    ctx.font = '11px sans-serif';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('σ = M c / I', 14, 38);
    if (p > 0.05) {
        ctx.fillStyle = '#fbbf24';
        ctx.fillText('δ ≈ ' + (flecha * 0.5).toFixed(1) + ' (esc.)', W - 130, 22);
    }
}

function dibujarTorsion(ctx, W, H, p) {
    // Viga rectangular: p=0 recta (como diagrama teórico);
    // p→1 se retuerce a lo largo de L (torsión visible).
    // Guard: a veces se invoca por error con números (inicializarSimuladores antiguo)
    if (!ctx || typeof ctx.fillRect !== 'function') return;
    if (typeof W !== 'number' || typeof H !== 'number') return;
    p = Math.max(0, Math.min(1, p || 0));

    var cx = W * 0.5;
    var cy = H * 0.48;
    var leftX = W * 0.16;
    var rightX = W * 0.84;
    var len = rightX - leftX;
    var halfH = 28; // semi-altura sección
    var halfW = 18; // semi-ancho (perspectiva)

    // Fondo ya pintado por dibujarMaquinaRM

    // Soportes / empotramientos (bloques grises)
    function drawSupport(x, side) {
        ctx.fillStyle = '#6b7280';
        ctx.fillRect(x - 22, cy - 42, 28, 84);
        ctx.fillStyle = '#4b5563';
        ctx.fillRect(x - 26, cy - 48, 36, 12);
        ctx.fillRect(x - 26, cy + 36, 36, 12);
        // sombra
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.fillRect(x - 22, cy + 40, 28, 8);
    }
    drawSupport(leftX - 8, 'L');
    drawSupport(rightX + 8, 'R');

    // Ángulo de torsión acumulado a lo largo de la viga
    var maxTwist = p * Math.PI * 0.85; // giro total extremo derecho

    // Dibujar viga por rebanadas (prismas) para simular torsión
    var slices = 24;
    for (var i = 0; i < slices; i++) {
        var t0 = i / slices;
        var t1 = (i + 1) / slices;
        var x0 = leftX + t0 * len;
        var x1 = leftX + t1 * len;
        var ang0 = maxTwist * t0;
        var ang1 = maxTwist * t1;

        // vértices de la sección (rectángulo) rotados
        function corners(ang) {
            var c = Math.cos(ang), s = Math.sin(ang);
            return [
                { y: -halfH * c - halfW * s, z: -halfH * s + halfW * c },
                { y: -halfH * c + halfW * s, z: -halfH * s - halfW * c },
                { y:  halfH * c + halfW * s, z:  halfH * s - halfW * c },
                { y:  halfH * c - halfW * s, z:  halfH * s + halfW * c }
            ];
        }
        var c0 = corners(ang0);
        var c1 = corners(ang1);

        // cara superior (más clara)
        ctx.beginPath();
        ctx.moveTo(x0, cy + c0[0].y * 0.55);
        ctx.lineTo(x1, cy + c1[0].y * 0.55);
        ctx.lineTo(x1, cy + c1[1].y * 0.55);
        ctx.lineTo(x0, cy + c0[1].y * 0.55);
        ctx.closePath();
        ctx.fillStyle = p > 0.15 ? '#9ca3af' : '#a1a1aa';
        ctx.fill();

        // cara frontal
        ctx.beginPath();
        ctx.moveTo(x0, cy + c0[1].y * 0.55);
        ctx.lineTo(x1, cy + c1[1].y * 0.55);
        ctx.lineTo(x1, cy + c1[2].y * 0.55);
        ctx.lineTo(x0, cy + c0[2].y * 0.55);
        ctx.closePath();
        ctx.fillStyle = p > 0.15 ? '#71717a' : '#78716c';
        ctx.fill();

        // borde superior
        ctx.strokeStyle = '#d4d4d8';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(x0, cy + c0[0].y * 0.55);
        ctx.lineTo(x1, cy + c1[0].y * 0.55);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x0, cy + c0[1].y * 0.55);
        ctx.lineTo(x1, cy + c1[1].y * 0.55);
        ctx.stroke();
    }

    // Línea de eje (eje longitudinal)
    ctx.strokeStyle = p > 0.2 ? 'rgba(239,68,68,0.85)' : 'rgba(255,255,255,0.45)';
    ctx.setLineDash([6, 5]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(leftX, cy);
    // eje sigue el centro (recto)
    ctx.lineTo(rightX, cy);
    ctx.stroke();
    ctx.setLineDash([]);

    // Cotas L
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1;
    var dimY = H * 0.82;
    ctx.beginPath();
    ctx.moveTo(leftX, dimY);
    ctx.lineTo(rightX, dimY);
    ctx.moveTo(leftX, dimY - 6);
    ctx.lineTo(leftX, dimY + 6);
    ctx.moveTo(rightX, dimY - 6);
    ctx.lineTo(rightX, dimY + 6);
    ctx.stroke();
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('L', cx - 4, dimY - 8);

    // Pares de torsión T en extremos (flechas curvas)
    function torqueArrow(x, dir, label) {
        // dir: 1 = sentido horario visual, -1 antihorario
        ctx.strokeStyle = '#3b82f6';
        ctx.fillStyle = '#3b82f6';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(x, cy, 38, -1.1 * dir, 1.1 * dir, dir < 0);
        ctx.stroke();
        // punta
        var a = 1.05 * dir;
        var px = x + Math.cos(a) * 38;
        var py = cy + Math.sin(a) * 38;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px - 8 * dir, py - 10);
        ctx.lineTo(px + 6 * dir, py - 8);
        ctx.closePath();
        ctx.fill();
        ctx.font = 'bold 16px sans-serif';
        ctx.fillText(label, x - 6, cy - 48);
    }
    torqueArrow(leftX + 10, 1, 'T');
    torqueArrow(rightX - 10, -1, 'T');

    // Sección transversal (esquina inferior izquierda)
    var sx = 28, sy = H - 100;
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.5;
    ctx.fillRect(sx, sy, 52, 52);
    ctx.strokeRect(sx, sy, 52, 52);
    if (p < 0.08) {
        // sección sin girar + flechas de cortante circulares
        ctx.strokeStyle = '#3b82f6';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(sx + 26, sy + 26, 16, 0, Math.PI * 2);
        ctx.stroke();
        // flechitas
        ctx.beginPath();
        ctx.moveTo(sx + 26 + 16, sy + 26);
        ctx.lineTo(sx + 26 + 12, sy + 20);
        ctx.moveTo(sx + 26 + 16, sy + 26);
        ctx.lineTo(sx + 26 + 12, sy + 32);
        ctx.stroke();
    } else {
        // sección girada φ
        ctx.save();
        ctx.translate(sx + 26, sy + 26);
        ctx.rotate(maxTwist * 0.35);
        ctx.strokeStyle = '#f87171';
        ctx.strokeRect(-18, -18, 36, 36);
        ctx.restore();
        // original punteada
        ctx.setLineDash([3, 3]);
        ctx.strokeStyle = '#64748b';
        ctx.strokeRect(sx + 8, sy + 8, 36, 36);
        ctx.setLineDash([]);
    }
    ctx.fillStyle = '#94a3b8';
    ctx.font = '10px sans-serif';
    ctx.fillText('Sección', sx + 4, sy - 6);

    // Título
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('Viga sometida a torsión', 14, 22);
    ctx.font = '11px sans-serif';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(p < 0.05 ? 'Estado inicial · par T en extremos' : 'Deformación por giro · τ = T r / J', 14, 38);
    if (p > 0.05) {
        ctx.fillStyle = '#f87171';
        ctx.fillText('φ ≈ ' + (maxTwist * 180 / Math.PI).toFixed(0) + '°', W - 70, 22);
    }
}

function dibujarDureza(ctx, W, H, p) {
    ctx.fillStyle = '#475569';
    ctx.fillRect(W * 0.38, H * 0.1, W * 0.24, H * 0.5);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(W * 0.3, H * 0.6, W * 0.4, 18);
    // penetrador baja
    var tipY = H * 0.55 + p * 40;
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.moveTo(W * 0.5 - 8, tipY - 30);
    ctx.lineTo(W * 0.5 + 8, tipY - 30);
    ctx.lineTo(W * 0.5, tipY);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(W * 0.5 - 6, H * 0.35, 12, tipY - 30 - H * 0.35);
    // muestra
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(W * 0.35, H * 0.72, W * 0.3, 28);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('Durómetro Rockwell', 14, 22);
    ctx.font = '11px sans-serif';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('Penetración · lectura HR', 14, 38);
}

/* ---------- animación ---------- */
function bindSimRMControls(tipo) {
    var btn = document.getElementById('btn-sim-rm-start');
    if (!btn) {
        console.warn('btn-sim-rm-start no encontrado');
        return;
    }
    btn.onclick = function(ev) {
        if (ev) { ev.preventDefault(); ev.stopPropagation(); }
        if (window.__simRM.running && !window.__simRM.paused) {
            // pausar
            window.__simRM.paused = true;
            window.__simRM.running = false;
            if (window.__simRM.raf) { cancelAnimationFrame(window.__simRM.raf); window.__simRM.raf = null; }
            btn.textContent = '▶ CONTINUAR';
            rmSet('rm-sim-estado', 'Pausado');
            return;
        }
        if (window.__simRM.paused) {
            window.__simRM.paused = false;
            window.__simRM.running = true;
            btn.textContent = '⏸ PAUSAR';
            rmSet('rm-sim-estado', 'En ensayo…');
            window.__simRM.raf = requestAnimationFrame(function(ts) { tickSimRM(tipo, ts); });
            return;
        }
        // iniciar de cero
        window.__simRM.tipo = tipo;
        window.__simRM.t0 = null;
        window.__simRM.t = 0;
        window.__simRM.running = true;
        window.__simRM.paused = false;
        btn.textContent = '⏸ PAUSAR';
        rmSet('rm-sim-estado', 'En ensayo…');
        try { window['calcularRM' + rmCalcFn(tipo)](); } catch (e) {}
        try { dibujarGraficaRMLive(tipo, 0.02); } catch (e0) {}
        window.__simRM.raf = requestAnimationFrame(function(ts) { tickSimRM(tipo, ts); });
    };
}

function tickSimRM(tipo, ts) {
    if (!window.__simRM.running) return;
    if (window.__simRM.t0 == null) window.__simRM.t0 = ts;
    var velEl = document.getElementById('rm-sim-vel');
    var dur = (velEl ? parseFloat(velEl.value) : 2.5) * 1000;
    var p = Math.min(1, (ts - window.__simRM.t0) / dur);
    window.__simRM.t = p;
    dibujarMaquinaRM(tipo, p);
    try { dibujarGraficaRMLive(tipo, p); } catch (eG) {}
    if (p >= 1) {
        window.__simRM.running = false;
        window.__simRM.raf = null;
        var btn = document.getElementById('btn-sim-rm-start');
        if (btn) btn.textContent = '▶ INICIAR ENSAYO';
        rmSet('rm-sim-estado', 'Completado');
        try { window['calcularRM' + rmCalcFn(tipo)](); } catch (e) {}
        try { dibujarGraficaRMLive(tipo, 1); } catch (e2) {}
        return;
    }
    window.__simRM.raf = requestAnimationFrame(function(t2) { tickSimRM(tipo, t2); });
}

function dibujarGraficaRMLive(tipo, p) {
    var canvas = document.getElementById('canvas-rm-live');
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var W = canvas.width, H = canvas.height;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, W, H);
    var pad = 40;
    ctx.strokeStyle = '#475569';
    ctx.beginPath();
    ctx.moveTo(pad, H - pad); ctx.lineTo(W - 16, H - pad);
    ctx.moveTo(pad, H - pad); ctx.lineTo(pad, 16);
    ctx.stroke();
    ctx.fillStyle = '#94a3b8';
    ctx.font = '11px sans-serif';

    if (tipo === 'traccion') {
        var d = window.__datosEnsayoRM.traccion || {};
        var sy = d.sy || 285, su = d.su || 448, E = (d.E || 200) * 1000;
        if (sy >= su) sy = su * 0.9;
        var cv = rmCurvaTraccion(sy, su, E, 240), epsB = cv.epsB;
        function x(e) { return pad + (e / (epsB * 1.15)) * (W - pad - 20); }
        function y(s) { return H - pad - (s / (su * 1.2)) * (H - pad - 20); }
        var lim = Math.max(0, Math.min(1, p)) * epsB;
        var vivos = cv.pts.filter(function(q) { return q.x <= lim; });
        if (vivos.length < 2) vivos = cv.pts.slice(0, 2);
        ctx.strokeStyle = '#e8b84a';
        ctx.lineWidth = 2;
        ctx.lineJoin = 'round';
        ctx.beginPath();
        vivos.forEach(function(q, i) { if (i) ctx.lineTo(x(q.x), y(q.y)); else ctx.moveTo(x(q.x), y(q.y)); });
        ctx.stroke();
        ctx.fillText('ε', W - 24, H - 18);
        ctx.fillText('σ', 8, 24);
        if (p > 0.05) {
            ctx.fillStyle = '#e8b84a';
            ctx.fillText('Pico ≈ ' + su.toFixed(1) + ' MPa', pad + 8, 28);
        }
    } else if (tipo === 'compresion') {
        var fc = (window.__datosEnsayoRM.compresion || {}).fc || 40;
        ctx.strokeStyle = '#e8b84a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(pad, H - pad);
        for (var j = 1; j <= Math.floor(p * 150); j++) {
            var tt = j / 150;
            var xx = pad + tt * (W - pad - 20);
            var yy = H - pad - Math.sin(tt * Math.PI * 0.85) * (H - pad - 30) * (fc / (fc + 10));
            ctx.lineTo(xx, yy);
        }
        ctx.stroke();
        ctx.fillText('ε', W - 24, H - 18);
        ctx.fillText('fc', 8, 24);
    } else if (tipo === 'torsion') {
        var tau = (window.__datosEnsayoRM.torsion || {}).tau || 50;
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(pad, H - pad);
        for (var k = 1; k <= Math.floor(p * 150); k++) {
            var tk = k / 150;
            ctx.lineTo(pad + tk * (W - pad - 20), H - pad - tk * (H - pad - 40) * 0.85);
        }
        ctx.stroke();
        ctx.fillText('γ', W - 24, H - 18);
        ctx.fillText('τ', 8, 24);
        if (p > 0.2) ctx.fillText('τ ≈ ' + Number(tau).toFixed(1) + ' MPa', pad + 8, 28);
    } else if (tipo === 'flexion') {
        var Mr = (window.__datosEnsayoRM.flexion || {}).Mr || 20;
        ctx.strokeStyle = '#a78bfa';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(pad, H - pad);
        for (var m = 1; m <= Math.floor(p * 150); m++) {
            var tm = m / 150;
            ctx.lineTo(pad + tm * (W - pad - 20), H - pad - tm * (H - pad - 40) * 0.9);
        }
        ctx.stroke();
        ctx.fillText('δ', W - 24, H - 18);
        ctx.fillText('P', 8, 24);
    } else {
        // dureza: barras de lecturas
        var du = window.__datosEnsayoRM.dureza || {};
        var lect = du.lecturas || [32, 33, 31.5];
        var barW = 40;
        lect.forEach(function(v, i) {
            var bh = (v / 60) * (H - pad - 30) * p;
            var bx = pad + 40 + i * 70;
            ctx.fillStyle = '#e8b84a';
            ctx.fillRect(bx, H - pad - bh, barW, bh);
            ctx.fillStyle = '#e2e8f0';
            ctx.fillText(String(v), bx + 8, H - pad - bh - 6);
        });
    }
}

/* ===== Materiales de prueba de Resistencia de Materiales (valores didácticos, iguales a los del simulador 2D) ===== */
var RM_TR_MAT = {
    a36:  { n: 'Acero estructural A36', E: 200, sy: 250, su: 400, ef: 0.27 },
    alum: { n: 'Aluminio 6061-T6', E: 69, sy: 275, su: 310, ef: 0.14 },
    alta: { n: 'Acero de alta resistencia', E: 200, sy: 690, su: 860, ef: 0.13 },
    fund: { n: 'Hierro fundido gris (frágil)', E: 100, sy: 0, su: 200, ef: 0.004, fragil: true }
};
var RM_FL_MAT = {
    conc:   { n: 'Concreto simple', E: 25000, sr: 4, fragil: true },
    madera: { n: 'Madera estructural', E: 11000, sr: 60, fragil: true },
    acero:  { n: 'Viga de acero A36', E: 200000, sr: 250, fragil: false }
};
var RM_TO_MAT = {
    acero: { n: 'Acero dulce', G: 80, ty: 145, tu: 260 },
    alum:  { n: 'Aluminio 6061-T6', G: 26, ty: 160, tu: 205 },
    laton: { n: 'Latón', G: 39, ty: 140, tu: 280 }
};
function rmOpts(tabla, sel) {
    return Object.keys(tabla).map(function(k) { return '<option value="' + k + '"' + (k === sel ? ' selected' : '') + '>' + tabla[k].n + '</option>'; }).join('');
}
function rmEstado(id, txt, tono) {
    rmSet(id, txt);
    var el = document.getElementById(id);
    if (el) el.style.color = tono === 'fail' ? '#f87171' : (tono === 'warn' ? '#fbbf24' : '#4ade80');
}

/* ========== formularios ========== */
function crearFormularioRMTraccion(modo) {
    return rmShell((modo === 'sim' ? 'Simulador' : 'Ensayo') + ' de Tracción', 'traccion', modo,
        '<label>Material de la probeta<select id="rm-tr-mat">' + rmOpts(RM_TR_MAT, 'a36') + '</select></label>' +
        '<label>Diámetro d₀ (mm)<input type="number" id="rm-tr-d" value="12.5" step="0.1"></label>' +
        '<label>Longitud calibrada L₀ (mm)<input type="number" id="rm-tr-l0" value="50" step="0.1"></label>' +
        '<label>Carga aplicada P (kN)<input type="number" id="rm-tr-p" value="45" step="0.1" min="0"></label>' +
        '<label>Alargamiento medido δ (mm) (opcional)<input type="number" id="rm-tr-dL" step="0.01"></label>' +
        '<label>Longitud final Lf (mm) — si se rompe (opcional)<input type="number" id="rm-tr-lf" step="0.1"></label>' +
        '<label>Diámetro final df (mm) — si se rompe (opcional)<input type="number" id="rm-tr-df" step="0.1"></label>',
        '<div><span>P / Pu</span><strong id="rm-tr-ratio">—</strong><small>%</small></div>' +
        '<div><span>Estado de la probeta</span><strong id="rm-tr-est">—</strong></div>' +
        '<div><span>Área A₀</span><strong id="rm-tr-a">—</strong><small>mm²</small></div>' +
        '<div><span>σ = P/A₀</span><strong id="rm-tr-s">—</strong><small>MPa</small></div>' +
        '<div><span>ε</span><strong id="rm-tr-e">—</strong><small>—</small></div>' +
        '<div><span>E</span><strong id="rm-tr-E">—</strong><small>GPa</small></div>' +
        '<div><span>σy</span><strong id="rm-tr-sy">—</strong><small>MPa</small></div>' +
        '<div><span>σu</span><strong id="rm-tr-su">—</strong><small>MPa</small></div>' +
        '<div><span>Carga de fluencia Py</span><strong id="rm-tr-py">—</strong><small>kN</small></div>' +
        '<div><span>Carga última Pu</span><strong id="rm-tr-pu">—</strong><small>kN</small></div>' +
        '<div><span>Alargamiento</span><strong id="rm-tr-el">—</strong><small>%</small></div>' +
        '<div><span>Reducción de área</span><strong id="rm-tr-red">—</strong><small>%</small></div>',
        '<p class="login-hint">σ = P/A₀ · Py = σy·A₀ · Pu = σu·A₀ · P &lt; Py: elástico (no falla) · Py ≤ P &lt; Pu: fluencia (se deforma sin romperse) · P ≥ Pu: se rompe</p>'
    );
}

function calcularRMTraccion() {
    var err = document.getElementById('rm-tr-error');
    if (err) err.textContent = '';
    var mk = (document.getElementById('rm-tr-mat') || {}).value || 'a36', Mt = RM_TR_MAT[mk] || RM_TR_MAT.a36;
    var d = rmNum('rm-tr-d'), L0 = rmNum('rm-tr-l0'), P = rmNum('rm-tr-p'), dL = rmNum('rm-tr-dL');
    if (!d || !L0 || d <= 0 || L0 <= 0 || P == null || P < 0) { if (err) err.textContent = 'Ingresa diámetro, longitud y carga P válidos'; return; }
    var A0 = Math.PI * Math.pow(d / 2, 2);
    var sigma = (P * 1000) / A0;
    var Py = Mt.sy * A0 / 1000, Pu = Mt.su * A0 / 1000;
    var ratio = P / Pu * 100;
    var rompe = P >= Pu, fluye = !Mt.fragil && !rompe && P >= Py;
    var est = rompe ? (Mt.fragil ? 'FALLA · rotura frágil' : 'FALLA · fractura') : (fluye ? 'FLUENCIA · no se rompe' : 'NO FALLA · elástico');
    var eps = (dL != null) ? dL / L0 : ((!rompe && !fluye) ? sigma / (Mt.E * 1000) : null);
    var Emed = (dL != null && eps > 0 && sigma <= (Mt.sy || Mt.su)) ? (sigma / eps) / 1000 : Mt.E;
    var Lf = rmNum('rm-tr-lf'), df = rmNum('rm-tr-df'), elong = null, redA = null;
    if (rompe) {
        elong = (Lf != null && Lf > 0) ? (Lf - L0) / L0 * 100 : Mt.ef * 100;
        if (df != null && df >= 0) redA = (A0 - Math.PI * Math.pow(df / 2, 2)) / A0 * 100;
    }
    rmSet('rm-tr-ratio', ratio.toFixed(0));
    rmEstado('rm-tr-est', est, rompe ? 'fail' : (fluye ? 'warn' : 'ok'));
    rmSet('rm-tr-a', A0.toFixed(2));
    rmSet('rm-tr-s', sigma.toFixed(1));
    rmSet('rm-tr-e', eps != null ? eps.toFixed(5) : '—');
    rmSet('rm-tr-E', Emed.toFixed(1));
    rmSet('rm-tr-sy', Mt.fragil ? '—' : Mt.sy.toFixed(1));
    rmSet('rm-tr-su', Mt.su.toFixed(1));
    rmSet('rm-tr-py', Mt.fragil ? '—' : Py.toFixed(1));
    rmSet('rm-tr-pu', Pu.toFixed(1));
    rmSet('rm-tr-el', elong != null ? elong.toFixed(1) : '—');
    rmSet('rm-tr-red', redA != null ? redA.toFixed(1) : '—');
    window.__datosEnsayoRM.traccion = { mat: mk, d: d, L0: L0, A0: A0, P: P, dL: dL, sigma: sigma, eps: eps, E: Emed, sy: Mt.sy, su: Mt.su, Py: Py, Pu: Pu, falla: rompe, fluencia: fluye, estado: est, Lf: Lf, df: df, alargamiento: elong, reduccionArea: redA };
    if (!window.__simRM.running) dibujarMaquinaRM('traccion', 0);
}

function graficaRMTraccion() {
    var d = window.__datosEnsayoRM.traccion;
    var canvas = document.getElementById('canvas-rm-traccion');
    if (!canvas || !d) return;
    var gR = window.GeoCurvas ? GeoCurvas.hidpi(canvas) : null;
    var ctx = gR ? gR.ctx : canvas.getContext('2d');
    var W = gR ? gR.w : canvas.width, H = gR ? gR.h : canvas.height;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, W, H);
    var sy = d.sy || 250, su = d.su || 400, E = (d.E || 200) * 1000;
    if (sy >= su) sy = su * 0.9;
    var curva = rmCurvaTraccion(sy, su, E, 300);
    var epsB = curva.epsB;
    var ox = 62, oy = H - 44, gx = W - 24, gy = 28;
    var maxX = epsB * 1.12, maxY = su * 1.2;
    function x(e) { return ox + (e / maxX) * (gx - ox); }
    function y(s) { return oy - (s / maxY) * (oy - gy); }
    _rejillaMS2(ctx, ox, oy, gx, gy, maxX, maxY, null, null);
    // relleno y curva continua (300 puntos)
    var fill = ctx.createLinearGradient(0, gy, 0, oy);
    fill.addColorStop(0, 'rgba(56,189,248,0.20)'); fill.addColorStop(1, 'rgba(56,189,248,0)');
    _trazoMS2(ctx, curva.pts, x, y);
    ctx.lineTo(x(epsB), oy); ctx.lineTo(x(0), oy); ctx.closePath();
    ctx.fillStyle = fill; ctx.fill();
    _trazoMS2(ctx, curva.pts, x, y);
    ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2.5; ctx.stroke();
    // puntos característicos
    [[curva.epsY, sy, '#a78bfa', 'σy = ' + sy.toFixed(0)], [curva.epsU, su, '#fbbf24', 'σu = ' + su.toFixed(0)], [epsB, curva.sf, '#34d399', 'rotura']].forEach(function(k, i) {
        ctx.beginPath(); ctx.arc(x(k[0]), y(k[1]), 5, 0, Math.PI * 2);
        ctx.fillStyle = k[2]; ctx.fill();
        ctx.fillStyle = k[2]; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = i === 2 ? 'right' : 'left';
        ctx.fillText(k[3], x(k[0]) + (i === 2 ? -8 : 8), y(k[1]) - 9);
    });
    ctx.fillStyle = '#94a3b8';
    ctx.font = '12px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('ε (mm/mm)', gx - 70, oy + 34);
    ctx.fillText('σ (MPa)', ox + 6, gy - 10);
    if (d.sigma != null && d.eps != null) {
        ctx.beginPath();
        ctx.arc(x(Math.min(d.eps, maxX)), y(Math.min(d.sigma, maxY)), 6.5, 0, Math.PI * 2);
        ctx.fillStyle = '#0f172a'; ctx.fill();
        ctx.strokeStyle = '#f87171'; ctx.lineWidth = 2.5; ctx.stroke();
        ctx.fillStyle = '#f87171'; ctx.font = 'bold 11px sans-serif';
        ctx.fillText('lectura (σ, ε)', x(Math.min(d.eps, maxX)) + 10, y(Math.min(d.sigma, maxY)) + 4);
    }
}

/* Curva σ–ε continua de un acero dúctil: tramo elástico, escalón de fluencia,
   endurecimiento por deformación y estricción hasta la rotura. */
function rmCurvaTraccion(sy, su, E, n) {
    var epsY = sy / E, epsH = epsY + 0.015, epsU = epsY + 0.12, epsB = epsU + 0.08, sf = su * 0.74;
    var pts = [{ x: 0, y: 0 }, { x: epsY, y: sy }];
    n = n || 300;
    for (var i = 1; i <= n; i++) {
        var e = epsY + (epsB - epsY) * i / n, s;
        if (e <= epsH) s = sy * (0.985 + 0.015 * Math.cos(Math.PI * (e - epsY) / (epsH - epsY)));  // escalón de fluencia (sale con pendiente 0)
        else if (e <= epsU) {
            var u = (e - epsH) / (epsU - epsH);
            // el endurecimiento arranca con pendiente 0 (sin quiebre ni ondulación al salir de la meseta)
            var kq = 0.05, ue = u - kq * (1 - Math.exp(-u / kq)), ue1 = 1 - kq * (1 - Math.exp(-1 / kq));
            var fh = function (z) { return 1 - Math.pow(1 - Math.min(1, z), 2.2); };
            s = sy * 0.97 + (su - sy * 0.97) * fh(ue) / fh(ue1);
        }
        else { var v = (e - epsU) / (epsB - epsU); s = su - (su - sf) * v * v; }       // estricción: sale con pendiente 0 del pico
        pts.push({ x: e, y: s });
    }
    return { pts: pts, epsY: epsY, epsU: epsU, epsB: epsB, sf: sf };
}

function crearFormularioRMCompresion(modo) {
    return rmShell((modo === 'sim' ? 'Simulador' : 'Ensayo') + ' de Compresión del concreto', 'compresion', modo,
        '<label>Diámetro del cilindro d (mm)<input type="number" id="rm-co-d" value="100" step="0.1"></label>' +
        '<label>Altura del cilindro h (mm)<input type="number" id="rm-co-h" value="200" step="0.1"></label>' +
        '<label>Resistencia del concreto f′c (MPa)<input type="number" id="rm-co-f" value="28" step="0.5" min="10" max="60"></label>' +
        '<label>Carga aplicada P (kN)<input type="number" id="rm-co-p" value="250" step="1" min="0"></label>' +
        '<label>Acortamiento Δh medido (mm) (opcional)<input type="number" id="rm-co-dh" value="0.4" step="0.01"></label>',
        '<div><span>P / Pu</span><strong id="rm-co-ratio">—</strong><small>%</small></div>' +
        '<div><span>Estado del cilindro</span><strong id="rm-co-est">—</strong></div>' +
        '<div><span>Área A</span><strong id="rm-co-a">—</strong><small>mm²</small></div>' +
        '<div><span>Esfuerzo aplicado σ = P/A</span><strong id="rm-co-fc">—</strong><small>MPa</small></div>' +
        '<div><span>Capacidad Pu = f′c·A</span><strong id="rm-co-pu">—</strong><small>kN</small></div>' +
        '<div><span>Relación h/d</span><strong id="rm-co-hd">—</strong><small>—</small></div>' +
        '<div><span>f′c corregido (h/d)</span><strong id="rm-co-fcc">—</strong><small>MPa</small></div>' +
        '<div><span>Deformación ε</span><strong id="rm-co-e">—</strong><small>—</small></div>',
        '<p class="login-hint">Material de prueba: concreto. σ = P / A · Pu = f′c · A · el cilindro falla (cono y corte) si P ≥ Pu; si P &lt; Pu solo se acorta elásticamente.</p>'
    );
}
function calcularRMCompresion() {
    var err = document.getElementById('rm-co-error');
    if (err) err.textContent = '';
    var d = rmNum('rm-co-d'), h = rmNum('rm-co-h'), P = rmNum('rm-co-p'), fcEsp = rmNum('rm-co-f');
    if (!d || d <= 0 || P == null || P < 0 || !fcEsp || fcEsp <= 0) { if (err) err.textContent = 'Ingresa diámetro, f′c y carga P válidos'; return; }
    var A = Math.PI * Math.pow(d / 2, 2);            // mm²
    var sigma = (P * 1000) / A;                      // MPa
    var Pu = fcEsp * A / 1000;                       // kN
    var ratio = P / Pu * 100;
    var falla = P >= Pu;
    // ASTM C39: si h/d < 1.75 se corrige la resistencia (1.75→0.98 · 1.50→0.96 · 1.25→0.93 · 1.00→0.87)
    var hd = (h != null && h > 0) ? h / d : null, fcc = null;
    if (hd != null) {
        var tb = [[1.0, 0.87], [1.25, 0.93], [1.5, 0.96], [1.75, 0.98], [2.0, 1.0]], fac = 1;
        if (hd < 1.0) fac = 0.87; else if (hd < 2.0) { for (var q = 0; q < tb.length - 1; q++) { if (hd >= tb[q][0] && hd <= tb[q + 1][0]) { fac = tb[q][1] + (tb[q + 1][1] - tb[q][1]) * (hd - tb[q][0]) / (tb[q + 1][0] - tb[q][0]); break; } } }
        fcc = fcEsp * fac;
    }
    var dh = rmNum('rm-co-dh'), epsC = (dh != null && h > 0) ? dh / h : null;
    rmSet('rm-co-ratio', ratio.toFixed(0));
    rmSet('rm-co-est', falla ? 'FALLA' : 'NO FALLA');
    rmSet('rm-co-a', A.toFixed(1));
    rmSet('rm-co-fc', sigma.toFixed(2));
    rmSet('rm-co-pu', Pu.toFixed(1));
    rmSet('rm-co-hd', hd != null ? hd.toFixed(2) : '—');
    rmSet('rm-co-fcc', fcc != null ? fcc.toFixed(2) : '—');
    rmSet('rm-co-e', epsC != null ? epsC.toFixed(5) : '—');
    var est = document.getElementById('rm-co-est');
    if (est) est.style.color = falla ? '#f87171' : '#4ade80';
    window.__datosEnsayoRM.compresion = { d: d, h: h, P: P, A: A, fc: fcEsp, sigma: sigma, Pu: Pu, falla: falla, hd: hd, fcCorregido: fcc, dh: dh, eps: epsC };
    if (!window.__simRM.running) dibujarMaquinaRM('compresion', 0);
}

function crearFormularioRMFlexion(modo) {
    return rmShell((modo === 'sim' ? 'Simulador' : 'Ensayo') + ' de Flexión', 'flexion', modo,
        '<label>Material de la viga<select id="rm-fl-mat">' + rmOpts(RM_FL_MAT, 'conc') + '</select></label>' +
        '<label>Luz L (mm)<input type="number" id="rm-fl-L" value="300" step="1"></label>' +
        '<label>Ancho b (mm)<input type="number" id="rm-fl-b" value="100" step="0.1"></label>' +
        '<label>Altura h (mm)<input type="number" id="rm-fl-h" value="100" step="0.1"></label>' +
        '<label>Carga aplicada P al centro (kN)<input type="number" id="rm-fl-p" value="6" step="0.1" min="0"></label>' +
        '<label>Flecha medida δ (mm) (opcional)<input type="number" id="rm-fl-dl" step="0.01"></label>' +
        '<label>Carga P₁ de esa flecha (kN) (opcional)<input type="number" id="rm-fl-p1" step="0.1"></label>',
        '<div><span>P / Pcap</span><strong id="rm-fl-ratio">—</strong><small>%</small></div>' +
        '<div><span>Estado de la viga</span><strong id="rm-fl-est">—</strong></div>' +
        '<div><span>M máx</span><strong id="rm-fl-m">—</strong><small>N·mm</small></div>' +
        '<div><span>I</span><strong id="rm-fl-i">—</strong><small>mm⁴</small></div>' +
        '<div><span>σ máx = Mr</span><strong id="rm-fl-mr">—</strong><small>MPa</small></div>' +
        '<div><span>Capacidad Pcap</span><strong id="rm-fl-pc">—</strong><small>kN</small></div>' +
        '<div><span>Flecha δ al centro</span><strong id="rm-fl-d">—</strong><small>mm</small></div>' +
        '<div><span>Módulo E</span><strong id="rm-fl-E">—</strong><small>GPa</small></div>',
        '<p class="login-hint">M = P·L/4 · σ = M·(h/2)/I · Pcap = 2·σ<sub>res</sub>·b·h²/(3L) · la viga falla (rotura o fluencia) si σ ≥ resistencia del material</p>'
    );
}

function calcularRMFlexion() {
    var err = document.getElementById('rm-fl-error');
    if (err) err.textContent = '';
    var mk = (document.getElementById('rm-fl-mat') || {}).value || 'conc', Mt = RM_FL_MAT[mk] || RM_FL_MAT.conc;
    var L = rmNum('rm-fl-L'), b = rmNum('rm-fl-b'), h = rmNum('rm-fl-h'), P = rmNum('rm-fl-p');
    if (!L || !b || !h || L <= 0 || b <= 0 || h <= 0 || P == null || P < 0) { if (err) err.textContent = 'Ingresa luz, ancho, altura y carga P válidos'; return; }
    var M = (P * 1000) * L / 4;                         // N·mm
    var I = b * Math.pow(h, 3) / 12;                    // mm⁴
    var Mr = (M * (h / 2)) / I;                         // MPa
    var Pcap = 2 * Mt.sr * b * h * h / (3 * L) / 1000;  // kN
    var ratio = P / Pcap * 100, falla = P >= Pcap;
    var est = falla ? (Mt.fragil ? 'FALLA · rotura frágil' : 'FALLA · fluencia (rótula plástica)') : 'NO FALLA · resiste';
    var dl = rmNum('rm-fl-dl'), P1 = rmNum('rm-fl-p1');
    var Emed = (dl != null && dl > 0 && P1 != null && P1 > 0) ? (P1 * 1000 * Math.pow(L, 3)) / (48 * I * dl) / 1000 : Mt.E / 1000;   // GPa
    var delta = (P * 1000 * Math.pow(L, 3)) / (48 * Emed * 1000 * I);     // mm (en el límite elástico)
    rmSet('rm-fl-ratio', ratio.toFixed(0));
    rmEstado('rm-fl-est', est, falla ? 'fail' : 'ok');
    rmSet('rm-fl-m', M.toFixed(0));
    rmSet('rm-fl-i', I.toFixed(0));
    rmSet('rm-fl-mr', Mr.toFixed(2));
    rmSet('rm-fl-pc', Pcap.toFixed(2));
    rmSet('rm-fl-d', delta.toFixed(3));
    rmSet('rm-fl-E', Emed.toFixed(1));
    window.__datosEnsayoRM.flexion = { mat: mk, L: L, b: b, h: h, P: P, M: M, I: I, Mr: Mr, Pcap: Pcap, falla: falla, estado: est, delta: delta, E: Emed };
    if (!window.__simRM.running) dibujarMaquinaRM('flexion', 0);
}

function crearFormularioRMTorsion(modo) {
    return rmShell((modo === 'sim' ? 'Simulador' : 'Ensayo') + ' de Torsión', 'torsion', modo,
        '<label>Material de la barra<select id="rm-to-mat">' + rmOpts(RM_TO_MAT, 'acero') + '</select></label>' +
        '<label>Lado a (mm)<input type="number" id="rm-to-d" value="20" step="0.1"></label>' +
        '<label>Longitud L (mm)<input type="number" id="rm-to-L" value="250" step="1"></label>' +
        '<label>Torque aplicado T (N·m)<input type="number" id="rm-to-T" value="80" step="0.1" min="0"></label>' +
        '<label>Ángulo medido θ (°) (opcional)<input type="number" id="rm-to-th" step="0.1"></label>',
        '<div><span>T / Tu</span><strong id="rm-to-ratio">—</strong><small>%</small></div>' +
        '<div><span>Estado de la barra</span><strong id="rm-to-est">—</strong></div>' +
        '<div><span>K = β·a⁴</span><strong id="rm-to-j">—</strong><small>mm⁴</small></div>' +
        '<div><span>τ máx</span><strong id="rm-to-tau">—</strong><small>MPa</small></div>' +
        '<div><span>T fluencia Ty</span><strong id="rm-to-ty">—</strong><small>N·m</small></div>' +
        '<div><span>T última Tu</span><strong id="rm-to-tu">—</strong><small>N·m</small></div>' +
        '<div><span>Ángulo de giro θ</span><strong id="rm-to-thc">—</strong><small>°</small></div>' +
        '<div><span>γ</span><strong id="rm-to-g">—</strong><small>—</small></div>' +
        '<div><span>G</span><strong id="rm-to-G">—</strong><small>GPa</small></div>',
        '<p class="login-hint">Sección cuadrada a × a (Saint-Venant): τmáx = T/(α·a³) · θ = T·L/(G·β·a⁴) · α = 0,208 · β = 0,1406 · T &lt; Ty: elástico · Ty ≤ T &lt; Tu: fluencia · T ≥ Tu: fractura</p>'
    );
}
function calcularRMTorsion() {
    var err = document.getElementById('rm-to-error');
    if (err) err.textContent = '';
    var mk = (document.getElementById('rm-to-mat') || {}).value || 'acero', Mt = RM_TO_MAT[mk] || RM_TO_MAT.acero;
    var d = rmNum('rm-to-d'), L = rmNum('rm-to-L'), T = rmNum('rm-to-T'), thMed = rmNum('rm-to-th');
    if (!d || !L || d <= 0 || L <= 0 || T == null || T < 0) { if (err) err.textContent = 'Ingresa lado, longitud y torque válidos'; return; }
    // Barra de sección cuadrada a × a (Saint-Venant): τmáx = T/(α·a³), θ = T·L/(G·β·a⁴)
    var ALFA = 0.208, BETA = 0.1406;
    var J = BETA * Math.pow(d, 4);                       // constante torsional K (mm⁴)
    var Jc = ALFA * Math.pow(d, 3);                      // mm³
    var tau = (T * 1000) / Jc;                           // MPa, en el centro de cada cara
    var Ty = Mt.ty * Jc / 1000, Tu = Mt.tu * Jc / 1000;  // N·m
    var ratio = T / Tu * 100;
    var rompe = T >= Tu, fluye = !rompe && T >= Ty;
    var est = rompe ? 'FALLA · fractura' : (fluye ? 'FLUENCIA · no se rompe' : 'NO FALLA · elástico');
    var G = (thMed != null && thMed > 0) ? ((T * 1000 * L) / ((thMed * Math.PI / 180) * J)) / 1000 : Mt.G;   // GPa
    var thRad = (T * 1000 * L) / (G * 1000 * J);
    var gamma = tau / (G * 1000);
    rmSet('rm-to-ratio', ratio.toFixed(0));
    rmEstado('rm-to-est', est, rompe ? 'fail' : (fluye ? 'warn' : 'ok'));
    rmSet('rm-to-j', J.toFixed(0));
    rmSet('rm-to-tau', tau.toFixed(2));
    rmSet('rm-to-ty', Ty.toFixed(1));
    rmSet('rm-to-tu', Tu.toFixed(1));
    rmSet('rm-to-thc', (thRad * 180 / Math.PI).toFixed(2));
    rmSet('rm-to-g', gamma.toFixed(6));
    rmSet('rm-to-G', G.toFixed(1));
    window.__datosEnsayoRM.torsion = { mat: mk, seccion: 'cuadrada', a: d, d: d, L: L, T: T, thDeg: thRad * 180 / Math.PI, J: J, tau: tau, gamma: gamma, G: G, Ty: Ty, Tu: Tu, falla: rompe, fluencia: fluye, estado: est };
    if (!window.__simRM.running) dibujarMaquinaRM('torsion', 0);
}

function crearFormularioRMDureza(modo) {
    return rmShell((modo === 'sim' ? 'Simulador' : 'Ensayo') + ' de Dureza Rockwell', 'dureza', modo,
        '<label>Escala<select id="rm-du-esc"><option value="C">HRC · diamante 150 kgf</option><option value="B">HRB · bola 1/16 in 100 kgf</option><option value="A">HRA · diamante 60 kgf</option></select></label>' +
        '<label>Espesor de la probeta (mm)<input type="number" id="rm-du-t" value="10" step="0.1" min="0.1"></label>' +
        '<label>Lectura 1<input type="number" id="rm-du-1" value="32" step="0.5"></label>' +
        '<label>Lectura 2<input type="number" id="rm-du-2" value="33" step="0.5"></label>' +
        '<label>Lectura 3<input type="number" id="rm-du-3" value="31.5" step="0.5"></label>' +
        '<label>Lectura 4 (opcional)<input type="number" id="rm-du-4" value="32.5" step="0.5"></label>' +
        '<label>Lectura 5 (opcional)<input type="number" id="rm-du-5" value="32" step="0.5"></label>',
        '<div><span>Prueba</span><strong id="rm-du-est">—</strong></div>' +
        '<div><span>Promedio</span><strong id="rm-du-avg">—</strong></div>' +
        '<div><span>Escala</span><strong id="rm-du-sc">—</strong></div>' +
        '<div><span>Desv. estándar</span><strong id="rm-du-sd">—</strong></div>' +
        '<div><span>Penetrador · carga</span><strong id="rm-du-pen">—</strong></div>' +
        '<div><span>Profundidad de huella</span><strong id="rm-du-h">—</strong><small>mm</small></div>' +
        '<div><span>Espesor mínimo (10·h)</span><strong id="rm-du-tmin">—</strong><small>mm</small></div>',
        '<p class="login-hint">Prueba válida si las lecturas están dentro del rango útil de la escala (HRC 20–70 · HRB 20–100 · HRA 20–88) y el espesor es ≥ 10 veces la profundidad de la huella (ASTM E18).</p>'
    );
}
function calcularRMDureza() {
    var vals = [1, 2, 3, 4, 5].map(function(i) { return rmNum('rm-du-' + i); }).filter(function(v) { return v != null; });
    var esc = (document.getElementById('rm-du-esc') || {}).value || 'C';
    if (!vals.length) return;
    var avg = vals.reduce(function(a, b) { return a + b; }, 0) / vals.length;
    var sd = vals.length > 1 ? Math.sqrt(vals.reduce(function(a, b) { return a + (b - avg) * (b - avg); }, 0) / (vals.length - 1)) : 0;
    var PEN = { A: 'Diamante · 60 kgf', B: 'Bola 1/16 in · 100 kgf', C: 'Diamante · 150 kgf' };
    var RANGO = { A: [20, 88], B: [20, 100], C: [20, 70] }, rg = RANGO[esc] || RANGO.C;
    var fuera = vals.some(function(v) { return v < rg[0] || v > rg[1]; });
    var prof = (esc === 'B' ? 0.002 * (130 - avg) : 0.002 * (100 - avg));   // mm
    var tmin = 10 * Math.max(prof, 0), t = rmNum('rm-du-t');
    var delgada = (t != null && t < tmin);
    var est = fuera ? 'NO VÁLIDA · fuera del rango de la escala' : (delgada ? 'NO VÁLIDA · espesor insuficiente' : 'VÁLIDA');
    rmEstado('rm-du-est', est, (fuera || delgada) ? 'fail' : 'ok');
    rmSet('rm-du-avg', avg.toFixed(1));
    rmSet('rm-du-sc', 'HR' + esc);
    rmSet('rm-du-sd', sd.toFixed(2));
    rmSet('rm-du-pen', PEN[esc] || '—');
    rmSet('rm-du-h', prof.toFixed(3));
    rmSet('rm-du-tmin', tmin.toFixed(2));
    window.__datosEnsayoRM.dureza = { escala: 'HR' + esc, lecturas: vals, promedio: avg, desviacion: sd, espesor: t, valida: !(fuera || delgada), estado: est };
    if (!window.__simRM.running) dibujarMaquinaRM('dureza', 0);
}

function crearFormularioHumedad() {
    return `
        <h3>Contenido de Humedad</h3>
        <div class="laboratorio-panel">
            <div class="datos-panel">
                <h4>Datos de la muestra</h4>
                <label>Masa del recipiente (g):</label>
                <input type="number" id="h-recipiente" placeholder="Ej. 25.40" step="0.01">
                <label>Masa recipiente + suelo húmedo (g):</label>
                <input type="number" id="h-humeda" placeholder="Ej. 125.80" step="0.01">
                <label>Masa recipiente + suelo seco (g):</label>
                <input type="number" id="h-seca" placeholder="Ej. 105.20" step="0.01">
                <div class="botones-calculo">
                    <button class="btn-calcular" onclick="calcularHumedad()">CALCULAR</button>
                    <button class="btn-calcular btn-guardar-datos" onclick="guardarDatosEnsayo('humedad')">GUARDAR DATOS</button>
        <div class="botones-calculo" style="margin-top:10px">
          <button type="button" class="btn-informe-pdf" id="btnInforme-humedad" onclick="generarInformeEnsayoPDF('humedad')">Descargar informe</button>
        </div>
                    <button class="btn-limpiar" onclick="limpiarCampo('h')">LIMPIAR</button>
                </div>
                <div class="mensaje-error" id="h-error"></div>
            </div>
            <div class="resultado-panel">
                <h4>Resultados</h4>
                <div class="resultado-principal">
                    <span>CONTENIDO DE HUMEDAD</span>
                    <strong id="h-resultado">—</strong>
                </div>
                <div class="resultados-secundarios">
                    <div><span>Masa de agua</span><strong id="h-agua">—</strong><small>g</small></div>
                    <div><span>Masa suelo seco</span><strong id="h-suelo">—</strong><small>g</small></div>
                </div>
                <div class="interpretacion">
                    <span>INTERPRETACIÓN</span>
                    <p id="h-interpretacion">Ingresa los datos para obtener el resultado.</p>
                </div>
            </div>
        </div>
`;
}


/** Catálogo ASTM E11 / uso geotécnico (abertura nominal mm) */
var TAMICES_ASTM = [
    { id: '3in', name: '3"', d: 75.0 },
    { id: '2_5in', name: '2½"', d: 63.0 },
    { id: '2in', name: '2"', d: 50.8 },
    { id: '1_5in', name: '1½"', d: 38.1 },
    { id: '1in', name: '1"', d: 25.4 },
    { id: '3_4in', name: '¾"', d: 19.1 },
    { id: '1_2in', name: '½"', d: 12.7 },
    { id: '3_8in', name: '⅜"', d: 9.52 },
    { id: 'n4', name: 'N.º 4', d: 4.75 },
    { id: 'n8', name: 'N.º 8', d: 2.36 },
    { id: 'n10', name: 'N.º 10', d: 2.00 },
    { id: 'n16', name: 'N.º 16', d: 1.18 },
    { id: 'n20', name: 'N.º 20', d: 0.850 },
    { id: 'n30', name: 'N.º 30', d: 0.600 },
    { id: 'n40', name: 'N.º 40', d: 0.425 },
    { id: 'n50', name: 'N.º 50', d: 0.300 },
    { id: 'n60', name: 'N.º 60', d: 0.250 },
    { id: 'n80', name: 'N.º 80', d: 0.180 },
    { id: 'n100', name: 'N.º 100', d: 0.150 },
    { id: 'n140', name: 'N.º 140', d: 0.106 },
    { id: 'n200', name: 'N.º 200', d: 0.075 }
];

/** Selección por defecto (práctica habitual de suelos) */
var TAMICES_DEFAULT = ['2in', '3_4in', 'n4', 'n10', 'n20', 'n40', 'n60', 'n100', 'n200'];

function crearFormularioGranulometria() {
    var checks = TAMICES_ASTM.map(function(t) {
        var sel = TAMICES_DEFAULT.indexOf(t.id) >= 0 ? ' checked' : '';
        return '<label class="tamiz-check"><input type="checkbox" class="g-tamiz-opt" value="' + t.id + '"' + sel + '> ' +
            t.name + ' <small>(' + t.d + ' mm)</small></label>';
    }).join('');
    return `
        <h3>Granulometría</h3>
        <div class="laboratorio-panel">
            <div class="datos-panel">
                <h4>Datos del tamizado</h4>
                <label>Masa total de la muestra (g):</label>
                <input type="number" id="g-total" placeholder="Ej. 1000" step="0.1">

                <div class="tamices-selector">
                    <button type="button" class="btn-secundario" id="btnToggleTamices" onclick="toggleSelectorTamices()">
                        ▾ Elegir tamices de la práctica
                    </button>
                    <div id="panelTamicesOpts" class="tamices-opts" hidden>
                        <p class="login-hint">Marca solo los tamices que usarás. Luego pulsa <strong>Aplicar tamices</strong>.</p>
                        <div class="tamices-grid">` + checks + `</div>
                        <div class="botones-calculo" style="margin-top:8px">
                            <button type="button" class="btn-calcular" onclick="aplicarTamicesSeleccionados()">Aplicar tamices</button>
                            <button type="button" class="btn-limpiar" onclick="seleccionarTamicesDefault()">Predeterminados</button>
                        </div>
                    </div>
                </div>

                <div id="g-campos-tamices" class="g-campos-tamices"></div>
                <label>Pasante / fondo (g) <small>opcional</small>:</label>
                <input type="number" id="g-p200" step="0.01" placeholder="Masa que pasa el último tamiz">

                <div class="botones-calculo">
                    <button type="button" class="btn-secundario" onclick="cargarEjemploGranulometria()">VALORES DE EJEMPLO</button>
                    <button class="btn-calcular" onclick="calcularGranulometria()">CALCULAR</button>
                    <button class="btn-calcular btn-guardar-datos" onclick="guardarDatosEnsayo('granulometria')">GUARDAR DATOS</button>
                    <button type="button" class="btn-informe-pdf" id="btnInforme-granulometria" onclick="generarInformeEnsayoPDF('granulometria')">Descargar informe</button>
                    <button type="button" class="btn-secundario" onclick="graficaGranulometria()">GENERAR GRÁFICA</button>
                    <button class="btn-limpiar" onclick="limpiarCampo('g')">LIMPIAR</button>
                </div>
                <div class="mensaje-error" id="g-error"></div>
            </div>
            <div class="resultado-panel">
                <h4>Resultados</h4>
                <div class="resultado-principal">
                    <span>CLASIFICACIÓN</span>
                    <strong id="g-tipo">—</strong>
                </div>
                <div class="resultados-secundarios">
                    <div><span>Grava</span><strong id="g-grava">—</strong><small>%</small></div>
                    <div><span>Arena</span><strong id="g-arena">—</strong><small>%</small></div>
                    <div><span>Finos</span><strong id="g-finos">—</strong><small>%</small></div>
                    <div><span>D₁₀</span><strong id="g-d10">—</strong><small>mm</small></div>
                    <div><span>D₃₀</span><strong id="g-d30">—</strong><small>mm</small></div>
                    <div><span>D₆₀</span><strong id="g-d60">—</strong><small>mm</small></div>
                    <div><span>Cu = D₆₀/D₁₀</span><strong id="g-cu">—</strong></div>
                    <div><span>Cc = (D₃₀)²/(D₁₀·D₆₀)</span><strong id="g-cc">—</strong></div>
                </div>
                <p class="login-hint" style="margin-top:10px;font-size:0.78rem;line-height:1.35">
                    <strong>Cu</strong> (uniformidad): amplitud de tamaños. <strong>Cc</strong> (curvatura): forma de la zona intermedia de la curva.
                </p>
            </div>
        </div>
        <div class="grafica-panel">
            <div class="grafica-header">
                <h4>Gráfica — Curva granulométrica</h4>
                <button type="button" class="btn-grafica" onclick="graficaGranulometria()">GENERAR GRÁFICA</button>
            </div>
            <canvas id="canvas-granulo" width="900" height="480"></canvas>
            <p class="grafica-hint" id="hint-granulo">Elige tamices, calcula y luego pulsa GENERAR GRÁFICA.</p>
        </div>`;
}



function crearFormularioLimites() {
    return `
        <h3>Límites de Atterberg</h3>
        <div class="laboratorio-panel">
            <div class="datos-panel">
                <h4>Límite Líquido - Ensayos de golpes</h4>
                <label>Ensayo 1 - Golpes:</label><input type="number" id="l-g1" placeholder="Ej. 25">
                <label>Ensayo 1 - Humedad (%):</label><input type="number" id="l-h1" placeholder="Ej. 32.5" step="0.1">
                <label>Ensayo 2 - Golpes:</label><input type="number" id="l-g2" placeholder="Ej. 30">
                <label>Ensayo 2 - Humedad (%):</label><input type="number" id="l-h2" placeholder="Ej. 30.2" step="0.1">
                <label>Ensayo 3 - Golpes:</label><input type="number" id="l-g3" placeholder="Ej. 35">
                <label>Ensayo 3 - Humedad (%):</label><input type="number" id="l-h3" placeholder="Ej. 28.5" step="0.1">
                <h4 style="margin-top:20px">Límite Plástico</h4>
                <label>LP (%) - Promedio de rollitos:</label>
                <input type="number" id="l-lp" placeholder="Ej. 22" step="0.1">
                <div class="botones-calculo">
                    <button class="btn-calcular" onclick="calcularLimites()">CALCULAR</button>
                    <button class="btn-calcular btn-guardar-datos" onclick="guardarDatosEnsayo('limites')">GUARDAR DATOS</button>
                    <button class="btn-limpiar" onclick="limpiarCampo('l')">LIMPIAR</button>
                </div>
                <div class="mensaje-error" id="l-error"></div>
            </div>
            <div class="resultado-panel">
                <h4>Resultados</h4>
                <div class="resultado-principal">
                    <span>ÍNDICE DE PLASTICIDAD (IP)</span>
                    <strong id="l-ip">—</strong>
                </div>
                <div class="resultados-secundarios">
                    <div><span>Límite Líquido (LL)</span><strong id="l-ll">—</strong><small>%</small></div>
                    <div><span>Límite Plástico (LP)</span><strong id="l-lpres">—</strong><small>%</small></div>
                    <div><span>Clasificación</span><strong id="l-clasif">—</strong></div>
                    <div><span>Tipo</span><strong id="l-tipo">—</strong></div>
                </div>
            </div>
        </div>
        <div class="grafica-panel">
            <div class="grafica-header">
                <h4>Gráfica — Curva de fluidez y carta de plasticidad</h4>
                <button type="button" class="btn-grafica" onclick="graficaLimites()">GENERAR GRÁFICA</button>
            </div>
            <canvas id="canvas-limites" width="640" height="360"></canvas>
            <p class="grafica-hint" id="hint-limites">Calcula primero y luego pulsa GENERAR GRÁFICA.</p>
        </div>`;
}

function crearFormularioGravedad() {
    return `
        <h3>Gravedad Específica</h3>
        <div class="laboratorio-panel">
            <div class="datos-panel">
                <h4>Datos del Picnómetro</h4>
                <label>Masa del picnómetro vacío (g):</label>
                <input type="number" id="ge-pic" placeholder="Ej. 125.40" step="0.01">
                <label>Masa picnómetro + suelo seco (g):</label>
                <input type="number" id="ge-picsuelo" placeholder="Ej. 150.80" step="0.01">
                <label>Masa picnómetro + agua + suelo (g):</label>
                <input type="number" id="ge-paguasuelo" placeholder="Ej. 685.20" step="0.01">
                <label>Masa picnómetro lleno de agua (g):</label>
                <input type="number" id="ge-pagua" placeholder="Ej. 660.50" step="0.01">
                <div class="botones-calculo">
                    <button class="btn-calcular" onclick="calcularGravedad()">CALCULAR</button>
                    <button class="btn-calcular btn-guardar-datos" onclick="guardarDatosEnsayo('gravedad')">GUARDAR DATOS</button>
                    <button class="btn-limpiar" onclick="limpiarCampo('ge')">LIMPIAR</button>
                </div>
                <div class="mensaje-error" id="ge-error"></div>
            </div>
            <div class="resultado-panel">
                <h4>Resultados</h4>
                <div class="resultado-principal">
                    <span>GRAVEDAD ESPECÍFICA (Gs)</span>
                    <strong id="ge-gs">—</strong>
                </div>
                <div class="resultados-secundarios">
                    <div><span>Masa del suelo seco</span><strong id="ge-ms">—</strong><small>g</small></div>
                    <div><span>Volumen de sólidos</span><strong id="ge-vs">—</strong><small>cm³</small></div>
                    <div><span>Tipo de suelo</span><strong id="ge-tipo">—</strong></div>
                    <div><span>Rango típico</span><strong id="ge-rango">—</strong></div>
                </div>
            </div>
        </div>
`;
}

function crearFormularioCompactacion() {
    return `
        <h3>Compactación Proctor Estándar</h3>
        <div class="laboratorio-panel">
            <div class="datos-panel">
                <h4>Datos del Molde</h4>
                <label>Masa del molde (g):</label>
                <input type="number" id="cp-molde" placeholder="Ej. 4500" step="0.1">
                <label>Volumen del molde (cm³):</label>
                <input type="number" id="cp-vol" placeholder="Ej. 2120" step="0.1">
                <h4>Datos de Ensayos</h4>
                <div class="proctor-inputs">
                    <div><label>Punto 1 - Masa suelo húmedo + molde (g):</label><input type="number" id="cp-h1" placeholder="Ej. 8621.3" step="0.1"><label>Humedad (%):</label><input type="number" id="cp-w1" placeholder="Ej. 8.0" step="0.1"></div>
                    <div><label>Punto 2 - Masa suelo húmedo + molde (g):</label><input type="number" id="cp-h2" placeholder="Ej. 8884.2" step="0.1"><label>Humedad (%):</label><input type="number" id="cp-w2" placeholder="Ej. 10.0" step="0.1"></div>
                    <div><label>Punto 3 - Masa suelo húmedo + molde (g):</label><input type="number" id="cp-h3" placeholder="Ej. 9058.8" step="0.1"><label>Humedad (%):</label><input type="number" id="cp-w3" placeholder="Ej. 12.0" step="0.1"></div>
                    <div><label>Punto 4 - Masa suelo húmedo + molde (g):</label><input type="number" id="cp-h4" placeholder="Ej. 9067.8" step="0.1"><label>Humedad (%):</label><input type="number" id="cp-w4" placeholder="Ej. 14.0" step="0.1"></div>
                    <div><label>Punto 5 - Masa suelo húmedo + molde (g):</label><input type="number" id="cp-h5" placeholder="Ej. 8975.7" step="0.1"><label>Humedad (%):</label><input type="number" id="cp-w5" placeholder="Ej. 16.0" step="0.1"></div>
                </div>
                <div class="botones-calculo">
                    <button class="btn-calcular" onclick="calcularCompactacion()">CALCULAR</button>
                    <button class="btn-calcular btn-guardar-datos" onclick="guardarDatosEnsayo('compactacion')">GUARDAR DATOS</button>
                    <button class="btn-limpiar" onclick="limpiarCampo('cp')">LIMPIAR</button>
                </div>
                <div class="mensaje-error" id="cp-error"></div>
            </div>
            <div class="resultado-panel">
                <h4>Resultados</h4>
                <div class="resultado-principal">
                    <span>HUMEDAD ÓPTIMA</span>
                    <strong id="cp-wopt">—</strong>
                </div>
                <div class="resultados-secundarios">
                    <div><span>Densidad seca máx.</span><strong id="cp-gdmax">—</strong><small>g/cm³</small></div>
                    <div><span>En kN/m³</span><strong id="cp-gdmaxkn">—</strong><small>kN/m³</small></div>
                </div>
                <div class="interpretacion">
                    <span>INTERPRETACIÓN</span>
                    <p id="cp-interpretacion">Ingresa los datos para obtener el resultado.</p>
                </div>
            </div>
        </div>
        <div class="grafica-panel">
            <div class="grafica-header">
                <h4>Gráfica — Curva de compactación Proctor</h4>
                <button type="button" class="btn-grafica" onclick="graficaCompactacion()">GENERAR GRÁFICA</button>
            </div>
            <canvas id="canvas-proctor" width="900" height="480"></canvas>
            <p class="grafica-hint" id="hint-proctor">Calcula primero y luego pulsa GENERAR GRÁFICA.</p>
        </div>`;
}

function crearFormularioDensidad() {
    return `
        <h3>Densidad de Campo (Cono de Arena)</h3>
        <div class="laboratorio-panel">
            <div class="datos-panel">
                <h4>Datos del Ensayo</h4>
                <label>Masa del cono con arena (g):</label>
                <input type="number" id="d-cono" placeholder="Ej. 1500" step="0.1">
                <label>Masa del cono con arena restante (g):</label>
                <input type="number" id="d-rest" placeholder="Ej. 750" step="0.1">
                <label>Densidad de la arena patrón (g/cm³):</label>
                <input type="number" id="d-darena" placeholder="Ej. 1.45" step="0.01">
                <label>Masa del suelo húmedo extraído (g):</label>
                <input type="number" id="d-suelo" placeholder="Ej. 1200" step="0.1">
                <label>Contenido de humedad (%):</label>
                <input type="number" id="d-w" placeholder="Ej. 12.5" step="0.1">
                <div class="botones-calculo">
                    <button class="btn-calcular" onclick="calcularDensidad()">CALCULAR</button>
                    <button class="btn-calcular btn-guardar-datos" onclick="guardarDatosEnsayo('densidad')">GUARDAR DATOS</button>
                    <button class="btn-limpiar" onclick="limpiarCampo('d')">LIMPIAR</button>
                </div>
                <div class="mensaje-error" id="d-error"></div>
            </div>
            <div class="resultado-panel">
                <h4>Resultados</h4>
                <div class="resultado-principal">
                    <span>DENSIDAD SECA</span>
                    <strong id="d-gd">—</strong>
                </div>
                <div class="resultados-secundarios">
                    <div><span>Volumen del hoyo</span><strong id="d-vol">—</strong><small>cm³</small></div>
                    <div><span>Densidad húmeda</span><strong id="d-gh">—</strong><small>g/cm³</small></div>
                    <div><span>En kN/m³</span><strong id="d-gdkn">—</strong><small>kN/m³</small></div>
                    <div><span>Grado compactación</span><strong id="d-gc">—</strong><small>%</small></div>
                </div>
            </div>
        </div>
`;
}

function crearFormularioClasificacion() {
    return `
        <h3>Clasificación SUCS</h3>
        <div class="laboratorio-panel">
            <div class="datos-panel">
                <h4>Datos para Clasificación</h4>
                <label>% Pasante tamiz #200:</label>
                <input type="number" id="c-p200" placeholder="Ej. 35" step="0.1">
                <label>Límite Líquido (LL) %:</label>
                <input type="number" id="c-ll" placeholder="Ej. 45" step="0.1">
                <label>Índice de Plasticidad (IP) %:</label>
                <input type="number" id="c-ip" placeholder="Ej. 20" step="0.1">
                <label>% Retenido tamiz #4:</label>
                <input type="number" id="c-p4" placeholder="Ej. 10" step="0.1">
                <div class="botones-calculo">
                    <button class="btn-calcular" onclick="clasificarSUCS()">CLASIFICAR</button>
                    <button class="btn-calcular btn-guardar-datos" onclick="guardarDatosEnsayo('clasificacion')">GUARDAR DATOS</button>
                    <button class="btn-limpiar" onclick="limpiarCampo('c')">LIMPIAR</button>
                </div>
                <div class="mensaje-error" id="c-error"></div>
            </div>
            <div class="resultado-panel">
                <h4>Resultados</h4>
                <div class="resultado-principal">
                    <span>GRUPO SUCS</span>
                    <strong id="c-grupo">—</strong>
                </div>
                <div class="resultados-secundarios">
                    <div><span>Símbolo</span><strong id="c-sim">—</strong></div>
                    <div><span>Tipo</span><strong id="c-tipo">—</strong></div>
                    <div><span>Clasificación</span><strong id="c-clasif">—</strong></div>
                    <div><span>Descripción</span><strong id="c-num">—</strong></div>
                </div>
            </div>
        </div>
        <div class="grafica-panel">
            <div class="grafica-header">
                <h4>Gráfica — Carta de plasticidad SUCS</h4>
                <button type="button" class="btn-grafica" onclick="graficaClasificacion()">GENERAR GRÁFICA</button>
            </div>
            <canvas id="canvas-sucs" width="640" height="360"></canvas>
            <p class="grafica-hint" id="hint-sucs">Clasifica primero y luego pulsa GENERAR GRÁFICA.</p>
        </div>`;
}

function crearFormularioPermeabilidad() {
    return `
        <h3>Permeabilidad (Ley de Darcy)</h3>
        <div class="laboratorio-panel">
            <div class="datos-panel">
                <h4>Datos del Ensayo</h4>
                <label>Volumen de agua (cm³):</label>
                <input type="number" id="p-vol" placeholder="Ej. 500" step="0.1">
                <label>Tiempo de recolección (s):</label>
                <input type="number" id="p-t" placeholder="Ej. 120" step="0.1">
                <label>Área de la muestra (cm²):</label>
                <input type="number" id="p-a" placeholder="Ej. 100" step="0.1">
                <label>Longitud de la muestra (cm):</label>
                <input type="number" id="p-l" placeholder="Ej. 15" step="0.1">
                <label>Carga hidráulica (cm):</label>
                <input type="number" id="p-h" placeholder="Ej. 50" step="0.1">
                <div class="botones-calculo">
                    <button class="btn-calcular" onclick="calcularPermeabilidad()">CALCULAR</button>
                    <button class="btn-calcular btn-guardar-datos" onclick="guardarDatosEnsayo('permeabilidad')">GUARDAR DATOS</button>
                    <button class="btn-limpiar" onclick="limpiarCampo('p')">LIMPIAR</button>
                </div>
                <div class="mensaje-error" id="p-error"></div>
            </div>
            <div class="resultado-panel">
                <h4>Resultados</h4>
                <div class="resultado-principal">
                    <span>COEFICIENTE k</span>
                    <strong id="p-k">—</strong>
                </div>
                <div class="resultados-secundarios">
                    <div><span>Caudal Q</span><strong id="p-q">—</strong><small>cm³/s</small></div>
                    <div><span>Gradiente i</span><strong id="p-i">—</strong></div>
                    <div><span>Velocidad v</span><strong id="p-v">—</strong><small>cm/s</small></div>
                    <div><span>Clasificación</span><strong id="p-tipo">—</strong></div>
                </div>
            </div>
        </div>
        <div class="grafica-panel">
            <div class="grafica-header">
                <h4>Gráfica — Flujo según Darcy (v vs i)</h4>
                <button type="button" class="btn-grafica" onclick="graficaPermeabilidad()">GENERAR GRÁFICA</button>
            </div>
            <canvas id="canvas-perm" width="640" height="360"></canvas>
            <p class="grafica-hint" id="hint-perm">Calcula primero y luego pulsa GENERAR GRÁFICA.</p>
        </div>`;
}

// =========================================
// FUNCIONES DE CÁLCULO
// =========================================

function parse(id) {
    var el = document.getElementById(id);
    if (!el) return null;
    var val = parseFloat(el.value);
    return isNaN(val) ? null : val;
}

function setError(id, msg) {
    var el = document.getElementById(id);
    if (el) el.textContent = msg;
}

function capitalize(str) { return str.charAt(0).toUpperCase() + str.slice(1); }

function limpiarCampo(pref) {
    document.querySelectorAll('[id^="' + pref + '-"]').forEach(function(el) {
        if (el.tagName === 'INPUT') el.value = '';
        else if (el.tagName === 'STRONG') el.textContent = '—';
        else if (el.tagName === 'P' && el.className === '') el.textContent = 'Ingresa los datos para obtener el resultado.';
    });
    setError(pref + '-error', '');
    window.__datosEnsayo = window.__datosEnsayo || {};
    window.__datosEnsayo[pref] = null;
}

// Datos del último cálculo (para gráficas)
window.__datosEnsayo = window.__datosEnsayo || {};

// CÁLCULOS DE SUELOS


function toggleSelectorTamices() {
    var p = document.getElementById('panelTamicesOpts');
    var b = document.getElementById('btnToggleTamices');
    if (!p) return;
    var open = p.hidden;
    p.hidden = !open;
    if (b) b.textContent = open ? '▴ Ocultar lista de tamices' : '▾ Elegir tamices de la práctica';
}

function seleccionarTamicesDefault() {
    document.querySelectorAll('.g-tamiz-opt').forEach(function(cb) {
        cb.checked = TAMICES_DEFAULT.indexOf(cb.value) >= 0;
    });
}

function getTamicesSeleccionados() {
    var ids = [];
    document.querySelectorAll('.g-tamiz-opt:checked').forEach(function(cb) {
        ids.push(cb.value);
    });
    if (!ids.length) {
        var any = document.querySelectorAll('.g-tamiz-opt');
        if (!any.length && typeof TAMICES_DEFAULT !== 'undefined') ids = TAMICES_DEFAULT.slice();
    }
    return (typeof TAMICES_ASTM !== 'undefined' ? TAMICES_ASTM : []).filter(function(t) {
        return ids.indexOf(t.id) >= 0;
    });
}

function aplicarTamicesSeleccionados() {
    var list = getTamicesSeleccionados();
    var box = document.getElementById('g-campos-tamices');
    if (!box) return;
    if (!list.length) {
        box.innerHTML = '<p class="login-hint">Selecciona al menos un tamiz.</p>';
        return;
    }
    box.innerHTML = list.map(function(t) {
        return '<label>Tamiz ' + t.name + ' — ' + t.d + ' mm (g):</label>' +
            '<input type="number" id="g-ret-' + t.id + '" class="g-ret-input" data-tid="' + t.id + '" step="0.01" placeholder="Masa retenida">';
    }).join('');
    var panel = document.getElementById('panelTamicesOpts');
    if (panel) panel.hidden = true;
    var b = document.getElementById('btnToggleTamices');
    if (b) b.textContent = '▾ Elegir tamices de la práctica (' + list.length + ' activos)';
}

function calcularHumedad() {
    window.__datosEnsayo = window.__datosEnsayo || {};
    var r = parse('h-recipiente'), h = parse('h-humeda'), s = parse('h-seca');
    setError('h-error', '');
    if (r == null || h == null || s == null) { setError('h-error', 'Completa todos los campos'); return; }
    if (h <= r || s <= r || h < s) { setError('h-error', 'Revisa los datos'); return; }
    var agua = h - s, sueloSeco = s - r, w = (agua / sueloSeco) * 100;
    function setTxt(id, val) { var el = document.getElementById(id); if (el) el.textContent = val; }
    setTxt('h-resultado', w.toFixed(2) + ' %');
    setTxt('h-agua', agua.toFixed(2));
    setTxt('h-suelo', sueloSeco.toFixed(2));
    var interp = w < 10 ? 'Humedad baja' : (w < 25 ? 'Humedad media' : 'Humedad alta');
    setTxt('h-interpretacion', interp + '. w = ' + w.toFixed(2) + '%');
    window.__datosEnsayo.h = { recipiente: r, humeda: h, seca: s, agua: agua, suelo: sueloSeco, w: w };
}


/** Carga un ejemplo didáctico (muestra 1000 g) y calcula + grafica */
function cargarEjemploGranulometria() {
    // Tamices del ejemplo clásico FLA / práctica UniPamplona
    var ejemploIds = ['3_8in', 'n4', 'n10', 'n20', 'n40', 'n60', 'n100', 'n200'];
    var masas = {
        '3_8in': 15,
        'n4': 45,
        'n10': 120,
        'n20': 150,
        'n40': 180,
        'n60': 140,
        'n100': 110,
        'n200': 90
    };
    document.querySelectorAll('.g-tamiz-opt').forEach(function(cb) {
        cb.checked = ejemploIds.indexOf(cb.value) >= 0;
    });
    if (typeof aplicarTamicesSeleccionados === 'function') aplicarTamicesSeleccionados();
    var total = document.getElementById('g-total');
    if (total) total.value = '1000';
    var fondo = document.getElementById('g-p200');
    if (fondo) fondo.value = '150';
    Object.keys(masas).forEach(function(id) {
        var el = document.getElementById('g-ret-' + id) || document.getElementById('g-m-' + id);
        if (el) el.value = String(masas[id]);
    });
    setTimeout(function() {
        if (typeof calcularGranulometria === 'function') calcularGranulometria();
        if (typeof graficaGranulometria === 'function') graficaGranulometria();
    }, 40);
}

function calcularGranulometria() {
    window.__datosEnsayo = window.__datosEnsayo || {};
    var total = parse('g-total');
    setError('g-error', '');
    if (!total || total <= 0) { setError('g-error', 'Ingresa la masa total'); return; }

    var sieves = getTamicesSeleccionados();
    if (!document.querySelector('.g-ret-input') && sieves.length) {
        aplicarTamicesSeleccionados();
        sieves = getTamicesSeleccionados();
    }
    if (!sieves.length) {
        setError('g-error', 'Elige y aplica al menos un tamiz');
        return;
    }

    var tabla = [];
    var acumMasa = 0;
    var acumPct = 0;
    sieves.forEach(function(sv) {
        var el = document.getElementById('g-ret-' + sv.id);
        var m = el ? (parseFloat(String(el.value).replace(',', '.')) || 0) : 0;
        acumMasa += m;
        var pctRet = (m / total) * 100;
        acumPct += pctRet;
        tabla.push({
            name: sv.name,
            id: sv.id,
            d: sv.d,
            dLabel: sv.d >= 1 ? sv.d.toFixed(2) : sv.d.toFixed(3),
            ret: m,
            pctRet: pctRet,
            pctAcum: acumPct,
            pctPasa: Math.max(0, 100 - acumPct)
        });
    });

    var pass200 = parse('g-p200');
    if (pass200 == null || isNaN(pass200)) {
        pass200 = Math.max(0, total - acumMasa);
    }
    var pctFondo = (pass200 / total) * 100;
    acumPct += pctFondo;
    tabla.push({
        name: 'Fondo',
        id: 'fondo',
        d: 0.001,
        dLabel: '< último',
        ret: pass200,
        pctRet: pctFondo,
        pctAcum: Math.min(100, acumPct),
        pctPasa: 0
    });

    var curva = tabla.filter(function(r) { return r.name !== 'Fondo'; }).map(function(r) {
        return { d: r.d, name: r.name, pasa: r.pctPasa, ret: r.ret, pctRet: r.pctRet, pctAcum: r.pctAcum };
    });

    var ret4 = 0, pass4ret200 = 0;
    tabla.forEach(function(r) {
        if (r.name === 'Fondo') return;
        if (r.d >= 4.75) ret4 += r.ret;
        else if (r.d >= 0.075) pass4ret200 += r.ret;
    });
    var gPct = (ret4 / total) * 100;
    var aPct = (pass4ret200 / total) * 100;
    var fPct = (pass200 / total) * 100;
    var tipo = fPct > 50 ? 'Suelo fino' : aPct >= gPct ? 'Suelo grueso (arena)' : 'Suelo grueso (grava)';

    function diametroParaPasa(pct) {
        var pts = curva.filter(function(p) {
            return p && p.d > 0 && p.pasa != null && !isNaN(p.pasa);
        }).slice().sort(function(a, b) { return b.d - a.d; });
        if (!pts.length) return null;
        if (pts.length === 1) {
            return Math.abs(pts[0].pasa - pct) < 1e-6 ? pts[0].d : null;
        }
        function logInterp(d1, p1, d2, p2, pTarget) {
            if (Math.abs(p1 - p2) < 1e-12) return d1;
            var t = (pTarget - p1) / (p2 - p1);
            var logD = Math.log10(d1) + t * (Math.log10(d2) - Math.log10(d1));
            var d = Math.pow(10, logD);
            if (!isFinite(d) || d <= 0) return null;
            return d;
        }
        for (var k = 0; k < pts.length; k++) {
            if (Math.abs(pts[k].pasa - pct) < 1e-6) return pts[k].d;
        }
        for (var i = 0; i < pts.length - 1; i++) {
            var p1 = pts[i].pasa, p2 = pts[i + 1].pasa;
            var d1 = pts[i].d, d2 = pts[i + 1].d;
            var hi = Math.max(p1, p2), lo = Math.min(p1, p2);
            if (pct <= hi && pct >= lo) return logInterp(d1, p1, d2, p2, pct);
        }
        var maxP = pts[0].pasa, minP = pts[pts.length - 1].pasa;
        pts.forEach(function(p) {
            if (p.pasa > maxP) maxP = p.pasa;
            if (p.pasa < minP) minP = p.pasa;
        });
        if (pct > maxP) {
            return logInterp(pts[0].d, pts[0].pasa, pts[1].d, pts[1].pasa, pct);
        }
        if (pct < minP) {
            var n = pts.length;
            var dExt = logInterp(pts[n - 2].d, pts[n - 2].pasa, pts[n - 1].d, pts[n - 1].pasa, pct);
            if (dExt != null && dExt < 1e-5) dExt = 1e-5;
            return dExt;
        }
        return null;
    }

    var D10 = diametroParaPasa(10);
    var D30 = diametroParaPasa(30);
    var D60 = diametroParaPasa(60);
    var Cu = (D10 && D60 && D10 > 0) ? (D60 / D10) : null;
    var Cc = (D10 && D30 && D60 && D10 > 0) ? ((D30 * D30) / (D10 * D60)) : null;

    function fmtD(v) {
        if (v == null || isNaN(v)) return '—';
        if (v >= 1) return v.toFixed(2);
        if (v >= 0.1) return v.toFixed(3);
        return v.toFixed(4);
    }
    function setTxt(id, val) {
        var el = document.getElementById(id);
        if (el) el.textContent = val;
    }
    setTxt('g-grava', gPct.toFixed(1));
    setTxt('g-arena', aPct.toFixed(1));
    setTxt('g-finos', fPct.toFixed(1));
    setTxt('g-d10', fmtD(D10));
    setTxt('g-d30', fmtD(D30));
    setTxt('g-d60', fmtD(D60));
    setTxt('g-cu', Cu != null ? Cu.toFixed(2) : '—');
    setTxt('g-cc', Cc != null ? Cc.toFixed(2) : '—');
    setTxt('g-tipo', tipo);
    setError('g-error', '');

    window.__datosEnsayo.g = {
        curva: curva,
        filas: curva,
        tabla: tabla,
        total: total,
        gPct: gPct, aPct: aPct, fPct: fPct,
        D10: D10, D30: D30, D60: D60, Cu: Cu, Cc: Cc,
        tipo: tipo,
        tamicesIds: sieves.map(function(s) { return s.id; })
    };
    try { if (typeof graficaGranulometria === 'function') graficaGranulometria(); } catch (eG) {}
}

function calcularLimites() {
    var g1=parse('l-g1'), h1=parse('l-h1'), g2=parse('l-g2'), h2=parse('l-h2'), g3=parse('l-g3'), h3=parse('l-h3'), lp=parse('l-lp');
    setError('l-error', '');
    if (!g1 || !h1 || !g2 || !h2 || !g3 || !h3) { setError('l-error', 'Completa LL'); return; }
    var x=[Math.log(g1),Math.log(g2),Math.log(g3)], y=[h1,h2,h3];
    var n=3, sumX=x.reduce(function(a,b){return a+b;},0), sumY=y.reduce(function(a,b){return a+b;},0);
    var sumXY=x.reduce(function(s,xi,i){return s+xi*y[i];},0), sumX2=x.reduce(function(s,xi){return s+xi*xi;},0);
    var m=(n*sumXY-sumX*sumY)/(n*sumX2-sumX*sumX), b=(sumY-m*sumX)/n;
    var ll=m*Math.log(25)+b;
    document.getElementById('l-ll').textContent = ll.toFixed(1);
    var ip = null, tipo = '—';
    if (lp !== null) {
        ip=ll-lp;
        document.getElementById('l-lpres').textContent = lp.toFixed(1);
        document.getElementById('l-ip').textContent = ip.toFixed(1);
        var lineaA=0.73*(ll-20);
        tipo=(ll<50?(ip>lineaA?'CL':'ML'):(ip>lineaA?'CH':'MH'));
        document.getElementById('l-clasif').textContent = tipo;
        document.getElementById('l-tipo').textContent = tipo;
    } else {
        document.getElementById('l-lpres').textContent = '—';
        document.getElementById('l-ip').textContent = '—';
    }
    window.__datosEnsayo.l = {
        puntos: [{g:g1,h:h1},{g:g2,h:h2},{g:g3,h:h3}],
        m: m, b: b, ll: ll, lp: lp, ip: ip, tipo: tipo
    };
}

function calcularGravedad() {
    var mp=parse('ge-pic'), mps=parse('ge-picsuelo'), mpws=parse('ge-paguasuelo'), mpw=parse('ge-pagua');
    setError('ge-error', '');
    if (!mp || !mps || !mpws || !mpw) { setError('ge-error', 'Completa todos'); return; }
    var ms=mps-mp, denom=ms+mpw-mpws;
    if (denom<=0) { setError('ge-error', 'Revisa datos'); return; }
    var gs=ms/denom;
    document.getElementById('ge-gs').textContent = gs.toFixed(4);
    document.getElementById('ge-ms').textContent = ms.toFixed(2);
    document.getElementById('ge-vs').textContent = (ms/gs).toFixed(2);
    document.getElementById('ge-tipo').textContent = gs<2.65?'Arena/Grava':gs<2.8?'Arcilla':'Especial';
    document.getElementById('ge-rango').textContent = '2.60-2.80 típico';
    window.__datosEnsayo.ge = { gs: gs, ms: ms };
    window.__datosEnsayo = window.__datosEnsayo || {};
    window.__datosEnsayo.gs = window.__datosEnsayo.gs || {};
    window.__datosEnsayo.gs.texto = 'Resultado de Gs calculado el ' + new Date().toLocaleString();

}

function calcularCompactacion() {
    var molde=parse('cp-molde'), vol=parse('cp-vol');
    setError('cp-error', '');
    if (!molde || !vol) { setError('cp-error', 'Datos del molde'); return; }
    var puntos=[];
    for (var i=1;i<=5;i++) {
        var h=parse('cp-h'+i), w=parse('cp-w'+i);
        if (h && w) {
            var dh=(h-molde)/vol, ds=dh/(1+w/100);
            puntos.push({w:w,ds:ds,dh:dh});
        }
    }
    if (puntos.length<3) { setError('cp-error', 'Mínimo 3 puntos'); return; }
    puntos.sort(function(a,b){return a.w-b.w;});
    var max=puntos.reduce(function(best,p){return p.ds>best.ds?p:best;},puntos[0]);
    document.getElementById('cp-wopt').textContent = max.w.toFixed(1)+'%';
    document.getElementById('cp-gdmax').textContent = max.ds.toFixed(3);
    document.getElementById('cp-gdmaxkn').textContent = (max.ds*9.81).toFixed(2);
    document.getElementById('cp-interpretacion').textContent = 'wópt='+max.w.toFixed(1)+'%, γd máx='+max.ds.toFixed(3)+' g/cm³';
    window.__datosEnsayo.cp = { puntos: puntos, max: max };
}

function calcularDensidad() {
    var cono=parse('d-cono'), rest=parse('d-rest'), darena=parse('d-darena'), suelo=parse('d-suelo'), w=parse('d-w');
    setError('d-error', '');
    if (!cono || !rest || !darena || !suelo || w===null) { setError('d-error', 'Completa todos'); return; }
    var vol=(cono-rest)/darena, gh=suelo/vol, gd=gh/(1+w/100);
    document.getElementById('d-vol').textContent = vol.toFixed(2);
    document.getElementById('d-gh').textContent = gh.toFixed(3);
    document.getElementById('d-gd').textContent = gd.toFixed(3)+' g/cm³';
    document.getElementById('d-gdkn').textContent = (gd*9.81).toFixed(2);
    document.getElementById('d-gc').textContent = ((gd/1.80)*100).toFixed(1);
    window.__datosEnsayo.d = { vol: vol, gh: gh, gd: gd, w: w, gc: (gd/1.80)*100 };
}

function clasificarSUCS() {
    var p200=parse('c-p200'), ll=parse('c-ll'), ip=parse('c-ip'), p4=parse('c-p4');
    setError('c-error', '');
    if (!p200) { setError('c-error', 'Ingresa % #200'); return; }
    var simbolo, tipo, clasif, desc;
    if (p200<50) {
        simbolo = p4!==null && p4>50 ? (p200<5?'GW':'GP') : (p200<5?'SW':'SP');
        tipo = p4!==null && p4>50 ? 'Grava' : 'Arena';
        clasif = p200<5?'Bien graduada':'Mal graduada';
        desc = tipo + ' ' + clasif;
    } else {
        if (!ll || !ip) { setError('c-error', 'Req LL e IP'); return; }
        var lineaA=0.73*(ll-20);
        simbolo = ll<50 ? (ip>lineaA?'CL':'ML') : (ip>lineaA?'CH':'MH');
        tipo = ll<50 ? (ip>lineaA?'Arcilla':'Limo') : (ip>lineaA?'Arcilla grasa':'Limo elástico');
        clasif = simbolo;
        desc = tipo + ' (IP='+ip.toFixed(1)+', LL='+ll.toFixed(1)+')';
    }
    document.getElementById('c-grupo').textContent = simbolo;
    document.getElementById('c-sim').textContent = simbolo;
    document.getElementById('c-tipo').textContent = tipo;
    document.getElementById('c-clasif').textContent = clasif;
    document.getElementById('c-num').textContent = desc;
    window.__datosEnsayo.c = { p200: p200, ll: ll, ip: ip, p4: p4, simbolo: simbolo };
    window.__datosEnsayo = window.__datosEnsayo || {};
    var resEl = document.getElementById('cl-resultado') || document.getElementById('sucs-resultado');
    var txt = resEl ? resEl.textContent : 'Clasificación realizada';
    window.__datosEnsayo.cl = { texto: txt };

}

function calcularPermeabilidad() {
    var vol=parse('p-vol'), t=parse('p-t'), a=parse('p-a'), l=parse('p-l'), h=parse('p-h');
    setError('p-error', '');
    if (!vol || !t || !a || !l || !h) { setError('p-error', 'Completa todos'); return; }
    if (t<=0 || a<=0 || l<=0 || h<=0) { setError('p-error', 'Valores > 0'); return; }
    var q=vol/t, i=h/l, k=(q*l)/(a*h);
    document.getElementById('p-k').textContent = k.toExponential(4)+' cm/s';
    document.getElementById('p-q').textContent = q.toFixed(4);
    document.getElementById('p-i').textContent = i.toFixed(4);
    document.getElementById('p-v').textContent = (q/a).toFixed(6);
    document.getElementById('p-tipo').textContent = k>0.01?'Grava':k>0.0001?'Arena':k>0.000001?'Limo':'Arcilla';
    window.__datosEnsayo.p = { q: q, i: i, k: k, v: q/a };
    window.__datosEnsayo = window.__datosEnsayo || {};
    window.__datosEnsayo.k = window.__datosEnsayo.k || {};
    window.__datosEnsayo.k.texto = 'Resultado de k calculado el ' + new Date().toLocaleString();

}

// =========================================
// GRÁFICAS DE ENSAYOS (canvas)
// =========================================

function _prepCanvas(id, hintId, okMsg) {
    var canvas = document.getElementById(id);
    if (!canvas) return null;
    var ctx, cssW, cssH;
    // Tamaño real en pantalla (ancho y alto) × devicePixelRatio: sin estirar ni aplastar el dibujo
    var gH = window.GeoCurvas ? GeoCurvas.hidpi(canvas, { minW: 560 }) : null;
    if (gH) { ctx = gH.ctx; cssW = gH.w; cssH = gH.h; }
    else {
        ctx = canvas.getContext('2d');
        var dpr = window.devicePixelRatio || 1;
        cssW = canvas.clientWidth || 640;
        cssH = 360;
        canvas.width = Math.floor(cssW * dpr);
        canvas.height = Math.floor(cssH * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    ctx.fillStyle = '#0B1220';
    ctx.fillRect(0, 0, cssW, cssH);
    if (hintId) {
        var h = document.getElementById(hintId);
        if (h) h.textContent = okMsg || 'Gráfica generada.';
    }
    return { ctx: ctx, w: cssW, h: cssH };
}

function _axes(ctx, pad, w, h, title) {
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad.l, pad.t);
    ctx.lineTo(pad.l, h - pad.b);
    ctx.lineTo(w - pad.r, h - pad.b);
    ctx.stroke();
    if (title) {
        ctx.fillStyle = '#ffcc00';
        ctx.font = 'bold 14px Arial';
        ctx.textAlign = 'center';
        ctx.fillText(title, w / 2, 22);
    }
}

/* Rejilla con etiquetas para las gráficas XY de Suelos II (0 → máx en ambos ejes). */
function _rejillaMS2(ctx, ox, oy, gx, gy, maxX, maxY, fx, fy) {
    ctx.save();
    ctx.lineWidth = 1;
    ctx.font = '11px sans-serif';
    // pasos «redondos» (1, 2, 2.5, 5 × 10ⁿ) para las marcas de los ejes
    function paso(max) {
        var raw = max / 5, mag = Math.pow(10, Math.floor(Math.log10(raw)));
        var opts = [1, 2, 2.5, 5, 10];
        for (var k = 0; k < opts.length; k++) if (opts[k] * mag >= raw) return opts[k] * mag;
        return 10 * mag;
    }
    function dec(st) { return st >= 1 ? 0 : Math.min(4, Math.ceil(-Math.log10(st) + 0.001)); }
    var sxp = paso(maxX), syp = paso(maxY), xv, yv;
    ctx.strokeStyle = 'rgba(148,163,184,0.12)';
    ctx.fillStyle = '#94A3B8';
    for (xv = 0; xv <= maxX + 1e-9; xv += sxp) {
        var px = ox + (gx - ox) * xv / maxX;
        ctx.beginPath(); ctx.moveTo(px, gy); ctx.lineTo(px, oy); ctx.stroke();
        ctx.textAlign = 'center'; ctx.fillText(fx ? fx(xv, dec(sxp)) : xv.toFixed(dec(sxp)), px, oy + 16);
    }
    for (yv = 0; yv <= maxY + 1e-9; yv += syp) {
        var py = oy - (oy - gy) * yv / maxY;
        ctx.beginPath(); ctx.moveTo(ox, py); ctx.lineTo(gx, py); ctx.stroke();
        ctx.textAlign = 'right'; ctx.fillText(fy ? fy(yv, dec(syp)) : yv.toFixed(dec(syp)), ox - 6, py + 4);
    }
    ctx.strokeStyle = '#64748B'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(ox, gy); ctx.lineTo(ox, oy); ctx.lineTo(gx, oy); ctx.stroke();
    ctx.restore();
}

/* Camino de una curva densa {x, y} con uniones redondeadas. */
function _trazoMS2(ctx, pts, sx, sy) {
    if (window.GeoCurvas) { GeoCurvas.trace(ctx, pts, sx, sy); return; }
    ctx.beginPath();
    pts.forEach(function(p, i) { if (i) ctx.lineTo(sx(p.x), sy(p.y)); else ctx.moveTo(sx(p.x), sy(p.y)); });
}

function _barChart(canvasId, hintId, labels, values, title, unit) {
    var g = _prepCanvas(canvasId, hintId);
    if (!g) return;
    var ctx = g.ctx, w = g.w, h = g.h;
    var pad = { l: 55, r: 20, t: 40, b: 50 };
    _axes(ctx, pad, w, h, title);
    var maxV = Math.max.apply(null, values) * 1.2 || 1;
    var n = values.length;
    var gap = 16;
    var barW = (w - pad.l - pad.r - gap * (n + 1)) / n;
    values.forEach(function(v, i) {
        var x = pad.l + gap + i * (barW + gap);
        var bh = ((h - pad.t - pad.b) * v) / maxV;
        var y = h - pad.b - bh;
        ctx.fillStyle = i % 2 === 0 ? '#ffcc00' : '#08783a';
        ctx.fillRect(x, y, barW, bh);
        ctx.fillStyle = '#fff';
        ctx.font = '12px Arial';
        ctx.textAlign = 'center';
        ctx.fillText(v.toFixed(2) + (unit || ''), x + barW / 2, y - 6);
        ctx.fillStyle = '#b9c8c0';
        ctx.fillText(labels[i], x + barW / 2, h - pad.b + 18);
    });
}

function graficaHumedad() {
    var d = window.__datosEnsayo && window.__datosEnsayo.h;
    if (!d) {
        var hint = document.getElementById('hint-humedad');
        if (hint) hint.textContent = 'Primero pulsa CALCULAR.';
        return;
    }
    _barChart('canvas-humedad', 'hint-humedad',
        ['Agua (g)', 'Suelo seco (g)', 'w (%)'],
        [d.agua, d.suelo, d.w],
        'Composición de la muestra', '');
}

function graficaGranulometria() {
    var d = window.__datosEnsayo && window.__datosEnsayo.g;
    var series = (d && (d.curva || d.filas)) || [];
    if (!d || !series.length) {
        var h0 = document.getElementById('hint-granulo');
        if (h0) h0.textContent = 'Primero carga valores (o usa VALORES DE EJEMPLO) y pulsa CALCULAR.';
        return;
    }
    var g = (typeof _prepCanvas === 'function') ? _prepCanvas('canvas-granulo', 'hint-granulo') : null;
    if (!g) {
        var cv = document.getElementById('canvas-granulo');
        if (!cv) return;
        var ctx0 = cv.getContext('2d');
        var rect = cv.getBoundingClientRect();
        var W = Math.max(640, Math.floor(rect.width || 900));
        var H = 520;
        var ratio = window.devicePixelRatio || 1;
        cv.width = W * ratio; cv.height = H * ratio;
        cv.style.width = W + 'px'; cv.style.height = H + 'px';
        ctx0.setTransform(ratio, 0, 0, ratio, 0, 0);
        g = { ctx: ctx0, w: W, h: H };
    }
    var ctx = g.ctx, w = g.w, h = g.h;
    var pad = { t: 48, r: 28, b: 62, l: 64 };
    var plotW = w - pad.l - pad.r;
    var plotH = h - pad.t - pad.b;

    // Fondo oscuro GeoMetrics
    var bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#0B1220');
    bg.addColorStop(1, '#0F172A');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Panel de gráfica
    roundRect(ctx, pad.l - 8, pad.t - 12, plotW + 16, plotH + 24, 14, 'rgba(21,31,50,0.95)', '#2B3A50');

    var dMax = 100, dMin = 0.01;
    function xOf(diam) {
        var ld = Math.log10(Math.max(dMin, Math.min(dMax, diam)));
        var l0 = Math.log10(dMin), l1 = Math.log10(dMax);
        return pad.l + plotW * ((l1 - ld) / (l1 - l0)); // mayor diámetro a la izquierda (estilo papel log)
    }
    function yOf(pasa) {
        return pad.t + plotH * (1 - Math.max(0, Math.min(100, pasa)) / 100);
    }

    // Rejilla horizontal
    for (var p = 0; p <= 100; p += 5) {
        var yy = yOf(p);
        var major = (p % 10 === 0);
        ctx.strokeStyle = major ? 'rgba(148,163,184,0.28)' : 'rgba(100,116,139,0.12)';
        ctx.lineWidth = major ? 1 : 0.6;
        ctx.beginPath();
        ctx.moveTo(pad.l, yy);
        ctx.lineTo(pad.l + plotW, yy);
        ctx.stroke();
        if (major) {
            ctx.fillStyle = '#94A3B8';
            ctx.font = '600 11px Inter, system-ui, sans-serif';
            ctx.textAlign = 'right';
            ctx.textBaseline = 'middle';
            ctx.fillText(String(p), pad.l - 10, yy);
        }
    }

    // Rejilla vertical log
    var decades = [100, 10, 1, 0.1, 0.01];
    decades.forEach(function(dec) {
        for (var m = 1; m <= 9; m++) {
            var diam = m * dec;
            if (diam > dMax + 1e-9 || diam < dMin - 1e-9) continue;
            var xx = xOf(diam);
            var isDecade = (m === 1);
            ctx.strokeStyle = isDecade ? 'rgba(148,163,184,0.35)' : 'rgba(100,116,139,0.14)';
            ctx.lineWidth = isDecade ? 1.1 : 0.55;
            ctx.beginPath();
            ctx.moveTo(xx, pad.t);
            ctx.lineTo(xx, pad.t + plotH);
            ctx.stroke();
        }
    });

    // Ejes
    ctx.strokeStyle = '#64748B';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(pad.l, pad.t);
    ctx.lineTo(pad.l, pad.t + plotH);
    ctx.lineTo(pad.l + plotW, pad.t + plotH);
    ctx.stroke();

    // Etiquetas X
    var xLabels = [
        { d: 100, t: '100' }, { d: 10, t: '10' }, { d: 1, t: '1' },
        { d: 0.1, t: '0,1' }, { d: 0.075, t: '#200' }, { d: 0.01, t: '0,01' }
    ];
    ctx.fillStyle = '#CBD5E1';
    ctx.font = '600 11px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    xLabels.forEach(function(lb) {
        ctx.fillText(lb.t, xOf(lb.d), pad.t + plotH + 10);
    });
    ctx.fillStyle = '#E2E8F0';
    ctx.font = '700 12px Inter, system-ui, sans-serif';
    ctx.fillText('Diámetro del tamiz (mm) — escala logarítmica', pad.l + plotW / 2, h - 22);

    // Etiqueta Y
    ctx.save();
    ctx.translate(18, pad.t + plotH / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = '#E2E8F0';
    ctx.font = '700 12px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('% que pasa', 0, 0);
    ctx.restore();

    // Título
    ctx.fillStyle = '#F1F5F9';
    ctx.font = '800 15px Inter, system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText('Curva granulométrica', pad.l, pad.t - 18);
    ctx.fillStyle = '#64748B';
    ctx.font = '600 11px Inter, system-ui, sans-serif';
    ctx.fillText('Hasta tamiz N.º 200 (0,075 mm)', pad.l + 210, pad.t - 18);

    // Puntos (solo hasta #200)
    var pts = [];
    series.forEach(function(f) {
        if (!f || f.d == null || f.pasa == null) return;
        if (f.d < 0.075 - 1e-9) return; // no graficar fondo
        pts.push({ d: f.d, pasa: f.pasa, name: f.name || '' });
    });
    pts.sort(function(a, b) { return b.d - a.d; });

    /* Curva suave en el espacio del papel (log d, % pasa): interpolación
       monótona que pasa por cada tamiz, nunca sube al disminuir el tamaño
       ni se sale de 0–100 %. */
    function curvaSuaveXY(arr) {
        var base = arr.map(function(p) { return { x: Math.log10(Math.max(dMin, p.d)), y: p.pasa }; });
        var dense = window.GeoCurvas ? GeoCurvas.monotone(base, { total: 260, ymin: 0, ymax: 100 }) : base;
        return dense.map(function(p) { return { x: xOf(Math.pow(10, p.x)), y: yOf(p.y) }; });
    }

    if (pts.length) {
        var smooth = curvaSuaveXY(pts);
        // Relleno bajo la curva
        ctx.beginPath();
        smooth.forEach(function(pt, i) {
            if (i === 0) ctx.moveTo(pt.x, pt.y);
            else ctx.lineTo(pt.x, pt.y);
        });
        ctx.lineTo(smooth[smooth.length - 1].x, pad.t + plotH);
        ctx.lineTo(smooth[0].x, pad.t + plotH);
        ctx.closePath();
        var fill = ctx.createLinearGradient(0, pad.t, 0, pad.t + plotH);
        fill.addColorStop(0, 'rgba(59,130,246,0.28)');
        fill.addColorStop(1, 'rgba(45,212,191,0.04)');
        ctx.fillStyle = fill;
        ctx.fill();

        // Línea
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 2.8;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.shadowColor = 'rgba(56,189,248,0.45)';
        ctx.shadowBlur = 10;
        ctx.beginPath();
        smooth.forEach(function(pt, i) {
            if (i === 0) ctx.moveTo(pt.x, pt.y);
            else ctx.lineTo(pt.x, pt.y);
        });
        ctx.stroke();
        ctx.shadowBlur = 0;

        // Puntos
        pts.forEach(function(p, idx) {
            var x = xOf(p.d), y = yOf(p.pasa);
            var esUltimo = idx === pts.length - 1;
            ctx.beginPath();
            ctx.arc(x, y, esUltimo ? 6.5 : 5.2, 0, Math.PI * 2);
            ctx.fillStyle = esUltimo ? '#2DD4BF' : '#0B1220';
            ctx.fill();
            ctx.strokeStyle = esUltimo ? '#5EEAD4' : '#38BDF8';
            ctx.lineWidth = 2;
            ctx.stroke();
        });
    }

    // Marcadores D10 D30 D60
    function markD(val, label, color) {
        if (val == null || !(val > 0)) return;
        var x = xOf(val);
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(x, pad.t);
        ctx.lineTo(x, pad.t + plotH);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = color;
        ctx.font = '700 10px Inter, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(label, x, pad.t - 2);
    }
    markD(d.D10, 'D₁₀', '#FBBF24');
    markD(d.D30, 'D₃₀', '#A78BFA');
    markD(d.D60, 'D₆₀', '#FB7185');

    // Leyenda
    var lx = pad.l + plotW - 168, ly = pad.t + 12;
    roundRect(ctx, lx, ly, 156, 72, 10, 'rgba(11,18,32,0.88)', '#2B3A50');
    ctx.fillStyle = '#E2E8F0';
    ctx.font = '700 11px Inter, system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('% que pasa', lx + 14, ly + 18);
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(lx + 14, ly + 34);
    ctx.lineTo(lx + 40, ly + 34);
    ctx.stroke();
    ctx.fillStyle = '#94A3B8';
    ctx.font = '600 10px Inter, system-ui, sans-serif';
    ctx.fillText('Curva suavizada', lx + 46, ly + 37);
    if (d.Cu != null) {
        ctx.fillStyle = '#CBD5E1';
        ctx.fillText('Cu = ' + (Number(d.Cu).toFixed(2)) + (d.Cc != null ? '   Cc = ' + Number(d.Cc).toFixed(2) : ''), lx + 14, ly + 56);
    }

    try {
        window.__graficaGenerada = window.__graficaGenerada || {};
        window.__graficaGenerada['canvas-granulo'] = true;
        window.__graficaGenerada['granulometria'] = true;
    } catch (eG) {}
    var hintEl = document.getElementById('hint-granulo');
    if (hintEl) {
        var msg = 'Papel logarítmico · último punto #200 (0,075 mm)';
        if (d.D10) msg += ' · D10=' + Number(d.D10).toFixed(3) + ' mm';
        if (d.D30) msg += ' · D30=' + Number(d.D30).toFixed(3) + ' mm';
        if (d.D60) msg += ' · D60=' + Number(d.D60).toFixed(3) + ' mm';
        hintEl.textContent = msg;
    }

    function roundRect(ctx, x, y, w, h, r, fill, stroke) {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
        if (fill) { ctx.fillStyle = fill; ctx.fill(); }
        if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); }
    }
}

function graficaLimites() {
    var d = window.__datosEnsayo && window.__datosEnsayo.l;
    if (!d) {
        var hint = document.getElementById('hint-limites');
        if (hint) hint.textContent = 'Primero pulsa CALCULAR.';
        return;
    }
    var g = _prepCanvas('canvas-limites', 'hint-limites');
    if (!g) return;
    var ctx = g.ctx, w = g.w, h = g.h;
    // Left: flow curve, Right: plasticity chart
    var mid = w / 2;
    ctx.strokeStyle = 'rgba(255,255,255,0.15)';
    ctx.beginPath(); ctx.moveTo(mid, 30); ctx.lineTo(mid, h - 20); ctx.stroke();

    // Flow curve
    ctx.fillStyle = '#ffcc00';
    ctx.font = 'bold 12px Arial';
    ctx.textAlign = 'center';
    ctx.fillText('Curva de fluidez', mid / 2, 22);
    var pad = { l: 45, r: mid + 10, t: 40, b: 40 };
    var gs = d.puntos.map(function(p){ return p.g; });
    var hs = d.puntos.map(function(p){ return p.h; });
    var minG = Math.min.apply(null, gs.concat([15]));
    var maxG = Math.max.apply(null, gs.concat([40]));
    var minH = Math.min.apply(null, hs) - 2;
    var maxH = Math.max.apply(null, hs) + 2;
    function xG(gv) {
        return 45 + ((Math.log(gv) - Math.log(minG)) / (Math.log(maxG) - Math.log(minG))) * (mid - 65);
    }
    function yH(hv) {
        return h - 40 - ((hv - minH) / (maxH - minH)) * (h - 80);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.moveTo(45, 40); ctx.lineTo(45, h - 40); ctx.lineTo(mid - 20, h - 40); ctx.stroke();
    ctx.strokeStyle = '#ffcc00';
    ctx.lineWidth = 2;
    ctx.beginPath();
    // regression line
    for (var gi = minG; gi <= maxG; gi += 0.5) {
        var hh = d.m * Math.log(gi) + d.b;
        var xx = xG(gi), yy = yH(hh);
        if (gi === minG) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
    }
    ctx.stroke();
    ctx.fillStyle = '#08783a';
    d.puntos.forEach(function(p) {
        ctx.beginPath();
        ctx.arc(xG(p.g), yH(p.h), 5, 0, Math.PI * 2);
        ctx.fill();
    });
    // LL at 25 blows
    ctx.fillStyle = '#ffcc00';
    ctx.beginPath();
    ctx.arc(xG(25), yH(d.ll), 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = '11px Arial';
    ctx.fillText('LL=' + d.ll.toFixed(1) + '%', xG(25), yH(d.ll) - 10);

    // Plasticity chart
    ctx.fillStyle = '#ffcc00';
    ctx.font = 'bold 12px Arial';
    ctx.fillText('Carta de plasticidad', mid + (w - mid) / 2, 22);
    var pl = { l: mid + 40, r: 20, t: 40, b: 40 };
    var plotW = w - pl.l - pl.r, plotH = h - pl.t - pl.b;
    function xLL(ll) { return pl.l + (Math.min(Math.max(ll, 0), 100) / 100) * plotW; }
    function yIP(ip) { return pl.t + plotH - (Math.min(Math.max(ip, 0), 60) / 60) * plotH; }
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.strokeRect(pl.l, pl.t, plotW, plotH);
    // Line A
    ctx.strokeStyle = '#4af';
    ctx.beginPath();
    ctx.moveTo(xLL(20), yIP(0));
    ctx.lineTo(xLL(100), yIP(0.73 * 80));
    ctx.stroke();
    ctx.fillStyle = '#4af';
    ctx.font = '10px Arial';
    ctx.fillText('Línea A', xLL(70), yIP(0.73 * 50) - 6);
    if (d.ll != null && d.ip != null) {
        ctx.fillStyle = '#ffcc00';
        ctx.beginPath();
        ctx.arc(xLL(d.ll), yIP(d.ip), 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillText(d.tipo || '', xLL(d.ll) + 10, yIP(d.ip));
    }
    ctx.fillStyle = '#b9c8c0';
    ctx.font = '10px Arial';
    ctx.fillText('LL', mid + (w - mid) / 2, h - 12);
}

function graficaGravedad() {
    var d = window.__datosEnsayo && window.__datosEnsayo.ge;
    if (!d) {
        var hint = document.getElementById('hint-gravedad');
        if (hint) hint.textContent = 'Primero pulsa CALCULAR.';
        return;
    }
    _barChart('canvas-gravedad', 'hint-gravedad',
        ['Tu Gs', 'Arena típ. 2.65', 'Arcilla típ. 2.75'],
        [d.gs, 2.65, 2.75],
        'Gravedad específica comparada', '');
}

function graficaCompactacion() {
    var d = window.__datosEnsayo && window.__datosEnsayo.cp;
    if (!d || !d.puntos) {
        var hint = document.getElementById('hint-proctor');
        if (hint) hint.textContent = 'Primero pulsa CALCULAR.';
        return;
    }
    var canvas = document.getElementById('canvas-proctor');
    if (!canvas) return;
    var ctx, w, h;
    var gP = window.GeoCurvas ? GeoCurvas.hidpi(canvas, { minW: 640 }) : null;
    if (gP) { ctx = gP.ctx; w = gP.w; h = gP.h; }
    else {
        ctx = canvas.getContext('2d');
        var dpr = window.devicePixelRatio || 1;
        var cssW = Math.max(canvas.clientWidth || 720, 640);
        var cssH = 480;
        canvas.width = Math.floor(cssW * dpr);
        canvas.height = Math.floor(cssH * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        w = cssW; h = cssH;
    }

    // Plantilla tipo papel milimetrado
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = '#333';
    ctx.font = 'bold 16px Arial';
    ctx.textAlign = 'center';
    ctx.fillText('CURVA DE COMPACTACIÓN', w / 2, 22);

    var pad = { l: 70, r: 24, t: 48, b: 55 };
    var plotW = w - pad.l - pad.r;
    var plotH = h - pad.t - pad.b;

    var pts = d.puntos.slice().sort(function(a, b) { return a.w - b.w; });
    // Escala X: humedad (plantilla 0–12, se amplía si hace falta)
    // Escala X ajustada a las lecturas (±2 %) para que la campana se lea bien
    var wsAll = pts.map(function(p) { return p.w; });
    var minW = Math.max(0, Math.floor(Math.min.apply(null, wsAll)) - 2);
    var maxW = Math.ceil(Math.max.apply(null, wsAll)) + 2;
    if (maxW - minW < 6) maxW = minW + 6;

    // Escala Y: densidad seca típica 1.0–2.2 g/cm³; se ajusta a los datos
    var dsVals = pts.map(function(p) { return p.ds; });
    if (d.max) dsVals.push(d.max.ds);
    var dsMinData = Math.min.apply(null, dsVals);
    var dsMaxData = Math.max.apply(null, dsVals);
    // Si el valor es absurdo (> 3.5 g/cm³), probable error de unidades de volumen
    var minD, maxD;
    if (dsMaxData > 3.5) {
        // Escala automática con margen, pero etiquetas limitadas
        minD = Math.max(0, Math.floor(dsMinData * 0.9 * 10) / 10);
        maxD = Math.ceil(dsMaxData * 1.05 * 10) / 10;
        if (maxD <= minD) maxD = minD + 1;
    } else {
        // Escala Y ajustada a los datos (margen 0,05 g/cm³, rango mínimo 0,25)
        minD = Math.floor((dsMinData - 0.05) * 20) / 20;
        maxD = Math.ceil((dsMaxData + 0.05) * 20) / 20;
        if (maxD - minD < 0.25) { var midD = (maxD + minD) / 2; minD = Math.floor((midD - 0.125) * 20) / 20; maxD = minD + 0.25; }
    }

    function xW(wv) { return pad.l + ((wv - minW) / (maxW - minW)) * plotW; }
    function yD(dv) { return pad.t + plotH - ((dv - minD) / (maxD - minD)) * plotH; }

    // Marco
    ctx.strokeStyle = '#222';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(pad.l, pad.t, plotW, plotH);

    // Rejilla fina y gruesa (como plantilla)
    var stepW = 0.5, stepD = 0.05;
    for (var ww = minW; ww <= maxW + 1e-9; ww += stepW) {
        var xx = xW(ww);
        var major = Math.abs(ww - Math.round(ww)) < 1e-6;
        ctx.strokeStyle = major ? '#999' : '#d8d8d8';
        ctx.lineWidth = major ? 0.8 : 0.4;
        ctx.beginPath();
        ctx.moveTo(xx, pad.t);
        ctx.lineTo(xx, pad.t + plotH);
        ctx.stroke();
    }
    // Rejilla Y: paso fino adaptado al rango
    var rangeD = maxD - minD;
    stepD = rangeD > 5 ? 0.5 : (rangeD > 2 ? 0.1 : 0.05);
    var stepDMajor = rangeD > 5 ? 1 : (rangeD > 2 ? 0.2 : 0.1);
    var dStart = Math.floor(minD / stepD) * stepD;
    for (var dd = dStart; dd <= maxD + 1e-9; dd += stepD) {
        var dv2 = Math.round(dd / stepD) * stepD;
        var yy = yD(dv2);
        if (yy < pad.t - 1 || yy > pad.t + plotH + 1) continue;
        var majorD = Math.abs(dv2 / stepDMajor - Math.round(dv2 / stepDMajor)) < 1e-6;
        ctx.strokeStyle = majorD ? '#999' : '#e0e0e0';
        ctx.lineWidth = majorD ? 0.75 : 0.35;
        ctx.beginPath();
        ctx.moveTo(pad.l, yy);
        ctx.lineTo(pad.l + plotW, yy);
        ctx.stroke();
    }

    // Etiquetas ejes
    ctx.fillStyle = '#222';
    ctx.font = '11px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (var wi = Math.ceil(minW); wi <= maxW; wi++) {
        ctx.fillText(wi.toFixed(2).replace('.', ','), xW(wi), pad.t + plotH + 6);
    }
    ctx.font = 'bold 12px Arial';
    ctx.fillText('Contenido de humedad w%', pad.l + plotW / 2, h - 20);

    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.font = '11px Arial';
    // Etiquetas Y limpias: máximo ~8 valores (evita amontonamiento)
    var nLabels = 7;
    var stepLabel = (maxD - minD) / nLabels;
    // redondear step a 0.05 / 0.1 / 0.2 / 0.5 / 1
    var nice = [0.05, 0.1, 0.2, 0.25, 0.5, 1, 2, 5, 10];
    var stepY = nice[nice.length - 1];
    for (var ni = 0; ni < nice.length; ni++) {
        if (nice[ni] >= stepLabel * 0.9) { stepY = nice[ni]; break; }
    }
    var y0 = Math.ceil(minD / stepY) * stepY;
    for (var di = y0; di <= maxD + 1e-9; di += stepY) {
        // evitar error de coma flotante
        var dv = Math.round(di / stepY) * stepY;
        var txt = (stepY >= 1) ? dv.toFixed(0) : (stepY >= 0.1 ? dv.toFixed(2) : dv.toFixed(3));
        ctx.fillText(txt.replace('.', ','), pad.l - 8, yD(dv));
    }
    ctx.save();
    ctx.translate(16, pad.t + plotH / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.font = 'bold 12px Arial';
    ctx.textAlign = 'center';
    ctx.fillText('Densidad seca gr/cm³', 0, 0);
    ctx.restore();

    // Curva suave: interpolación monótona por los puntos medidos.
    // El máximo medido (wópt, γd máx) sigue siendo la cima de la curva.
    if (pts.length >= 2) {
        var curvaP = pts.map(function(p) { return { x: p.w, y: p.ds }; });
        var densa = window.GeoCurvas ? GeoCurvas.monotone(curvaP, { total: 240 }) : curvaP;
        ctx.strokeStyle = '#111';
        ctx.lineWidth = 2.2;
        if (window.GeoCurvas) GeoCurvas.trace(ctx, densa, xW, yD);
        else { ctx.beginPath(); densa.forEach(function(p, i) { if (i === 0) ctx.moveTo(xW(p.x), yD(p.y)); else ctx.lineTo(xW(p.x), yD(p.y)); }); }
        ctx.stroke();
    }
    pts.forEach(function(p) {
        ctx.beginPath();
        ctx.arc(xW(p.w), yD(p.ds), 5, 0, Math.PI * 2);
        ctx.fillStyle = '#fff';
        ctx.fill();
        ctx.strokeStyle = '#111';
        ctx.lineWidth = 1.5;
        ctx.stroke();
    });
    if (d.max) {
        ctx.beginPath();
        ctx.arc(xW(d.max.w), yD(d.max.ds), 7, 0, Math.PI * 2);
        ctx.fillStyle = '#c9a227';
        ctx.fill();
        ctx.strokeStyle = '#111';
        ctx.stroke();
        ctx.fillStyle = '#111';
        ctx.font = '12px Arial';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'bottom';
        ctx.fillText('wópt = ' + d.max.w.toFixed(1) + ' %   γd,máx = ' + d.max.ds.toFixed(3) + ' g/cm³',
            Math.min(xW(d.max.w) + 10, pad.l + plotW - 200), yD(d.max.ds) - 8);
    }

    try {
        window.__graficaGenerada = window.__graficaGenerada || {};
        window.__graficaGenerada['canvas-proctor'] = true;
        window.__graficaGenerada['compactacion'] = true;
    } catch (e) {}
    var hint = document.getElementById('hint-proctor');
    if (hint) hint.textContent = 'Curva de compactación generada.';
}

function graficaDensidad() {
    var d = window.__datosEnsayo && window.__datosEnsayo.d;
    if (!d) {
        var hint = document.getElementById('hint-densidad');
        if (hint) hint.textContent = 'Primero pulsa CALCULAR.';
        return;
    }
    _barChart('canvas-densidad', 'hint-densidad',
        ['γhúmeda', 'γseca', 'Ref. 1.80', 'GC %'],
        [d.gh, d.gd, 1.80, d.gc],
        'Densidades de campo', '');
}

function graficaClasificacion() {
    var d = window.__datosEnsayo && window.__datosEnsayo.c;
    if (!d) {
        var hint = document.getElementById('hint-sucs');
        if (hint) hint.textContent = 'Primero pulsa CLASIFICAR.';
        return;
    }
    var g = _prepCanvas('canvas-sucs', 'hint-sucs');
    if (!g) return;
    var ctx = g.ctx, w = g.w, h = g.h;
    var pad = { l: 55, r: 20, t: 40, b: 50 };
    _axes(ctx, pad, w, h, 'Carta de plasticidad SUCS — ' + (d.simbolo || ''));
    var plotW = w - pad.l - pad.r, plotH = h - pad.t - pad.b;
    function xLL(ll) { return pad.l + (Math.min(Math.max(ll || 0, 0), 100) / 100) * plotW; }
    function yIP(ip) { return pad.t + plotH - (Math.min(Math.max(ip || 0, 0), 60) / 60) * plotH; }
    // zones labels
    ctx.fillStyle = 'rgba(255,204,0,0.08)';
    ctx.fillRect(xLL(50), yIP(60), xLL(100) - xLL(50), yIP(0) - yIP(60));
    ctx.strokeStyle = '#4af';
    ctx.beginPath();
    ctx.moveTo(xLL(20), yIP(0));
    ctx.lineTo(xLL(100), yIP(0.73 * 80));
    ctx.stroke();
    ctx.fillStyle = '#4af';
    ctx.font = '11px Arial';
    ctx.fillText('Línea A', xLL(75), yIP(40));
    ctx.fillStyle = '#b9c8c0';
    ctx.fillText('CL / CH', xLL(60), yIP(35));
    ctx.fillText('ML / MH', xLL(60), yIP(10));
    if (d.ll != null && d.ip != null) {
        ctx.fillStyle = '#ffcc00';
        ctx.beginPath();
        ctx.arc(xLL(d.ll), yIP(d.ip), 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.font = 'bold 13px Arial';
        ctx.fillText(d.simbolo, xLL(d.ll) + 12, yIP(d.ip) + 4);
    } else {
        ctx.fillStyle = '#b9c8c0';
        ctx.font = '13px Arial';
        ctx.textAlign = 'center';
        ctx.fillText('Suelo grueso: ' + (d.simbolo || '') + ' (sin carta de plasticidad)', w / 2, h / 2);
    }
    ctx.fillStyle = '#b9c8c0';
    ctx.textAlign = 'center';
    ctx.fillText('Límite líquido LL (%)', w / 2, h - 12);
}

function graficaPermeabilidad() {
    var d = window.__datosEnsayo && window.__datosEnsayo.p;
    if (!d) {
        var hint = document.getElementById('hint-perm');
        if (hint) hint.textContent = 'Primero pulsa CALCULAR.';
        return;
    }
    var g = _prepCanvas('canvas-perm', 'hint-perm');
    if (!g) return;
    var ctx = g.ctx, w = g.w, h = g.h;
    var pad = { l: 55, r: 20, t: 40, b: 50 };
    _axes(ctx, pad, w, h, 'Ley de Darcy: v = k · i');
    // line from 0 to 2*i
    var iMax = Math.max(d.i * 2, 0.1);
    var vMax = d.k * iMax * 1.1;
    function xI(ii) { return pad.l + (ii / iMax) * (w - pad.l - pad.r); }
    function yV(vv) { return h - pad.b - (vv / (vMax || 1)) * (h - pad.t - pad.b); }
    ctx.strokeStyle = '#ffcc00';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(xI(0), yV(0));
    ctx.lineTo(xI(iMax), yV(d.k * iMax));
    ctx.stroke();
    ctx.fillStyle = '#08783a';
    ctx.beginPath();
    ctx.arc(xI(d.i), yV(d.v), 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffcc00';
    ctx.font = '12px Arial';
    ctx.textAlign = 'left';
    ctx.fillText('Punto de ensayo: i=' + d.i.toFixed(3) + ', v=' + d.v.toExponential(2), xI(d.i) + 10, yV(d.v) - 10);
    ctx.fillText('k = ' + d.k.toExponential(3) + ' cm/s', pad.l + 10, pad.t + 20);
    ctx.fillStyle = '#b9c8c0';
    ctx.textAlign = 'center';
    ctx.fillText('Gradiente hidráulico i', w / 2, h - 12);
}

// =========================================
// SIMULADORES - MS1
// =========================================
// =========================================
// SIMULADORES - MS1
// =========================================

function inicializarSimuladores() {
    // Los canvas de simuladores se dibujan al abrir cada ensayo/simulador.
    // No invocar dibujos con firmas incorrectas al cargar.
}

function simMohr() {
    var sx = parse('sim-sx') || 100, sy = parse('sim-sy') || 50, txy = parse('sim-txy') || 30;
    var s1 = (sx+sy)/2 + Math.sqrt(Math.pow((sx-sy)/2, 2) + Math.pow(txy, 2));
    var s3 = (sx+sy)/2 - Math.sqrt(Math.pow((sx-sy)/2, 2) + Math.pow(txy, 2));
    var tmax = Math.sqrt(Math.pow((sx-sy)/2, 2) + Math.pow(txy, 2));
    var theta = 0.5 * Math.atan(2*txy/(sx-sy)) * 180/Math.PI;
    
    document.getElementById('sim-s1').textContent = s1.toFixed(1);
    document.getElementById('sim-s3').textContent = s3.toFixed(1);
    document.getElementById('sim-tmax').textContent = tmax.toFixed(1);
    document.getElementById('sim-theta').textContent = theta.toFixed(1);
    
    dibujarCirculoMohr(sx, sy, txy);
}

function dibujarCirculoMohr(sx, sy, txy) {
    var canvas = document.getElementById('mohrCanvas');
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    
    var cx = w/2, cy = h/2;
    var R = Math.sqrt(Math.pow((sx-sy)/2, 2) + Math.pow(txy, 2));
    var ctexto = (sx+sy)/2;
    
    // Ejes
    ctx.strokeStyle = '#444';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, cy); ctx.lineTo(w, cy);
    ctx.moveTo(cx, 0); ctx.lineTo(cx, h);
    ctx.stroke();
    
    // Círculo
    ctx.strokeStyle = '#ffcc00';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx + ctexto - R, cy, R, 0, 2*Math.PI);
    ctx.stroke();
    
    // Punto
    ctx.fillStyle = '#ffcc00';
    ctx.beginPath();
    ctx.arc(cx + (sx-sy)/2, cy - txy, 5, 0, 2*Math.PI);
    ctx.fill();
    
    // Labels
    ctx.fillStyle = '#fff';
    ctx.font = '10px Arial';
    ctx.fillText('σ', w-15, 15);
    ctx.fillText('τ', w-15, h-5);
}

function simConsolidacion() {
    var hc = parse('sim-hc') || 5, cv = parse('sim-cv') || 2.5, h0 = parse('sim-h0') || 10;
    var H = h0/2; // Capa doble
    var Tv = cv * 1 / (H*H); // Tv a 1 año
    var U = Tv < 0 ? 0 : Math.min(100, Tv < 0.2 ? 100*Math.sqrt(4*Tv/Math.PI) : 100);
    var Hf = h0 * (1 - 0.1 * (U/100)); // Asentamiento estimado
    var dH = h0 - Hf;
    
    document.getElementById('sim-tv').textContent = Tv.toFixed(4);
    document.getElementById('sim-u').textContent = U.toFixed(1);
    document.getElementById('sim-hf').textContent = Hf.toFixed(3);
    document.getElementById('sim-dh').textContent = dH.toFixed(3);
}

// =========================================
// SIMULADORES - MS2
// =========================================

function simCapacidadCarga() {
    var tipo = document.getElementById('ms2-tipo-zapata').value;
    var c = parse('ms2-c') || 30, phi = parse('ms2-phi') || 25;
    var gamma = parse('ms2-gamma') || 18, B = parse('ms2-b') || 2, Df = parse('ms2-df') || 1.5;
    
    var phiRad = phi * Math.PI / 180;
    var Nq = Math.pow(Math.tan(Math.PI/4 + phi/2), 2) * Math.exp(Math.PI * Math.tan(phiRad));
    var Nc = (Nq - 1) * Math.cos(phiRad);
    var Ngamma = 2 * (Nq + 1) * Math.tan(phiRad);
    
    var q = gamma * Df;
    var quTerzaghi;
    
    if (tipo === 'corrida') {
        quTerzaghi = c * Nc + q * Nq + 0.5 * gamma * B * Ngamma;
    } else if (tipo === 'cuadrada') {
        quTerzaghi = 1.3 * c * Nc + q * Nq + 0.3 * gamma * B * Ngamma;
    } else {
        quTerzaghi = 1.3 * c * Nc + q * Nq + 0.3 * gamma * B * Ngamma;
    }
    
    var qadm = quTerzaghi / 3;
    
    // Meyerhof
    var NqM = Math.pow(Math.tan(Math.PI/4 + phi/2), 2) * Math.exp(Math.PI * Math.tan(phiRad));
    var NcM = (NqM - 1) * Math.tan(phiRad + Math.PI/2);
    var NgammaM = (NqM - 1) * Math.tan(phiRad * 1.5);
    var quMeyerhof = c * NcM + q * NqM + 0.5 * gamma * B * NgammaM;
    var qadmM = quMeyerhof / 3;
    
    document.getElementById('ms2-qu-terzaghi').textContent = quTerzaghi.toFixed(1);
    document.getElementById('ms2-qadm-terzaghi').textContent = qadm.toFixed(1);
    document.getElementById('ms2-qu-meyerhof').textContent = quMeyerhof.toFixed(1);
    document.getElementById('ms2-qadm-meyerhof').textContent = qadmM.toFixed(1);
}

function simEmpujeTierra() {
    var tipo = document.getElementById('ms2-tipo-empuje').value;
    var phi = parse('ms2-emp-phi') || 30;
    var gamma = parse('ms2-emp-gamma') || 18;
    var H = parse('ms2-emp-h') || 5;
    var sigma = parse('ms2-emp-sigma') || 90;
    
    var phiRad = phi * Math.PI / 180;
    var K, P, y;
    
    if (tipo === 'activo') {
        K = Math.pow(Math.tan(Math.PI/4 - phi/2), 2);
        P = 0.5 * gamma * Math.pow(H, 2) * K;
        y = H / 3;
    } else if (tipo === 'pasivo') {
        K = Math.pow(Math.tan(Math.PI/4 + phi/2), 2);
        P = 0.5 * gamma * Math.pow(H, 2) * K;
        y = H / 3;
    } else {
        K = 1 - Math.sin(phiRad);
        P = sigma * K;
        y = H / 2;
    }
    
    document.getElementById('ms2-k').textContent = K.toFixed(4);
    document.getElementById('ms2-p').textContent = P.toFixed(1);
    document.getElementById('ms2-y').textContent = y.toFixed(2);
}

function simEstabilidadTalud() {
    var H = parse('ms2-talud-h') || 2, V = parse('ms2-talud-v') || 1;
    var c = parse('ms2-talud-c') || 25;
    var phi = parse('ms2-talud-phi') || 20;
    var gamma = parse('ms2-talud-gamma') || 18;
    var altura = parse('ms2-talud-altura') || 10;
    
    var alpha = Math.atan(V/H);
    var L = altura / Math.sin(alpha);
    var W = 0.5 * gamma * altura * L;
    var cL = c * L;
    var Wsin = W * Math.sin(alpha);
    var Wcos = W * Math.cos(alpha);
    var tanphi = Math.tan(phi * Math.PI / 180);
    
    var FS = (cL + Wcos * tanphi) / Wsin;
    
    document.getElementById('ms2-talud-fs').textContent = FS.toFixed(2);
}

// =========================================
// SIMULADORES - RESISTENCIA DE MATERIALES
// =========================================

function simDiagramaEsfDef() {
    var E = parse('rm-sim-e') || 200;
    var sy = parse('rm-sim-sy') || 250;
    var su = parse('rm-sim-su') || 400;
    var er = parse('rm-sim-er') || 20;
    
    dibujarDiagramaEsfDef(E, sy, su, er);
}

function dibujarDiagramaEsfDef(E, sy, su, er) {
    var canvas = document.getElementById('canvasEsfDef');
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    
    var scaleX = w / (er * 1.2);
    var scaleY = h / (su * 1.2);
    
    // Ejes
    ctx.strokeStyle = '#444';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(50, h-30); ctx.lineTo(w-10, h-30);
    ctx.moveTo(50, h-30); ctx.lineTo(50, 10);
    ctx.stroke();
    
    // Etiquetas
    ctx.fillStyle = '#888';
    ctx.font = '10px Arial';
    ctx.fillText('ε (%)', w-30, h-15);
    ctx.fillText('σ (MPa)', 10, 20);
    
    // Punto de fluencia
    var ey = sy / E;
    var eu = er;
    
    // Curva
    ctx.strokeStyle = '#ffcc00';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(50, h-30 - sy*scaleY);
    ctx.lineTo(50 + ey*100*scaleX, h-30 - sy*scaleY);
    ctx.lineTo(50 + ey*100*scaleX + (eu-ey)*50*scaleX, h-30 - su*scaleY);
    ctx.stroke();
    
    // Punto de fluencia
    ctx.fillStyle = '#ffcc00';
    ctx.beginPath();
    ctx.arc(50 + ey*100*scaleX, h-30 - sy*scaleY, 4, 0, 2*Math.PI);
    ctx.fill();
}

function simVigaSimple() {
    var L = parse('rm-viga-l') || 5;
    var P = parse('rm-viga-p') || 20;
    var E = parse('rm-viga-e') || 200;
    var I = parse('rm-viga-i') || 8000;
    
    var Mmax = P * L / 4;
    var Vmax = P / 2;
    var Smax = I / (I/100); // Asumiendo h=200mm
    var sigma = (Mmax * 1000) / Smax;
    var delta = (P * 1000 * Math.pow(L*1000, 3)) / (48 * E * 1000 * I * 10000);
    
    document.getElementById('rm-viga-mmax').textContent = Mmax.toFixed(2);
    document.getElementById('rm-viga-vmax').textContent = Vmax.toFixed(2);
    document.getElementById('rm-viga-smax').textContent = sigma.toFixed(2);
    document.getElementById('rm-viga-dmax').textContent = delta.toFixed(2);
    
    dibujarVigaSimple(L, P);
}

function dibujarVigaSimple(L, P) {
    // Simulación visual simple
}

function simTorsion() {
    var d = parse('rm-tor-d') || 50;
    var T = parse('rm-tor-t') || 2;
    var L = parse('rm-tor-l') || 3;
    var G = parse('rm-tor-g') || 77;
    
    var J = Math.PI * Math.pow(d, 4) / 32;
    var tau = (T * 1000 * d / 2) / (J / 1000);
    var phi = (T * 1000 * L * 1000) / (G * 1000 * J);
    
    document.getElementById('rm-tor-tmax').textContent = tau.toFixed(2);
    document.getElementById('rm-tor-j').textContent = (J/1000000).toFixed(2);
    document.getElementById('rm-tor-phi').textContent = phi.toFixed(4);
    document.getElementById('rm-tor-phi-grados').textContent = (phi * 180 / Math.PI).toFixed(3);
}

/* dibujarTorsion (stub MS2 eliminado — usa dibujarTorsion RM) */

// =========================================
// CÁLCULOS MS2
// =========================================

function calcularIncrementoEsfuerzo() {
    var q = parse('calc-q') || 150;
    var B = parse('calc-b') || 3;
    var L = parse('calc-l') || 5;
    var z = parse('calc-z') || 4;
    
    var m = z / B;
    var n = L / B;
    // Factor de influencia aproximado
    var I = 0.25 * (1 / (1 + Math.pow(m, 1.5)) + 1 / (1 + Math.pow(n, 1.5)));
    var dsigma = q * I;
    
    document.getElementById('calc-i').textContent = I.toFixed(4);
    document.getElementById('calc-dsigma').textContent = dsigma.toFixed(1);
}

function calcularAsentamiento() {
    var q = parse('calcase-q') || 150;
    var B = parse('calcase-b') || 3;
    var E = parse('calcase-e') || 25000;
    var nu = parse('calcase-nu') || 0.3;
    var Is = parse('calcase-is') || 1;
    
    var Se = (q * B * (1 - Math.pow(nu, 2)) / E) * Is * 1000;
    
    document.getElementById('calcase-se').textContent = Se.toFixed(1);
}

// =========================================
// SIMULADORES PRINCIPALES
// =========================================

function actualizarSimFlujo() {
    var k = parseFloat(document.getElementById('sim-flujo-k')?.value) || 0.01;
    var i = parseFloat(document.getElementById('sim-flujo-i')?.value) || 1;
    
    var canvas = document.getElementById('sim-flujo');
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var w = canvas.width, h = canvas.height;
    
    ctx.fillStyle = '#0B1220';
    ctx.fillRect(0, 0, w, h);
    
    // Líneas de flujo
    ctx.strokeStyle = '#4af';
    ctx.lineWidth = 1;
    for (var x = 50; x < w-50; x += 30) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        for (var y = 0; y < h; y += 5) {
            ctx.lineTo(x + Math.sin(y/20 + x/50) * 10, y);
        }
        ctx.stroke();
    }
    
    // Equipotenciales
    ctx.strokeStyle = '#fa0';
    ctx.lineWidth = 1;
    for (var y = 30; y < h-30; y += 40) {
        ctx.beginPath();
        for (var x = 0; x < w; x += 2) {
            var yp = y + Math.sin(x/30) * 8;
            if (x === 0) ctx.moveTo(x, yp);
            else ctx.lineTo(x, yp);
        }
        ctx.stroke();
    }
    
    // Labels
    ctx.fillStyle = '#fff';
    ctx.font = '12px Arial';
    ctx.fillText('k = ' + k.toExponential(2) + ' cm/s', 20, 30);
    ctx.fillText('i = ' + i.toFixed(2), 20, 50);
    ctx.fillText('v = ' + (k*i).toExponential(2) + ' cm/s', 20, 70);
    
    // Leyenda
    ctx.fillStyle = '#4af';
    ctx.fillRect(w-100, h-40, 15, 3);
    ctx.fillStyle = '#fff';
    ctx.fillText('Líneas de flujo', w-80, h-35);
    ctx.fillStyle = '#fa0';
    ctx.fillRect(w-100, h-25, 15, 3);
    ctx.fillStyle = '#fff';
    ctx.fillText('Equipotenciales', w-80, h-20);
}

function actualizarSimConsolidacion() {
    var cv = parseFloat(document.getElementById('sim-cons-cv')?.value) || 2;
    var H = parseFloat(document.getElementById('sim-cons-h')?.value) || 5;
    
    var canvas = document.getElementById('sim-consolidacion');
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var w = canvas.width, h = canvas.height;
    
    ctx.fillStyle = '#0B1220';
    ctx.fillRect(0, 0, w, h);
    
    // Ejes
    ctx.strokeStyle = '#666';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(50, h-30); ctx.lineTo(w-30, h-30);
    ctx.moveTo(50, h-30); ctx.lineTo(50, 30);
    ctx.stroke();
    
    // Curva de consolidación
    ctx.strokeStyle = '#ffcc00';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (var t = 0; t <= 10; t += 0.1) {
        var Tv = cv * t / (H*H);
        var U = Tv < 0.2 ? 100*Math.sqrt(4*Tv/Math.PI) : 100*(1 - Math.exp(-Math.PI*Tv/4));
        var x = 50 + t * (w-80) / 10;
        var y = h - 30 - (U/100) * (h-60);
        if (t === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
    }
    ctx.stroke();
    
    // Labels
    ctx.fillStyle = '#fff';
    ctx.font = '12px Arial';
    ctx.fillText('t (años)', w/2, h-10);
    ctx.fillText('U (%)', 15, 20);
    ctx.fillText('Cv = ' + cv + ' m²/año', 60, 50);
    ctx.fillText('H = ' + H + ' m', 60, 70);
}

// =========================================
// HISTORIAL
// =========================================

function historialStorageKey() {
    var u = (typeof aulaGetSession === 'function') ? aulaGetSession() : null;
    if (u && (u.id || u.email)) {
        return 'geometrics_historial_' + (u.id || u.email);
    }
    return 'geometrics_historial_anon';
}

function cargarHistorial() {
    var historial = [];
    try {
        historial = JSON.parse(localStorage.getItem(historialStorageKey()) || '[]');
    } catch (e) { historial = []; }
    var container = document.getElementById('historial-resultados');
    if (!container) return;

    var u = (typeof aulaGetSession === 'function') ? aulaGetSession() : null;
    var titulo = (u && u.rol === 'docente')
        ? 'Resultados del docente'
        : 'Mis resultados de ensayos';

    if (!historial.length) {
        container.innerHTML =
            '<div class="resultados-vacio">' +
            '<div class="resultados-vacio-icono">📋</div>' +
            '<h4>' + titulo + '</h4>' +
            '<p>Aún no hay ensayos guardados en esta cuenta.</p>' +
            '<p class="resultados-hint">En <strong>Mecánica de Suelos I</strong> calcula un ensayo y pulsa <strong>GUARDAR DATOS</strong>.</p>' +
            '</div>';
        return;
    }

    var html = '<div class="resultados-header-block"><h3>' + titulo + '</h3>' +
        '<p class="resultados-count">' + historial.length + ' registro(s)</p></div>';
    html += '<div class="resultados-lista">';
    historial.slice().reverse().forEach(function(item) {
        var idAttr = escapeHtml(item.id || '');
        html += '<article class="resultado-card" data-res-id="' + idAttr + '">' +
            '<div class="resultado-card-top">' +
            '<span class="resultado-badge">Ensayo</span>' +
            '<time>' + escapeHtml(item.fecha || '') + '</time>' +
            '</div>' +
            '<h4>' + escapeHtml(item.nombre || 'Ensayo') + '</h4>' +
            '<p class="resultado-valor">' + escapeHtml(item.resultado || '') + '</p>' +
            '<div class="resultado-acciones">' +
            '<button type="button" class="btn-ver-resultado" data-ver-res="' + idAttr + '">Descargar informe</button>' +
            '<button type="button" class="btn-del-resultado" data-del-res="' + idAttr + '">Eliminar</button>' +
            '</div></article>';
    });
    html += '</div>';
    container.innerHTML = html;
    container.querySelectorAll('[data-ver-res]').forEach(function(btn) {
        btn.addEventListener('click', function(e) {
            e.stopPropagation();
            descargarInformeDesdeHistorial(btn.getAttribute('data-ver-res'));
        });
    });
    container.querySelectorAll('[data-del-res]').forEach(function(btn) {
        btn.addEventListener('click', function(e) {
            e.stopPropagation();
            eliminarResultado(btn.getAttribute('data-del-res'));
        });
    });
}

function guardarResultado(nombre, resultado, detalle) {
    var key = historialStorageKey();
    var historial = [];
    try { historial = JSON.parse(localStorage.getItem(key) || '[]'); } catch (e) { historial = []; }
    historial.push({
        id: 'res_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7),
        nombre: nombre,
        resultado: resultado,
        detalle: detalle || null,
        fecha: new Date().toLocaleString(),
        usuario: (typeof aulaGetSession === 'function' && aulaGetSession()) ? (aulaGetSession().email || '') : ''
    });
    localStorage.setItem(key, JSON.stringify(historial));
    if (typeof cargarHistorial === 'function') cargarHistorial();
}

function eliminarResultado(id) {
    if (!id) return;
    gmConfirm('¿Eliminar este resultado guardado?', { titulo: 'Eliminar resultado' }).then(function(ok) {
        if (!ok) return;
        var key = historialStorageKey();
        var historial = [];
        try { historial = JSON.parse(localStorage.getItem(key) || '[]'); } catch (e) { historial = []; }
        historial = historial.filter(function(item) { return item.id !== id; });
        localStorage.setItem(key, JSON.stringify(historial));
        cargarHistorial();
    });
}

/** Restaura datos del historial y genera el PDF del ensayo */
function descargarInformeDesdeHistorial(id) {
    if (!id) return;
    var key = historialStorageKey();
    var historial = [];
    try { historial = JSON.parse(localStorage.getItem(key) || '[]'); } catch (e) { historial = []; }
    var item = null;
    for (var i = 0; i < historial.length; i++) {
        if (historial[i].id === id) { item = historial[i]; break; }
    }
    if (!item) {
        alert('No se encontró el registro guardado.');
        return;
    }
    var det = item.detalle || {};
    // Informes de módulos que ya guardan el documento completo (p. ej. Estructuras I)
    if (det.reporteHTML && String(det.reporteHTML).indexOf('<html') >= 0) {
        var win = window.open('', '_blank');
        if (!win) {
            alert('Permite ventanas emergentes para generar el informe.');
            return;
        }
        win.document.open();
        win.document.write(det.reporteHTML);
        win.document.close();
        return;
    }
    var tipo = det.tipo || '';
    // Inferir tipo por nombre si falta
    if (!tipo && item.nombre) {
        var n = String(item.nombre).toLowerCase();
        if (n.indexOf('corte') >= 0) tipo = 'corte';
        else if (n.indexOf('inconfinad') >= 0) tipo = 'inconfinada';
        else if (n.indexOf('consolid') >= 0) tipo = 'consolidacion';
        else if (n.indexOf('triaxial') >= 0) tipo = 'triaxial';
        else if (n.indexOf('humedad') >= 0) tipo = 'humedad';
        else if (n.indexOf('granulo') >= 0) tipo = 'granulometria';
        else if (n.indexOf('atterberg') >= 0 || n.indexOf('límite') >= 0) tipo = 'limites';
        else if (n.indexOf('gravedad') >= 0) tipo = 'gravedad';
        else if (n.indexOf('proctor') >= 0 || n.indexOf('compact') >= 0) tipo = 'compactacion';
        else if (n.indexOf('densidad') >= 0) tipo = 'densidad';
        else if (n.indexOf('clasific') >= 0) tipo = 'clasificacion';
        else if (n.indexOf('permeab') >= 0) tipo = 'permeabilidad';
    }
    if (!tipo) {
        alert('Este registro no tiene tipo de ensayo. Vuelve a calcular y pulsa GUARDAR DATOS.');
        return;
    }

    var ms2 = { corte: 1, inconfinada: 1, consolidacion: 1, triaxial: 1 };
    if (ms2[tipo]) {
        window.__datosEnsayoMS2 = window.__datosEnsayoMS2 || {};
        if (det.calculados) {
            window.__datosEnsayoMS2[tipo] = det.calculados;
        }
        if (!window.__datosEnsayoMS2[tipo]) {
            alert('No hay datos calculados guardados para este ensayo. Vuelve a calcularlo y guarda de nuevo.');
            return;
        }
    } else {
        window.__datosEnsayo = window.__datosEnsayo || {};
        var keyMap = {
            humedad: 'h', granulometria: 'g', limites: 'l', gravedad: 'ge',
            compactacion: 'cp', densidad: 'd', clasificacion: 'c', permeabilidad: 'p'
        };
        var k = keyMap[tipo] || tipo;
        if (det.calculados) {
            window.__datosEnsayo[k] = det.calculados;
            // también alias cortos usados por resumenDatosEnsayo
            window.__datosEnsayo[tipo] = det.calculados;
        }
    }

    if (typeof generarInformeEnsayoPDF !== 'function') {
        alert('No se pudo generar el informe (función no disponible).');
        return;
    }
    try {
        generarInformeEnsayoPDF(tipo);
    } catch (err) {
        alert('Error al generar el PDF: ' + (err.message || err));
    }
}

function verDetalleResultado(id) {
    var key = historialStorageKey();
    var historial = [];
    try { historial = JSON.parse(localStorage.getItem(key) || '[]'); } catch (e) { historial = []; }
    var item = historial.find(function(x) { return x.id === id; });
    if (!item) { alert('No se encontró el registro.'); return; }
    var modal = document.getElementById('modalResultado');
    var body = document.getElementById('modalResultadoBody');
    var titulo = document.getElementById('modalResultadoTitulo');
    if (!modal || !body) {
        alert(item.nombre + '\n' + item.resultado);
        return;
    }
    if (titulo) titulo.textContent = item.nombre || 'Resultado';
    var html = '<p class="resultado-modal-fecha"><strong>Fecha:</strong> ' + escapeHtml(item.fecha || '') + '</p>';
    html += '<p class="resultado-modal-resumen"><strong>Resultado:</strong> ' + escapeHtml(item.resultado || '') + '</p>';
    if (item.detalle && item.detalle.entradas && item.detalle.entradas.length) {
        html += '<h4>Datos ingresados (solo lectura)</h4><table class="resultado-detalle-tabla"><tbody>';
        item.detalle.entradas.forEach(function(row) {
            html += '<tr><td>' + escapeHtml(row.label) + '</td><td>' + escapeHtml(String(row.valor)) + '</td></tr>';
        });
        html += '</tbody></table>';
    } else if (item.detalle && item.detalle.calculados) {
        html += '<h4>Valores calculados</h4><pre class="resultado-pre">' + escapeHtml(JSON.stringify(item.detalle.calculados, null, 2)) + '</pre>';
    } else {
        html += '<p class="resultados-hint">Este registro no tiene el detalle de entradas (fue guardado antes de esta función).</p>';
    }
    body.innerHTML = html;
    modal.hidden = false;
}

function leerValorInput(id) {
    var el = document.getElementById(id);
    if (!el) return '';
    return el.value;
}

function capturarEntradasEnsayo(tipo) {
    var map = {
        humedad: [
            { id: 'h-recipiente', label: 'Masa del recipiente (g)' },
            { id: 'h-humeda', label: 'Masa recipiente + suelo húmedo (g)' },
            { id: 'h-seca', label: 'Masa recipiente + suelo seco (g)' }
        ],
        granulometria: [
            { id: 'g-total', label: 'Masa total (g)' },
            { id: 'g-2', label: 'Retenido 2"' },
            { id: 'g-34', label: 'Retenido 3/4"' },
            { id: 'g-4', label: 'Retenido #4' },
            { id: 'g-10', label: 'Retenido #10' },
            { id: 'g-20', label: 'Retenido #20' },
            { id: 'g-40', label: 'Retenido #40' },
            { id: 'g-60', label: 'Retenido #60' },
            { id: 'g-200', label: 'Retenido #200' }
        ],
        limites: [
            { id: 'l-g1', label: 'Golpes 1' }, { id: 'l-h1', label: 'Humedad 1 (%)' },
            { id: 'l-g2', label: 'Golpes 2' }, { id: 'l-h2', label: 'Humedad 2 (%)' },
            { id: 'l-g3', label: 'Golpes 3' }, { id: 'l-h3', label: 'Humedad 3 (%)' },
            { id: 'l-lp', label: 'Límite plástico (%)' }
        ],
        gravedad: [
            { id: 'ge-pic', label: 'Masa picnómetro' },
            { id: 'ge-picsuelo', label: 'Masa picnómetro + suelo' },
            { id: 'ge-paguasuelo', label: 'Masa picnómetro + agua + suelo' },
            { id: 'ge-pagua', label: 'Masa picnómetro + agua' }
        ],
        compactacion: [
            { id: 'cp-molde', label: 'Masa molde' }, { id: 'cp-vol', label: 'Volumen molde' },
            { id: 'cp-h1', label: 'Masa húmeda 1' }, { id: 'cp-w1', label: 'w 1 (%)' },
            { id: 'cp-h2', label: 'Masa húmeda 2' }, { id: 'cp-w2', label: 'w 2 (%)' },
            { id: 'cp-h3', label: 'Masa húmeda 3' }, { id: 'cp-w3', label: 'w 3 (%)' },
            { id: 'cp-h4', label: 'Masa húmeda 4' }, { id: 'cp-w4', label: 'w 4 (%)' },
            { id: 'cp-h5', label: 'Masa húmeda 5' }, { id: 'cp-w5', label: 'w 5 (%)' }
        ],
        densidad: [
            { id: 'd-cono', label: 'Masa cono + arena' },
            { id: 'd-rest', label: 'Masa restante' },
            { id: 'd-darena', label: 'Densidad arena' },
            { id: 'd-suelo', label: 'Masa suelo' },
            { id: 'd-w', label: 'Humedad (%)' }
        ],
        clasificacion: [
            { id: 'cl-p200', label: '% pasa #200' },
            { id: 'cl-ll', label: 'LL' },
            { id: 'cl-ip', label: 'IP' },
            { id: 'cl-p4', label: '% pasa #4' }
        ],
        permeabilidad: [
            { id: 'p-q', label: 'Caudal q' },
            { id: 'p-a', label: 'Área A' },
            { id: 'p-l', label: 'Longitud L' },
            { id: 'p-h', label: 'Carga h' }
        ]
    };
    var fields = map[tipo] || [];
    var entradas = [];
    fields.forEach(function(f) {
        var v = leerValorInput(f.id);
        if (v !== '' && v != null) entradas.push({ label: f.label, valor: v });
    });
    return entradas;
}

function guardarDatosEnsayo(tipo) {
    var datos = window.__datosEnsayo || {};
    var nombre = '';
    var resultado = '';
    switch (tipo) {
        case 'humedad':
            if (!datos.h) { alert('Primero calcula el ensayo de humedad.'); return; }
            nombre = 'Contenido de Humedad (Suelos I)';
            resultado = 'w = ' + Number(datos.h.w).toFixed(2) + '% · Agua = ' + Number(datos.h.agua).toFixed(2) + ' g · Suelo seco = ' + Number(datos.h.suelo).toFixed(2) + ' g';
            break;
        case 'granulometria':
            if (!datos.g) { alert('Primero calcula la granulometría.'); return; }
            nombre = 'Granulometría (Suelos I)';
            resultado = 'Grava ' + Number(datos.g.gPct).toFixed(1) + '% · Arena ' + Number(datos.g.aPct).toFixed(1) + '% · Finos ' + Number(datos.g.fPct).toFixed(1) + '%';
            break;
        case 'limites':
            if (!datos.l) { alert('Primero calcula los límites de Atterberg.'); return; }
            nombre = 'Límites de Atterberg (Suelos I)';
            resultado = 'LL = ' + Number(datos.l.ll).toFixed(1) + (datos.l.lp != null ? (' · LP = ' + Number(datos.l.lp).toFixed(1)) : '') + (datos.l.ip != null ? (' · IP = ' + Number(datos.l.ip).toFixed(1)) : '') + (datos.l.tipo && datos.l.tipo !== '—' ? (' · ' + datos.l.tipo) : '');
            break;
        case 'gravedad':
            if (!datos.ge && !datos.gs) { alert('Primero calcula la gravedad específica.'); return; }
            nombre = 'Gravedad Específica (Suelos I)';
            resultado = datos.ge ? ('Gs = ' + Number(datos.ge.gs).toFixed(3)) : (datos.gs.texto || 'Gs calculado');
            break;
        case 'compactacion':
            if (!datos.cp) { alert('Primero calcula el ensayo Proctor.'); return; }
            nombre = 'Compactación Proctor (Suelos I)';
            resultado = datos.cp.max ? ('wópt = ' + Number(datos.cp.max.w).toFixed(1) + '% · γd máx = ' + Number(datos.cp.max.ds).toFixed(3) + ' g/cm³') : 'Proctor calculado';
            break;
        case 'densidad':
            if (!datos.d) { alert('Primero calcula la densidad in situ.'); return; }
            nombre = 'Densidad in situ (Suelos I)';
            resultado = 'γh = ' + Number(datos.d.gh).toFixed(3) + ' · γd = ' + Number(datos.d.gd).toFixed(3) + ' · w = ' + Number(datos.d.w).toFixed(1) + '% · Gc = ' + Number(datos.d.gc).toFixed(1) + '%';
            break;
        case 'clasificacion':
            if (!datos.c && !datos.cl) { alert('Primero clasifica el suelo.'); return; }
            nombre = 'Clasificación SUCS (Suelos I)';
            resultado = (datos.c && datos.c.simbolo) ? ('Símbolo: ' + datos.c.simbolo) : ((datos.cl && datos.cl.texto) || 'Clasificación realizada');
            break;
        case 'permeabilidad':
            if (!datos.p && !datos.k) { alert('Primero calcula la permeabilidad.'); return; }
            nombre = 'Permeabilidad (Suelos I)';
            resultado = datos.p ? ('k = ' + Number(datos.p.k).toExponential(3) + ' · q = ' + Number(datos.p.q) + ' · i = ' + Number(datos.p.i)) : (datos.k.texto || 'k calculado');
            break;
        default:
            alert('Ensayo no reconocido.');
            return;
    }
    var entradas = capturarEntradasEnsayo(tipo);
    var detalle = {
        tipo: tipo,
        entradas: entradas,
        calculados: (window.__datosEnsayo && window.__datosEnsayo[tipo === 'humedad' ? 'h' : tipo === 'granulometria' ? 'g' : tipo === 'limites' ? 'l' : tipo === 'gravedad' ? 'ge' : tipo === 'compactacion' ? 'cp' : tipo === 'densidad' ? 'd' : tipo === 'clasificacion' ? 'c' : tipo === 'permeabilidad' ? 'p' : tipo]) || null
    };
    guardarResultado(nombre, resultado, detalle);
    alert('Datos guardados. Revísalos en Resultados.');
}



document.addEventListener('DOMContentLoaded', function() {
    var btn = document.getElementById('btnCerrarResultado');
    if (btn) btn.addEventListener('click', function() {
        var m = document.getElementById('modalResultado');
        if (m) m.hidden = true;
    });
});


// =========================================
// ENSAYOS MECÁNICA DE SUELOS II
// (Corte directo, Compresión inconfinada, Consolidación)
// =========================================

window.__datosEnsayoMS2 = window.__datosEnsayoMS2 || {};

function volverAListaEnsayosMS2() {
    var panel = document.getElementById('panel-ensayo-ms2');
    var lista = document.getElementById('ms2-lista');
    var grid = document.getElementById('ms2-ensayos-grid');
    if (panel) {
        panel.style.display = 'none';
        panel.innerHTML = '';
        panel.className = 'panel-ensayo';
    }
    if (lista) lista.style.display = '';
    if (grid) grid.style.display = 'grid';
    window.scrollTo(0, 0);
}

function abrirEnsayoSuelos2(nombre) {
    var panel = document.getElementById('panel-ensayo-ms2');
    var lista = document.getElementById('ms2-lista');
    var grid = document.getElementById('ms2-ensayos-grid');
    if (!panel) return;
    if (lista) lista.style.display = 'none';
    if (grid) grid.style.display = 'none';
    panel.className = 'panel-ensayo panel-ensayo-vista';
    panel.style.display = 'block';
    var titulos = {
        corte: 'Corte Directo',
        inconfinada: 'Compresión Inconfinada',
        consolidacion: 'Consolidación',
        triaxial: 'Ensayo Triaxial'
    };
    var html = '<div class="ensayo-vista-head">' +
        '<button type="button" class="btn-volver-panel btn-volver" onclick="volverAListaEnsayosMS2()">← Volver a ensayos</button>' +
        '<div class="ensayo-vista-title"><em>Mecánica de Suelos II</em><h3>' + (titulos[nombre] || 'Ensayo') + '</h3></div>' +
        '</div>';
    if (nombre === 'corte') html += crearFormularioCorteDirecto();
    else if (nombre === 'inconfinada') html += crearFormularioInconfinada();
    else if (nombre === 'consolidacion') html += crearFormularioConsolidacionMS2();
    else if (nombre === 'triaxial') html += crearFormularioTriaxial();
    panel.innerHTML = html;
    window.scrollTo(0, 0);
}

function crearFormularioCorteDirecto() {
    // Ejemplos aleatorios realistas (σn, τ en kPa) con φ ~ 25–35°
    function rnd(a, b) { return a + Math.random() * (b - a); }
    var phiEj = rnd(25, 35) * Math.PI / 180;
    var cEj = rnd(5, 15);
    var sn1 = rnd(40, 70), sn2 = rnd(90, 130), sn3 = rnd(180, 240);
    var t1 = cEj + sn1 * Math.tan(phiEj) + rnd(-2, 2);
    var t2 = cEj + sn2 * Math.tan(phiEj) + rnd(-2, 2);
    var t3 = cEj + sn3 * Math.tan(phiEj) + rnd(-2, 2);
    function f2(x) { return (Math.round(x * 100) / 100).toFixed(2); }
    return `
    <h3>Ensayo de Corte Directo</h3>
    <p class="login-hint">Ingresa σn y τ en kPa. Envolvente: τ = c + σn·tan(φ) → c = τ − σn·tan(φ)</p>
    <div class="laboratorio-panel">
      <div class="datos-panel">
        <h4>Datos de la caja y del ensayo</h4>
        <label>Área de la muestra A (m²)</label>
        <input type="number" id="cd-area" value="0.0036" step="0.0001" min="0.0001">
        <p class="login-hint" style="margin:4px 0 8px;">Caja de 60 × 60 mm → A = 0.0036 m². Si dejas σn o τ vacíos y escribes la fuerza (N o Ph), se calculan como σn = N / A y τ = Ph / A.</p>
        <label>Tipo de ensayo</label>
        <select id="cd-tipo"><option value="CD">CD — consolidado drenado</option><option value="CU">CU — consolidado no drenado</option><option value="UU">UU — no consolidado no drenado</option></select>
        <label>Velocidad de corte (mm/min)</label>
        <input type="number" id="cd-vel" value="0.5" step="0.01" min="0.001">
        <label>Altura inicial de la muestra (mm)</label>
        <input type="number" id="cd-h0" value="25" step="0.1" min="1">
        <label>Humedad de la muestra w (%)</label>
        <input type="number" id="cd-w" step="0.1" min="0" placeholder="Ej. 18.5">
        <h4>Puntos de falla (mín. 2, ideal 3)</h4>
        <label>Ensayo 1 — σn (kPa)</label>
        <input type="number" id="cd-pv1" placeholder="Ej. ` + f2(sn1) + `" step="0.01">
        <label>Ensayo 1 — τ última (kPa)</label>
        <input type="number" id="cd-ph1" placeholder="Ej. ` + f2(t1) + `" step="0.01">
        <label>Ensayo 1 — fuerza normal N (kN) (opcional)</label>
        <input type="number" id="cd-n1" step="0.001" placeholder="Ej. ` + f2(sn1 * 0.0036) + `">
        <label>Ensayo 1 — fuerza cortante Ph (kN) (opcional)</label>
        <input type="number" id="cd-f1" step="0.001" placeholder="Ej. ` + f2(t1 * 0.0036) + `">
        <label>Ensayo 2 — σn (kPa)</label>
        <input type="number" id="cd-pv2" placeholder="Ej. ` + f2(sn2) + `" step="0.01">
        <label>Ensayo 2 — τ última (kPa)</label>
        <input type="number" id="cd-ph2" placeholder="Ej. ` + f2(t2) + `" step="0.01">
        <label>Ensayo 2 — fuerza normal N (kN) (opcional)</label>
        <input type="number" id="cd-n2" step="0.001" placeholder="Ej. ` + f2(sn2 * 0.0036) + `">
        <label>Ensayo 2 — fuerza cortante Ph (kN) (opcional)</label>
        <input type="number" id="cd-f2" step="0.001" placeholder="Ej. ` + f2(t2 * 0.0036) + `">
        <label>Ensayo 3 — σn (kPa) (opcional)</label>
        <input type="number" id="cd-pv3" placeholder="Ej. ` + f2(sn3) + `" step="0.01">
        <label>Ensayo 3 — τ última (kPa)</label>
        <input type="number" id="cd-ph3" placeholder="Ej. ` + f2(t3) + `" step="0.01">
        <label>Ensayo 3 — fuerza normal N (kN) (opcional)</label>
        <input type="number" id="cd-n3" step="0.001" placeholder="Ej. ` + f2(sn3 * 0.0036) + `">
        <label>Ensayo 3 — fuerza cortante Ph (kN) (opcional)</label>
        <input type="number" id="cd-f3" step="0.001" placeholder="Ej. ` + f2(t3 * 0.0036) + `">
        <div class="botones-calculo">
          <button class="btn-calcular" onclick="calcularCorteDirecto()">CALCULAR</button>
          <button class="btn-calcular btn-guardar-datos" onclick="guardarDatosEnsayoMS2('corte')">GUARDAR DATOS</button>
        </div>
        <div class="mensaje-error" id="cd-error"></div>
      </div>
      <div class="resultado-panel">
        <h4>Resultados</h4>
        <div class="resultado-principal"><span>ÁNGULO φ</span><strong id="cd-phi">—</strong></div>
        <div class="resultados-secundarios">
          <div><span>Cohesión c</span><strong id="cd-c">—</strong><small>kPa</small></div>
          <div><span>Puntos usados</span><strong id="cd-n">—</strong></div>
          <div><span>σ₁ medio</span><strong id="cd-s1">—</strong><small>kPa</small></div>
          <div><span>σ₃ medio</span><strong id="cd-s3">—</strong><small>kPa</small></div>
        </div>
        <div class="interpretacion">
          <span>ECUACIÓN DE COULOMB</span>
          <p id="cd-eq">Ingresa al menos 2 ensayos.</p>
        </div>
      </div>
    </div>
    <div class="grafica-panel">
      <div class="grafica-header">
        <h4>Envolvente τ – σn</h4>
        <button class="btn-grafica" onclick="graficaCorteDirecto()">GENERAR GRÁFICA</button>
      </div>
      <canvas id="canvas-corte" width="720" height="460"></canvas>
      <div id="hint-corte" class="mohr-resultados">
        <p class="grafica-hint">Pulsa CALCULAR y luego GENERAR GRÁFICA.</p>
      </div>
    </div>`;
}

function calcularCorteDirecto() {
    setError('cd-error', '');
    var A = parse('cd-area');
    var A_m2 = (A && A > 0) ? A : 0.0036;
    if (A_m2 >= 0.1) A_m2 = A_m2 / 10000; // cm² → m² si aplica
    var pts = [];
    for (var i = 1; i <= 3; i++) {
        // cd-pv = σn en kPa (esfuerzo normal de falla)
        // cd-ph = τ en kPa (esfuerzo cortante de falla)
        var snKPa = parse('cd-pv' + i);
        var tauKPa = parse('cd-ph' + i);
        var Nkn = parse('cd-n' + i), Phkn = parse('cd-f' + i);
        if (snKPa == null && Nkn != null) snKPa = Nkn / A_m2;      // σn = N / A  (kN/m² = kPa)
        if (tauKPa == null && Phkn != null) tauKPa = Phkn / A_m2;  // τ = Ph / A
        if (snKPa != null && tauKPa != null && snKPa > 0 && tauKPa > 0) {
            pts.push({ sn: snKPa, t: tauKPa, tau: tauKPa });
        }
    }
    if (pts.length < 2) {
        setError('cd-error', 'Se requieren al menos 2 ensayos con σn (kPa) y τ (kPa)');
        return;
    }
    var n = pts.length, sumX = 0, sumY = 0, sumXY = 0, sumX2 = 0;
    pts.forEach(function(p) {
        sumX += p.sn;
        sumY += p.t;
        sumXY += p.sn * p.t;
        sumX2 += p.sn * p.sn;
    });
    // τ = c + σn · tan(φ)  →  pendiente b = tan(φ), intercepto = c
    var den = (n * sumX2 - sumX * sumX);
    if (Math.abs(den) < 1e-18) {
        setError('cd-error', 'Los valores de N deben ser distintos entre ensayos');
        return;
    }
    var b = (n * sumXY - sumX * sumY) / den; // tan(φ)
    var cInt = (sumY - b * sumX) / n;       // c
    var phi = Math.atan(b) * 180 / Math.PI;
    if (!isFinite(phi) || isNaN(phi)) {
        setError('cd-error', 'No se pudo calcular φ. Revisa que τ esté en kPa y N en kN.');
        return;
    }
    // c = τ − σn·tan(φ)  (promedio de los despejes por punto)
    var cSum = 0;
    pts.forEach(function(p) {
        p.c_i = p.t - p.sn * b;
        cSum += p.c_i;
    });
    // φ con 1 decimal (como en calculadora de lab)
    var phiShow = Math.round(phi * 10) / 10;
    var tanPhiShow = Math.tan(phiShow * Math.PI / 180);
    // Cohesión: intercepto de la regresión τ = c + σn·tan(φ), redondeado a 2 decimales
    // (equivalente a despejar c = τ − σn·tan(φ) sobre la recta ajustada)
    var c = Math.max(0, Math.round(cInt * 100) / 100);
    var cReg = Math.max(0, cInt);

    var phiRad = phiShow * Math.PI / 180;
    var tanPhi = tanPhiShow;
    var cosPhi = Math.cos(phiRad);
    if (Math.abs(cosPhi) < 1e-9) cosPhi = 1e-9;

    pts.forEach(function(p) {
        var R = p.t / cosPhi;
        var sc = p.sn + p.t * tanPhi;
        p.R = R;
        p.sc = sc;
        p.s1 = sc + R;
        p.s3 = sc - R;
        // Mohr: radio = (σ1 − σ3)/2 ; centro = (σ1 + σ3)/2
        p.radio = (p.s1 - p.s3) / 2;
        p.centro = (p.s1 + p.s3) / 2;
        p.c_check = p.t - p.sn * tanPhi;
    });

    var avgS1 = pts.reduce(function(s, p) { return s + p.s1; }, 0) / n;
    var avgS3 = pts.reduce(function(s, p) { return s + p.s3; }, 0) / n;

    var detSn = pts.map(function(p, idx) {
        return 'E' + (idx + 1) + ': σn=' + p.sn.toFixed(2) + ' kPa, τ=' + p.t.toFixed(2) + ' kPa';
    }).join(' · ');

    var elPhi = document.getElementById('cd-phi');
    var elC = document.getElementById('cd-c');
    var elN = document.getElementById('cd-n');
    var elS1 = document.getElementById('cd-s1');
    var elS3 = document.getElementById('cd-s3');
    var elEq = document.getElementById('cd-eq');
    if (elPhi) elPhi.textContent = phiShow.toFixed(1) + '°';
    // Mostrar c con 2 decimales (ej. 8.14) alineado a calculadora
    if (elC) elC.textContent = c.toFixed(2);
    if (elN) elN.textContent = String(n);
    if (elS1) elS1.textContent = avgS1.toFixed(2);
    if (elS3) elS3.textContent = avgS3.toFixed(2);
    if (elEq) {
        elEq.textContent =
            'τ = c + σn·tan(φ)  →  c = τ − σn·tan(φ) = ' + c.toFixed(2) + ' kPa · φ = ' + phiShow.toFixed(1) +
            '° · σ₁ ≈ ' + avgS1.toFixed(2) + ' kPa · σ₃ ≈ ' + avgS3.toFixed(2) + ' kPa · ' + detSn;
    }
    window.__datosEnsayoMS2 = window.__datosEnsayoMS2 || {};
    window.__datosEnsayoMS2.corte = {
        pts: pts, c: c, cReg: cReg, phi: phiShow, A: A_m2, avgS1: avgS1, avgS3: avgS3, unidades: 'kPa',
        tipo: (document.getElementById('cd-tipo') || {}).value || 'CD', vel: parse('cd-vel'), h0: parse('cd-h0'), w: parse('cd-w')
    };
}

function graficaCorteDirecto() {
    var d = window.__datosEnsayoMS2.corte;
    var canvas = document.getElementById('canvas-corte');
    var hint = document.getElementById('hint-corte');
    if (!d || !canvas) { if (hint) hint.textContent = 'Primero pulsa CALCULAR.'; return; }
    var gC = window.GeoCurvas ? GeoCurvas.hidpi(canvas, { minW: 600 }) : null;
    var ctx = gC ? gC.ctx : canvas.getContext('2d');
    var w = gC ? gC.w : canvas.width, h = gC ? gC.h : canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0B1220';
    ctx.fillRect(0, 0, w, h);

    // Ambos ejes en kPa (esfuerzos): σ y τ
    var ptsN = d.pts.map(function(p) {
        var s1 = Number(p.s1), s3 = Number(p.s3);
        var radio = (typeof p.radio === 'number') ? p.radio : (s1 - s3) / 2;
        var centro = (typeof p.centro === 'number') ? p.centro : (s1 + s3) / 2;
        return {
            sn: Number(p.sn),
            t: Number(p.t),
            s1: s1,
            s3: s3,
            R: Number(p.R != null ? p.R : radio),
            sc: Number(p.sc != null ? p.sc : centro),
            radio: radio,
            centro: centro
        };
    });
    var cY = Number(d.c) || 0;
    var phiRad = (Number(d.phi) || 0) * Math.PI / 180;

    var maxS = Math.max.apply(null, ptsN.map(function(p) { return Math.max(p.s1, p.sn, p.s3); }));
    maxS = Math.max(maxS * 1.25, 1);
    var maxT = Math.max(
        cY + maxS * Math.tan(phiRad),
        Math.max.apply(null, ptsN.map(function(p) { return Math.max(p.t, p.R); })),
        1
    ) * 1.25;

    var ox = 70, oy = h - 70, gx = w - 30, gy = 30;
    // Misma escala en σ y τ: los círculos de Mohr se ven como círculos.
    // El alto se ajusta a los círculos y puntos de falla (la envolvente se recorta al borde).
    maxT = Math.max(1, Math.max.apply(null, ptsN.map(function(p) { return Math.max(p.t, p.R, p.radio); })) * 1.45, cY * 1.6);
    var kMohr = Math.min((gx - ox) / maxS, (oy - gy) / maxT);
    maxS = (gx - ox) / kMohr; maxT = (oy - gy) / kMohr;
    function sx(x) { return ox + x * kMohr; }
    function sy(y) { return oy - y * kMohr; }

    // Grid
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    for (var gi = 0; gi <= 5; gi++) {
        var xv = (maxS / 5) * gi, yv = (maxT / 5) * gi;
        ctx.beginPath(); ctx.moveTo(sx(xv), oy); ctx.lineTo(sx(xv), gy); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(ox, sy(yv)); ctx.lineTo(gx, sy(yv)); ctx.stroke();
    }

    // Axes
    ctx.strokeStyle = '#64748B';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(ox, gy); ctx.lineTo(ox, oy); ctx.lineTo(gx, oy); ctx.stroke();

    // Envolvente: τ = c + σ · tan(φ)  (kPa vs kPa)
    ctx.save();
    ctx.beginPath(); ctx.rect(ox, gy, gx - ox, oy - gy); ctx.clip();
    ctx.strokeStyle = '#e8b84a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(sx(0), sy(cY));
    ctx.lineTo(sx(maxS), sy(cY + maxS * Math.tan(phiRad)));
    ctx.stroke();
    ctx.restore();

    var colors = ['#5dade2', '#58d68d', '#f5b041', '#af7ac5', '#ec7063', '#1abc9c'];
    var labelBottom = [];

    ptsN.forEach(function(p, i) {
        var col = colors[i % colors.length];
        // Semicírculo de Mohr (radio en kPa, centro en kPa)
        var cx = p.centro;
        var R = p.radio;
        ctx.strokeStyle = col;
        ctx.lineWidth = 2;
        // arco superior de σ3 a σ1 (arco exacto, sin segmentos)
        ctx.beginPath();
        ctx.arc(sx(cx), sy(0), Math.abs(R) * kMohr, Math.PI, 2 * Math.PI);
        ctx.fillStyle = col + '1f';
        ctx.fill();
        ctx.stroke();

        // Base σ3 — σ1
        ctx.beginPath();
        ctx.moveTo(sx(p.s3), oy);
        ctx.lineTo(sx(p.s1), oy);
        ctx.stroke();

        // Punto de falla (σn, τ)
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.arc(sx(p.sn), sy(p.t), 6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(sx(p.sn), sy(p.t), 2.5, 0, Math.PI * 2); ctx.fill();

        // Extremes σ1, σ3
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.arc(sx(p.s1), oy, 4, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(sx(p.s3), oy, 4, 0, Math.PI * 2); ctx.fill();

        ctx.font = 'bold 11px sans-serif';
        ctx.fillStyle = col;
        var labY = sy(p.t) - 10 - (i * 12);
        if (labY < gy + 8) labY = sy(p.t) + 14 + (i * 12);
        ctx.fillText('E' + (i + 1), sx(p.sn) + 8, labY);

        labelBottom.push({ x: sx(p.s3), text: 'σ₃=' + p.s3.toFixed(1), col: col, row: 0 });
        labelBottom.push({ x: sx(p.s1), text: 'σ₁=' + p.s1.toFixed(1), col: col, row: 0 });
    });

    labelBottom.sort(function(a, b) { return a.x - b.x; });
    var placed = [];
    var minGap = 58;
    labelBottom.forEach(function(lb) {
        var row = 0, ok = false;
        while (!ok && row < 4) {
            ok = true;
            for (var pi = 0; pi < placed.length; pi++) {
                if (placed[pi].row === row && Math.abs(placed[pi].x - lb.x) < minGap) {
                    ok = false;
                    break;
                }
            }
            if (!ok) row++;
        }
        lb.row = row;
        placed.push(lb);
    });

    ctx.font = '10px sans-serif';
    placed.forEach(function(lb) {
        ctx.fillStyle = lb.col;
        var ty = oy + 14 + lb.row * 13;
        var tx = lb.x - 24;
        if (tx < ox) tx = ox;
        if (tx > gx - 55) tx = gx - 55;
        ctx.fillText(lb.text, tx, ty);
    });

    ctx.font = '12px sans-serif';
    ctx.fillStyle = '#e8b84a';
    ctx.fillText('Envolvente τ = c + σn·tanφ', ox + 8, gy + 14);
    ctx.fillStyle = '#c8d0d8';
    ctx.fillText('c = ' + d.c.toFixed(2) + ' kPa   φ = ' + d.phi.toFixed(1) + '°', ox + 8, gy + 30);

    // Ejes en kPa
    ctx.fillStyle = '#aaa';
    ctx.font = '12px sans-serif';
    var maxRow = 0;
    placed.forEach(function(lb) { if (lb.row > maxRow) maxRow = lb.row; });
    ctx.fillText('σ (kPa)', gx - 55, oy + 16 + (maxRow + 1) * 13);
    ctx.save();
    ctx.translate(16, (gy + oy) / 2 + 20);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText('τ (kPa)', 0, 0);
    ctx.restore();

    // R y Centro en kPa: R = (σ1−σ3)/2 , Centro = (σ1+σ3)/2
    if (hint) {
        var html = '<div class="mohr-rc-wrap">';
        html += '<div class="mohr-rc-grid">';
        ptsN.forEach(function(p, i) {
            html += '<div class="mohr-rc-item">' +
                '<span>R' + (i + 1) + ' = <strong>' + p.radio.toFixed(3) + '</strong> kPa</span>' +
                '<span>Centro' + (i + 1) + ' = <strong>' + p.centro.toFixed(3) + '</strong> kPa</span>' +
                '</div>';
        });
        html += '</div>';
        html += '<button type="button" class="btn-informe-pdf" id="btnInformeCorte">Descargar informe</button>';
        html += '</div>';
        hint.innerHTML = html;
        var btnInf = document.getElementById('btnInformeCorte');
        if (btnInf) {
            btnInf.onclick = function() {
                generarInformeEnsayoPDF('corte');
            };
        }
    }
}

/** Clasificación orientativa del suelo según c (kPa) y φ (°) — uso didáctico */
function clasificarSueloCorte(c, phi) {
    c = Number(c) || 0;
    phi = Number(phi) || 0;
    var tipo = '';
    var detalle = '';
    if (c < 5 && phi >= 35) {
        tipo = 'Arena densa / grava arenosa';
        detalle = 'Baja cohesión y alto ángulo de fricción, típico de arenas densas o materiales granulares.';
    } else if (c < 5 && phi >= 30) {
        tipo = 'Arena media a densa';
        detalle = 'Cohesión casi nula y φ moderado-alto: comportamiento predominantemente friccionante.';
    } else if (c < 10 && phi >= 28 && phi < 35) {
        tipo = 'Arena limosa / suelo granular con algo de finos';
        detalle = 'Ligera cohesión aparente y φ intermedio; posible presencia de finos o humedad.';
    } else if (c >= 10 && c < 25 && phi >= 20 && phi < 32) {
        tipo = 'Limo arcilloso / arcilla arenosa';
        detalle = 'Cohesión moderada y fricción intermedia: mezcla de finos con fracción granular.';
    } else if (c >= 25 && phi < 25) {
        tipo = 'Arcilla (comportamiento cohesivo)';
        detalle = 'Alta cohesión y φ relativamente bajo: resistencia controlada por la cohesión.';
    } else if (c >= 15 && phi >= 25) {
        tipo = 'Arcilla limosa / suelo cohesivo-friccionante';
        detalle = 'Combinación relevante de c y φ: suelo con contribución de cohesión y fricción.';
    } else if (phi < 20) {
        tipo = 'Suelo de baja resistencia al corte (posible arcilla blanda o relleno)';
        detalle = 'Ángulo de fricción bajo: revisar humedad, estructura y condiciones de drenaje del ensayo.';
    } else {
        tipo = 'Suelo intermedio (cohesivo-friccionante)';
        detalle = 'Los parámetros se sitúan en un rango mixto; conviene contrastar con granulometría e índice de plasticidad.';
    }
    return { tipo: tipo, detalle: detalle };
}


/** Datos del informe según sesión (estudiante / materia / grupo / docente) */

/** Catálogo de ensayos para informes PDF */
/** Esquema obligatorio de informes descargables (GeoMetrics) */
var ESQUEMA_INFORME_ACADEMICO = [
    { id: 'portada', nombre: 'Portada', desc: 'Institución, logos, título, estudiante, código, docente, grupo, asignatura, fecha.' },
    { id: 'introduccion', nombre: '1. Introducción', desc: 'Contexto, fenómeno, importancia, aplicación, qué se hizo y alcance (sin fórmulas extensas).' },
    { id: 'objetivos', nombre: '2. Objetivos', desc: 'Objetivo general (infinitivo) y específicos verificables.' },
    { id: 'marco', nombre: '3. Marco teórico', desc: 'Definiciones, variables, ecuaciones numeradas y normas del ensayo.' },
    { id: 'metodos', nombre: '4. Materiales y métodos', desc: '4.1 Materiales/equipos (tabla) y 4.2 Procedimiento experimental (impersonal).' },
    { id: 'resultados', nombre: '5. Resultados', desc: 'Datos, cálculos verificables, tablas y figuras (sin interpretación profunda).' },
    { id: 'discusion', nombre: '6. Discusión de resultados', desc: 'Significado, comparación teórica, errores e incertidumbre.' },
    { id: 'conclusiones', nombre: '7. Conclusiones', desc: 'Respuesta a objetivos; sin datos nuevos ni apreciaciones personales.' },
    { id: 'referencias', nombre: '8. Referencias bibliográficas', desc: 'Fuentes citadas (FLA-23, ASTM/NTC/INVIAS, Das, etc.) en un solo estilo.' },
    { id: 'anexos', nombre: '9. Anexos', desc: 'Datos originales, gráficas y cálculos complementarios.' }
];

/** Normas de ensayo alineadas con NSR-10 Título H (H.2.6), NTC/ASTM e INVIAS */
var NORMA_ENSAYO_NSR10 = {
    humedad: {
        ntc: 'NTC 1495 (referencia ICONTEC)',
        astm: 'ASTM D 2216-10',
        invias: 'INV E-122-13 (INVIAS) — Contenido de agua (humedad); Guía FLA-23 UniPamplona',
        uso: 'Propiedad índice w (%) para relaciones de fase e investigación del subsuelo (NSR-10 H.2.1.1.1).'
    },
    granulometria: {
        ntc: 'NTC 1522 (referencia)',
        astm: 'ASTM D 422-63',
        invias: 'INV E-123-13 (INVIAS); Guía FLA-23 UniPamplona',
        uso: 'Distribución de tamaños de partículas; curva granulométrica; apoyo a SUCS (H.2.5).'
    },
    limites: {
        ntc: 'NTC 1493, NTC 1494, NTC 4630',
        astm: 'ASTM D 4318-10',
        invias: 'INV E-125-13 (límite líquido) e INV asociadas (LP/IP); Guía FLA-23',
        uso: 'LL, LP e IP para clasificación de finos y comportamiento plástico.'
    },
    gravedad: {
        ntc: 'NTC 1974',
        astm: 'ASTM D 854',
        invias: 'INVIAS — Densidad relativa de sólidos',
        uso: 'Relaciones volumétricas y de fase del suelo.'
    },
    compactacion: {
        ntc: 'NTC / Proctor (referencia de laboratorio)',
        astm: 'ASTM D 698 / D 1557',
        invias: 'INVIAS — Compactación de suelos (Proctor)',
        uso: 'Control de rellenos y obras de adecuación del terreno.'
    },
    densidad: {
        ntc: 'NTC 1667 / NTC 1528',
        astm: 'ASTM D 1556 / D 2167',
        invias: 'INVIAS — Densidad in situ (cono de arena / balón)',
        uso: 'Estado de densificación en campo.'
    },
    clasificacion: {
        ntc: 'NTC 1504',
        astm: 'ASTM D 2487-11 (SUCS)',
        invias: 'INV E-181-13 (INVIAS); Guía FLA-23 UniPamplona',
        uso: 'Clasificación SUCS/AASHTO; identificación de unidades de suelo (H.2.2.2.1-c).'
    },
    permeabilidad: {
        ntc: 'NTC (permeabilidad de laboratorio)',
        astm: 'ASTM D 2434 / D 5084 (referencia)',
        invias: 'INVIAS — Permeabilidad de suelos',
        uso: 'Flujo y drenaje; apoyo a análisis hidráulicos del Título H.'
    },
    corte: {
        ntc: 'NTC 1917',
        astm: 'ASTM D 3080',
        invias: 'INVIAS — Resistencia al corte (corte directo)',
        uso: 'Parámetros c y φ para resistencia al corte (H.2.0, H.2.4); insumos de análisis geotécnicos del estudio definitivo.'
    },
    inconfinada: {
        ntc: 'NTC / compresión inconfinada',
        astm: 'ASTM D 2166',
        invias: 'INVIAS — Resistencia a la compresión inconfinada',
        uso: 'Resistencia no drenada Su (H.2.0) en suelos cohesivos.'
    },
    consolidacion: {
        ntc: 'NTC 1967',
        astm: 'ASTM D 2435',
        invias: 'INVIAS — Consolidación unidimensional',
        uso: 'Parámetros de deformabilidad y asentamiento (H.2.2.2.1-e).'
    },
    triaxial: {
        ntc: 'NTC 2041',
        astm: 'ASTM D 2850 / D 4767 (referencia)',
        invias: 'INVIAS — Ensayo triaxial en suelos',
        uso: 'Resistencia y trayectoria de esfuerzos para diseño geotécnico.'
    }
};

/** Textos de informe por ensayo — alineados a prácticas UniPamplona / FLA-23 / NSR-10 H */
var TEXTO_INFORME_ENSAYO = {
    humedad: {
        tituloFLA: 'Determinación del contenido de agua (humedad)',
        intro: 'El contenido de humedad constituye una propiedad fundamental para la caracterización de los suelos, debido a su influencia sobre parámetros como la consistencia, la compactación y el comportamiento mecánico. El presente ensayo tiene como finalidad determinar experimentalmente la relación entre la masa de agua y la masa de suelo seco presente en una muestra, mediante el método de secado en horno. La determinación de w es habitual en investigación del subsuelo y en control de obra (NSR-10 Título H; ASTM D 2216; INV E-122; guía FLA-23). El alcance de este laboratorio se limita a la obtención e interpretación de w (%) sobre la muestra registrada en GeoMetrics, sin extenderse a un análisis geotécnico completo del perfil.',
        objetivoGeneral: 'Determinar el contenido de humedad de una muestra de suelo mediante el procedimiento de secado en horno, con el fin de caracterizar su condición física.',
        objetivosEspecificos: [
            'Determinar la masa del recipiente vacío y de la muestra en estado húmedo.',
            'Obtener la masa seca después del proceso de secado en horno.',
            'Calcular la masa de agua presente en la muestra.',
            'Determinar el contenido de humedad w en porcentaje.',
            'Analizar el resultado obtenido en función de las características del suelo y del contexto del ensayo.'
        ],
        marcoTeorico: [
            'El contenido de humedad representa la relación entre la masa de agua presente en una muestra y la masa de sólidos secos. Es una propiedad índice: no describe por sí sola la resistencia, pero condiciona la consistencia, la compactación y gran parte del comportamiento mecánico.',
            'La expresión utilizada es w = (Mw / Ms) × 100 %, donde w es el contenido de humedad, Mw la masa del agua y Ms la masa de suelo seco.',
            'Además, Mw = Mh − Ms, siendo Mh la masa de suelo húmedo. En el laboratorio, las masas se obtienen por diferencia respecto a la masa del recipiente (Mr).',
            'El secado se realiza en horno a 110 ± 5 °C hasta masa constante, conforme a ASTM D 2216, INV E-122 y la guía FLA-23 de la Universidad de Pamplona.'
        ],
        materialesTabla: [
            ['Material / equipo', 'Cantidad', 'Característica'],
            ['Balanza', '1', 'Precisión ≥ 0,01 g'],
            ['Recipiente / cápsula', '1', 'Metálico, limpio y seco'],
            ['Horno', '1', '110 ± 5 °C, temperatura controlada'],
            ['Espátula', '1', 'Manipulación de la muestra'],
            ['Muestra de suelo', '1', 'Suelo natural o de laboratorio']
        ],
        materiales: 'Balanza de precisión (≥ 0,01 g), recipientes o cápsulas metálicas, horno a 110 ± 5 °C, espátula y muestra de suelo representativa.',
        proc: '1) Pesar el recipiente limpio y seco (Mr). 2) Colocar la muestra húmeda y pesar (Mr+h). 3) Secar en horno a 110 ± 5 °C hasta peso constante. 4) Enfriar y pesar (Mr+s). 5) Calcular Mw = (Mr+h) − (Mr+s), Ms = (Mr+s) − Mr y w = (Mw/Ms)×100.',
        formulas: [
            { eq: 'Mw = Mh − Ms', desc: 'Masa de agua (g): diferencia entre masa húmeda y masa seca de suelo.' },
            { eq: 'w = (Mw / Ms) × 100', desc: 'Contenido de humedad en porcentaje. Unidades: % y g. No aplican kPa ni grados.' }
        ],
        analisisGuia: 'Interpretar si w es bajo, medio o alto según el tipo de suelo y el contexto (campo o laboratorio). Relacionar con el estado natural y posibles usos posteriores (compactación, límites, etc.).',
        conclusionesGuia: 'Reportar el valor de w obtenido y su relevancia como propiedad índice del suelo ensayado.',
        referencias: [
            'Guía Unificada FLA-23 — Mecánica de Suelos 1 (Universidad de Pamplona).',
            'ASTM D 2216 — Laboratory determination of water (moisture) content.',
            'INV E-122 — Contenido de agua (humedad).'
        ],
        canvasId: null
    },
    granulometria: {
        tituloFLA: 'Determinación de los tamaños de las partículas de los suelos',
        intro: 'La granulometría describe la distribución de tamaños de partículas del suelo. Es base de la clasificación SUCS/AASHTO y del comportamiento hidráulico y mecánico. Se obtiene por tamizado (fracción > 75 µm) y, si aplica, sedimentación (FLA-23 / ASTM D 422 / INV E-123).',
        objetivoGeneral: 'Determinar la distribución de tamaños de partículas y construir la curva granulométrica.',
        objetivosEspecificos: [
            'Obtener masas retenidas en cada tamiz y calcular % retenido, acumulado y % que pasa.',
            'Graficar la curva granulométrica (% que pasa vs abertura, eje log de diámetros).',
            'Estimar D10, D30, D60 y los coeficientes Cu y Cc cuando corresponda.'
        ],
        materiales: 'Juego de tamices, balanza, agitador, bandejas, horno y muestra preparada según la guía.',
        proc: 'Preparar la muestra, tamizar, pesar retenidos, calcular porcentajes y dibujar la curva. Reportar D10, D30, D60, Cu = D60/D10 y Cc = (D30)²/(D10·D60) si hay datos suficientes.',
        formulas: [
            { eq: '% retenido = (mi / M) × 100', desc: 'mi = masa retenida en el tamiz i; M = masa total de la muestra.' },
            { eq: '% pasa = 100 − % retenido acumulado', desc: 'Fracción que atraviesa el tamiz considerado.' },
            { eq: 'Cu = D60 / D10', desc: 'Coeficiente de uniformidad.' },
            { eq: 'Cc = (D30)² / (D10 · D60)', desc: 'Coeficiente de curvatura.' }
        ],
        analisisGuia: 'Analizar predominio de grava, arena o finos, y si el suelo es bien o mal graduado según Cu y Cc.',
        conclusionesGuia: 'Resumir la distribución granulométrica y los parámetros D10, D30, D60, Cu y Cc obtenidos.',
        referencias: [
            'Guía FLA-23 — Granulometría.',
            'ASTM D 422 / INV E-123.'
        ],
        canvasId: 'canvas-granulo'
    },
    limites: {
        tituloFLA: 'Límites de Atterberg (LL, LP e IP)',
        intro: 'Los límites de Atterberg caracterizan la consistencia de suelos finos con la variación del contenido de agua. El límite líquido (LL), el límite plástico (LP) y el índice de plasticidad (IP = LL − LP) son esenciales para la clasificación y el comportamiento de suelos cohesivos (ASTM D 4318 / FLA-23).',
        objetivoGeneral: 'Determinar el límite líquido, el límite plástico y el índice de plasticidad de la muestra.',
        objetivosEspecificos: [
            'Obtener la curva de fluidez (humedad vs número de golpes) y el LL a 25 golpes.',
            'Determinar el LP e IP = LL − LP.',
            'Interpretar la plasticidad del suelo.'
        ],
        materiales: 'Copa de Casagrande (o equipo equivalente), ranurador, espátula, balanza, cápsulas, horno y tamiz N.º 40.',
        proc: 'Preparar pasta que pasa el N.º 40; realizar puntos de LL; trazar curva de fluidez; obtener LL; determinar LP por rollitos; calcular IP.',
        formulas: [
            { eq: 'w = (Mw / Ms) × 100', desc: 'Humedad de cada punto del ensayo.' },
            { eq: 'IP = LL − LP', desc: 'Índice de plasticidad.' }
        ],
        analisisGuia: 'Interpretar la plasticidad (baja, media, alta) y el comportamiento frente a cambios de humedad. Relacionar con la clasificación de finos.',
        conclusionesGuia: 'Reportar LL, LP e IP y su significado para el suelo ensayado.',
        referencias: [
            'Guía FLA-23 — Límites de Atterberg.',
            'ASTM D 4318 / INV E-125.'
        ],
        canvasId: 'canvas-limites'
    },
    gravedad: {
        tituloFLA: 'Gravedad específica de las partículas sólidas (Gs)',
        intro: 'La gravedad específica Gs es la relación entre la masa de las partículas sólidas y la masa de un volumen igual de agua a temperatura de referencia. Interviene en las relaciones de fase (índice de vacíos, porosidad, grado de saturación).',
        objetivoGeneral: 'Determinar la gravedad específica de los sólidos del suelo (Gs).',
        objetivosEspecificos: [
            'Registrar las masas del picnómetro en las condiciones del ensayo.',
            'Calcular Gs y compararlo con rangos típicos.',
            'Identificar posibles fuentes de error (aire atrapado, temperatura, humedad residual).'
        ],
        materiales: 'Picnómetro, balanza, agua destilada, termómetro, bomba de vacío si aplica, horno.',
        proc: 'Calibrar el picnómetro, desairear, registrar masas y temperatura, y aplicar la fórmula de Gs según la norma de referencia.',
        formulas: [
            { eq: 'Gs = Ms / (Ms + Mpw − Mpsw)', desc: 'Forma típica con masas de picnómetro+agua y picnómetro+suelo+agua (ajustar según protocolo del laboratorio).' }
        ],
        analisisGuia: 'Comparar Gs con valores típicos (p. ej. 2,65–2,70 para muchos minerales). Discutir aire atrapado, temperatura y humedad residual.',
        conclusionesGuia: 'Reportar Gs y su utilidad en cálculos posteriores de fase.',
        referencias: ['ASTM D 854 / NTC 1974', 'Guía FLA-23'],
        canvasId: null
    },
    compactacion: {
        tituloFLA: 'Compactación Proctor — relaciones humedad–peso unitario seco',
        intro: 'La compactación mejora la densidad y la resistencia del suelo. El ensayo Proctor relaciona el contenido de humedad con el peso unitario seco bajo una energía de compactación definida, permitiendo obtener la humedad óptima (wopt) y la densidad seca máxima (γd máx).',
        objetivoGeneral: 'Determinar la curva de compactación y obtener wopt y γd máx.',
        objetivosEspecificos: [
            'Calcular humedad y densidades húmeda y seca en cada punto.',
            'Construir la curva γd vs w.',
            'Identificar humedad óptima y densidad seca máxima.'
        ],
        materiales: 'Molde Proctor, pisón, balanza, horno, regla, recipientes y muestra.',
        proc: 'Compactar puntos a distintas humedades, determinar γh y w, calcular γd = γh/(1+w) y graficar la curva de compactación.',
        formulas: [
            { eq: 'γh = Mh / V', desc: 'Densidad húmeda.' },
            { eq: 'γd = γh / (1 + w)', desc: 'Densidad seca (w en decimal).' }
        ],
        analisisGuia: 'Analizar la forma de la curva, la relación agua–compactación y el significado de wopt en obra.',
        conclusionesGuia: 'Reportar wopt y γd máx como parámetros de control de compactación.',
        referencias: ['ASTM D 698 / D 1557', 'Guía FLA-23'],
        canvasId: 'canvas-proctor'
    },
    densidad: {
        tituloFLA: 'Densidad in situ (cono de arena u otro método)',
        intro: 'La densidad de campo verifica el grado de compactación logrado en obra. Se determina la densidad húmeda y seca del suelo in situ y, si existe Proctor de referencia, el grado de compactación.',
        objetivoGeneral: 'Determinar la densidad de campo y el grado de compactación cuando aplique.',
        objetivosEspecificos: [
            'Obtener masa y volumen del material extraído.',
            'Calcular densidades húmeda y seca.',
            'Comparar con γd máx del Proctor si está disponible.'
        ],
        materiales: 'Cono de arena (o método del balón), arena calibrada, balanza, herramientas de excavación.',
        proc: 'Excavar el hueco, determinar volumen, pesar el material, obtener w y calcular densidades y grado de compactación.',
        formulas: [
            { eq: 'γd campo = γh / (1 + w)', desc: 'Densidad seca de campo.' },
            { eq: 'GC = (γd campo / γd máx) × 100', desc: 'Grado de compactación (%).' }
        ],
        analisisGuia: 'Comparar el grado de compactación con el porcentaje exigido por el proyecto o la especificación.',
        conclusionesGuia: 'Reportar γd de campo y GC, e indicar si cumple el criterio de obra.',
        referencias: ['ASTM D 1556', 'Guía FLA-23'],
        canvasId: null
    },
    clasificacion: {
        tituloFLA: 'Clasificación de suelos (SUCS)',
        intro: 'El Sistema Unificado de Clasificación de Suelos (SUCS) asigna un símbolo de grupo a partir de la granulometría y, en finos, de los límites de Atterberg (ASTM D 2487 / INV E-181 / FLA-23).',
        objetivoGeneral: 'Clasificar el suelo según el sistema SUCS a partir de los datos de laboratorio.',
        objetivosEspecificos: [
            'Determinar si el suelo es grueso o fino.',
            'Aplicar criterios de grava/arena y de plasticidad de finos.',
            'Asignar el símbolo SUCS y justificarlo con los datos.'
        ],
        materiales: 'Resultados de granulometría y de límites de Atterberg; carta de plasticidad.',
        proc: '1) ¿Finos > 50 %? 2) Si grueso: grava vs arena. 3) Caracterizar finos con LL e IP. 4) Asignar símbolo (GW, SP, CL, CH, etc.).',
        formulas: [
            { eq: 'IP = LL − LP', desc: 'Índice de plasticidad usado en la carta de Casagrande.' }
        ],
        analisisGuia: 'Explicar por qué se obtuvo el símbolo: porcentajes de grava/arena/finos y posición en la carta de plasticidad.',
        conclusionesGuia: 'Enunciar el símbolo SUCS y el nombre del grupo (p. ej. SP — arena mal graduada).',
        referencias: ['ASTM D 2487', 'INV E-181', 'Guía FLA-23'],
        canvasId: 'canvas-sucs'
    },
    permeabilidad: {
        tituloFLA: 'Permeabilidad de suelos (carga constante o variable)',
        intro: 'El coeficiente de permeabilidad k cuantifica la capacidad del suelo para conducir agua. Se determina en laboratorio con permeámetro de carga constante (granulares) o variable (finos), aplicando la ley de Darcy.',
        objetivoGeneral: 'Determinar el coeficiente de permeabilidad k de la muestra.',
        objetivosEspecificos: [
            'Registrar carga hidráulica, caudales o tiempos según el método.',
            'Calcular k mediante la ley de Darcy.',
            'Interpretar el comportamiento hidráulico del suelo.'
        ],
        materiales: 'Permeámetro, muestra, agua, cronómetro, probeta o balanza según el método.',
        proc: 'Saturar la muestra, aplicar el gradiente hidráulico, medir caudales o tiempos y calcular k.',
        formulas: [
            { eq: 'q = k · i · A', desc: 'Ley de Darcy: caudal, gradiente e área de la sección.' },
            { eq: 'k = (q · L) / (A · Δh)', desc: 'Forma típica a carga constante.' }
        ],
        analisisGuia: 'Relacionar k con el tamaño de partículas y clasificar cualitativamente el suelo como más o menos permeable.',
        conclusionesGuia: 'Reportar k y su implicación en drenaje o filtración.',
        referencias: ['ASTM D 2434', 'Guía FLA-23'],
        canvasId: 'canvas-perm'
    },
    corte: {
        tituloFLA: 'Ensayo de corte directo (condición CD)',
        intro: 'El ensayo de corte directo determina la resistencia al corte del suelo sobre un plano impuesto. A partir de varios niveles de esfuerzo normal se obtiene la envolvente de falla y los parámetros c y φ del criterio de Mohr–Coulomb.',
        objetivoGeneral: 'Determinar la cohesión c y el ángulo de fricción interna φ del suelo mediante corte directo.',
        objetivosEspecificos: [
            'Registrar esfuerzos normales y cortantes de falla en cada ensayo.',
            'Obtener la envolvente τ–σn y los parámetros c y φ.',
            'Construir o interpretar los círculos de Mohr asociados.'
        ],
        materiales: 'Caja de corte, celdas de carga, marco de carga, muestra preparada según FLA-23.',
        proc: 'Montaje, consolidación si aplica, corte a velocidad controlada, registro de τ de falla, regresión de la envolvente y cálculo de σ₁, σ₃, R y centro.',
        formulas: [
            { eq: 'τ = c + σn · tan(φ)', desc: 'Criterio de Mohr–Coulomb (c en kPa, φ en grados).' },
            { eq: 'R = (σ₁ − σ₃) / 2', desc: 'Radio del círculo de Mohr (kPa).' },
            { eq: 'C = (σ₁ + σ₃) / 2', desc: 'Centro del círculo de Mohr (kPa).' }
        ],
        analisisGuia: 'Analizar la influencia del esfuerzo normal, la interpretación de c y φ y la clasificación orientativa del suelo.',
        conclusionesGuia: 'Reportar c, φ y la coherencia de la envolvente con los puntos de falla.',
        referencias: ['ASTM D 3080', 'NTC 1917', 'Guía FLA-23 de corte directo', 'Das — Principles of Geotechnical Engineering'],
        canvasId: 'canvas-corte'
    },
    inconfinada: {
        tituloFLA: 'Compresión inconfinada',
        intro: 'La compresión inconfinada determina la resistencia a la compresión axial de un suelo cohesivo sin confinamiento lateral (σ₃ = 0). Se obtiene qu y, en condiciones no drenadas, cu ≈ qu/2.',
        objetivoGeneral: 'Determinar la resistencia a la compresión inconfinada qu y la cohesión no drenada cu.',
        objetivosEspecificos: [
            'Registrar la curva esfuerzo–deformación.',
            'Identificar qu y la deformación en la falla.',
            'Calcular cu = qu/2 cuando aplique.'
        ],
        materiales: 'Prensa de compresión, deformímetros, probeta tallada.',
        proc: 'Preparar la probeta, cargar hasta la falla, registrar pares carga–deformación y calcular esfuerzos.',
        formulas: [
            { eq: 'qu = Pfalla / A', desc: 'Resistencia a la compresión inconfinada.' },
            { eq: 'cu = qu / 2', desc: 'Cohesión no drenada (φ ≈ 0).' }
        ],
        analisisGuia: 'Analizar el comportamiento esfuerzo–deformación, la forma de falla y la resistencia del suelo.',
        conclusionesGuia: 'Reportar qu, cu y la deformación en la falla.',
        referencias: ['ASTM D 2166', 'Guía FLA-23'],
        canvasId: 'canvas-inconf'
    },
    consolidacion: {
        tituloFLA: 'Consolidación unidimensional',
        intro: 'La consolidación unidimensional evalúa la magnitud y la velocidad de compresión del suelo bajo carga axial con deformación lateral restringida. Se obtienen parámetros como Cc, Cv y la presión de preconsolidación.',
        objetivoGeneral: 'Determinar los parámetros de consolidación del suelo a partir del ensayo edométrico.',
        objetivosEspecificos: [
            'Registrar deformaciones por escalón de carga.',
            'Construir curvas e–log σ′ y deformación–log t cuando aplique.',
            'Estimar Cc, Cv y σ′p según el procedimiento del laboratorio.'
        ],
        materiales: 'Edómetro, piedras porosas, diales o LVDT, marco de carga.',
        proc: 'Montaje, saturación, aplicación de escalones de carga, registro de lecturas y construcción de curvas de consolidación.',
        formulas: [
            { eq: 'e = e0 − ΔH / H0 · (1 + e0)', desc: 'Relación típica entre cambio de altura e índice de vacíos (ajustar según datos).' },
            { eq: 'Cc = −Δe / Δlog σ′', desc: 'Índice de compresión en el tramo virgen.' }
        ],
        analisisGuia: 'Interpretar compresibilidad, consolidación primaria y estado de preconsolidación del suelo.',
        conclusionesGuia: 'Reportar Cc, Cv, σ′p y e0 según lo obtenido en la práctica.',
        referencias: ['ASTM D 2435', 'NTC 1967', 'Guía FLA-23'],
        canvasId: 'canvas-consol'
    },
    triaxial: {
        tituloFLA: 'Ensayo triaxial (UU / CU / CD)',
        intro: 'El ensayo triaxial permite obtener la resistencia y las trayectorias de esfuerzo bajo confinamiento controlado. Debe especificarse la modalidad: UU, CU o CD.',
        objetivoGeneral: 'Determinar parámetros de resistencia (c, φ) y el comportamiento esfuerzo–deformación bajo confinamiento.',
        objetivosEspecificos: [
            'Registrar curvas esfuerzo desviador–deformación para cada σ₃.',
            'Construir círculos de Mohr y la envolvente de falla.',
            'Obtener c y φ según la modalidad del ensayo.'
        ],
        materiales: 'Cámara triaxial, sistema de presión, marco de carga, probetas.',
        proc: 'Preparación, saturación si aplica, confinamiento, trayectoria de carga y registro de esfuerzos y deformaciones.',
        formulas: [
            { eq: 'σ₁ − σ₃ = esfuerzo desviador', desc: 'Diferencia de esfuerzos principales.' },
            { eq: 'τ = c + σ · tan(φ)', desc: 'Envolvente de falla en términos de esfuerzos efectivos o totales según la modalidad.' }
        ],
        analisisGuia: 'Comparar probetas, influencia del confinamiento y forma de falla; interpretar c y φ.',
        conclusionesGuia: 'Reportar σ₁, σ₃, c, φ y el tipo de comportamiento según UU, CU o CD.',
        referencias: ['ASTM D 2850 y variantes', 'NTC 2041'],
        canvasId: 'canvas-triaxial'
    }
};



var ENSAYOS_INFORME = {
    humedad: {
        titulo: 'INFORME DE LABORATORIO: ENSAYO DE CONTENIDO DE HUMEDAD',
        tituloCorto: 'Contenido de humedad',
        materia: 'Mecánica de Suelos I',
        dataKey: 'h'
    },
    granulometria: {
        titulo: 'INFORME DE LABORATORIO: ENSAYO DE GRANULOMETRÍA',
        tituloCorto: 'Granulometría',
        materia: 'Mecánica de Suelos I',
        dataKey: 'g'
    },
    limites: {
        titulo: 'INFORME DE LABORATORIO: ENSAYO DE LÍMITES DE ATTERBERG',
        tituloCorto: 'Límites de Atterberg',
        materia: 'Mecánica de Suelos I',
        dataKey: 'l'
    },
    gravedad: {
        titulo: 'INFORME DE LABORATORIO: ENSAYO DE GRAVEDAD ESPECÍFICA',
        tituloCorto: 'Gravedad específica',
        materia: 'Mecánica de Suelos I',
        dataKey: 'ge'
    },
    compactacion: {
        titulo: 'INFORME DE LABORATORIO: ENSAYO DE COMPACTACIÓN PROCTOR',
        tituloCorto: 'Compactación Proctor',
        materia: 'Mecánica de Suelos I',
        dataKey: 'cp'
    },
    densidad: {
        titulo: 'INFORME DE LABORATORIO: ENSAYO DE DENSIDAD IN SITU',
        tituloCorto: 'Densidad in situ',
        materia: 'Mecánica de Suelos I',
        dataKey: 'd'
    },
    clasificacion: {
        titulo: 'INFORME DE LABORATORIO: ENSAYO DE CLASIFICACIÓN DE SUELOS',
        tituloCorto: 'Clasificación de suelos',
        materia: 'Mecánica de Suelos I',
        dataKey: 'c'
    },
    permeabilidad: {
        titulo: 'INFORME DE LABORATORIO: ENSAYO DE PERMEABILIDAD',
        tituloCorto: 'Permeabilidad',
        materia: 'Mecánica de Suelos I',
        dataKey: 'p'
    },
    corte: {
        titulo: 'INFORME DE LABORATORIO: ENSAYO DE CORTE DIRECTO',
        tituloCorto: 'Corte directo',
        materia: 'Mecánica de Suelos II',
        dataKey: 'corte'
    },
    inconfinada: {
        titulo: 'INFORME DE LABORATORIO: ENSAYO DE COMPRESIÓN INCONFINADA',
        tituloCorto: 'Compresión inconfinada',
        materia: 'Mecánica de Suelos II',
        dataKey: 'inconfinada'
    },
    consolidacion: {
        titulo: 'INFORME DE LABORATORIO: ENSAYO DE CONSOLIDACIÓN',
        tituloCorto: 'Consolidación',
        materia: 'Mecánica de Suelos II',
        dataKey: 'consolidacion'
    },
    triaxial: {
        titulo: 'INFORME DE LABORATORIO: ENSAYO DE TRIAXIAL',
        tituloCorto: 'Triaxial',
        materia: 'Mecánica de Suelos II',
        dataKey: 'triaxial'
    },

    traccion: {
        titulo: 'INFORME DE LABORATORIO: ENSAYO DE TRACCIÓN',
        tituloCorto: 'Tracción',
        materia: 'Resistencia de Materiales'
    },
    compresion: {
        titulo: 'INFORME DE LABORATORIO: ENSAYO DE COMPRESIÓN',
        tituloCorto: 'Compresión',
        materia: 'Resistencia de Materiales'
    },
    flexion: {
        titulo: 'INFORME DE LABORATORIO: ENSAYO DE FLEXIÓN',
        tituloCorto: 'Flexión',
        materia: 'Resistencia de Materiales'
    },
    dureza: {
        titulo: 'INFORME DE LABORATORIO: ENSAYO DE DUREZA',
        tituloCorto: 'Dureza',
        materia: 'Resistencia de Materiales'
    },

};

function resumenDatosEnsayo(tipo) {
    var meta = ENSAYOS_INFORME[tipo];
    if (!meta) return ['No hay datos del ensayo.'];
    var lines = [];
    if (tipo === 'corte') {
        var d = window.__datosEnsayoMS2 && window.__datosEnsayoMS2.corte;
        if (!d) return ['Primero calcula el ensayo de corte directo.'];
        lines.push('Ángulo de fricción φ = ' + Number(d.phi).toFixed(1) + '°');
        lines.push('Cohesión c = ' + Number(d.c).toFixed(2) + ' kPa');
        lines.push('σ₁ medio ≈ ' + Number(d.avgS1).toFixed(2) + ' kPa');
        lines.push('σ₃ medio ≈ ' + Number(d.avgS3).toFixed(2) + ' kPa');
        if (d.pts) {
            d.pts.forEach(function(p, i) {
                lines.push('Punto ' + (i + 1) + ': σn = ' + p.sn.toFixed(2) + ' kPa, τ = ' + p.t.toFixed(2) + ' kPa');
            });
        }
        return lines;
    }
    var bag = window.__datosEnsayo || {};
    var bag2 = window.__datosEnsayoMS2 || {};
    var data = bag[meta.dataKey] || bag[tipo] || bag2[meta.dataKey] || bag2[tipo] || null;
    if (!data) return ['Primero calcula y/o guarda los datos del ensayo.'];
    if (data.texto) lines.push(String(data.texto));
    if (data.w != null) lines.push('Contenido de humedad w = ' + Number(data.w).toFixed(2) + ' %');
    if (data.gs != null) lines.push('Gravedad específica Gs = ' + Number(data.gs).toFixed(3));
    if (data.k != null) lines.push('Coeficiente de permeabilidad k = ' + Number(data.k).toExponential(3) + ' cm/s');
    if (data.simbolo) lines.push('Clasificación: ' + data.simbolo);
    if (data.ll != null) lines.push('LL = ' + data.ll + ', IP = ' + (data.ip != null ? data.ip : '—'));
    if (data.gPct != null) lines.push('Grava ' + data.gPct + ' %, Arena ' + data.aPct + ' %, Finos ' + data.fPct + ' %');
    if (data.gd != null) lines.push('γd = ' + Number(data.gd).toFixed(3) + ' g/cm³, w = ' + Number(data.w).toFixed(2) + ' %');
    if (data.max && data.max.gamma) lines.push('γd máx ≈ ' + Number(data.max.gamma).toFixed(3));
    if (data.cu != null) lines.push('cu = ' + Number(data.cu).toFixed(2) + ' kPa');
    if (data.qu != null) lines.push('qu = ' + Number(data.qu).toFixed(2) + ' kPa');
    if (!lines.length) {
        try { lines.push(JSON.stringify(data).slice(0, 400)); } catch (e) { lines.push('Datos calculados disponibles.'); }
    }
    return lines;
}

function aulaDatosInformeEnsayo(materiaPreferida) {
    var vacio = {
        estudiante: '—',
        codigo: '—',
        docente: '—',
        grupo: '—',
        asignatura: materiaPreferida || 'Mecánica de Suelos II'
    };
    try {
        if (typeof aulaGetSession !== 'function') return vacio;
        var session = aulaGetSession();
        if (!session) return vacio;
        var user = (typeof aulaUsuarioCompleto === 'function') ? aulaUsuarioCompleto(session) : session;
        if (!user) return vacio;

        var asignatura = materiaPreferida || 'Mecánica de Suelos II';
        // Preferir materia del estudiante que coincida con el ensayo
        var mats = (typeof aulaMateriasUsuario === 'function') ? aulaMateriasUsuario(user) : (user.materias || []);
        var match = null;
        for (var i = 0; i < mats.length; i++) {
            var n = String(mats[i].nombre || '').toLowerCase();
            if (n.indexOf('suelos ii') >= 0 || n.indexOf('suelos 2') >= 0 || n === asignatura.toLowerCase()) {
                match = mats[i];
                break;
            }
        }
        if (!match && mats.length) match = mats[0];
        if (match) {
            asignatura = match.nombre || asignatura;
        }
        var grupo = match ? (match.grupo || '') : (user.grupo || '');
        if (typeof aulaGrupoDeMateria === 'function') {
            var g2 = aulaGrupoDeMateria(user, asignatura);
            if (g2) grupo = g2;
        }

        // Código estudiantil del registro
        var codigo = user.codigo || user.codigoEstudiante || '';
        if (!codigo && user.email) {
            var m = String(user.email).split('@')[0].match(/(\d{5,})/);
            if (m) codigo = m[1];
        }

        // Docente del grupo/materia
        var docenteNombre = '—';
        if (user.rol === 'docente') {
            docenteNombre = user.nombre || '—';
        } else {
            var users = (typeof aulaLoad === 'function' && typeof AULA_KEYS !== 'undefined')
                ? aulaLoad(AULA_KEYS.users, [])
                : [];
            var gNorm = String(grupo || '').trim().toUpperCase();
            for (var j = 0; j < users.length; j++) {
                var du = users[j];
                if (!du || du.rol !== 'docente') continue;
                var dMats = du.materias || [];
                for (var k = 0; k < dMats.length; k++) {
                    var dm = dMats[k];
                    if (!dm || dm.nombre !== asignatura) continue;
                    var gruposDoc = (dm.grupos && dm.grupos.length)
                        ? dm.grupos
                        : String(dm.grupo || '').split(/[,;]/).map(function(x) { return x.trim(); }).filter(Boolean);
                    var okG = !gNorm || gruposDoc.some(function(g) {
                        return String(g).trim().toUpperCase() === gNorm;
                    });
                    if (okG) {
                        docenteNombre = du.nombre || du.email || '—';
                        break;
                    }
                }
                if (docenteNombre !== '—') break;
            }
        }

        return {
            estudiante: user.rol === 'docente' ? (user.nombre || '—') : (user.nombre || '—'),
            codigo: codigo || '—',
            docente: docenteNombre,
            grupo: grupo || '—',
            asignatura: asignatura || '—'
        };
    } catch (e) {
        return vacio;
    }
}


/** Datos de entrada / tablas según tipo de ensayo */
function construirDatosYCalculosInforme(tipo, api) {
    var addP = api.addParagraph, addH = api.addHeading, addT = api.addTablaColor;
    if (tipo === 'granulometria') {
        var dg = (window.__datosEnsayo && window.__datosEnsayo.g) || {};
        var tabla = dg.tabla || [];
        addP('Los datos del tamizado se resumen en la siguiente tabla. Las masas están en gramos y los porcentajes se calculan respecto a la masa total de la muestra.');
        if (tabla.length) {
            var headers = ['Tamiz', 'Abertura (mm)', 'Masa retenida (g)', '% retenido', '% ret. acum.', '% que pasa'];
            var rows = tabla.map(function(r) {
                return [
                    r.name,
                    r.dLabel != null ? r.dLabel : (typeof r.d === 'number' ? r.d.toFixed(3) : r.d),
                    Number(r.ret).toFixed(1),
                    Number(r.pctRet).toFixed(1),
                    Number(r.pctAcum).toFixed(1),
                    Number(r.pctPasa).toFixed(1)
                ];
            });
            rows.push([
                'Total',
                '—',
                Number(dg.total || 0).toFixed(1),
                '100.0',
                '100.0',
                '—'
            ]);
            addT(headers, rows);
        } else {
            addP('Complete el ensayo de granulometría (CALCULAR) para poblar la tabla de tamices.');
        }
        if (dg.D10 != null || dg.Cu != null) {
            addP('Parámetros de la curva: D₁₀ = ' + (dg.D10 != null ? Number(dg.D10).toFixed(4) + ' mm' : '—') +
                '; D₃₀ = ' + (dg.D30 != null ? Number(dg.D30).toFixed(4) + ' mm' : '—') +
                '; D₆₀ = ' + (dg.D60 != null ? Number(dg.D60).toFixed(4) + ' mm' : '—') +
                '; Cu = ' + (dg.Cu != null ? Number(dg.Cu).toFixed(2) : '—') +
                '; Cc = ' + (dg.Cc != null ? Number(dg.Cc).toFixed(2) : '—') + '.');
        }
        return tabla.length > 0;
    }
    if (tipo === 'humedad') {

        var dh = (window.__datosEnsayo && (window.__datosEnsayo.h || window.__datosEnsayo.humedad)) || {};
        addP('Se registran las masas del ensayo de contenido de humedad (unidades: g).');
        var filas = [];
        if (dh.mr != null) filas.push(['Masa del recipiente (Mr)', Number(dh.mr).toFixed(2), 'g']);
        if (dh.mh != null || dh.humedo != null) filas.push(['Masa recipiente + suelo húmedo', Number(dh.mh != null ? dh.mh : dh.humedo).toFixed(2), 'g']);
        if (dh.ms != null || dh.seco != null) filas.push(['Masa recipiente + suelo seco', Number(dh.ms != null ? dh.ms : dh.seco).toFixed(2), 'g']);
        if (dh.agua != null) filas.push(['Masa de agua (Mw)', Number(dh.agua).toFixed(2), 'g']);
        if (dh.suelo != null) filas.push(['Masa de sólidos (Ms)', Number(dh.suelo).toFixed(2), 'g']);
        if (filas.length) addT(['Magnitud', 'Valor', 'Unidad'], filas);
        else if (api.resumen && api.resumen.length) api.resumen.forEach(function(ln) { addP('• ' + ln); });
        else addP('Complete el ensayo de humedad en GeoMetrics para poblar esta tabla.');
        return filas.length > 0;
    }
    if (tipo === 'corte') {
        var d0 = window.__datosEnsayoMS2 && window.__datosEnsayoMS2.corte;
        if (d0 && d0.pts && d0.pts.length) {
            addP('Datos de falla por ensayo (esfuerzos en kPa).');
            addT(
                ['Ensayo', 'σn (kPa)', 'τ (kPa)', 'σ₁ (kPa)', 'σ₃ (kPa)'],
                d0.pts.map(function(p, i) {
                    return ['E' + (i + 1), Number(p.sn).toFixed(2), Number(p.t).toFixed(2), Number(p.s1).toFixed(2), Number(p.s3).toFixed(2)];
                })
            );
            return true;
        }
        addP('No hay puntos de corte registrados en esta sesión.');
        return false;
    }
    if (tipo === 'inconfinada') {
        var di = window.__datosEnsayoMS2 && window.__datosEnsayoMS2.inconfinada;
        if (di && di.pts) {
            addT(['ε (%)', 'σ (kPa)', 'P (N)', 'ΔL'], di.pts.map(function(p) {
                return [Number(p.eps).toFixed(2), Number(p.sig).toFixed(2), Number(p.P).toFixed(1), Number(p.dl).toFixed(2)];
            }));
            return true;
        }
    }
    // genérico
    if (api.resumen && api.resumen.length) {
        api.resumen.forEach(function(ln) { addP('• ' + ln); });
        return true;
    }
    addP('Registre los datos del ensayo en GeoMetrics y vuelva a generar el informe.');
    return false;
}

function construirCalculosNumericosInforme(tipo, api) {
    var addP = api.addParagraph;
    if (tipo === 'granulometria') {
        var dg = (window.__datosEnsayo && window.__datosEnsayo.g) || {};
        var tabla = dg.tabla || [];
        var total = dg.total || 0;
        if (!tabla.length || !total) {
            addP('No hay datos suficientes para desarrollar el ejemplo de cálculo.');
            return;
        }
        // Elegir un tamiz intermedio con masa > 0 (p. ej. N.º 40)
        var ej = null;
        for (var i = 0; i < tabla.length; i++) {
            if (tabla[i].name && /40|N\.º 40|#40/i.test(tabla[i].name) && tabla[i].ret > 0) {
                ej = tabla[i];
                break;
            }
        }
        if (!ej) {
            for (var j = 0; j < tabla.length; j++) {
                if (tabla[j].name !== 'Fondo' && tabla[j].ret > 0) { ej = tabla[j]; break; }
            }
        }
        if (!ej) { addP('No hay masas retenidas para el ejemplo de cálculo.'); return; }

        addP('Ejemplo de cálculo (tamiz ' + ej.name + '):');
        addP('% retenido = (masa retenida / masa total) × 100');
        addP('% retenido = (' + Number(ej.ret).toFixed(1) + ' g / ' + Number(total).toFixed(1) + ' g) × 100 = ' + Number(ej.pctRet).toFixed(1) + ' %');

        // acumular nombres previos
        var prev = [];
        var suma = 0;
        for (var k = 0; k < tabla.length; k++) {
            if (tabla[k].name === 'Fondo') break;
            suma += tabla[k].pctRet;
            prev.push(Number(tabla[k].pctRet).toFixed(1));
            if (tabla[k].name === ej.name) break;
        }
        addP('% retenido acumulado = suma de los % retenidos hasta este tamiz');
        if (prev.length > 1) {
            addP('% retenido acumulado = ' + prev.join(' + ') + ' = ' + Number(ej.pctAcum).toFixed(1) + ' %');
        } else {
            addP('% retenido acumulado = ' + Number(ej.pctAcum).toFixed(1) + ' %');
        }
        addP('% que pasa = 100 − % retenido acumulado');
        addP('% que pasa = 100 − ' + Number(ej.pctAcum).toFixed(1) + ' = ' + Number(ej.pctPasa).toFixed(1) + ' %');
        addP('El mismo procedimiento se aplica a cada fila de la tabla de resultados.');
        if (dg.Cu != null) {
            addP('Coeficiente de uniformidad: Cu = D₆₀ / D₁₀ = ' + Number(dg.Cu).toFixed(2) +
                (dg.Cc != null ? ('; Coeficiente de curvatura: Cc = (D₃₀)² / (D₁₀·D₆₀) = ' + Number(dg.Cc).toFixed(2)) : '') + '.');
        }
        return;
    }
    if (tipo === 'humedad') {
        var dh = (window.__datosEnsayo && (window.__datosEnsayo.h || window.__datosEnsayo.humedad)) || {};
        if (dh.agua != null && dh.suelo != null) {
            addP('Mw = ' + Number(dh.agua).toFixed(2) + ' g');
            addP('Ms = ' + Number(dh.suelo).toFixed(2) + ' g');
            if (dh.w != null) addP('w = (Mw/Ms)×100 = ' + Number(dh.w).toFixed(2) + ' %');
        } else if (dh.w != null) {
            addP('w = ' + Number(dh.w).toFixed(2) + ' %');
        } else {
            addP('Aplique w = (Mw/Ms)×100 con las masas registradas.');
        }
        return;
    }
    if (tipo === 'corte') {
        var d0 = window.__datosEnsayoMS2 && window.__datosEnsayoMS2.corte;
        if (d0) {
            addP('De la regresión τ = c + σn·tan(φ):');
            addP('φ = ' + Number(d0.phi).toFixed(1) + '°');
            addP('c = ' + Number(d0.c).toFixed(2) + ' kPa');
            if (d0.pts) {
                d0.pts.forEach(function(p, i) {
                    var R = (typeof p.radio === 'number') ? p.radio : (Number(p.s1) - Number(p.s3)) / 2;
                    var C = (typeof p.centro === 'number') ? p.centro : (Number(p.s1) + Number(p.s3)) / 2;
                    addP('E' + (i + 1) + ': R = (σ₁−σ₃)/2 = ' + Number(R).toFixed(2) + ' kPa; Centro = (σ₁+σ₃)/2 = ' + Number(C).toFixed(2) + ' kPa');
                });
            }
        }
        return;
    }
    if (tipo === 'inconfinada') {
        var di = window.__datosEnsayoMS2 && window.__datosEnsayoMS2.inconfinada;
        if (di) {
            addP('qu = ' + Number(di.qu).toFixed(2) + ' kPa');
            addP('cu = qu/2 = ' + Number(di.cu).toFixed(2) + ' kPa');
        }
        return;
    }
    addP('Los cálculos numéricos se detallan a partir de los datos de la sección anterior.');
}

function construirResultadosInforme(tipo, api) {
    var addP = api.addParagraph, addT = api.addTablaColor;
    if (tipo === 'humedad') {
        var dh = (window.__datosEnsayo && (window.__datosEnsayo.h || window.__datosEnsayo.humedad)) || {};
        addP('Resultado principal del ensayo de contenido de humedad:');
        if (dh.w != null) {
            addT(['Parámetro', 'Valor', 'Unidad'], [['Contenido de humedad w', Number(dh.w).toFixed(2), '%']]);
        } else {
            addP('No se obtuvo w en esta sesión.');
        }
        return;
    }
    if (tipo === 'corte') {
        var d0 = window.__datosEnsayoMS2 && window.__datosEnsayoMS2.corte;
        if (d0) {
            addT(['Parámetro', 'Valor', 'Unidad'], [
                ['Ángulo de fricción φ', Number(d0.phi).toFixed(1), '°'],
                ['Cohesión c', Number(d0.c).toFixed(2), 'kPa'],
                ['σ₁ medio', Number(d0.avgS1).toFixed(2), 'kPa'],
                ['σ₃ medio', Number(d0.avgS3).toFixed(2), 'kPa']
            ]);
            if (d0.pts && d0.pts.length) {
                addP('Tabla de Mohr (R y centro en kPa):');
                addT(
                    ['Ensayo', 'σ₁', 'σ₃', 'R', 'Centro'],
                    d0.pts.map(function(p, i) {
                        var s1 = Number(p.s1), s3 = Number(p.s3);
                        var R = (typeof p.radio === 'number') ? p.radio : (s1 - s3) / 2;
                        var C = (typeof p.centro === 'number') ? p.centro : (s1 + s3) / 2;
                        return ['E' + (i + 1), s1.toFixed(2), s3.toFixed(2), Number(R).toFixed(2), Number(C).toFixed(2)];
                    })
                );
            }
        } else addP('Sin resultados de corte en esta sesión.');
        return;
    }
    if (tipo === 'inconfinada') {
        var di = window.__datosEnsayoMS2 && window.__datosEnsayoMS2.inconfinada;
        if (di) {
            addT(['Parámetro', 'Valor', 'Unidad'], [
                ['qu', Number(di.qu).toFixed(2), 'kPa'],
                ['cu', Number(di.cu).toFixed(2), 'kPa'],
                ['ε en falla', di.peak ? Number(di.peak.eps).toFixed(2) : '—', '%']
            ]);
        }
        return;
    }
    if (api.resumen && api.resumen.length) {
        addP('Valores obtenidos en GeoMetrics:');
        api.resumen.forEach(function(ln) { addP('• ' + ln); });
    } else {
        addP('Complete el ensayo para listar resultados numéricos.');
    }
}

function construirAnalisisEspecifico(tipo, api) {
    var addP = api.addParagraph;
    if (tipo === 'humedad') {
        var dh = (window.__datosEnsayo && (window.__datosEnsayo.h || window.__datosEnsayo.humedad)) || {};
        if (dh.w != null) {
            var w = Number(dh.w);
            var nivel = w < 10 ? 'bajo' : (w < 25 ? 'medio' : 'alto');
            addP('Para w = ' + w.toFixed(2) + ' %, el contenido de agua se interpreta como ' + nivel + ' en un sentido orientativo (depende del tipo de suelo y del contexto de muestreo).');
        }
        addP('Este ensayo no clasifica el suelo por sí solo; complementa granulometría, límites y densidades.');
        return;
    }
    if (tipo === 'corte') {
        var d0 = window.__datosEnsayoMS2 && window.__datosEnsayoMS2.corte;
        if (d0 && typeof clasificarSueloCorte === 'function') {
            var cl = clasificarSueloCorte(d0.c, d0.phi);
            if (cl && cl.tipo) addP('Clasificación orientativa a partir de c y φ: ' + cl.tipo + (cl.detalle ? ('. ' + cl.detalle) : ''));
        }
        addP('La envolvente debe ser coherente con los puntos de falla; se recomienda contrastar con FLA-23 y el criterio del docente.');
        return;
    }
    if (tipo === 'inconfinada') {
        addP('El valor de qu refleja la resistencia del suelo cohesivo sin confinamiento; cu = qu/2 aplica bajo el supuesto φ ≈ 0 (no drenado).');
        return;
    }
    addP('Los resultados deben interpretarse según la norma del ensayo y las condiciones de la muestra.');
}

function construirConclusionesEspecificas(tipo, api) {
    var addP = api.addParagraph;
    if (tipo === 'humedad') {
        var dh = (window.__datosEnsayo && (window.__datosEnsayo.h || window.__datosEnsayo.humedad)) || {};
        if (dh.w != null) addP('Se obtuvo un contenido de humedad w = ' + Number(dh.w).toFixed(2) + ' %.');
        addP('El contenido de humedad es una propiedad índice esencial para el análisis de fases y el control de calidad de suelos.');
        return;
    }
    if (tipo === 'corte') {
        var d0 = window.__datosEnsayoMS2 && window.__datosEnsayoMS2.corte;
        if (d0) {
            addP('Se obtuvieron φ = ' + Number(d0.phi).toFixed(1) + '° y c = ' + Number(d0.c).toFixed(2) + ' kPa.');
        }
        addP('Los parámetros de resistencia al corte son insumos para el análisis de estabilidad y capacidad portante, sujetos a revisión docente.');
        return;
    }
    if (tipo === 'inconfinada') {
        var di = window.__datosEnsayoMS2 && window.__datosEnsayoMS2.inconfinada;
        if (di) addP('Se obtuvieron qu = ' + Number(di.qu).toFixed(2) + ' kPa y cu = ' + Number(di.cu).toFixed(2) + ' kPa.');
        return;
    }
    addP('Se completó el ensayo «' + tipo + '» conforme a los objetivos de la práctica.');
    addP('Se recomienda archivar la gráfica generada y contrastar los resultados con la guía FLA-23 y el docente.');
}

function generarInformeCorteDirectoPDF() {
    generarInformeEnsayoPDF('corte');
}

function generarInformeEnsayoPDF(tipoEnsayo) {
    tipoEnsayo = tipoEnsayo || 'corte';
    var metaInf = (typeof ENSAYOS_INFORME !== 'undefined' && ENSAYOS_INFORME[tipoEnsayo])
        ? ENSAYOS_INFORME[tipoEnsayo]
        : { titulo: 'INFORME DE LABORATORIO: ENSAYO DE LABORATORIO', tituloCorto: 'Ensayo', materia: 'Mecánica de Suelos I' };

    var resumen = (typeof resumenDatosEnsayo === 'function') ? resumenDatosEnsayo(tipoEnsayo) : [];
    if (resumen.length === 1 && (resumen[0].indexOf('Primero') === 0 || resumen[0].indexOf('No hay') === 0)) {
        alert(resumen[0]);
        return;
    }

    var btn = document.getElementById('btnInformeCorte') || document.getElementById('btnInforme-' + tipoEnsayo);
    if (btn) {
        btn.disabled = true;
        btn.textContent = 'Generando…';
    }
    function fin() {
        if (btn) {
            btn.disabled = false;
            btn.textContent = 'Descargar informe';
        }
    }

    function loadImageDataURL(src) {
        return new Promise(function(resolve) {
            var img = new Image();
            img.crossOrigin = 'anonymous';
            img.onload = function() {
                try {
                    var c = document.createElement('canvas');
                    var max = 500;
                    var w = img.width, h = img.height;
                    if (w > max || h > max) {
                        var r = Math.min(max / w, max / h);
                        w = Math.round(w * r);
                        h = Math.round(h * r);
                    }
                    c.width = w;
                    c.height = h;
                    c.getContext('2d').drawImage(img, 0, 0, w, h);
                    resolve(c.toDataURL('image/png'));
                } catch (e) { resolve(null); }
            };
            img.onerror = function() { resolve(null); };
            img.src = src;
        });
    }
    function loadFontBase64(url) {
        return fetch(url).then(function(r) {
            if (!r.ok) throw new Error('Fuente no disponible');
            return r.arrayBuffer();
        }).then(function(buf) {
            var bytes = new Uint8Array(buf);
            var chunk = 0x8000, binary = '';
            for (var i = 0; i < bytes.length; i += chunk) {
                binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
            }
            return btoa(binary);
        });
    }

    Promise.all([
        civixLoadScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js'),
        loadImageDataURL('docs/logo_unipamplona.png'),
        loadImageDataURL('docs/logo_ingenieria_civil.png'),
        loadImageDataURL('docs/GeoMetrics.png'),
        loadFontBase64('https://cdn.jsdelivr.net/npm/dejavu-fonts-ttf@2.37.3/ttf/DejaVuSans.ttf').catch(function() { return null; }),
        loadFontBase64('https://cdn.jsdelivr.net/npm/dejavu-fonts-ttf@2.37.3/ttf/DejaVuSans-Bold.ttf').catch(function() { return null; })
    ]).then(function(results) {
        var JsPDF = (window.jspdf && window.jspdf.jsPDF) ? window.jspdf.jsPDF : window.jsPDF;
        if (!JsPDF) throw new Error('jsPDF no disponible');

        var logoUni = results[1], logoCiv = results[2], logoGeo = results[3];
        var fontReg = results[4], fontBold = results[5];

        var doc = new JsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
        var marginL = 20, marginR = 18, marginT = 18, marginB = 20;
        var pageW = doc.internal.pageSize.getWidth();
        var pageH = doc.internal.pageSize.getHeight();
        var y = marginT;
        var maxW = pageW - marginL - marginR;
        var lineH = 6.8;
        var hasUnicodeFont = false;

        if (fontReg) {
            doc.addFileToVFS('DejaVuSans.ttf', fontReg);
            doc.addFont('DejaVuSans.ttf', 'DejaVu', 'normal');
            hasUnicodeFont = true;
        }
        if (fontBold) {
            doc.addFileToVFS('DejaVuSans-Bold.ttf', fontBold);
            doc.addFont('DejaVuSans-Bold.ttf', 'DejaVu', 'bold');
        }

        function setF(bold, size) {
            if (hasUnicodeFont) doc.setFont('DejaVu', bold ? 'bold' : 'normal');
            else doc.setFont('times', bold ? 'bold' : 'normal');
            doc.setFontSize(size || 12);
            doc.setTextColor(0, 0, 0);
        }
        function sym(s) {
            if (hasUnicodeFont) return s;
            return String(s)
                .replace(/σ₁/g, 'sigma_1').replace(/σ₃/g, 'sigma_3').replace(/σn/g, 'sigma_n')
                .replace(/σ/g, 'sigma').replace(/τ/g, 'tau').replace(/φ/g, 'phi')
                .replace(/≥/g, '>=').replace(/≈/g, 'aprox.').replace(/²/g, '2');
        }
        function dibujarMarcaAgua() {
            if (!logoGeo) return;
            try {
                var gW = 95, gH = 95;
                var gx = (pageW - gW) / 2;
                var gy = (pageH - gH) / 2;
                if (doc.setGState) {
                    doc.setGState(new doc.GState({ opacity: 0.08 }));
                }
                doc.addImage(logoGeo, 'PNG', gx, gy, gW, gH);
                if (doc.setGState) {
                    doc.setGState(new doc.GState({ opacity: 1 }));
                }
                setF(true, 14);
                doc.setTextColor(180, 180, 180);
                var marca = 'GeoMetrics';
                doc.text(marca, (pageW - doc.getTextWidth(marca)) / 2, gy + gH + 8);
                doc.setTextColor(0, 0, 0);
                setF(false, 11);
            } catch (e) {}
        }
        function dibujarMarcoPagina() {
            doc.setDrawColor(40, 70, 140);
            doc.setLineWidth(0.6);
            doc.rect(8, 8, pageW - 16, pageH - 16);
            dibujarMarcaAgua();
        }
        function ensureSpace(h) {
            if (y + h > pageH - marginB) {
                doc.addPage();
                dibujarMarcoPagina();
                y = marginT + 8;
                setF(false, 11);
            }
        }
        function colorAleatorioTabla() {
            var paletas = [
                { h: [40, 70, 140], b: [230, 238, 250] },   // azul
                { h: [34, 110, 70], b: [230, 245, 235] },    // verde
                { h: [160, 110, 30], b: [255, 246, 220] },   // dorado
                { h: [120, 50, 120], b: [245, 232, 250] },   // morado
                { h: [160, 55, 55], b: [255, 235, 235] },    // rojo
                { h: [20, 110, 130], b: [225, 245, 250] },   // cian
                { h: [90, 90, 40], b: [245, 245, 220] },     // oliva
                { h: [50, 70, 100], b: [235, 240, 248] },    // slate
                { h: [140, 70, 40], b: [255, 240, 230] },    // terracota
                { h: [30, 90, 90], b: [230, 248, 248] }      // teal
            ];
            return paletas[Math.floor(Math.random() * paletas.length)];
        }
        function addTablaColor(headers, rows, headerRGB, bodyRGB) {
            // Si el 3er argumento es un título (string), no es un color
            var tituloTabla = null;
            if (typeof headerRGB === 'string') {
                tituloTabla = headerRGB;
                headerRGB = null;
                bodyRGB = null;
            }
            function rgbOk(c) {
                return Array.isArray(c) && c.length >= 3 &&
                    typeof c[0] === 'number' && typeof c[1] === 'number' && typeof c[2] === 'number';
            }
            if (!rgbOk(headerRGB) || !rgbOk(bodyRGB)) {
                var pal = colorAleatorioTabla();
                if (!rgbOk(headerRGB)) headerRGB = pal.h;
                if (!rgbOk(bodyRGB)) bodyRGB = pal.b;
            }
            if (tituloTabla) {
                ensureSpace(lineH + 4);
                setF(true, 10);
                doc.setTextColor(40, 60, 100);
                doc.text(sym(tituloTabla), marginL, y);
                y += lineH + 2;
                doc.setTextColor(0, 0, 0);
            }
            var cols = headers.length;
            var colW = maxW / cols;
            var fontSize = cols >= 6 ? 7.5 : (cols >= 5 ? 8 : 9);
            var padX = 1.2;

            function fitCell(txt, width) {
                txt = sym(String(txt == null ? '' : txt));
                setF(false, fontSize);
                var maxWCell = width - padX * 2;
                if (doc.getTextWidth(txt) <= maxWCell) return txt;
                // truncar con …
                var t = txt;
                while (t.length > 1 && doc.getTextWidth(t + '…') > maxWCell) {
                    t = t.slice(0, -1);
                }
                return t + '…';
            }

            // Altura de fila fija (una sola línea por celda para evitar solapes)
            var rowH = fontSize * 0.45 + 5.2;
            ensureSpace(rowH * (rows.length + 1) + 8);

            // Header
            doc.setFillColor(headerRGB[0], headerRGB[1], headerRGB[2]);
            doc.rect(marginL, y - 4.2, maxW, rowH, 'F');
            setF(true, fontSize);
            doc.setTextColor(255, 255, 255);
            headers.forEach(function(h, i) {
                var cell = fitCell(h, colW);
                setF(true, fontSize);
                doc.setTextColor(255, 255, 255);
                doc.text(cell, marginL + i * colW + padX, y);
            });
            y += rowH;

            rows.forEach(function(row, ri) {
                ensureSpace(rowH + 2);
                if (ri % 2 === 0) {
                    doc.setFillColor(bodyRGB[0], bodyRGB[1], bodyRGB[2]);
                } else {
                    doc.setFillColor(255, 255, 255);
                }
                doc.rect(marginL, y - 4.2, maxW, rowH, 'F');
                doc.setDrawColor(190, 190, 190);
                doc.setLineWidth(0.12);
                doc.rect(marginL, y - 4.2, maxW, rowH);
                // líneas verticales de columna
                for (var c = 1; c < cols; c++) {
                    var xL = marginL + c * colW;
                    doc.line(xL, y - 4.2, xL, y - 4.2 + rowH);
                }
                setF(false, fontSize);
                doc.setTextColor(25, 35, 50);
                for (var ci = 0; ci < cols; ci++) {
                    var val = row[ci] != null ? row[ci] : '';
                    var cell = fitCell(val, colW);
                    setF(false, fontSize);
                    doc.setTextColor(25, 35, 50);
                    doc.text(cell, marginL + ci * colW + padX, y);
                }
                y += rowH;
            });
            y += 5;
            doc.setTextColor(0, 0, 0);
            setF(false, 11);
        }

        function wrapText(text, width, fontSize) {
            text = sym(String(text || ''));
            setF(false, fontSize || 11);
            var lines = doc.splitTextToSize(text, width);
            return (lines && lines.length) ? lines : [''];
        }
        function addParagraph(text) {
            var lines = wrapText(text, maxW, 11);
            lines.forEach(function(ln) {
                ensureSpace(lineH + 1);
                setF(false, 11);
                doc.text(ln, marginL, y);
                y += lineH;
            });
            y += 3.5;
        }
        function addHeading(text) {
            var lines = wrapText(text, maxW, 13);
            ensureSpace(lines.length * lineH + 10);
            y += 5;
            lines.forEach(function(ln) {
                ensureSpace(lineH + 1);
                setF(true, 13);
                doc.setTextColor(30, 55, 110);
                doc.text(ln, marginL, y);
                y += lineH;
            });
            // línea decorativa bajo el título
            doc.setDrawColor(40, 70, 140);
            doc.setLineWidth(0.35);
            doc.line(marginL, y - 1, marginL + 40, y - 1);
            y += 3;
            doc.setTextColor(0, 0, 0);
            setF(false, 11);
        }
        function addEq(num, formula, meaning) {
            // Acepta: addEq('fórmula'), addEq('fórmula', 'significado'), addEq(1, 'fórmula', 'significado')
            var textoEq, textoDesc;
            if (formula == null && meaning == null) {
                textoEq = String(num || '');
                textoDesc = '';
            } else if (meaning == null && (typeof formula === 'string' || formula == null)) {
                // addEq('(1) eq', desc) o addEq(eq, desc)
                if (typeof num === 'number') {
                    textoEq = '(' + num + ')  ' + String(formula || '');
                    textoDesc = '';
                } else {
                    textoEq = String(num || '');
                    textoDesc = formula != null ? String(formula) : '';
                }
            } else {
                textoEq = '(' + num + ')  ' + String(formula || '');
                textoDesc = meaning != null ? String(meaning) : '';
            }
            if (!textoEq || textoEq === 'undefined' || textoEq === 'null') return;
            if (textoDesc === 'undefined' || textoDesc === 'null') textoDesc = '';
            ensureSpace(lineH * 3 + 4);
            setF(true, 11);
            doc.setTextColor(20, 50, 100);
            doc.text(sym(textoEq), marginL + 4, y);
            y += lineH;
            if (textoDesc) {
                setF(false, 10);
                doc.setTextColor(60, 60, 60);
                var ml = wrapText(textoDesc, maxW - 8, 10);
                ml.forEach(function(ln) {
                    ensureSpace(lineH);
                    doc.text(ln, marginL + 6, y);
                    y += lineH * 0.95;
                });
            }
            y += 3;
            doc.setTextColor(0, 0, 0);
            setF(false, 11);
        }

        var fechaStr = new Date().toLocaleDateString('es-CO', { year: 'numeric', month: 'long', day: 'numeric' });
        var datosInf = aulaDatosInformeEnsayo(metaInf.materia);

        // ===== PORTADA (plantilla) =====
        doc.setDrawColor(40, 70, 140);
        doc.setLineWidth(1.2);
        doc.rect(8, 8, pageW - 16, pageH - 16);
        doc.setLineWidth(0.4);
        doc.rect(10, 10, pageW - 20, pageH - 20);

        var logoHUni = 28;
        var logoHCiv = 34; // Ingeniería Civil un poco más grande
        if (logoUni) { try { doc.addImage(logoUni, 'PNG', 16, 14, logoHUni, logoHUni); } catch (e) {} }
        if (logoCiv) { try { doc.addImage(logoCiv, 'PNG', pageW - 16 - logoHCiv, 12, logoHCiv, logoHCiv); } catch (e) {} }
        if (logoGeo) {
            try {
                doc.setGState && doc.setGState(new doc.GState({ opacity: 0.1 }));
                doc.addImage(logoGeo, 'PNG', (pageW - 120) / 2, 70, 120, 120);
                doc.setGState && doc.setGState(new doc.GState({ opacity: 1 }));
            } catch (e) {}
        }

        y = 50;
        setF(true, 14);
        var tituloFull = String(metaInf.titulo || '');
        if (tituloFull.indexOf('INFORME DE LABORATORIO') !== 0) {
            tituloFull = 'INFORME DE LABORATORIO: ENSAYO DE ' + (metaInf.tituloCorto || 'LABORATORIO').toUpperCase();
        }
        var titLines = doc.splitTextToSize(tituloFull, maxW - 8);
        titLines.forEach(function(ln) {
            doc.text(ln, (pageW - doc.getTextWidth(ln)) / 2, y);
            y += 7.5;
        });

        y = 100;
        setF(false, 12);
        function lineaDato(et, val) {
            var txt = et + '  ' + (val || '—');
            doc.text(txt, (pageW - doc.getTextWidth(txt)) / 2, y);
            y += 9;
        }
        lineaDato('ESTUDIANTE:', datosInf.estudiante);
        lineaDato('CÓDIGO:', datosInf.codigo);
        lineaDato('DOCENTE:', datosInf.docente);
        lineaDato('GRUPO:', datosInf.grupo);
        lineaDato('ASIGNATURA:', datosInf.asignatura);

        y = pageH - 48;
        setF(false, 11);
        ['UNIVERSIDAD DE PAMPLONA', 'FACULTAD DE INGENIERÍAS Y ARQUITECTURA', 'PROGRAMA DE INGENIERÍA CIVIL'].forEach(function(ln) {
            doc.text(ln, (pageW - doc.getTextWidth(ln)) / 2, y);
            y += 6;
        });
        setF(false, 9);
        doc.setTextColor(90, 90, 90);
        var gen = 'Generado con la plataforma GeoMetrics  ' + fechaStr;
        doc.text(gen, (pageW - doc.getTextWidth(gen)) / 2, y + 2);
        doc.setTextColor(0, 0, 0);

        // ===== CUERPO =====
        doc.addPage();
        dibujarMarcoPagina();
        y = marginT + 6;

        // Esquema académico completo del informe
        var asig = datosInf.asignatura || metaInf.materia || '';
        var esRM = /resistencia/i.test(String(metaInf.materia || '') + asig);
        var fuenteMarco = esRM
            ? 'Beer, Johnston, DeWolf y Mazurek — Mecánica de materiales; Hibbeler — Mecánica de materiales / Estática.'
            : 'Guías unificadas de laboratorio FLA-23 (Universidad de Pamplona) y Das — Principles of Geotechnical Engineering, según el ensayo.';


        var txtE = (typeof TEXTO_INFORME_ENSAYO !== 'undefined' && TEXTO_INFORME_ENSAYO[tipoEnsayo])
            ? TEXTO_INFORME_ENSAYO[tipoEnsayo] : null;


        // ========== 1. INTRODUCCIÓN ==========
        addHeading('1. Introducción');
        if (txtE && txtE.intro) {
            addParagraph(txtE.intro);
        } else {
            addParagraph(
                'El ensayo de laboratorio «' + metaInf.tituloCorto +
                '» se realizó en la asignatura ' + asig +
                ' con la plataforma GeoMetrics (Universidad de Pamplona). ' +
                'La introducción contextualiza el fenómeno estudiado, su importancia en ingeniería civil y el alcance de la práctica, sin desarrollar aún el marco teórico detallado.'
            );
        }
        addParagraph(
            'El alcance de este informe se limita a la ejecución del procedimiento, el registro de datos, los cálculos propios del ensayo y la interpretación de los resultados obtenidos en la sesión de laboratorio.'
        );

        // ========== 2. OBJETIVOS ==========
        addHeading('2. Objetivos');
        addHeading('2.1. Objetivo general');
        addParagraph((txtE && txtE.objetivoGeneral)
            ? txtE.objetivoGeneral
            : ('Determinar los parámetros característicos del ensayo «' + metaInf.tituloCorto + '» conforme al protocolo de laboratorio.'));
        addHeading('2.2. Objetivos específicos');
        var objs = (txtE && txtE.objetivosEspecificos) ? txtE.objetivosEspecificos : [
            'Registrar los datos experimentales con unidades coherentes.',
            'Aplicar las ecuaciones propias del ensayo.',
            'Presentar resultados en tablas y figuras.',
            'Analizar los valores obtenidos y formular conclusiones verificables.'
        ];
        objs.forEach(function(o) { addParagraph('• ' + o); });

        // ========== 3. MARCO TEÓRICO ==========
        addHeading('3. Marco teórico');
        if (txtE && txtE.marcoTeorico && txtE.marcoTeorico.length) {
            txtE.marcoTeorico.forEach(function(p) { addParagraph(p); });
        } else {
            addParagraph(
                'El marco teórico se limita a los conocimientos necesarios para comprender el ensayo «' +
                metaInf.tituloCorto + '», las variables involucradas y las ecuaciones que permiten obtener los resultados.'
            );
        }
        if (txtE && txtE.formulas && txtE.formulas.length) {
            addParagraph('Las ecuaciones fundamentales del ensayo se presentan a continuación.');
            txtE.formulas.forEach(function(f, idx) {
                var n = idx + 1;
                if (f.eq) addEq(n, f.eq, f.desc || '');
                else if (f.desc) addParagraph(f.desc);
            });
        }
        var normaM = (typeof NORMA_ENSAYO_NSR10 !== 'undefined' && NORMA_ENSAYO_NSR10[tipoEnsayo]) ? NORMA_ENSAYO_NSR10[tipoEnsayo] : null;
        if (normaM) {
            addParagraph('Normativa de referencia: ' +
                [normaM.astm, normaM.ntc, normaM.invias].filter(Boolean).join('; ') + '.');
        }

        // ========== 4. MATERIALES Y MÉTODOS ==========
        addHeading('4. Materiales y métodos');
        addHeading('4.1. Materiales y equipos');
        if (txtE && txtE.materialesTabla && txtE.materialesTabla.length > 1) {
            addTablaColor(txtE.materialesTabla[0], txtE.materialesTabla.slice(1), 'Tabla. Materiales y equipos utilizados');
        } else {
            addParagraph((txtE && txtE.materiales)
                ? txtE.materiales
                : ('Equipos e instrumentos del ensayo «' + metaInf.tituloCorto + '» conforme a la guía FLA-23 y al protocolo del curso.'));
        }
        addParagraph('El registro de datos y los cálculos se realizaron en la plataforma GeoMetrics.');
        addHeading('4.2. Procedimiento experimental');
        if (txtE && txtE.proc) addParagraph(txtE.proc);
        else addParagraph('Se siguió el procedimiento de la guía de laboratorio correspondiente al ensayo, en orden lógico y de forma reproducible.');
        addParagraph('Las lecturas y resultados quedaron registrados en la sesión de GeoMetrics del estudiante.');

        // ========== 5. RESULTADOS ==========
        addHeading('5. Resultados');
        addParagraph('En esta sección se presentan los datos experimentales y los cálculos realizados, sin interpretar aún su significado geotécnico profundo.');
        addHeading('5.1. Datos experimentales');
        var datosOk = construirDatosYCalculosInforme(tipoEnsayo, {
            addParagraph: addParagraph,
            addHeading: addHeading,
            addTablaColor: addTablaColor,
            addEq: addEq,
            ensureSpace: ensureSpace,
            doc: doc,
            pageW: pageW,
            marginL: marginL,
            marginR: marginR,
            getY: function() { return y; },
            setY: function(v) { y = v; },
            resumen: resumen,
            metaInf: metaInf,
            txtE: txtE
        });


        addHeading('5.2. Cálculos y resultados numéricos');
        addParagraph('Los cálculos se desarrollan a partir de los datos experimentales, con unidades del Sistema Internacional o las habituales de laboratorio, de modo que el lector pueda verificar cada etapa.');
        if (typeof construirCalculosNumericosInforme === 'function') {
            construirCalculosNumericosInforme(tipoEnsayo, {
                addParagraph: addParagraph,
                addHeading: addHeading,
                addTablaColor: addTablaColor,
                addEq: addEq,
                resumen: resumen
            });
        }
        if (txtE && txtE.formulas && txtE.formulas.length) {
            txtE.formulas.forEach(function(f, idx) {
                if (f.eq) addEq(idx + 1, f.eq, f.desc || '');
                else if (f.desc) addParagraph(f.desc);
            });
        }

        // 5.3 Figuras — SOLO si el estudiante generó la gráfica (canvas con dibujo real)
        function canvasTieneGraficaReal(cv) {
            if (!cv || !cv.width || !cv.height) return false;
            try {
                var ctx = cv.getContext('2d');
                if (!ctx) return false;
                // Muestreo: si hay píxeles no transparentes y no solo fondo oscuro/vacío dibujado
                var step = Math.max(1, Math.floor(Math.min(cv.width, cv.height) / 40));
                var painted = 0;
                for (var yy = 0; yy < cv.height; yy += step) {
                    for (var xx = 0; xx < cv.width; xx += step) {
                        var p = ctx.getImageData(xx, yy, 1, 1).data;
                        if (p[3] > 20) {
                            // cuenta como dibujo si no es casi negro puro de fondo vacío
                            if (p[0] > 15 || p[1] > 15 || p[2] > 15) painted++;
                        }
                    }
                }
                return painted >= 8;
            } catch (e) {
                return false;
            }
        }
        var canvasIdFig = (txtE && txtE.canvasId) ? txtE.canvasId : null;
        var canvasEl = canvasIdFig ? document.getElementById(canvasIdFig) : null;
        var hayFigura = canvasTieneGraficaReal(canvasEl);
        // Flag opcional si al generar gráfica se marcó
        try {
            if (!hayFigura && window.__graficaGenerada && canvasIdFig && window.__graficaGenerada[canvasIdFig]) {
                hayFigura = !!(canvasEl && canvasEl.width > 0);
            }
            if (!hayFigura && window.__graficaGenerada && tipoEnsayo && window.__graficaGenerada[tipoEnsayo]) {
                hayFigura = !!(canvasEl && canvasEl.width > 0);
            }
        } catch (eFlag) {}
        if (hayFigura && canvasEl) {
            addHeading('5.3. Figuras');
            try {
                ensureSpace(110);
                var imgData = canvasEl.toDataURL('image/png');
                var figW = Math.min(pageW - marginL - marginR, 160);
                var figH = figW * (canvasEl.height / canvasEl.width);
                if (figH > 100) { figH = 100; figW = figH * (canvasEl.width / canvasEl.height); }
                doc.addImage(imgData, 'PNG', marginL, y, figW, figH);
                y += figH + 6;
                addParagraph('Figura 1. ' + ((txtE && txtE.grafica) ? txtE.grafica : ('Gráfica del ensayo «' + metaInf.tituloCorto + '» generada en GeoMetrics.')));
            } catch (eFig) {
                // Si falla la imagen, no dejar el apartado vacío
            }
        }

        // ========== 6. DISCUSIÓN ==========
        addHeading('6. Discusión de resultados');
        addParagraph(
            'La discusión interpreta los resultados a la luz del marco teórico y del procedimiento empleado: no se limita a repetir los valores numéricos.'
        );
        if (txtE && txtE.analisisGuia) addParagraph(txtE.analisisGuia);
        construirAnalisisEspecifico(tipoEnsayo, { addParagraph: addParagraph, addTablaColor: addTablaColor });
        addParagraph(
            'Entre las posibles fuentes de error experimental se consideran la resolución y calibración de los instrumentos, la manipulación y homogeneidad de la muestra, las condiciones ambientales y las desviaciones respecto al procedimiento normalizado. ' +
            'Conviene distinguir el mecanismo del error (por ejemplo, pérdida de material al transferir la muestra) de explicaciones genéricas de «error humano».'
        );

        // ========== 7. CONCLUSIONES ==========
        addHeading('7. Conclusiones');
        if (txtE && txtE.conclusionesGuia) addParagraph(txtE.conclusionesGuia);
        construirConclusionesEspecificas(tipoEnsayo, { addParagraph: addParagraph, resumen: resumen });
        addParagraph(
            'Las conclusiones se limitan a lo sustentado por los datos y cálculos presentados; no se introducen resultados experimentales nuevos ni apreciaciones personales ajenas al ensayo.'
        );

        // ========== 8. REFERENCIAS ==========
        addHeading('8. Referencias bibliográficas');
        var refs = (txtE && txtE.referencias) ? txtE.referencias : [
            'Universidad de Pamplona. (2023). Guía unificada de laboratorios FLA-23 — Mecánica de suelos.',
            'ASTM International. Normas de ensayo aplicables (ASTM D 2216 y afines según el ensayo).',
            'Instituto Nacional de Vías (INVIAS). Especificaciones y normas de ensayo INV E aplicables.',
            'Das, B. M., & Sobhan, K. Principles of geotechnical engineering (edición de consulta del curso).'
        ];
        refs.forEach(function(r, i) { addParagraph('[' + (i + 1) + '] ' + r); });

        // ========== 9. ANEXOS ==========
        addHeading('9. Anexos');
        addParagraph('Anexo A. Registro de datos experimentales en GeoMetrics.');
        addParagraph('Anexo B. Gráficas y figuras del ensayo (cuando se generen en pantalla).');
        addParagraph('Anexo C. Cálculos complementarios o memoria de cálculo, si el docente lo solicita.');

        var safeName = String(metaInf.tituloCorto || 'ensayo').replace(/\s+/g, '_');
        doc.save('Informe_' + safeName + '_GeoMetrics.pdf');
        fin();
    }).catch(function(err) {
        alert('No se pudo generar el PDF: ' + (err.message || err));
        fin();
    });
}

function crearFormularioInconfinada() {
    function rnd(a, b) { return a + Math.random() * (b - a); }
    function f1(x) { return (Math.round(x * 10) / 10).toFixed(1); }
    function f2(x) { return (Math.round(x * 100) / 100).toFixed(2); }
    var D = rnd(35, 42), L0 = rnd(70, 80);
    var A = Math.PI * Math.pow(D / 2, 2);
    var qu = rnd(18, 45);
    var eps = [0.25, 0.5, 1.0, 1.5, 2.0, 3.0, 4.0, 5.0, 6.0, 7.5];
    var fracs = [0.22, 0.4, 0.64, 0.8, 0.9, 0.99, 1.0, 0.94, 0.82, 0.62];
    var pts = eps.map(function(e, i) {
        var sig = qu * fracs[i];
        return { dL: e * L0 / 100, P: sig * A / 1000 };
    });
    return `
    <h3>Ensayo de Compresión Inconfinada</h3>
    <p class="login-hint">Guía FLA-23 · cu = qu / 2 · φ ≈ 0 (no drenado)</p>
    <div class="laboratorio-panel">
      <div class="datos-panel">
        <h4>Geometría de la muestra</h4>
        <label>Diámetro (mm)</label>
        <input type="number" id="uc-d" placeholder="Ej. ` + f1(D) + `" step="0.1">
        <label>Altura L0 (mm)</label>
        <input type="number" id="uc-l0" placeholder="Ej. ` + f1(L0) + `" step="0.1">
        <label>Masa de la probeta (g) (opcional)</label>
        <input type="number" id="uc-m" step="0.01" placeholder="Ej. ` + f1(Math.PI * Math.pow(D / 20, 2) * (L0 / 10) * 1.85) + `">
        <label>Humedad w (%) (opcional)</label>
        <input type="number" id="uc-w" step="0.1" placeholder="Ej. 24.5">
        <label>qu de la muestra remoldada (kPa) (opcional — sensibilidad)</label>
        <input type="number" id="uc-qur" step="0.1" placeholder="Ej. 8.0">
        <label>Velocidad de deformación (%/min)</label>
        <input type="number" id="uc-vel" value="1" step="0.1" min="0.1">
        <h4>Lecturas (deformación y carga)</h4>
        <p class="login-hint">Pares ΔL (mm) y carga P (N). Al menos 4 puntos hasta falla; con 8–10 lecturas la curva queda mejor definida alrededor del pico.</p>
        <label>ΔL1, P1</label>
        <div style="display:flex;gap:8px"><input type="number" id="uc-dl1" placeholder="Ej. ` + f2(pts[0].dL) + `" step="0.01"><input type="number" id="uc-p1" placeholder="Ej. ` + f1(pts[0].P) + `" step="0.1"></div>
        <label>ΔL2, P2</label>
        <div style="display:flex;gap:8px"><input type="number" id="uc-dl2" placeholder="Ej. ` + f2(pts[1].dL) + `" step="0.01"><input type="number" id="uc-p2" placeholder="Ej. ` + f1(pts[1].P) + `" step="0.1"></div>
        <label>ΔL3, P3</label>
        <div style="display:flex;gap:8px"><input type="number" id="uc-dl3" placeholder="Ej. ` + f2(pts[2].dL) + `" step="0.01"><input type="number" id="uc-p3" placeholder="Ej. ` + f1(pts[2].P) + `" step="0.1"></div>
        <label>ΔL4, P4</label>
        <div style="display:flex;gap:8px"><input type="number" id="uc-dl4" placeholder="Ej. ` + f2(pts[3].dL) + `" step="0.01"><input type="number" id="uc-p4" placeholder="Ej. ` + f1(pts[3].P) + `" step="0.1"></div>
        <label>ΔL5, P5 (opcional)</label>
        <div style="display:flex;gap:8px"><input type="number" id="uc-dl5" placeholder="Ej. ` + f2(pts[4].dL) + `" step="0.01"><input type="number" id="uc-p5" placeholder="Ej. ` + f1(pts[4].P) + `" step="0.1"></div>
        <label>ΔL6, P6 (opcional)</label>
        <div style="display:flex;gap:8px"><input type="number" id="uc-dl6" placeholder="Ej. ` + f2(pts[5].dL) + `" step="0.01"><input type="number" id="uc-p6" placeholder="Ej. ` + f1(pts[5].P) + `" step="0.1"></div>
        <label>ΔL7, P7 (opcional)</label>
        <div style="display:flex;gap:8px"><input type="number" id="uc-dl7" placeholder="Ej. ` + f2(pts[6].dL) + `" step="0.01"><input type="number" id="uc-p7" placeholder="Ej. ` + f1(pts[6].P) + `" step="0.1"></div>
        <label>ΔL8, P8 (opcional)</label>
        <div style="display:flex;gap:8px"><input type="number" id="uc-dl8" placeholder="Ej. ` + f2(pts[7].dL) + `" step="0.01"><input type="number" id="uc-p8" placeholder="Ej. ` + f1(pts[7].P) + `" step="0.1"></div>
        <label>ΔL9, P9 (opcional)</label>
        <div style="display:flex;gap:8px"><input type="number" id="uc-dl9" placeholder="Ej. ` + f2(pts[8].dL) + `" step="0.01"><input type="number" id="uc-p9" placeholder="Ej. ` + f1(pts[8].P) + `" step="0.1"></div>
        <label>ΔL10, P10 (opcional)</label>
        <div style="display:flex;gap:8px"><input type="number" id="uc-dl10" placeholder="Ej. ` + f2(pts[9].dL) + `" step="0.01"><input type="number" id="uc-p10" placeholder="Ej. ` + f1(pts[9].P) + `" step="0.1"></div>
        <div class="botones-calculo">
          <button class="btn-calcular" onclick="calcularInconfinada()">CALCULAR</button>
          <button class="btn-calcular btn-guardar-datos" onclick="guardarDatosEnsayoMS2('inconfinada')">GUARDAR DATOS</button>
        <div class="botones-calculo" style="margin-top:10px">
          <button type="button" class="btn-informe-pdf" id="btnInforme-inconfinada" onclick="generarInformeEnsayoPDF('inconfinada')">Descargar informe</button>
        </div>
        </div>
        <div class="mensaje-error" id="uc-error"></div>
      </div>
      <div class="resultado-panel">
        <h4>Resultados</h4>
        <div class="resultado-principal"><span>qu</span><strong id="uc-qu">—</strong></div>
        <div class="resultados-secundarios">
          <div><span>cu = qu/2</span><strong id="uc-cu">—</strong><small>kPa</small></div>
          <div><span>ε en falla</span><strong id="uc-ef">—</strong><small>%</small></div>
          <div><span>γ húmedo</span><strong id="uc-gam">—</strong><small>kN/m³</small></div>
          <div><span>γ seco</span><strong id="uc-gd">—</strong><small>kN/m³</small></div>
          <div><span>Sensibilidad St</span><strong id="uc-st">—</strong></div>
        </div>
        <div class="interpretacion">
          <span>INTERPRETACIÓN</span>
          <p id="uc-interp">Ingresa geometría y lecturas.</p>
        </div>
      </div>
    </div>
    <div class="grafica-panel">
      <div class="grafica-header">
        <h4>Curva esfuerzo–deformación</h4>
        <button type="button" class="btn-grafica" onclick="graficaInconfinada()">GENERAR GRÁFICA</button>
      </div>
      <canvas id="canvas-inconf" width="640" height="360"></canvas>
      <p class="grafica-hint" id="hint-inconf">Calcula primero y luego genera la gráfica.</p>
    </div>`;
}

function calcularInconfinada() {
    setError('uc-error', '');
    var d = parse('uc-d'), L0 = parse('uc-l0');
    if (!d || !L0 || d <= 0 || L0 <= 0) { setError('uc-error', 'Diámetro y altura inválidos'); return; }
    var A0 = Math.PI * Math.pow(d / 20, 2); // mm -> cm diameter/2, area cm²
    // better: d in mm, A0 in mm² then convert to m² for kPa: P(N)/A(m²)=Pa
    var A0_m2 = Math.PI * Math.pow((d / 1000) / 2, 2);
    var pts = [];
    for (var i = 1; i <= 10; i++) {
        var dl = parse('uc-dl' + i), P = parse('uc-p' + i);
        if (dl != null && P != null && dl >= 0 && P >= 0) {
            var eps = dl / L0; // unit strain
            var Ac = A0_m2 / (1 - eps); // corrected area
            var sig = P / Ac / 1000; // kPa
            pts.push({ eps: eps * 100, sig: sig, P: P, dl: dl });
        }
    }
    if (pts.length < 3) { setError('uc-error', 'Ingresa al menos 3 pares ΔL–P'); return; }
    var peak = pts.reduce(function(best, p) { return p.sig > best.sig ? p : best; }, pts[0]);
    var qu = peak.sig;
    var cu = qu / 2;
    document.getElementById('uc-qu').textContent = qu.toFixed(1) + ' kPa';
    document.getElementById('uc-cu').textContent = cu.toFixed(1);
    document.getElementById('uc-ef').textContent = peak.eps.toFixed(1);
    document.getElementById('uc-interp').textContent = 'Resistencia a la compresión inconfinada qu = ' + qu.toFixed(1) + ' kPa. Cohesión no drenada cu = ' + cu.toFixed(1) + ' kPa (φ ≈ 0).';
    var mU = parse('uc-m'), wU = parse('uc-w'), qur = parse('uc-qur');
    var gam = (mU != null && mU > 0) ? (mU / 1000 * 9.81) / (A0_m2 * (L0 / 1000)) : null;   // kN/m³
    var gd = (gam != null && wU != null && wU >= 0) ? gam / (1 + wU / 100) : null;
    var St = (qur != null && qur > 0) ? qu / qur : null;
    document.getElementById('uc-gam').textContent = gam != null ? gam.toFixed(2) : '—';
    document.getElementById('uc-gd').textContent = gd != null ? gd.toFixed(2) : '—';
    document.getElementById('uc-st').textContent = St != null ? St.toFixed(1) : '—';
    window.__datosEnsayoMS2.inconfinada = { pts: pts, qu: qu, cu: cu, peak: peak, d: d, L0: L0, gamma: gam, gammaD: gd, St: St, w: wU, vel: parse('uc-vel') };
}

function graficaInconfinada() {
    var d = window.__datosEnsayoMS2.inconfinada;
    var canvas = document.getElementById('canvas-inconf');
    var hint = document.getElementById('hint-inconf');
    if (!d || !canvas) { if (hint) hint.textContent = 'Primero pulsa CALCULAR.'; return; }
    var gI = window.GeoCurvas ? GeoCurvas.hidpi(canvas) : null;
    var ctx = gI ? gI.ctx : canvas.getContext('2d');
    var w = gI ? gI.w : canvas.width, h = gI ? gI.h : canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0B1220'; ctx.fillRect(0, 0, w, h);
    var pts = d.pts.slice().sort(function(a, b) { return a.eps - b.eps; });
    var maxE = Math.max.apply(null, pts.map(function(p) { return p.eps; })) * 1.15;
    var maxS = Math.max(d.qu * 1.2, 1);
    var ox = 62, oy = h - 46, gx = w - 30, gy = 30;
    function sx(x) { return ox + (x / maxE) * (gx - ox); }
    function sy(y) { return oy - (y / maxS) * (oy - gy); }
    _rejillaMS2(ctx, ox, oy, gx, gy, maxE, maxS, null, null);
    // curva desde el origen (ε = 0, σ = 0) por las lecturas, suavizada sin inventar picos
    var base = [{ x: 0, y: 0 }].concat(pts.filter(function(p) { return p.eps > 0; }).map(function(p) { return { x: p.eps, y: p.sig }; }));
    var densa = window.GeoCurvas ? GeoCurvas.monotone(base, { total: 260, ymin: 0 }) : base;
    var area = ctx.createLinearGradient(0, gy, 0, oy);
    area.addColorStop(0, 'rgba(232,184,74,0.22)'); area.addColorStop(1, 'rgba(232,184,74,0)');
    _trazoMS2(ctx, densa, sx, sy);
    ctx.lineTo(sx(densa[densa.length - 1].x), oy); ctx.lineTo(sx(0), oy); ctx.closePath();
    ctx.fillStyle = area; ctx.fill();
    _trazoMS2(ctx, densa, sx, sy);
    ctx.strokeStyle = '#e8b84a'; ctx.lineWidth = 2.4; ctx.stroke();
    pts.forEach(function(p) {
        ctx.beginPath(); ctx.arc(sx(p.eps), sy(p.sig), 4.5, 0, Math.PI * 2);
        ctx.fillStyle = '#0B1220'; ctx.fill(); ctx.strokeStyle = '#e8b84a'; ctx.lineWidth = 2; ctx.stroke();
    });
    ctx.save(); ctx.setLineDash([4, 4]); ctx.strokeStyle = 'rgba(255,141,141,0.6)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(sx(d.peak.eps), sy(d.qu)); ctx.lineTo(sx(d.peak.eps), oy); ctx.moveTo(sx(d.peak.eps), sy(d.qu)); ctx.lineTo(ox, sy(d.qu)); ctx.stroke(); ctx.restore();
    ctx.fillStyle = '#ff8d8d';
    ctx.beginPath(); ctx.arc(sx(d.peak.eps), sy(d.qu), 6.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = '12px sans-serif'; ctx.textAlign = 'left';
    ctx.fillText('ε (%)', gx - 34, oy + 34);
    ctx.fillText('σ (kPa)', ox + 6, gy - 10);
    ctx.fillStyle = '#ff8d8d'; ctx.font = 'bold 12px sans-serif';
    ctx.fillText('qu = ' + d.qu.toFixed(1) + ' kPa', Math.min(sx(d.peak.eps) + 10, gx - 120), sy(d.qu) - 10);
    if (hint) hint.textContent = 'Curva suavizada por las ' + pts.length + ' lecturas · pico qu marcado en rojo.';
}

function crearFormularioConsolidacionMS2() {
    function rnd(a, b) { return a + Math.random() * (b - a); }
    function f2(x) { return (Math.round(x * 100) / 100).toFixed(2); }
    function f3(x) { return (Math.round(x * 1000) / 1000).toFixed(3); }
    var H0 = rnd(18, 22), e0 = rnd(0.75, 0.95), e = e0;
    var sigs = [12.5, 25, 50, 100, 200, 400, 800, 1600], es = [];
    // recompresión suave al inicio y tramo virgen más empinado (forma típica e–log σ′)
    for (var i = 0; i < sigs.length; i++) { e = e - rnd(0.01, 0.022) * (1 + i * 0.5); es.push(Math.max(0.25, e)); }
    var hdr = H0 / 2, t50 = rnd(8, 20);
    return `
    <h3>Ensayo de Consolidación</h3>
    <p class="login-hint">Guía FLA-23 · e–log σ' · Cc, Cr, σ'p · Cv. Valores de ejemplo aleatorios al abrir el ensayo.</p>
    <div class="laboratorio-panel">
      <div class="datos-panel">
        <h4>Datos iniciales</h4>
        <label>Altura inicial H0 (mm)</label>
        <input type="number" id="co-h0" placeholder="Ej. ` + f2(H0) + `" step="0.01">
        <label>Diámetro del anillo (mm)</label>
        <input type="number" id="co-d" value="63.5" step="0.1" min="1">
        <label>Gravedad específica Gs</label>
        <input type="number" id="co-gs" step="0.001" placeholder="Ej. 2.68">
        <label>Humedad inicial w0 (%)</label>
        <input type="number" id="co-w0" step="0.1" placeholder="Ej. ` + f2(e0 / 2.68 * 100) + `">
        <label>Relación de vacíos inicial e0 (si no la das: e0 = w0·Gs/100, saturada)</label>
        <input type="number" id="co-e0" placeholder="Ej. ` + f3(e0) + `" step="0.001">
        <h4>Incrementos de carga (σ' en kPa y e final)</h4>
        <label>σ'1 , e1</label>
        <div style="display:flex;gap:8px"><input type="number" id="co-s1" placeholder="Ej. ` + sigs[0] + `"><input type="number" id="co-e1" placeholder="Ej. ` + f3(es[0]) + `" step="0.001"></div>
        <label>σ'2 , e2</label>
        <div style="display:flex;gap:8px"><input type="number" id="co-s2" placeholder="Ej. ` + sigs[1] + `"><input type="number" id="co-e2" placeholder="Ej. ` + f3(es[1]) + `" step="0.001"></div>
        <label>σ'3 , e3</label>
        <div style="display:flex;gap:8px"><input type="number" id="co-s3" placeholder="Ej. ` + sigs[2] + `"><input type="number" id="co-e3" placeholder="Ej. ` + f3(es[2]) + `" step="0.001"></div>
        <label>σ'4 , e4</label>
        <div style="display:flex;gap:8px"><input type="number" id="co-s4" placeholder="Ej. ` + sigs[3] + `"><input type="number" id="co-e4" placeholder="Ej. ` + f3(es[3]) + `" step="0.001"></div>
        <label>σ'5 , e5 (opcional)</label>
        <div style="display:flex;gap:8px"><input type="number" id="co-s5" placeholder="Ej. ` + sigs[4] + `"><input type="number" id="co-e5" placeholder="Ej. ` + f3(es[4]) + `" step="0.001"></div>
        <label>σ'6 , e6 (opcional)</label>
        <div style="display:flex;gap:8px"><input type="number" id="co-s6" placeholder="Ej. ` + sigs[5] + `"><input type="number" id="co-e6" placeholder="Ej. ` + f3(es[5]) + `" step="0.001"></div>
        <label>σ'7 , e7 (opcional)</label>
        <div style="display:flex;gap:8px"><input type="number" id="co-s7" placeholder="Ej. ` + sigs[6] + `"><input type="number" id="co-e7" placeholder="Ej. ` + f3(es[6]) + `" step="0.001"></div>
        <label>σ'8 , e8 (opcional)</label>
        <div style="display:flex;gap:8px"><input type="number" id="co-s8" placeholder="Ej. ` + sigs[7] + `"><input type="number" id="co-e8" placeholder="Ej. ` + f3(es[7]) + `" step="0.001"></div>
        <h4>Para Cv (un incremento)</h4>
        <label>H drenaje (mm) — H0/2 si doble drenaje</label>
        <input type="number" id="co-hdr" placeholder="Ej. ` + f2(hdr) + `" step="0.01">
        <label>t50 (min)</label>
        <input type="number" id="co-t50" placeholder="Ej. ` + f2(t50) + `" step="0.1">
        <div class="botones-calculo">
          <button class="btn-calcular" onclick="calcularConsolidacionMS2()">CALCULAR</button>
          <button class="btn-calcular btn-guardar-datos" onclick="guardarDatosEnsayoMS2('consolidacion')">GUARDAR DATOS</button>
        <div class="botones-calculo" style="margin-top:10px">
          <button type="button" class="btn-informe-pdf" id="btnInforme-consolidacion" onclick="generarInformeEnsayoPDF('consolidacion')">Descargar informe</button>
        </div>
        </div>
        <div class="mensaje-error" id="co-error"></div>
      </div>
      <div class="resultado-panel">
        <h4>Resultados</h4>
        <div class="resultado-principal"><span>Cc (compresión)</span><strong id="co-cc">—</strong></div>
        <div class="resultados-secundarios">
          <div><span>Cv</span><strong id="co-cv">—</strong><small>mm²/min</small></div>
          <div><span>σ'p est.</span><strong id="co-pc">—</strong><small>kPa</small></div>
          <div><span>Cr (recompresión)</span><strong id="co-cr">—</strong></div>
          <div><span>e0 usada</span><strong id="co-e0u">—</strong></div>
          <div><span>k (permeabilidad)</span><strong id="co-k">—</strong><small>m/s</small></div>
        </div>
        <div class="interpretacion">
          <span>INTERPRETACIÓN</span>
          <p id="co-interp">Ingresa la curva e–log σ'.</p>
        </div>
      </div>
    </div>
    <div class="grafica-panel">
      <div class="grafica-header">
        <h4>Curva e – log σ'</h4>
        <button type="button" class="btn-grafica" onclick="graficaConsolidacionMS2()">GENERAR GRÁFICA</button>
      </div>
      <canvas id="canvas-consol" width="640" height="360"></canvas>
      <p class="grafica-hint" id="hint-consol">Calcula primero y luego genera la gráfica.</p>
    </div>`;
}

function calcularConsolidacionMS2() {
    setError('co-error', '');
    var e0 = parse('co-e0');
    var gsC = parse('co-gs'), w0C = parse('co-w0');
    if (e0 == null && gsC != null && w0C != null) e0 = gsC * w0C / 100;   // suelo saturado: e0 = w·Gs
    var pts = [];
    for (var i = 1; i <= 8; i++) {
        var s = parse('co-s' + i), e = parse('co-e' + i);
        if (s != null && e != null && s > 0) pts.push({ s: s, e: e });
    }
    if (pts.length < 2) { setError('co-error', 'Se requieren al menos 2 puntos σ\'–e'); return; }
    pts.sort(function(a, b) { return a.s - b.s; });
    // Cc ≈ slope of steep virgin compression (last two points)
    var p1 = pts[pts.length - 2], p2 = pts[pts.length - 1];
    var Cc = Math.abs((p1.e - p2.e) / (Math.log10(p2.s) - Math.log10(p1.s)));
    // Rough Pc: mid of transition (max curvature approx = point with max Δslope)
    var pc = pts[Math.floor(pts.length / 2)].s;
    var hdr = parse('co-hdr'), t50 = parse('co-t50');
    var Cv = null;
    if (hdr && t50 && t50 > 0) {
        // Cv = 0.197 * Hdr^2 / t50  (Tv50≈0.197)
        Cv = 0.197 * hdr * hdr / t50;
    }
    // Cr: pendiente del primer tramo (recompresión) y k = Cv·mv·γw con mv del último incremento
    var Cr = null;
    if (pts.length >= 3) { var a1 = pts[0], a2 = pts[1]; Cr = Math.abs((a1.e - a2.e) / (Math.log10(a2.s) - Math.log10(a1.s))); }
    var kP = null;
    if (Cv != null) {
        var mv = Math.abs(p1.e - p2.e) / ((1 + p1.e) * (p2.s - p1.s));                 // 1/kPa
        kP = (Cv * 1e-6 / 60) * mv * 9.81;                                            // mm²/min → m²/s ; γw = 9.81 kN/m³
    }
    document.getElementById('co-cr').textContent = Cr != null ? Cr.toFixed(3) : '—';
    document.getElementById('co-e0u').textContent = e0 != null ? e0.toFixed(3) : '—';
    document.getElementById('co-k').textContent = kP != null ? kP.toExponential(2) : '—';
    document.getElementById('co-cc').textContent = Cc.toFixed(3);
    document.getElementById('co-cv').textContent = Cv != null ? Cv.toFixed(3) : '—';
    document.getElementById('co-pc').textContent = pc.toFixed(1);
    document.getElementById('co-interp').textContent = 'Cc ≈ ' + Cc.toFixed(3) + (Cv != null ? (' · Cv ≈ ' + Cv.toFixed(3) + ' mm²/min') : '') + ' · σ\'p aproximada ≈ ' + pc.toFixed(1) + ' kPa. Usa Casagrande en el informe para σ\'p preciso.';
    window.__datosEnsayoMS2.consolidacion = { pts: pts, Cc: Cc, Cv: Cv, pc: pc, e0: e0, Cr: Cr, k: kP, Gs: gsC, w0: w0C };
}

function graficaConsolidacionMS2() {
    var d = window.__datosEnsayoMS2.consolidacion;
    var canvas = document.getElementById('canvas-consol');
    var hint = document.getElementById('hint-consol');
    if (!d || !canvas) { if (hint) hint.textContent = 'Primero pulsa CALCULAR.'; return; }
    var gK = window.GeoCurvas ? GeoCurvas.hidpi(canvas) : null;
    var ctx = gK ? gK.ctx : canvas.getContext('2d');
    var w = gK ? gK.w : canvas.width, h = gK ? gK.h : canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0B1220'; ctx.fillRect(0, 0, w, h);
    var logs = d.pts.map(function(p) { return Math.log10(p.s); });
    var minL = Math.floor((Math.min.apply(null, logs) - 0.05) * 10) / 10, maxL = Math.ceil((Math.max.apply(null, logs) + 0.05) * 10) / 10;
    var minE = Math.min.apply(null, d.pts.map(function(p) { return p.e; })) - 0.04;
    var maxE = Math.max.apply(null, d.pts.map(function(p) { return p.e; })) + 0.04;
    var ox = 62, oy = h - 46, gx = w - 30, gy = 30;
    function sx(logS) { return ox + ((logS - minL) / (maxL - minL)) * (gx - ox); }
    function sy(e) { return oy - ((e - minE) / (maxE - minE)) * (oy - gy); }
    // rejilla semilogarítmica: décadas y subdivisiones 2…9
    ctx.lineWidth = 1;
    for (var dec = Math.floor(minL); dec <= Math.ceil(maxL); dec++) {
        for (var m = 1; m <= 9; m++) {
            var lv = dec + Math.log10(m);
            if (lv < minL || lv > maxL) continue;
            ctx.strokeStyle = m === 1 ? 'rgba(148,163,184,0.30)' : 'rgba(148,163,184,0.09)';
            ctx.beginPath(); ctx.moveTo(sx(lv), gy); ctx.lineTo(sx(lv), oy); ctx.stroke();
            if (m === 1 || m === 2 || m === 5) {
                ctx.fillStyle = '#94A3B8'; ctx.font = '11px sans-serif'; ctx.textAlign = 'center';
                ctx.fillText(String(Math.round(Math.pow(10, lv) * 100) / 100), sx(lv), oy + 16);
            }
        }
    }
    for (var gi = 0; gi <= 5; gi++) {
        var ev = minE + (maxE - minE) * gi / 5;
        ctx.strokeStyle = 'rgba(148,163,184,0.12)';
        ctx.beginPath(); ctx.moveTo(ox, sy(ev)); ctx.lineTo(gx, sy(ev)); ctx.stroke();
        ctx.fillStyle = '#94A3B8'; ctx.font = '11px sans-serif'; ctx.textAlign = 'right';
        ctx.fillText(ev.toFixed(3), ox - 6, sy(ev) + 4);
    }
    ctx.strokeStyle = '#64748B'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(ox, gy); ctx.lineTo(ox, oy); ctx.lineTo(gx, oy); ctx.stroke();
    // curva e–log σ′ suavizada en el espacio del papel (log σ′, e)
    var base = d.pts.map(function(p) { return { x: Math.log10(p.s), y: p.e }; });
    var densa = window.GeoCurvas ? GeoCurvas.monotone(base, { total: 240 }) : base;
    _trazoMS2(ctx, densa, sx, sy);
    ctx.strokeStyle = '#e8b84a'; ctx.lineWidth = 2.4; ctx.stroke();
    d.pts.forEach(function(p) {
        ctx.beginPath(); ctx.arc(sx(Math.log10(p.s)), sy(p.e), 4.5, 0, Math.PI * 2);
        ctx.fillStyle = '#0B1220'; ctx.fill(); ctx.strokeStyle = '#9dffc0'; ctx.lineWidth = 2; ctx.stroke();
    });
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff'; ctx.font = '12px sans-serif';
    ctx.fillText('σ′ (kPa, escala log)', gx - 130, oy + 34);
    ctx.fillText('e', ox - 30, gy - 8);
    ctx.fillStyle = '#e8b84a'; ctx.font = 'bold 12px sans-serif';
    ctx.fillText('Cc ≈ ' + d.Cc.toFixed(3), ox + 10, gy + 16);
    if (hint) hint.textContent = 'Curva e–log σ′ suavizada por los ' + d.pts.length + ' incrementos de carga.';
}

function guardarDatosEnsayoMS2(tipo) {
    var d = window.__datosEnsayoMS2[tipo];
    if (!d) { alert('Primero calcula el ensayo.'); return; }
    var nombre = '', resultado = '';
    if (tipo === 'corte') {
        nombre = 'Corte Directo (Suelos II)';
        resultado = 'c = ' + d.c.toFixed(3) + ' kPa · φ = ' + d.phi.toFixed(1) + '° · c = τ − σn·tan(φ)';
    } else if (tipo === 'inconfinada') {
        nombre = 'Compresión Inconfinada (Suelos II)';
        resultado = 'qu = ' + d.qu.toFixed(1) + ' kPa · cu = ' + d.cu.toFixed(1) + ' kPa';
    } else if (tipo === 'consolidacion') {
        nombre = 'Consolidación (Suelos II)';
        resultado = 'Cc = ' + d.Cc.toFixed(3) + (d.Cv != null ? (' · Cv = ' + d.Cv.toFixed(3) + ' mm²/min') : '') + ' · σ\'p ≈ ' + d.pc.toFixed(1) + ' kPa';
    } else if (tipo === 'triaxial') {
        nombre = 'Triaxial (Suelos II)';
        resultado = (d.resumen || d.texto || 'Ensayo triaxial calculado');
    }
    if (typeof guardarResultado === 'function') {
        guardarResultado(nombre, resultado, { tipo: tipo, calculados: d });
        alert('Datos guardados. Revísalos en Resultados.');
    }
}

// Simuladores MS2 dedicados

window.__simCD = window.__simCD || {
    running: false,
    paused: false,
    pauseAccum: 0,
    t0: 0,
    dh: 0,
    dv: 0,
    ph: 0,
    peak: 0,
    done: false,
    history: [],
    raf: null
};

function simCDLeerParams() {
    // A en m², N (σn fuerza) en kN → σn (kPa) = N/A
    // c y τ en kPa
    var A = parseFloat(document.getElementById('sim-cd-area').value) || 0.0036;
    var NkN = parseFloat(document.getElementById('sim-cd-pv').value) || 1.0;
    var c = parseFloat(document.getElementById('sim-cd-c').value) || 5;
    var phi = parseFloat(document.getElementById('sim-cd-phi').value) || 28;
    var tipo = (document.getElementById('sim-cd-tipo') || {}).value || 'suelto';
    var vel = parseFloat(document.getElementById('sim-cd-vel').value) || 2;
    if (window.__datosEnsayoMS2 && window.__datosEnsayoMS2.corte) {
        var d = window.__datosEnsayoMS2.corte;
        if (d.c != null) c = d.c;
        if (d.phi != null) phi = d.phi;
        if (d.A != null) A = d.A;
    }
    var sn = NkN / A; // kPa
    var tauPeak = c + sn * Math.tan(phi * Math.PI / 180); // kPa
    var PhPeak = tauPeak; // se muestra como esfuerzo (kPa), no fuerza
    var PhRes = PhPeak * (tipo === 'denso' ? 0.72 : (tipo === 'arcilla' ? 0.85 : 0.78));
    return { A: A, Pv: NkN, NkN: NkN, c: c, phi: phi, tipo: tipo, vel: vel, sn: sn, tauPeak: tauPeak, PhPeak: PhPeak, PhRes: PhRes };
}

function simCDActualizarLabels() {
    var p = simCDLeerParams();
    var el;
    el = document.getElementById('sim-cd-pv-val'); if (el) el.textContent = p.Pv.toFixed(1);
    el = document.getElementById('sim-cd-c-val'); if (el) el.textContent = p.c.toFixed(2);
    el = document.getElementById('sim-cd-phi-val'); if (el) el.textContent = p.phi.toFixed(1);
    var velN = Math.round(p.vel) || 3;
    var velTxt = ['', 'muy lenta', 'lenta', 'media', 'rápida', 'muy rápida'][velN] || 'media';
    var dur = typeof simCDDuracionSeg === 'function' ? simCDDuracionSeg(velN) : 5;
    el = document.getElementById('sim-cd-vel-val'); if (el) el.textContent = velTxt + ' (~' + dur + ' s)';
    el = document.getElementById('sim-cd-sn'); if (el) el.textContent = p.sn.toFixed(3);
    if (!window.__simCD.running && !window.__simCD.done) {
        el = document.getElementById('sim-cd-ph'); if (el) el.textContent = '0.00';
        el = document.getElementById('sim-cd-t'); if (el) el.textContent = '0.000';
        el = document.getElementById('sim-cd-dh'); if (el) el.textContent = '0.0';
        el = document.getElementById('sim-cd-dv'); if (el) el.textContent = '0.00';
    }
}

function simCDCurvaPh(dh) {
    // Curva tipo: sube a pico ~3-5 mm, luego residual
    var p = simCDLeerParams();
    var xPeak = p.tipo === 'arcilla' ? 6 : (p.tipo === 'denso' ? 3.5 : 4.5);
    var Ph;
    if (dh <= 0) Ph = 0;
    else if (dh < xPeak) {
        var r = dh / xPeak;
        Ph = p.PhPeak * (1 - Math.pow(1 - r, 2.2));
    } else {
        var r2 = Math.min(1, (dh - xPeak) / 8);
        Ph = p.PhPeak - (p.PhPeak - p.PhRes) * (1 - Math.exp(-2.5 * r2));
    }
    return Math.max(0, Ph);
}

function simCDDeltaV(dh) {
    var p = simCDLeerParams();
    if (p.tipo === 'denso') return 0.15 * Math.sin(Math.min(dh, 10) / 10 * Math.PI) * (dh / 4); // dilata
    if (p.tipo === 'arcilla') return -0.05 * Math.min(dh, 8) / 8; // leve compresión
    return -0.12 * Math.min(dh, 10) / 5; // suelta se comprime
}

function dibujarMaquinaCorte(dh, dv, Ph) {
    var canvas = document.getElementById('sim-corte-canvas');
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Fondo
    var grd = ctx.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, '#2a1f14');
    grd.addColorStop(1, '#15100c');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, w, h);

    var p = simCDLeerParams();
    var shift = Math.min(dh, 14) * 4; // px
    var vShift = Math.max(-8, Math.min(10, dv * 12));

    // Base de la máquina
    ctx.fillStyle = '#3a3228';
    ctx.fillRect(40, h - 48, w - 80, 28);
    ctx.fillStyle = '#4a4034';
    ctx.fillRect(60, h - 70, w - 120, 22);

    // Guías / riel
    ctx.strokeStyle = '#6a5e4e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(70, h - 58);
    ctx.lineTo(w - 70, h - 58);
    ctx.stroke();

    // Caja inferior (fija)
    var boxW = 160, boxH = 80;
    var bx = w / 2 - boxW / 2 - 10;
    var by = h - 160;
    ctx.fillStyle = '#5c5348';
    ctx.strokeStyle = '#c9a84c';
    ctx.lineWidth = 2;
    ctx.fillRect(bx, by + boxH / 2, boxW, boxH / 2);
    ctx.strokeRect(bx, by + boxH / 2, boxW, boxH / 2);
    ctx.fillStyle = '#a89060';
    ctx.font = '11px sans-serif';
    ctx.fillText('Mitad inferior (fija)', bx + 8, by + boxH - 6);

    // Suelo (entre mitades)
    var soilY = by + boxH / 2 - 18 + vShift;
    ctx.fillStyle = '#8b6914';
    ctx.fillRect(bx + 8, soilY, boxW - 16, 36);
    // textura suelo
    ctx.fillStyle = 'rgba(60,40,10,0.35)';
    for (var i = 0; i < 12; i++) {
        ctx.beginPath();
        ctx.arc(bx + 20 + i * 12 + (i % 3), soilY + 10 + (i % 4) * 5, 2.5, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.fillStyle = '#e8d5a3';
    ctx.font = '10px sans-serif';
    ctx.fillText('Suelo', bx + boxW / 2 - 14, soilY + 22);

    // Caja superior (móvil)
    var topX = bx + shift;
    var topY = by + vShift;
    ctx.fillStyle = '#6a6256';
    ctx.strokeStyle = '#e8b84a';
    ctx.lineWidth = 2;
    ctx.fillRect(topX, topY, boxW, boxH / 2 - 2);
    ctx.strokeRect(topX, topY, boxW, boxH / 2 - 2);
    ctx.fillStyle = '#e8b84a';
    ctx.font = '11px sans-serif';
    ctx.fillText('Mitad superior →', topX + 8, topY + 16);

    // Plano de falla
    ctx.strokeStyle = '#ff6b6b';
    ctx.setLineDash([6, 4]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(bx - 10, by + boxH / 2 + vShift);
    ctx.lineTo(bx + boxW + shift + 10, by + boxH / 2 + vShift);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#ff8d8d';
    ctx.font = '10px sans-serif';
    ctx.fillText('Plano de falla', bx + boxW + shift - 30, by + boxH / 2 + vShift - 6);

    // Pistón / carga vertical
    var pistX = topX + boxW / 2 - 18;
    var pistY = topY - 55;
    ctx.fillStyle = '#7a7268';
    ctx.fillRect(pistX, pistY + 20, 36, 35);
    ctx.fillStyle = '#9a8f80';
    ctx.fillRect(pistX - 10, pistY, 56, 22);
    // pesas
    ctx.fillStyle = '#c0c0c0';
    ctx.fillRect(pistX - 4, pistY - 18, 44, 10);
    ctx.fillRect(pistX, pistY - 28, 36, 10);
    ctx.fillStyle = '#e8b84a';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText('σn·A = ' + p.Pv.toFixed(2) + ' kN', pistX - 28, pistY - 36);
    // flecha Pv
    ctx.strokeStyle = '#e8b84a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pistX + 18, pistY - 50);
    ctx.lineTo(pistX + 18, pistY - 32);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(pistX + 12, pistY - 38);
    ctx.lineTo(pistX + 18, pistY - 30);
    ctx.lineTo(pistX + 24, pistY - 38);
    ctx.stroke();

    // Empuje horizontal Ph
    var arrowY = by + boxH / 4 + vShift;
    var ax0 = topX + boxW + 8;
    ctx.strokeStyle = '#5ec8ff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(ax0, arrowY);
    ctx.lineTo(ax0 + 50, arrowY);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(ax0 + 42, arrowY - 7);
    ctx.lineTo(ax0 + 55, arrowY);
    ctx.lineTo(ax0 + 42, arrowY + 7);
    ctx.stroke();
    ctx.fillStyle = '#5ec8ff';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText('τ = ' + (Ph || 0).toFixed(2) + ' kPa', ax0, arrowY - 12);

    // Marco / deformímetro horizontal
    ctx.strokeStyle = '#888';
    ctx.lineWidth = 1;
    ctx.strokeRect(topX + boxW - 5, by + boxH + 8, 40, 16);
    ctx.fillStyle = '#ccc';
    ctx.font = '9px sans-serif';
    ctx.fillText('δh ' + dh.toFixed(1) + ' mm', topX + boxW - 2, by + boxH + 20);

    // Título
    ctx.fillStyle = '#e8dcc0';
    ctx.font = '13px sans-serif';
    ctx.fillText('Equipo de corte directo (vista esquemática)', 16, 22);
    ctx.fillStyle = '#a09070';
    ctx.font = '11px sans-serif';
    ctx.fillText('σn = N/A = ' + p.sn.toFixed(2) + ' kPa   ·   τpico = c + σn·tanφ = ' + p.tauPeak.toFixed(2) + ' kPa', 16, 40);
}

function dibujarCurvaSimCD() {
    var canvas = document.getElementById('sim-corte-curva');
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0B1220';
    ctx.fillRect(0, 0, w, h);
    var hist = window.__simCD.history || [];
    var p = simCDLeerParams();
    var maxX = 14, maxY = Math.max(p.PhPeak * 1.15, 1);
    var ox = 45, oy = h - 28, gx = w - 15, gy = 15;
    function sx(x) { return ox + (x / maxX) * (gx - ox); }
    function sy(y) { return oy - (y / maxY) * (oy - gy); }
    ctx.strokeStyle = '#555';
    ctx.beginPath(); ctx.moveTo(ox, gy); ctx.lineTo(ox, oy); ctx.lineTo(gx, oy); ctx.stroke();
    ctx.fillStyle = '#aaa';
    ctx.font = '10px sans-serif';
    ctx.fillText('δh (mm)', gx - 45, oy + 16);
    ctx.fillText('τ (kPa)', 6, gy + 10);
    // theoretical curve
    ctx.strokeStyle = 'rgba(232,184,74,0.35)';
    ctx.beginPath();
    for (var i = 0; i <= 40; i++) {
        var x = (i / 40) * maxX;
        var y = simCDCurvaPh(x);
        if (i === 0) ctx.moveTo(sx(x), sy(y)); else ctx.lineTo(sx(x), sy(y));
    }
    ctx.stroke();
    if (hist.length > 1) {
        ctx.strokeStyle = '#5ec8ff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        hist.forEach(function(pt, i) {
            if (i === 0) ctx.moveTo(sx(pt.dh), sy(pt.ph));
            else ctx.lineTo(sx(pt.dh), sy(pt.ph));
        });
        ctx.stroke();
        var last = hist[hist.length - 1];
        ctx.fillStyle = '#9dffc0';
        ctx.beginPath(); ctx.arc(sx(last.dh), sy(last.ph), 4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#e8b84a';
    ctx.font = '11px sans-serif';
    ctx.fillText('Pico ≈ ' + p.PhPeak.toFixed(2) + ' kPa', ox + 8, gy + 14);
}

function simCDDuracionSeg(vel) {
    // 1 muy lenta=5s · 2 lenta=5s · 3 media=2.5s · 4 rápida=1s · 5 muy rápida=0.5s
    var v = Math.max(1, Math.min(5, Math.round(vel || 3)));
    var map = { 1: 5, 2: 5, 3: 2.5, 4: 1, 5: 0.5 };
    return map[v] || 2.5;
}

function simCDTick(ts) {
    if (!window.__simCD.running || window.__simCD.paused) return;
    if (!window.__simCD.t0) window.__simCD.t0 = ts;
    var p = simCDLeerParams();
    var dur = simCDDuracionSeg(p.vel); // segundos totales del ensayo (δh 0→14 mm)
    var elapsed = (ts - window.__simCD.t0 - (window.__simCD.pauseAccum || 0)) / 1000; // s
    var dh = Math.min(14, (elapsed / dur) * 14);
    window.__simCD.dh = dh;
    var Ph = simCDCurvaPh(dh);
    var dv = simCDDeltaV(dh);
    window.__simCD.ph = Ph;
    window.__simCD.dv = dv;
    if (Ph > window.__simCD.peak) window.__simCD.peak = Ph;
    window.__simCD.history.push({ dh: dh, ph: Ph });
    if (window.__simCD.history.length > 200) window.__simCD.history.shift();

    var el;
    el = document.getElementById('sim-cd-ph'); if (el) el.textContent = Ph.toFixed(2);
    el = document.getElementById('sim-cd-t'); if (el) el.textContent = Ph.toFixed(2);
    el = document.getElementById('sim-cd-dh'); if (el) el.textContent = dh.toFixed(1);
    el = document.getElementById('sim-cd-dv'); if (el) el.textContent = dv.toFixed(2);
    el = document.getElementById('sim-cd-estado');
    if (el) {
        if (dh < 3) el.textContent = 'Cargando…';
        else if (Ph >= p.PhPeak * 0.98 && dh < 6) el.textContent = '¡Pico de resistencia!';
        else if (dh >= 12) el.textContent = 'Residual / fin';
        else el.textContent = 'Deslizando…';
    }

    dibujarMaquinaCorte(dh, dv, Ph);
    dibujarCurvaSimCD();

    if (dh >= 14) {
        window.__simCD.running = false;
        window.__simCD.paused = false;
        window.__simCD.done = true;
        el = document.getElementById('sim-cd-estado');
        if (el) el.textContent = 'Ensayo terminado';
        var bs = document.getElementById('btn-sim-cd-start');
        if (bs) bs.textContent = '▶ INICIAR ENSAYO';
        return;
    }
    window.__simCD.raf = requestAnimationFrame(simCDTick);
}

function simCDToggle() {
    var bs = document.getElementById('btn-sim-cd-start');
    // Pausar si está corriendo
    if (window.__simCD.running && !window.__simCD.paused) {
        window.__simCD.paused = true;
        window.__simCD.pauseAt = performance.now();
        if (window.__simCD.raf) cancelAnimationFrame(window.__simCD.raf);
        if (bs) bs.textContent = '▶ CONTINUAR';
        var st = document.getElementById('sim-cd-estado');
        if (st) st.textContent = 'Pausado';
        return;
    }
    // Continuar desde pausa
    if (window.__simCD.running && window.__simCD.paused) {
        window.__simCD.paused = false;
        window.__simCD.pauseAccum = (window.__simCD.pauseAccum || 0) + (performance.now() - (window.__simCD.pauseAt || performance.now()));
        if (bs) bs.textContent = '⏸ PAUSA';
        var st = document.getElementById('sim-cd-estado');
        if (st) st.textContent = 'Continuando…';
        window.__simCD.raf = requestAnimationFrame(simCDTick);
        return;
    }
    // Iniciar de cero
    window.__simCD.running = true;
    window.__simCD.paused = false;
    window.__simCD.pauseAccum = 0;
    window.__simCD.done = false;
    window.__simCD.t0 = 0;
    window.__simCD.dh = 0;
    window.__simCD.dv = 0;
    window.__simCD.ph = 0;
    window.__simCD.peak = 0;
    window.__simCD.history = [];
    if (bs) bs.textContent = '⏸ PAUSA';
    var st = document.getElementById('sim-cd-estado');
    if (st) st.textContent = 'Iniciando…';
    window.__simCD.raf = requestAnimationFrame(simCDTick);
}

function simCDReset() {
    if (window.__simCD.raf) cancelAnimationFrame(window.__simCD.raf);
    window.__simCD.running = false;
    window.__simCD.paused = false;
    window.__simCD.pauseAccum = 0;
    window.__simCD.done = false;
    window.__simCD.dh = 0;
    window.__simCD.dv = 0;
    window.__simCD.ph = 0;
    window.__simCD.history = [];
    simCDActualizarLabels();
    dibujarMaquinaCorte(0, 0, 0);
    dibujarCurvaSimCD();
    var st = document.getElementById('sim-cd-estado');
    if (st) st.textContent = 'Listo';
    var bs = document.getElementById('btn-sim-cd-start');
    if (bs) bs.textContent = '▶ INICIAR ENSAYO';
}

function simularCorteDirecto() {
    // precargar desde ensayo si hay datos
    if (window.__datosEnsayoMS2 && window.__datosEnsayoMS2.corte) {
        var d = window.__datosEnsayoMS2.corte;
        var elC = document.getElementById('sim-cd-c');
        var elPhi = document.getElementById('sim-cd-phi');
        var elA = document.getElementById('sim-cd-area');
        if (elC && d.c != null) elC.value = d.c;
        if (elPhi && d.phi != null) elPhi.value = d.phi;
        if (elA && d.A != null) elA.value = d.A;
    }
    simCDBindOnce();
    simCDReset();
}

function simCDBindOnce() {
    if (window.__simCD.bound) return;
    window.__simCD.bound = true;
    ['sim-cd-pv', 'sim-cd-c', 'sim-cd-phi', 'sim-cd-vel', 'sim-cd-area', 'sim-cd-tipo'].forEach(function(id) {
        var el = document.getElementById(id);
        if (!el) return;
        el.addEventListener('input', function() {
            simCDActualizarLabels();
            if (!window.__simCD.running) {
                dibujarMaquinaCorte(window.__simCD.dh || 0, window.__simCD.dv || 0, window.__simCD.ph || 0);
                dibujarCurvaSimCD();
            }
        });
    });
    var bStart = document.getElementById('btn-sim-cd-start');
    var bReset = document.getElementById('btn-sim-cd-reset');
    if (bStart) bStart.addEventListener('click', simCDToggle);
    if (bReset) bReset.addEventListener('click', simCDReset);
}


// Extend abrir simulador visibility
function mostrarTarjetasSim(tipo) {
    var map = {
        mohr: 'card-sim-mohr',
        esfdef: 'card-sim-esfdef',
        flujo: 'card-sim-flujo',
        consolidacion: 'card-sim-consolidacion',
        corte: 'card-sim-corte',
        inconfinada: 'card-sim-inconfinada'
    };
    Object.keys(map).forEach(function(k) {
        var el = document.getElementById(map[k]);
        if (el) el.hidden = (k !== tipo);
    });
    if (tipo === 'inconfinada') {
        setTimeout(function() {
            simUCSetVista('3d');
            simUCMount3D();
        }, 80);
    }
}

document.addEventListener('DOMContentLoaded', function() {
    document.querySelectorAll('[data-ensayo-ms2]').forEach(function(btn) {
        btn.addEventListener('click', function() {
            abrirEnsayoSuelos2(btn.getAttribute('data-ensayo-ms2'));
        });
    });
});


// =========================================
// ENSAYO TRIAXIAL (datos de laboratorio)
// =========================================
function crearFormularioTriaxial() {
    function rnd(a, b) { return a + Math.random() * (b - a); }
    function f0(x) { return Math.round(x).toString(); }
    var phi = rnd(18, 32) * Math.PI / 180;
    var c = rnd(15, 80);
    // σ1 = σ3 * (1+sinφ)/(1-sinφ) + 2c√K  approx Mohr-Coulomb
    var K = (1 + Math.sin(phi)) / (1 - Math.sin(phi));
    var s3s = [100, 200, 300];
    var s1s = s3s.map(function(s3) {
        return s3 * K + 2 * c * Math.sqrt(K) + rnd(-8, 8);
    });
    return `
    <h3>Ensayo Triaxial</h3>
    <p class="login-hint">σ₁ = σ₃ + (P/A) · Círculos de Mohr · τ = c + σ·tanφ. Valores de ejemplo aleatorios cada vez que abres el ensayo.</p>
    <div class="laboratorio-panel">
      <div class="datos-panel">
        <h4>Tipo</h4>
        <select id="tx-tipo">
          <option value="UU">UU — no consolidado no drenado</option>
          <option value="CU" selected>CU — consolidado no drenado</option>
          <option value="CD">CD — consolidado drenado</option>
        </select>
        <h4>Probeta</h4>
        <label>Diámetro de la probeta (mm)</label>
        <input type="number" id="tx-d" value="38" step="0.1" min="1">
        <label>Altura de la probeta (mm)</label>
        <input type="number" id="tx-h" value="76" step="0.1" min="1">
        <p class="login-hint">Si dejas σ₁ vacío y escribes la carga desviadora P, se calcula σ₁ = σ₃ + P / A. Con presión de poros u (CU) se obtienen los parámetros efectivos c′ y φ′.</p>
        <h4>Ensayo 1</h4>
        <label>σ₃ (kPa)</label>
        <input type="number" id="tx-s3-1" placeholder="Ej. ` + f0(s3s[0]) + `" step="1">
        <label>σ₁ en falla (kPa)</label>
        <input type="number" id="tx-s1-1" placeholder="Ej. ` + f0(s1s[0]) + `" step="1">
        <label>Carga desviadora P en falla (kN) (opcional)</label>
        <input type="number" id="tx-p-1" step="0.001" placeholder="Ej. 0.45">
        <label>Presión de poros u en falla (kPa) (opcional)</label>
        <input type="number" id="tx-u-1" step="0.1" placeholder="Ej. 40">
        <h4>Ensayo 2</h4>
        <label>σ₃ (kPa)</label>
        <input type="number" id="tx-s3-2" placeholder="Ej. ` + f0(s3s[1]) + `" step="1">
        <label>σ₁ en falla (kPa)</label>
        <input type="number" id="tx-s1-2" placeholder="Ej. ` + f0(s1s[1]) + `" step="1">
        <label>Carga desviadora P en falla (kN) (opcional)</label>
        <input type="number" id="tx-p-2" step="0.001" placeholder="Ej. 0.45">
        <label>Presión de poros u en falla (kPa) (opcional)</label>
        <input type="number" id="tx-u-2" step="0.1" placeholder="Ej. 40">
        <h4>Ensayo 3 (opcional)</h4>
        <label>σ₃ (kPa)</label>
        <input type="number" id="tx-s3-3" placeholder="Ej. ` + f0(s3s[2]) + `" step="1">
        <label>σ₁ en falla (kPa)</label>
        <input type="number" id="tx-s1-3" placeholder="Ej. ` + f0(s1s[2]) + `" step="1">
        <label>Carga desviadora P en falla (kN) (opcional)</label>
        <input type="number" id="tx-p-3" step="0.001" placeholder="Ej. 0.45">
        <label>Presión de poros u en falla (kPa) (opcional)</label>
        <input type="number" id="tx-u-3" step="0.1" placeholder="Ej. 40">
        <div class="botones-calculo">
          <button class="btn-calcular" onclick="calcularTriaxial()">CALCULAR</button>
          <button class="btn-calcular btn-guardar-datos" onclick="guardarDatosEnsayoMS2('triaxial')">GUARDAR DATOS</button>
        <div class="botones-calculo" style="margin-top:10px">
          <button type="button" class="btn-informe-pdf" id="btnInforme-triaxial" onclick="generarInformeEnsayoPDF('triaxial')">Descargar informe</button>
        </div>
        </div>
        <div class="mensaje-error" id="tx-error"></div>
      </div>
      <div class="resultado-panel">
        <h4>Resultados</h4>
        <div class="resultado-principal"><span>φ</span><strong id="tx-phi">—</strong></div>
        <div class="resultados-secundarios">
          <div><span>c</span><strong id="tx-c">—</strong><small>kPa</small></div>
          <div><span>Ensayos</span><strong id="tx-n">—</strong></div>
        </div>
        <div class="interpretacion">
          <span>ENVOLVENTE</span>
          <p id="tx-eq">Ingresa al menos 2 pares σ₃–σ₁.</p>
        </div>
      </div>
    </div>
    <div class="grafica-panel">
      <div class="grafica-header">
        <h4>Círculos de Mohr y envolvente</h4>
        <button type="button" class="btn-grafica" onclick="graficaTriaxial()">GENERAR GRÁFICA</button>
      </div>
      <canvas id="canvas-triaxial" width="640" height="360"></canvas>
      <p class="grafica-hint" id="hint-tx">Calcula primero y luego genera la gráfica.</p>
    </div>`;
}

function calcularTriaxial() {
    setError('tx-error', '');
    var pts = [], usaEfectivos = false;
    for (var i = 1; i <= 3; i++) {
        var s3 = parse('tx-s3-' + i), s1 = parse('tx-s1-' + i);
        var dTx = parse('tx-d'), Ptx = parse('tx-p-' + i), uTx = parse('tx-u-' + i);
        if (s1 == null && s3 != null && Ptx != null && dTx > 0) s1 = s3 + Ptx / (Math.PI * Math.pow(dTx / 1000, 2) / 4);
        if (uTx != null && uTx > 0 && s3 != null && s1 != null) { s3 = s3 - uTx; s1 = s1 - uTx; usaEfectivos = true; }
        if (s3 != null && s1 != null && s1 > s3) {
            var p = (s1 + s3) / 2; // center
            var R = (s1 - s3) / 2;
            pts.push({ s3: s3, s1: s1, p: p, R: R, tau: R }); // max shear = R
        }
    }
    if (pts.length < 2) { setError('tx-error', 'Se requieren ≥2 ensayos con σ₁ > σ₃'); return; }
    // Fit envelope: for each circle, tangent point relates to φ,c
    // Use p-q: q = (s1-s3)/2, p = (s1+s3)/2  →  q = a + p * b  where b = sinφ, a = c cosφ
    var n = pts.length, sumX = 0, sumY = 0, sumXY = 0, sumX2 = 0;
    pts.forEach(function(pt) {
        var pp = (pt.s1 + pt.s3) / 2, q = (pt.s1 - pt.s3) / 2;
        sumX += pp; sumY += q; sumXY += pp * q; sumX2 += pp * pp;
        pt.pp = pp; pt.q = q;
    });
    var b = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
    var a = (sumY - b * sumX) / n;
    // b = sinφ, a = c·cosφ
    var sinphi = Math.max(-0.999, Math.min(0.999, b));
    var phi = Math.asin(sinphi) * 180 / Math.PI;
    var cosphi = Math.cos(phi * Math.PI / 180);
    var c = cosphi > 1e-6 ? Math.max(0, a / cosphi) : 0;
    var tipo = (document.getElementById('tx-tipo') || {}).value || 'CU';
    document.getElementById('tx-phi').textContent = phi.toFixed(1) + '°';
    document.getElementById('tx-c').textContent = c.toFixed(1);
    document.getElementById('tx-n').textContent = String(n);
    document.getElementById('tx-eq').textContent = 'τ = ' + c.toFixed(1) + ' + σ·tan(' + phi.toFixed(1) + '°)  ·  Tipo ' + tipo + (usaEfectivos ? '  ·  esfuerzos efectivos (c′, φ′)' : '');
    window.__datosEnsayoMS2.triaxial = { pts: pts, c: c, phi: phi, tipo: tipo, efectivos: usaEfectivos, d: parse('tx-d'), h: parse('tx-h') };
}

function graficaTriaxial() {
    var d = window.__datosEnsayoMS2.triaxial;
    var canvas = document.getElementById('canvas-triaxial');
    var hint = document.getElementById('hint-tx');
    if (!d || !canvas) { if (hint) hint.textContent = 'Primero CALCULAR.'; return; }
    var gT = window.GeoCurvas ? GeoCurvas.hidpi(canvas) : null;
    var ctx = gT ? gT.ctx : canvas.getContext('2d');
    var w = gT ? gT.w : canvas.width, h = gT ? gT.h : canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0B1220'; ctx.fillRect(0, 0, w, h);
    var maxS = Math.max.apply(null, d.pts.map(function(p) { return p.s1; })) * 1.2;
    // alto ajustado a los círculos (la envolvente se recorta al borde del gráfico)
    var maxT = Math.max(Math.max.apply(null, d.pts.map(function(p) { return p.R; })) * 1.45, d.c * 1.6, 1);
    var ox = 60, oy = h - 45, gx = w - 25, gy = 25;
    // Misma escala en σ y τ para que los círculos de Mohr sean círculos
    var kTx = Math.min((gx - ox) / maxS, (oy - gy) / maxT);
    maxS = (gx - ox) / kTx; maxT = (oy - gy) / kTx;
    function sx(x) { return ox + x * kTx; }
    function sy(y) { return oy - y * kTx; }
    // sin números en el eje σ: ahí van las etiquetas σ1 / σ3 de cada círculo
    _rejillaMS2(ctx, ox, oy, gx, gy, maxS, maxT, function() { return ''; }, null);
    // envelope (recortada al área del gráfico)
    ctx.save();
    ctx.beginPath(); ctx.rect(ox, gy, gx - ox, oy - gy); ctx.clip();
    ctx.strokeStyle = '#e8b84a'; ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(sx(0), sy(d.c));
    ctx.lineTo(sx(maxS), sy(d.c + maxS * Math.tan(d.phi * Math.PI / 180)));
    ctx.stroke();
    ctx.restore();
    var colors = ['#5ec8ff', '#9dffc0', '#ff9f7a'];
    d.pts.forEach(function(p, i) {
        var col = colors[i % 3];
        ctx.strokeStyle = col; ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(sx(p.p), sy(0), Math.abs(p.R) * kTx, Math.PI, 2 * Math.PI);
        ctx.fillStyle = col + '1f'; ctx.fill();
        ctx.stroke();
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.arc(sx(p.s1), oy, 4, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(sx(p.s3), oy, 4, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.font = '10px sans-serif';
        ctx.fillText('σ1=' + p.s1.toFixed(0), sx(p.s1) - 20, oy + 14);
        ctx.fillText('σ3=' + p.s3.toFixed(0), sx(p.s3) - 20, oy + 26);
    });
    ctx.fillStyle = '#e8b84a'; ctx.font = '12px sans-serif';
    ctx.fillText('c=' + d.c.toFixed(1) + ' kPa  φ=' + d.phi.toFixed(1) + '°', ox + 8, gy + 16);
    if (hint) hint.textContent = 'Círculos de Mohr en falla y envolvente de Coulomb.';
}

// =========================================
// MÁQUINA: COMPRESIÓN INCONFINADA
// =========================================
window.__simUC = window.__simUC || { running: false, paused: false, pauseAccum: 0, history: [], raf: null };

function simUCDur(vel) {
    var map = { 1: 5, 2: 5, 3: 2.5, 4: 1, 5: 0.5 };
    return map[Math.round(vel) || 3] || 2.5;
}

function simUCParams() {
    var d = parseFloat((document.getElementById('sim-uc-d') || {}).value) || 38;
    var L0 = parseFloat((document.getElementById('sim-uc-l0') || {}).value) || 76;
    var qu = parseFloat((document.getElementById('sim-uc-qu') || {}).value) || 120;
    if (window.__datosEnsayoMS2 && window.__datosEnsayoMS2.inconfinada && window.__datosEnsayoMS2.inconfinada.qu) {
        qu = window.__datosEnsayoMS2.inconfinada.qu;
    }
    var vel = parseFloat((document.getElementById('sim-uc-vel') || {}).value) || 3;
    var A = Math.PI * Math.pow((d / 1000) / 2, 2); // m²
    return { d: d, L0: L0, qu: qu, vel: vel, A: A };
}

function dibujarPrensaUC(eps, sig) {
    var canvas = document.getElementById('sim-inconf-canvas');
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0B1220'; ctx.fillRect(0, 0, w, h);
    var p = simUCParams();
    eps = eps || 0;
    sig = sig || 0;

    // Cilindro equilibrado: ref 38×76 (H/D≈2) → ~48×96 px
    var refD = 38, refL = 76;
    var scale = 1.15;
    var baseW = 48 * (p.d / refD) * scale;
    var baseH = 96 * (p.L0 / refL) * scale;
    // límites suaves para no aplastar ni alargar
    baseW = Math.max(28, Math.min(64, baseW));
    baseH = Math.max(56, Math.min(128, baseH));
    // mantener H/D visual razonable
    if (baseH / baseW < 1.4) baseH = baseW * 1.6;
    if (baseH / baseW > 2.6) baseH = baseW * 2.2;

    var soft = Math.max(0.55, Math.min(1.4, 150 / Math.max(20, p.qu)));
    var axial = Math.min(0.35, (eps / 100) * soft);
    var sampleH = baseH * (1 - axial);
    var bulge = 1 + (eps / 100) * 0.35 * soft;
    var sampleW = baseW * bulge;

    var cx = w / 2;
    var baseY = h - 48;

    ctx.fillStyle = '#4a4034';
    ctx.fillRect(cx - 70, baseY, 140, 16);
    ctx.fillRect(cx - 55, baseY + 16, 110, 12);

    ctx.fillStyle = '#7a7268';
    ctx.fillRect(cx - sampleW / 2 - 6, baseY - 8, sampleW + 12, 8);

    var sy0 = baseY - 10 - sampleH;
    // cilindro (barrilete)
    ctx.fillStyle = '#8b6914';
    ctx.beginPath();
    ctx.moveTo(cx - sampleW / 2, sy0);
    ctx.lineTo(cx + sampleW / 2, sy0);
    ctx.lineTo(cx + sampleW / 2 + 5 * (eps / 15) * soft, sy0 + sampleH / 2);
    ctx.lineTo(cx + sampleW / 2, sy0 + sampleH);
    ctx.lineTo(cx - sampleW / 2, sy0 + sampleH);
    ctx.lineTo(cx - sampleW / 2 - 5 * (eps / 15) * soft, sy0 + sampleH / 2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#c9a84c'; ctx.lineWidth = 1.5; ctx.stroke();

    // cotas D y L
    ctx.strokeStyle = '#9dffc0'; ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - sampleW / 2 - 12, sy0);
    ctx.lineTo(cx - sampleW / 2 - 12, sy0 + sampleH);
    ctx.stroke();
    ctx.fillStyle = '#9dffc0';
    ctx.font = '10px sans-serif';
    ctx.fillText('L=' + p.L0.toFixed(0) + ' mm', 8, sy0 + sampleH / 2);
    ctx.fillText('Ø=' + p.d.toFixed(0) + ' mm', cx - 20, sy0 + sampleH + 22);

    if (eps > 7) {
        ctx.strokeStyle = '#ff6b6b';
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(cx - sampleW / 2 - 4, sy0 + sampleH * 0.25);
        ctx.lineTo(cx + sampleW / 2 + 4, sy0 + sampleH * 0.75);
        ctx.stroke();
        ctx.setLineDash([]);
    }

    ctx.fillStyle = '#7a7268';
    ctx.fillRect(cx - sampleW / 2 - 6, sy0 - 8, sampleW + 12, 8);
    ctx.fillStyle = '#5c5348';
    ctx.fillRect(cx - 8, 26, 16, Math.max(10, sy0 - 36));
    ctx.fillRect(cx - 40, 18, 80, 12);

    ctx.strokeStyle = '#e8b84a'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, 10); ctx.lineTo(cx, 18);
    ctx.moveTo(cx - 5, 15); ctx.lineTo(cx, 20); ctx.lineTo(cx + 5, 15);
    ctx.stroke();
    ctx.fillStyle = '#e8b84a';
    ctx.font = '11px sans-serif';
    ctx.fillText('P axial', cx + 14, 16);
    ctx.fillStyle = '#ccc';
    ctx.fillText('σ₃=0  ·  qu=' + p.qu.toFixed(0) + ' kPa  ·  ε=' + eps.toFixed(1) + '%  σ=' + sig.toFixed(0) + ' kPa', 8, h - 6);
}

function simUCCurve(eps, qu) {
    // peak near 12%
    var ep = 12;
    if (eps <= 0) return 0;
    if (eps < ep) return qu * (1 - Math.pow(1 - eps / ep, 2));
    return qu * Math.max(0.7, 1 - (eps - ep) / 40);
}

function simUCTick(ts) {
    if (!window.__simUC.running || window.__simUC.paused) return;
    if (!window.__simUC.t0) window.__simUC.t0 = ts;
    var p = simUCParams();
    var dur = simUCDur(p.vel);
    var elapsed = (ts - window.__simUC.t0 - (window.__simUC.pauseAccum || 0)) / 1000;
    var eps = Math.min(20, (elapsed / dur) * 20);
    var sig = simUCCurve(eps, p.qu);
    var P = sig * 1000 * p.A; // N
    window.__simUC.history.push({ eps: eps, sig: sig });
    var el;
    el = document.getElementById('sim-uc-sig'); if (el) el.textContent = sig.toFixed(0);
    el = document.getElementById('sim-uc-eps'); if (el) el.textContent = eps.toFixed(1);
    el = document.getElementById('sim-uc-p'); if (el) el.textContent = P.toFixed(1);
    el = document.getElementById('sim-uc-estado');
    if (el) el.textContent = eps >= 19 ? 'Falla / fin' : (sig >= p.qu * 0.98 ? '¡Pico qu!' : 'Cargando…');
    dibujarPrensaUC(eps, sig);
    simUCUpdate3D(eps, sig);
    // mini curve
    var cv = document.getElementById('sim-uc-curva');
    if (cv) {
        var ctx = cv.getContext('2d');
        var w = cv.width, h = cv.height;
        ctx.clearRect(0, 0, w, h);
        ctx.fillStyle = '#0B1220'; ctx.fillRect(0, 0, w, h);
        var ox = 40, oy = h - 20, gx = w - 10, gy = 10;
        function sx(x) { return ox + (x / 20) * (gx - ox); }
        function sy(y) { return oy - (y / (p.qu * 1.2)) * (oy - gy); }
        ctx.strokeStyle = '#555'; ctx.beginPath(); ctx.moveTo(ox, gy); ctx.lineTo(ox, oy); ctx.lineTo(gx, oy); ctx.stroke();
        ctx.strokeStyle = '#5ec8ff'; ctx.beginPath();
        window.__simUC.history.forEach(function(pt, i) {
            if (i === 0) ctx.moveTo(sx(pt.eps), sy(pt.sig)); else ctx.lineTo(sx(pt.eps), sy(pt.sig));
        });
        ctx.stroke();
        ctx.fillStyle = '#e8b84a'; ctx.font = '11px sans-serif';
        ctx.fillText('qu = ' + p.qu.toFixed(0) + ' kPa', ox + 6, gy + 12);
    }
    if (eps >= 20) {
        window.__simUC.running = false;
        window.__simUC.paused = false;
        var bs = document.getElementById('btn-sim-uc-start');
        if (bs) bs.textContent = '▶ INICIAR ENSAYO';
        return;
    }
    window.__simUC.raf = requestAnimationFrame(simUCTick);
}

function simularInconfinada() {
    if (window.__datosEnsayoMS2 && window.__datosEnsayoMS2.inconfinada) {
        var el = document.getElementById('sim-uc-qu');
        if (el) el.value = window.__datosEnsayoMS2.inconfinada.qu;
    }
    if (!window.__simUC.bound) {
        window.__simUC.bound = true;
        ['sim-uc-qu', 'sim-uc-vel', 'sim-uc-d', 'sim-uc-l0'].forEach(function(id) {
            var el = document.getElementById(id);
            if (el) el.addEventListener('input', function() {
                var p = simUCParams();
                var v = document.getElementById('sim-uc-qu-val'); if (v) v.textContent = p.qu.toFixed(0);
                var vv = document.getElementById('sim-uc-vel-val'); if (vv) vv.textContent = ' (~' + simUCDur(p.vel) + ' s)';
                // Vista previa: si no corre, muestra cilindro a proporción; con qu bajo, leve pre-deformación
                if (!window.__simUC.running) {
                    var pre = Math.max(0, (200 - p.qu) / 200 * 3);
                    dibujarPrensaUC(pre, 0);
                    simUCUpdate3D(pre, 0);
                }
            });
        });
        var bs = document.getElementById('btn-sim-uc-start');
        var br = document.getElementById('btn-sim-uc-reset');
        if (bs) bs.addEventListener('click', function() {
            if (window.__simUC.running && !window.__simUC.paused) {
                window.__simUC.paused = true;
                window.__simUC.pauseAt = performance.now();
                if (window.__simUC.raf) cancelAnimationFrame(window.__simUC.raf);
                bs.textContent = '▶ CONTINUAR';
                var st = document.getElementById('sim-uc-estado'); if (st) st.textContent = 'Pausado';
                return;
            }
            if (window.__simUC.running && window.__simUC.paused) {
                window.__simUC.paused = false;
                window.__simUC.pauseAccum = (window.__simUC.pauseAccum || 0) + (performance.now() - (window.__simUC.pauseAt || performance.now()));
                bs.textContent = '⏸ PAUSA';
                var st = document.getElementById('sim-uc-estado'); if (st) st.textContent = 'Continuando…';
                window.__simUC.raf = requestAnimationFrame(simUCTick);
                return;
            }
            window.__simUC.running = true;
            window.__simUC.paused = false;
            window.__simUC.pauseAccum = 0;
            window.__simUC.t0 = 0;
            window.__simUC.history = [];
            bs.textContent = '⏸ PAUSA';
            window.__simUC.raf = requestAnimationFrame(simUCTick);
        });
        if (br) br.addEventListener('click', function() {
            if (window.__simUC.raf) cancelAnimationFrame(window.__simUC.raf);
            window.__simUC.running = false;
            window.__simUC.paused = false;
            window.__simUC.pauseAccum = 0;
            window.__simUC.history = [];
            dibujarPrensaUC(0, 0);
            var st = document.getElementById('sim-uc-estado'); if (st) st.textContent = 'Listo';
            if (bs) bs.textContent = '▶ INICIAR ENSAYO';
        });
    }
    var p = simUCParams();
    var v = document.getElementById('sim-uc-qu-val'); if (v) v.textContent = p.qu.toFixed(0);
    dibujarPrensaUC(0, 0);
}

// =========================================
// MÁQUINA: EDÓMETRO (CONSOLIDACIÓN)
// =========================================
window.__simCO = window.__simCO || { running: false, paused: false, pauseAccum: 0, history: [], raf: null };

function simCOParams() {
    return {
        sig: parseFloat((document.getElementById('sim-co-sig') || {}).value) || 100,
        cv: parseFloat((document.getElementById('sim-co-cv') || {}).value) || 4,
        H: parseFloat((document.getElementById('sim-co-h') || {}).value) || 10,
        vel: parseFloat((document.getElementById('sim-co-vel') || {}).value) || 3
    };
}

function dibujarEdometro(U, dv) {
    var canvas = document.getElementById('sim-co-maquina');
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0B1220'; ctx.fillRect(0, 0, w, h);
    var p = simCOParams();
    var cx = w / 2;
    var settle = Math.min(14, (dv || 0) * 5);
    // anillo: más ancho que alto, proporción de edómetro real
    var ringW = 100;
    var soilH = Math.max(28, Math.min(48, 24 + p.H * 1.0));

    ctx.strokeStyle = '#64748B'; ctx.lineWidth = 3;
    ctx.strokeRect(cx - 90, 40, 180, h - 72);

    ctx.fillStyle = '#c0c0c0';
    for (var i = 0; i < Math.min(5, Math.ceil(p.sig / 100)); i++) {
        ctx.fillRect(cx - 28, 28 - i * 9, 56, 8);
    }
    ctx.fillStyle = '#e8b84a';
    ctx.font = '11px sans-serif';
    ctx.fillText("σ' = " + p.sig + ' kPa', cx - 36, 18);

    ctx.fillStyle = '#7a7268';
    ctx.fillRect(cx - 30, 48 + settle, 60, 10);
    ctx.fillRect(cx - 7, 38, 14, 12 + settle);

    ctx.fillStyle = '#9a8f80';
    ctx.fillRect(cx - ringW / 2, 58 + settle, ringW, 7);

    ctx.fillStyle = '#8b6914';
    ctx.fillRect(cx - ringW / 2, 65 + settle, ringW, soilH - settle * 0.2);
    ctx.strokeStyle = '#c9a84c';
    ctx.strokeRect(cx - ringW / 2 - 4, 63 + settle, ringW + 8, soilH + 6 - settle * 0.2);
    ctx.fillStyle = '#e8d5a3';
    ctx.font = '10px sans-serif';
    ctx.fillText('Anillo H≈' + p.H + ' mm', cx - 38, 64 + settle + soilH / 2);

    if ((U || 0) > 5 && (U || 0) < 98) {
        ctx.fillStyle = '#5ec8ff';
        for (var j = 0; j < 3; j++) {
            ctx.beginPath(); ctx.arc(cx - 55, 70 + j * 10 + settle, 2.5, 0, Math.PI * 2); ctx.fill();
            ctx.beginPath(); ctx.arc(cx + 55, 70 + j * 10 + settle, 2.5, 0, Math.PI * 2); ctx.fill();
        }
    }

    ctx.strokeStyle = '#aaa';
    ctx.beginPath(); ctx.arc(cx + 105, 70, 22, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = '9px sans-serif';
    ctx.fillText('δv', cx + 98, 66);
    ctx.fillText((dv || 0).toFixed(2), cx + 94, 78);

    ctx.fillStyle = '#ccc';
    ctx.fillText('U=' + (U || 0).toFixed(0) + '%  Cv=' + p.cv + '  σ\'=' + p.sig + ' kPa', 8, h - 6);
}

function simCOTick(ts) {
    if (!window.__simCO.running || window.__simCO.paused) return;
    if (!window.__simCO.t0) window.__simCO.t0 = ts;
    var p = simCOParams();
    var dur = { 1: 5, 2: 5, 3: 2.5, 4: 1, 5: 0.5 }[Math.round(p.vel)] || 2.5;
    var elapsed = (ts - window.__simCO.t0 - (window.__simCO.pauseAccum || 0)) / 1000;
    var frac = Math.min(1, elapsed / dur);
    // U approx with sqrt then asymptotic
    var U = frac < 0.5 ? 100 * Math.sqrt(frac) : 100 * (1 - 0.5 * Math.exp(-3 * (frac - 0.5)));
    U = Math.min(100, U);
    var dvMax = 0.5 + p.sig / 400;
    var dv = dvMax * (U / 100);
    // simulated time (min) from Tv = Cv t / H^2, Tv50≈0.197
    var tMin = (0.197 * p.H * p.H / Math.max(0.01, p.cv)) * (U / 50);
    window.__simCO.history.push({ U: U, dv: dv, t: tMin });
    var el;
    el = document.getElementById('sim-co-u'); if (el) el.textContent = U.toFixed(0);
    el = document.getElementById('sim-co-dv'); if (el) el.textContent = dv.toFixed(2);
    el = document.getElementById('sim-co-t'); if (el) el.textContent = tMin.toFixed(1);
    el = document.getElementById('sim-co-estado'); if (el) el.textContent = U >= 99 ? 'Primaria terminada' : 'Consolidando…';
    dibujarEdometro(U, dv);
    var cv = document.getElementById('sim-co-curva');
    if (cv && window.__simCO.history.length > 1) {
        var ctx = cv.getContext('2d');
        var w = cv.width, hh = cv.height;
        ctx.clearRect(0, 0, w, hh);
        ctx.fillStyle = '#0B1220'; ctx.fillRect(0, 0, w, hh);
        var ox = 40, oy = hh - 20, gx = w - 10, gy = 10;
        var maxT = Math.max(1, window.__simCO.history[window.__simCO.history.length - 1].t);
        function sx(t) { return ox + (t / maxT) * (gx - ox); }
        function sy(u) { return oy - (u / 100) * (oy - gy); }
        ctx.strokeStyle = '#555'; ctx.beginPath(); ctx.moveTo(ox, gy); ctx.lineTo(ox, oy); ctx.lineTo(gx, oy); ctx.stroke();
        ctx.strokeStyle = '#5ec8ff'; ctx.beginPath();
        window.__simCO.history.forEach(function(pt, i) {
            if (i === 0) ctx.moveTo(sx(pt.t), sy(pt.U)); else ctx.lineTo(sx(pt.t), sy(pt.U));
        });
        ctx.stroke();
        ctx.fillStyle = '#e8b84a'; ctx.font = '11px sans-serif';
        ctx.fillText('U vs t (min)', ox + 6, gy + 12);
    }
    if (frac >= 1) {
        window.__simCO.running = false;
        window.__simCO.paused = false;
        var bs = document.getElementById('btn-sim-co-start');
        if (bs) bs.textContent = '▶ APLICAR CARGA';
        return;
    }
    window.__simCO.raf = requestAnimationFrame(simCOTick);
}

function simularConsolidacionMaquina() {
    if (!window.__simCO.bound) {
        window.__simCO.bound = true;
        ['sim-co-sig', 'sim-co-cv', 'sim-co-h', 'sim-co-vel'].forEach(function(id) {
            var el = document.getElementById(id);
            if (el) el.addEventListener('input', function() {
                var p = simCOParams();
                var a = document.getElementById('sim-co-sig-val'); if (a) a.textContent = p.sig;
                var b = document.getElementById('sim-co-cv-val'); if (b) b.textContent = p.cv;
                if (!window.__simCO.running) dibujarEdometro(0, 0);
            });
        });
        var bs = document.getElementById('btn-sim-co-start');
        var br = document.getElementById('btn-sim-co-reset');
        if (bs) bs.addEventListener('click', function() {
            if (window.__simCO.running && !window.__simCO.paused) {
                window.__simCO.paused = true;
                window.__simCO.pauseAt = performance.now();
                if (window.__simCO.raf) cancelAnimationFrame(window.__simCO.raf);
                bs.textContent = '▶ CONTINUAR';
                var st = document.getElementById('sim-co-estado'); if (st) st.textContent = 'Pausado';
                return;
            }
            if (window.__simCO.running && window.__simCO.paused) {
                window.__simCO.paused = false;
                window.__simCO.pauseAccum = (window.__simCO.pauseAccum || 0) + (performance.now() - (window.__simCO.pauseAt || performance.now()));
                bs.textContent = '⏸ PAUSA';
                var st = document.getElementById('sim-co-estado'); if (st) st.textContent = 'Continuando…';
                window.__simCO.raf = requestAnimationFrame(simCOTick);
                return;
            }
            window.__simCO.running = true;
            window.__simCO.paused = false;
            window.__simCO.pauseAccum = 0;
            window.__simCO.t0 = 0;
            window.__simCO.history = [];
            bs.textContent = '⏸ PAUSA';
            window.__simCO.raf = requestAnimationFrame(simCOTick);
        });
        if (br) br.addEventListener('click', function() {
            if (window.__simCO.raf) cancelAnimationFrame(window.__simCO.raf);
            window.__simCO.running = false;
            window.__simCO.paused = false;
            window.__simCO.pauseAccum = 0;
            window.__simCO.history = [];
            dibujarEdometro(0, 0);
            var st = document.getElementById('sim-co-estado'); if (st) st.textContent = 'Listo';
            if (bs) bs.textContent = '▶ APLICAR CARGA';
        });
    }
    var p = simCOParams();
    var a = document.getElementById('sim-co-sig-val'); if (a) a.textContent = p.sig;
    var b = document.getElementById('sim-co-cv-val'); if (b) b.textContent = p.cv;
    dibujarEdometro(0, 0);
}

// =========================================
// MÁQUINA: TRIAXIAL
// =========================================
window.__simTX = window.__simTX || { running: false, paused: false, pauseAccum: 0, history: [], raf: null };

function simTXParams() {
    var c = parseFloat((document.getElementById('sim-tx-c') || {}).value) || 15;
    var phi = parseFloat((document.getElementById('sim-tx-phi') || {}).value) || 25;
    var s3 = parseFloat((document.getElementById('sim-tx-s3') || {}).value) || 100;
    var vel = parseFloat((document.getElementById('sim-tx-vel') || {}).value) || 3;
    var tipo = (document.getElementById('sim-tx-tipo') || {}).value || 'CU';
    var dmm = parseFloat((document.getElementById('sim-tx-d') || {}).value) || 38;
    var hmm = parseFloat((document.getElementById('sim-tx-h') || {}).value) || 76;
    if (window.__datosEnsayoMS2 && window.__datosEnsayoMS2.triaxial) {
        var d = window.__datosEnsayoMS2.triaxial;
        if (d.c != null) c = d.c;
        if (d.phi != null) phi = d.phi;
    }
    var pr = phi * Math.PI / 180;
    var den = Math.max(0.05, 1 - Math.sin(pr));
    var N = (1 + Math.sin(pr)) / den;
    var s1f = s3 * N + 2 * c * Math.sqrt(N);
    var devf = Math.max(10, s1f - s3);
    return { c: c, phi: phi, s3: s3, vel: vel, tipo: tipo, s1f: s1f, devf: devf, dmm: dmm, hmm: hmm };
}

function dibujarCamaraTX(eps, s1, s3) {
    var canvas = document.getElementById('sim-tx-canvas');
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0B1220'; ctx.fillRect(0, 0, w, h);
    var p = simTXParams();
    eps = eps || 0;
    s3 = s3 != null ? s3 : p.s3;
    s1 = s1 != null ? s1 : s3;

    var refD = 38, refH = 76;
    var baseW = 44 * (p.dmm / refD);
    var baseH = 88 * (p.hmm / refH);
    baseW = Math.max(26, Math.min(58, baseW));
    baseH = Math.max(52, Math.min(120, baseH));
    if (baseH / baseW < 1.4) baseH = baseW * 1.6;
    if (baseH / baseW > 2.5) baseH = baseW * 2.1;

    var soft = Math.max(0.55, Math.min(1.5, 200 / Math.max(40, p.devf)));
    var axial = Math.min(0.32, (eps / 100) * soft);
    var sampleH = baseH * (1 - axial);
    var sampleW = baseW * (1 + (eps / 100) * 0.28 * soft);
    var cx = w / 2;

    // cámara proporcional al cilindro (no aplastada)
    var cellH = Math.max(150, sampleH + 70);
    var cellTop = 36;
    ctx.strokeStyle = '#5ec8ff';
    ctx.lineWidth = 2.5;
    var cellW = Math.max(120, sampleW + 56);
    ctx.strokeRect(cx - cellW / 2, cellTop, cellW, cellH);
    ctx.fillStyle = 'rgba(94,200,255,0.08)';
    ctx.fillRect(cx - cellW / 2, cellTop, cellW, cellH);
    ctx.fillStyle = '#5ec8ff';
    ctx.font = '10px sans-serif';
    ctx.fillText('Cámara σ₃', cx - 28, cellTop - 6);

    // flechas confinamiento (más grosor si σ3 alto)
    ctx.strokeStyle = '#5ec8ff';
    ctx.lineWidth = 1.5 + Math.min(3, s3 / 150);
    ctx.beginPath();
    ctx.moveTo(cx - cellW / 2 - 16, cellTop + cellH / 2); ctx.lineTo(cx - cellW / 2 - 2, cellTop + cellH / 2);
    ctx.moveTo(cx + cellW / 2 + 2, cellTop + cellH / 2); ctx.lineTo(cx + cellW / 2 + 16, cellTop + cellH / 2);
    ctx.stroke();

    var sy0 = cellTop + (cellH - sampleH) / 2 + 8;
    ctx.fillStyle = '#6b5b2e';
    ctx.fillRect(cx - sampleW / 2, sy0, sampleW, sampleH);
    ctx.strokeStyle = '#c9a84c'; ctx.strokeRect(cx - sampleW / 2, sy0, sampleW, sampleH);
    ctx.strokeStyle = 'rgba(255,255,255,0.2)';
    for (var i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(cx - sampleW / 2, sy0 + 8 + i * (sampleH / 5));
        ctx.lineTo(cx + sampleW / 2, sy0 + 8 + i * (sampleH / 5));
        ctx.stroke();
    }
    if (eps > 6) {
        ctx.strokeStyle = '#ff6b6b';
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(cx - sampleW / 2, sy0 + sampleH * 0.28);
        ctx.lineTo(cx + sampleW / 2, sy0 + sampleH * 0.72);
        ctx.stroke();
        ctx.setLineDash([]);
    }

    ctx.fillStyle = '#7a7268';
    ctx.fillRect(cx - 24, sy0 - 10, 48, 10);
    ctx.fillRect(cx - 7, cellTop + 4, 14, Math.max(6, sy0 - cellTop - 14));
    ctx.fillRect(cx - 24, sy0 + sampleH, 48, 10);

    ctx.fillStyle = '#9dffc0';
    ctx.font = '10px sans-serif';
    ctx.fillText('Ø=' + p.dmm.toFixed(0) + '  H=' + p.hmm.toFixed(0) + ' mm', 8, h - 8);
    ctx.fillStyle = '#ccc';
    ctx.fillText('σ1=' + s1.toFixed(0) + '  σ3=' + s3.toFixed(0) + '  (σ1−σ3)=' + (s1 - s3).toFixed(0) + ' kPa  εa=' + eps.toFixed(1) + '%', 8, 14);
    ctx.fillStyle = '#e8b84a';
    ctx.fillText('c=' + p.c.toFixed(0) + '  φ=' + p.phi.toFixed(0) + '°  → σ1,f≈' + p.s1f.toFixed(0) + ' kPa', 8, 28);
}

function simTXTick(ts) {
    if (!window.__simTX.running || window.__simTX.paused) return;
    if (!window.__simTX.t0) window.__simTX.t0 = ts;
    var p = simTXParams();
    var dur = { 1: 5, 2: 5, 3: 2.5, 4: 1, 5: 0.5 }[Math.round(p.vel)] || 2.5;
    var elapsed = (ts - window.__simTX.t0 - (window.__simTX.pauseAccum || 0)) / 1000;
    var eps = Math.min(18, (elapsed / dur) * 18);
    var ep = 10;
    var dev;
    if (eps < ep) dev = p.devf * (1 - Math.pow(1 - eps / ep, 2));
    else dev = p.devf * Math.max(0.75, 1 - (eps - ep) / 50);
    var s1 = p.s3 + dev;
    window.__simTX.history.push({ eps: eps, dev: dev });
    var el;
    el = document.getElementById('sim-tx-s1'); if (el) el.textContent = s1.toFixed(0);
    el = document.getElementById('sim-tx-s3r'); if (el) el.textContent = p.s3.toFixed(0);
    el = document.getElementById('sim-tx-dev'); if (el) el.textContent = dev.toFixed(0);
    el = document.getElementById('sim-tx-eps'); if (el) el.textContent = eps.toFixed(1);
    el = document.getElementById('sim-tx-estado');
    if (el) el.textContent = eps >= 17 ? 'Falla' : (dev >= p.devf * 0.98 ? '¡Pico!' : 'Cortando…');
    dibujarCamaraTX(eps, s1, p.s3);
    var cv = document.getElementById('sim-tx-curva');
    if (cv) {
        var ctx = cv.getContext('2d');
        var w = cv.width, hh = cv.height;
        ctx.clearRect(0, 0, w, hh);
        ctx.fillStyle = '#0B1220'; ctx.fillRect(0, 0, w, hh);
        var ox = 40, oy = hh - 20, gx = w - 10, gy = 10;
        function sx(x) { return ox + (x / 18) * (gx - ox); }
        function sy(y) { return oy - (y / (p.devf * 1.2)) * (oy - gy); }
        ctx.strokeStyle = '#555'; ctx.beginPath(); ctx.moveTo(ox, gy); ctx.lineTo(ox, oy); ctx.lineTo(gx, oy); ctx.stroke();
        ctx.strokeStyle = '#5ec8ff'; ctx.beginPath();
        window.__simTX.history.forEach(function(pt, i) {
            if (i === 0) ctx.moveTo(sx(pt.eps), sy(pt.dev)); else ctx.lineTo(sx(pt.eps), sy(pt.dev));
        });
        ctx.stroke();
        ctx.fillStyle = '#e8b84a'; ctx.font = '11px sans-serif';
        ctx.fillText('(σ1−σ3) vs εa', ox + 6, gy + 12);
    }
    if (eps >= 18) {
        window.__simTX.running = false;
        window.__simTX.paused = false;
        var bs = document.getElementById('btn-sim-tx-start');
        if (bs) bs.textContent = '▶ INICIAR ENSAYO';
        return;
    }
    window.__simTX.raf = requestAnimationFrame(simTXTick);
}

function simularTriaxial() {
    if (window.__datosEnsayoMS2 && window.__datosEnsayoMS2.triaxial) {
        var d = window.__datosEnsayoMS2.triaxial;
        var elC = document.getElementById('sim-tx-c');
        var elP = document.getElementById('sim-tx-phi');
        if (elC && d.c != null) elC.value = d.c;
        if (elP && d.phi != null) elP.value = d.phi;
    }
    if (!window.__simTX.bound) {
        window.__simTX.bound = true;
        ['sim-tx-c', 'sim-tx-phi', 'sim-tx-s3', 'sim-tx-vel', 'sim-tx-tipo', 'sim-tx-d', 'sim-tx-h'].forEach(function(id) {
            var el = document.getElementById(id);
            if (el) el.addEventListener('input', function() {
                var p = simTXParams();
                var a = document.getElementById('sim-tx-c-val'); if (a) a.textContent = p.c.toFixed(0);
                var b = document.getElementById('sim-tx-phi-val'); if (b) b.textContent = p.phi.toFixed(0);
                var c = document.getElementById('sim-tx-s3-val'); if (c) c.textContent = p.s3.toFixed(0);
                var d = document.getElementById('sim-tx-vel-val'); if (d) d.textContent = ' (~' + ({ 1: 5, 2: 5, 3: 2.5, 4: 1, 5: 0.5 }[Math.round(p.vel)] || 2.5) + ' s)';
                if (!window.__simTX.running) {
                    // Preview: cilindro a tamaño real; leve “aplastado” si el suelo es muy blando
                    var pre = Math.max(0, (120 - p.devf) / 120 * 4);
                    dibujarCamaraTX(pre, p.s3 + pre * 2, p.s3);
                }
            });
        });
        var bs = document.getElementById('btn-sim-tx-start');
        var br = document.getElementById('btn-sim-tx-reset');
        if (bs) bs.addEventListener('click', function() {
            if (window.__simTX.running && !window.__simTX.paused) {
                window.__simTX.paused = true;
                window.__simTX.pauseAt = performance.now();
                if (window.__simTX.raf) cancelAnimationFrame(window.__simTX.raf);
                bs.textContent = '▶ CONTINUAR';
                var st = document.getElementById('sim-tx-estado'); if (st) st.textContent = 'Pausado';
                return;
            }
            if (window.__simTX.running && window.__simTX.paused) {
                window.__simTX.paused = false;
                window.__simTX.pauseAccum = (window.__simTX.pauseAccum || 0) + (performance.now() - (window.__simTX.pauseAt || performance.now()));
                bs.textContent = '⏸ PAUSA';
                var st = document.getElementById('sim-tx-estado'); if (st) st.textContent = 'Continuando…';
                window.__simTX.raf = requestAnimationFrame(simTXTick);
                return;
            }
            window.__simTX.running = true;
            window.__simTX.paused = false;
            window.__simTX.pauseAccum = 0;
            window.__simTX.t0 = 0;
            window.__simTX.history = [];
            bs.textContent = '⏸ PAUSA';
            window.__simTX.raf = requestAnimationFrame(simTXTick);
        });
        if (br) br.addEventListener('click', function() {
            if (window.__simTX.raf) cancelAnimationFrame(window.__simTX.raf);
            window.__simTX.running = false;
            window.__simTX.paused = false;
            window.__simTX.pauseAccum = 0;
            window.__simTX.history = [];
            var p = simTXParams();
            dibujarCamaraTX(0, p.s3, p.s3);
            var st = document.getElementById('sim-tx-estado'); if (st) st.textContent = 'Listo';
            if (bs) bs.textContent = '▶ INICIAR ENSAYO';
        });
    }
    var p = simTXParams();
    var a = document.getElementById('sim-tx-c-val'); if (a) a.textContent = p.c.toFixed(0);
    var b = document.getElementById('sim-tx-phi-val'); if (b) b.textContent = p.phi.toFixed(0);
    var c = document.getElementById('sim-tx-s3-val'); if (c) c.textContent = p.s3.toFixed(0);
    dibujarCamaraTX(0, p.s3, p.s3);
}



// =========================================
// BULBOS DE PRESIÓN (Mecánica de Suelos II)
// =========================================

var __bulbosState = {
    tipo: null,
    fileName: '',
    headers: [],
    rows: [],
    map: { iso: null, z: null, r: null, zmax: null },
    points: [],
    groups: {},
    bound: false
};

function bulbosPresionInit() {
    var card = document.getElementById('card-sim-bulbos');
    if (!card) return;
    if (!__bulbosState.bound) {
        __bulbosState.bound = true;
        document.querySelectorAll('.bulbos-tipo-btn').forEach(function(btn) {
            btn.addEventListener('click', function() {
                document.querySelectorAll('.bulbos-tipo-btn').forEach(function(b) { b.classList.remove('selected'); });
                btn.classList.add('selected');
                __bulbosState.tipo = btn.getAttribute('data-carga');
                var paso = document.getElementById('bulbosPasoArchivo');
                if (paso) paso.hidden = false;
                var tit = document.getElementById('bulbosTitulo');
                if (tit) tit.textContent = 'Bulbos de presión — Carga ' + __bulbosState.tipo;
                bulbosMsg('');
            });
        });
        var fin = document.getElementById('bulbosFileInput');
        if (fin) {
            fin.addEventListener('change', function(e) {
                var f = e.target.files && e.target.files[0];
                if (f) bulbosCargarArchivo(f);
            });
        }
        var btnMap = document.getElementById('btnBulbosAplicarMapa');
        if (btnMap) btnMap.addEventListener('click', function() {
            __bulbosState.map.iso = document.getElementById('bulbosColIso').value;
            __bulbosState.map.z = document.getElementById('bulbosColZ').value;
            __bulbosState.map.r = document.getElementById('bulbosColR').value;
            var zm = document.getElementById('bulbosColZmax');
            __bulbosState.map.zmax = zm && zm.value ? zm.value : null;
            if (!__bulbosState.map.iso || !__bulbosState.map.z || !__bulbosState.map.r) {
                bulbosMsg('Seleccione las columnas de isobara, profundidad z y distancia r.');
                return;
            }
            bulbosProcesarYGraficar();
        });
        ['bulbosChkPuntos','bulbosChkEtiquetas','bulbosChkGrid','bulbosChkCurvas','bulbosChkSimetria'].forEach(function(id) {
            var el = document.getElementById(id);
            if (el) el.addEventListener('change', function() {
                if (__bulbosState.points.length) bulbosRenderGrafica();
            });
        });
        var btnDl = document.getElementById('btnBulbosDescargar');
        if (btnDl) btnDl.addEventListener('click', bulbosDescargarPNG);
        var btnCh = document.getElementById('btnBulbosCambiar');
        if (btnCh) btnCh.addEventListener('click', function() {
            document.getElementById('bulbosResultados').hidden = true;
            document.getElementById('bulbosPasoMapa').hidden = true;
            document.getElementById('bulbosPasoArchivo').hidden = false;
            var fi = document.getElementById('bulbosFileInput');
            if (fi) fi.value = '';
            document.getElementById('bulbosFileName').textContent = 'Ningún archivo seleccionado';
            bulbosMsg('');
        });
        var btnRe = document.getElementById('btnBulbosReiniciar');
        if (btnRe) btnRe.addEventListener('click', bulbosReiniciar);
    }
    // refresh title if tipo already set
    if (__bulbosState.tipo) {
        var tit2 = document.getElementById('bulbosTitulo');
        if (tit2) tit2.textContent = 'Bulbos de presión — Carga ' + __bulbosState.tipo;
    }
}

function bulbosMsg(t) {
    var el = document.getElementById('bulbosMsg');
    if (el) el.textContent = t || '';
}

function bulbosReiniciar() {
    __bulbosState.tipo = null;
    __bulbosState.fileName = '';
    __bulbosState.headers = [];
    __bulbosState.rows = [];
    __bulbosState.points = [];
    __bulbosState.groups = {};
    document.querySelectorAll('.bulbos-tipo-btn').forEach(function(b) { b.classList.remove('selected'); });
    document.getElementById('bulbosPasoArchivo').hidden = true;
    document.getElementById('bulbosPasoMapa').hidden = true;
    document.getElementById('bulbosResultados').hidden = true;
    var fi = document.getElementById('bulbosFileInput');
    if (fi) fi.value = '';
    document.getElementById('bulbosFileName').textContent = 'Ningún archivo seleccionado';
    document.getElementById('bulbosTitulo').textContent = 'Bulbos de presión';
    bulbosMsg('');
    if (window.Plotly && document.getElementById('bulbosPlot')) {
        try { Plotly.purge('bulbosPlot'); } catch (e) {}
    }
}

function bulbosNormHeader(h) {
    return String(h == null ? '' : h)
        .toLowerCase()
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
}

function bulbosDetectCol(headers, patterns) {
    for (var i = 0; i < headers.length; i++) {
        var h = bulbosNormHeader(headers[i]);
        for (var p = 0; p < patterns.length; p++) {
            if (h === patterns[p] || h.indexOf(patterns[p]) !== -1) return headers[i];
        }
    }
    return null;
}

function bulbosToNum(v) {
    if (v == null || v === '') return null;
    if (typeof v === 'number') return isFinite(v) ? v : null;
    var s = String(v).trim().replace(',', '.');
    if (!s) return null;
    var n = parseFloat(s);
    return isNaN(n) ? null : n;
}

function bulbosCargarArchivo(file) {
    if (!__bulbosState.tipo) {
        bulbosMsg('Primero seleccione el tipo de carga (puntual, circular o lineal).');
        return;
    }
    if (typeof XLSX === 'undefined') {
        bulbosMsg('No se pudo cargar la librería de Excel. Revise su conexión e intente de nuevo.');
        return;
    }
    __bulbosState.fileName = file.name || 'datos.xlsx';
    document.getElementById('bulbosFileName').textContent = 'Archivo: ' + __bulbosState.fileName;
    bulbosMsg('Leyendo archivo…');

    var reader = new FileReader();
    reader.onload = function(ev) {
        try {
            var data = new Uint8Array(ev.target.result);
            var wb = XLSX.read(data, { type: 'array' });
            var sheet = wb.Sheets[wb.SheetNames[0]];
            var matrix = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', raw: true });

            // 1) Formato en bloques horizontales (isobara | valor | vacío | isobara | …)
            var blockPts = bulbosParseBloques(matrix);
            if (blockPts && blockPts.length >= 3) {
                __bulbosState.points = blockPts;
                __bulbosState.headers = ['Isobara', 'z', 'r'];
                __bulbosState.rows = blockPts.map(function(p) {
                    return { Isobara: p.iso, z: p.z, r: p.r };
                });
                __bulbosState.map = { iso: 'Isobara', z: 'z', r: 'r', zmax: null };
                var groups = {};
                blockPts.forEach(function(p) {
                    var key = String(p.iso);
                    if (!groups[key]) groups[key] = [];
                    groups[key].push(p);
                });
                Object.keys(groups).forEach(function(k) {
                    groups[k].sort(function(a, b) { return a.z - b.z; });
                });
                __bulbosState.groups = groups;
                document.getElementById('bulbosPasoMapa').hidden = true;
                document.getElementById('bulbosResultados').hidden = false;
                bulbosMsg('');
                bulbosActualizarInfo();
                bulbosRenderTabla();
                bulbosRenderEsquema();
                bulbosRenderGrafica();
                return;
            }

            // 2) Formato tabular clásico (columnas Isobara | z | r)
            var json = matrix.filter(function(row) {
                return row && row.some(function(c) { return String(c).trim() !== ''; });
            });
            if (!json.length) {
                bulbosMsg('El archivo no contiene datos legibles.');
                return;
            }
            var headerRow = json[0];
            var headers = headerRow.map(function(h, i) {
                var t = String(h == null ? '' : h).trim();
                return t || ('Columna_' + (i + 1));
            });
            var rows = [];
            for (var r = 1; r < json.length; r++) {
                var obj = {};
                var empty = true;
                headers.forEach(function(h, i) {
                    var val = json[r][i];
                    obj[h] = val;
                    if (val !== '' && val != null) empty = false;
                });
                if (!empty) rows.push(obj);
            }
            __bulbosState.headers = headers;
            __bulbosState.rows = rows;

            var iso = bulbosDetectCol(headers, ['isobara', 'isobar']);
            var z = null;
            var rCol = null;
            headers.forEach(function(h) {
                var n = bulbosNormHeader(h);
                if (n === 'z' || n === 'z (m)' || n === 'z(m)' || n === 'profundidad') z = h;
                if (n === 'r' || n === 'r (m)' || n === 'r(m)' || n === 'radio' || n === 'distancia radial') rCol = h;
            });
            if (!z) z = bulbosDetectCol(headers, ['profundidad', 'depth']);
            if (!rCol) rCol = bulbosDetectCol(headers, ['distancia radial', 'radio', 'radius']);
            var zmax = bulbosDetectCol(headers, ['zmax', 'z_max', 'z max']);
            __bulbosState.map = { iso: iso, z: z, r: rCol, zmax: zmax };

            if (iso && z && rCol) {
                document.getElementById('bulbosPasoMapa').hidden = true;
                bulbosProcesarYGraficar();
            } else {
                bulbosLlenarSelects();
                document.getElementById('bulbosPasoMapa').hidden = false;
                document.getElementById('bulbosResultados').hidden = true;
                var faltan = [];
                if (!iso) faltan.push('isobara');
                if (!z) faltan.push('profundidad z');
                if (!rCol) faltan.push('distancia r');
                bulbosMsg('GeoMetrics no reconoció la estructura del Excel. Formato esperado: bloques (isobara | valor, z | r) o columnas Isobara, z, r. Faltan: ' + faltan.join(', ') + '.');
            }
        } catch (err) {
            console.error(err);
            bulbosMsg('No se pudo leer el Excel. Verifique que el archivo no esté dañado.');
        }
    };
    reader.onerror = function() {
        bulbosMsg('Error al leer el archivo en el navegador.');
    };
    reader.readAsArrayBuffer(file);
}

/**
 * Parsea Excel tipo:
 * isobara | 0.9 |  | isobara | 0.8 | …
 * Zmax    | 0.73|  | Zmax    | 0.77| …
 * z       | r   |  | z       | r   | …
 * 0.1     | 0.2 |  | 0.1     | 0.2 | …
 */
function bulbosParseBloques(matrix) {
    if (!matrix || !matrix.length) return null;
    var norm = function(v) {
        return String(v == null ? '' : v).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
    };
    var num = bulbosToNum;
    // Buscar fila de "isobara"
    var isoRowIdx = -1;
    var zHeaderRow = -1;
    for (var i = 0; i < Math.min(matrix.length, 15); i++) {
        var row = matrix[i] || [];
        for (var c = 0; c < row.length; c++) {
            if (norm(row[c]) === 'isobara') isoRowIdx = i;
            if (norm(row[c]) === 'z') zHeaderRow = i;
        }
    }
    if (isoRowIdx < 0 || zHeaderRow < 0) return null;

    var isoRow = matrix[isoRowIdx] || [];
    // pares de columnas: etiqueta isobara en col j, valor en j+1; luego z en j, r en j+1
    var blocks = [];
    for (var j = 0; j < isoRow.length; j++) {
        if (norm(isoRow[j]) === 'isobara') {
            var isoVal = num(isoRow[j + 1]);
            if (isoVal == null) continue;
            // confirmar fila de encabezados z/r
            var hdr = matrix[zHeaderRow] || [];
            if (norm(hdr[j]) !== 'z' && norm(hdr[j]) !== 'r') {
                // a veces z/r están en j y j+1
            }
            var colZ = j;
            var colR = j + 1;
            // si hdr[j] es r y hdr[j+1] es z, intercambiar
            if (norm(hdr[j]) === 'r' && norm(hdr[j + 1]) === 'z') {
                colZ = j + 1;
                colR = j;
            }
            var zmax = null;
            // buscar Zmax en filas cercanas misma columna de valor
            for (var k = 0; k < Math.min(matrix.length, 10); k++) {
                var rk = matrix[k] || [];
                if (norm(rk[j]) === 'zmax' || norm(rk[j]) === 'z max') {
                    zmax = num(rk[j + 1]);
                }
            }
            blocks.push({ iso: isoVal, colZ: colZ, colR: colR, zmax: zmax, dataStart: zHeaderRow + 1 });
        }
    }
    if (!blocks.length) return null;

    var points = [];
    blocks.forEach(function(b) {
        for (var r = b.dataStart; r < matrix.length; r++) {
            var row = matrix[r] || [];
            var z = num(row[b.colZ]);
            var rv = num(row[b.colR]);
            if (z == null && rv == null) continue;
            if (z == null || rv == null) continue;
            points.push({ iso: b.iso, z: z, r: Math.abs(rv), zmax: b.zmax });
        }
    });
    return points.length ? points : null;
}

function bulbosLlenarSelects() {
    var headers = __bulbosState.headers;
    function fill(selId, preferred, optional) {
        var sel = document.getElementById(selId);
        if (!sel) return;
        sel.innerHTML = optional ? '<option value="">—</option>' : '';
        headers.forEach(function(h) {
            var opt = document.createElement('option');
            opt.value = h;
            opt.textContent = h;
            if (preferred && h === preferred) opt.selected = true;
            sel.appendChild(opt);
        });
    }
    fill('bulbosColIso', __bulbosState.map.iso, false);
    fill('bulbosColZ', __bulbosState.map.z, false);
    fill('bulbosColR', __bulbosState.map.r, false);
    fill('bulbosColZmax', __bulbosState.map.zmax, true);
}

function bulbosProcesarYGraficar() {
    var map = __bulbosState.map;
    var rows = __bulbosState.rows;
    if (!map.iso || !map.z || !map.r) {
        bulbosMsg('Faltan columnas obligatorias (isobara, z, r).');
        return;
    }
    var points = [];
    rows.forEach(function(row) {
        var iso = bulbosToNum(row[map.iso]);
        var z = bulbosToNum(row[map.z]);
        var r = bulbosToNum(row[map.r]);
        if (iso == null || z == null || r == null) return;
        points.push({ iso: iso, z: z, r: Math.abs(r) });
    });
    if (points.length < 3) {
        bulbosMsg('No hay suficientes puntos numéricos válidos (se necesitan al menos 3 filas con isobara, z y r).');
        return;
    }
    // group by isobara
    var groups = {};
    points.forEach(function(p) {
        var key = String(p.iso);
        if (!groups[key]) groups[key] = [];
        groups[key].push(p);
    });
    Object.keys(groups).forEach(function(k) {
        groups[k].sort(function(a, b) { return a.z - b.z; });
    });
    __bulbosState.points = points;
    __bulbosState.groups = groups;

    document.getElementById('bulbosPasoMapa').hidden = true;
    document.getElementById('bulbosResultados').hidden = false;
    bulbosMsg('');
    bulbosActualizarInfo();
    bulbosRenderTabla();
    bulbosRenderEsquema();
    bulbosRenderGrafica();
}

function bulbosActualizarInfo() {
    var tipoLabels = { puntual: 'Carga puntual', circular: 'Carga circular', lineal: 'Carga lineal' };
    var set = function(id, v) { var el = document.getElementById(id); if (el) el.textContent = v; };
    set('bulbosInfoTipo', tipoLabels[__bulbosState.tipo] || __bulbosState.tipo || '—');
    set('bulbosInfoFile', __bulbosState.fileName || '—');
    var keys = Object.keys(__bulbosState.groups);
    set('bulbosInfoNiso', String(keys.length));
    var zs = __bulbosState.points.map(function(p) { return p.z; });
    var rs = __bulbosState.points.map(function(p) { return p.r; });
    set('bulbosInfoZmax', zs.length ? Math.max.apply(null, zs).toFixed(3) : '—');
    set('bulbosInfoRmax', rs.length ? Math.max.apply(null, rs).toFixed(3) : '—');
    set('bulbosInfoNpts', String(__bulbosState.points.length));
}

function bulbosRenderTabla() {
    var tbody = document.querySelector('#bulbosTabla tbody');
    if (!tbody) return;
    var pts = __bulbosState.points.slice().sort(function(a, b) {
        if (a.iso !== b.iso) return b.iso - a.iso;
        return a.z - b.z;
    });
    var html = pts.map(function(p) {
        return '<tr><td>' + p.iso + '</td><td>' + p.z + '</td><td>' + p.r + '</td></tr>';
    }).join('');
    tbody.innerHTML = html || '<tr><td colspan="3">Sin datos</td></tr>';
}

function bulbosRenderEsquema() {
    var el = document.getElementById('bulbosEsquema');
    if (!el) return;
    var t = __bulbosState.tipo;
    if (t === 'puntual') {
        el.textContent = '        ↓\n        ●  carga puntual\n  ────────────────────\n         suelo';
    } else if (t === 'circular') {
        el.textContent = '     ↓ ↓ ↓ ↓\n    ┌─────────┐\n    │  CARGA  │  circular\n    └─────────┘\n  ────────────────────\n         suelo';
    } else if (t === 'lineal') {
        el.textContent = '  ↓ ↓ ↓ ↓ ↓ ↓ ↓ ↓\n  ────────────────────\n       CARGA LINEAL\n  ────────────────────\n         suelo';
    } else {
        el.textContent = '';
    }
}


/** Suavizado Catmull-Rom denso para contornos de isobaras (solo visualización) */
function bulbosSuavizarXY(xs, ys, segmentsPerSpan) {
    segmentsPerSpan = segmentsPerSpan || 12;
    if (!xs || xs.length < 3) return { x: xs || [], y: ys || [] };
    var n = xs.length;
    var outX = [], outY = [];
    function pt(i) {
        // índices cíclicos si el contorno está cerrado
        var closed = Math.abs(xs[0] - xs[n - 1]) < 1e-9 && Math.abs(ys[0] - ys[n - 1]) < 1e-9;
        if (closed) {
            var k = ((i % (n - 1)) + (n - 1)) % (n - 1);
            return { x: xs[k], y: ys[k] };
        }
        var j = Math.max(0, Math.min(n - 1, i));
        return { x: xs[j], y: ys[j] };
    }
    var closed = Math.abs(xs[0] - xs[n - 1]) < 1e-9 && Math.abs(ys[0] - ys[n - 1]) < 1e-9;
    var last = closed ? n - 2 : n - 1;
    for (var i = 0; i < last; i++) {
        var p0 = pt(i - 1), p1 = pt(i), p2 = pt(i + 1), p3 = pt(i + 2);
        for (var s = 0; s < segmentsPerSpan; s++) {
            var t = s / segmentsPerSpan;
            var t2 = t * t, t3 = t2 * t;
            var x = 0.5 * ((2 * p1.x) + (-p0.x + p2.x) * t +
                (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
                (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
            var y = 0.5 * ((2 * p1.y) + (-p0.y + p2.y) * t +
                (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
                (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);
            outX.push(x);
            outY.push(y);
        }
    }
    // último punto
    outX.push(xs[closed ? 0 : n - 1]);
    outY.push(ys[closed ? 0 : n - 1]);
    return { x: outX, y: outY };
}

function bulbosRenderGrafica() {
    if (typeof Plotly === 'undefined') {
        bulbosMsg('No se pudo cargar Plotly para graficar. Revise su conexión.');
        return;
    }
    var groups = __bulbosState.groups;
    var keys = Object.keys(groups).sort(function(a, b) { return parseFloat(b) - parseFloat(a); });
    var showPts = document.getElementById('bulbosChkPuntos').checked;
    var showLab = document.getElementById('bulbosChkEtiquetas').checked;
    var showGrid = document.getElementById('bulbosChkGrid').checked;
    var showCurvas = document.getElementById('bulbosChkCurvas').checked;
    var simetria = document.getElementById('bulbosChkSimetria').checked &&
        (__bulbosState.tipo === 'puntual' || __bulbosState.tipo === 'circular');

    // Colores tipo diagrama académico (más claros sobre fondo oscuro)
    var colors = ['#4a3224', '#5eead4', '#38bdf8', '#c4b5fd', '#fb923c', '#4d8fd9', '#f472b6', '#f87171'];
    var traces = [];

    // Línea de superficie del terreno
    var allR = __bulbosState.points.map(function(p) { return p.r; });
    var rMax = allR.length ? Math.max.apply(null, allR) : 1;
    var rLim = simetria ? rMax * 1.15 : rMax * 1.1;
    if (rLim < 0.1) rLim = 1;

    traces.push({
        x: simetria ? [-rLim, rLim] : [0, rLim],
        y: [0, 0],
        mode: 'lines',
        name: 'Superficie',
        line: { color: 'rgba(255,255,255,0.55)', width: 2, dash: 'solid' },
        hoverinfo: 'skip',
        showlegend: false
    });

    // Marcador de carga Q en superficie (centro)
    if (__bulbosState.tipo === 'puntual' || __bulbosState.tipo === 'circular') {
        traces.push({
            x: [0],
            y: [0],
            mode: 'markers+text',
            text: ['Q'],
            textposition: 'top center',
            textfont: { color: '#c4b5a0', size: 14, family: 'Arial Black' },
            marker: { size: 12, color: '#c4b5a0', symbol: 'triangle-down' },
            name: 'Carga Q',
            hoverinfo: 'skip',
            showlegend: false
        });
    }

    keys.forEach(function(k, idx) {
        var pts = groups[k].slice();
        // Orden geotécnico: por profundidad (z creciente = hacia abajo)
        pts.sort(function(a, b) {
            if (a.z !== b.z) return a.z - b.z;
            return a.r - b.r;
        });
        // Si hay varios r al mismo z, quedarse con el máximo r (borde del bulbo)
        var cleaned = [];
        pts.forEach(function(p) {
            if (!cleaned.length) { cleaned.push({ z: p.z, r: p.r, iso: p.iso }); return; }
            var last = cleaned[cleaned.length - 1];
            if (Math.abs(last.z - p.z) < 1e-9) {
                if (p.r > last.r) last.r = p.r;
            } else {
                cleaned.push({ z: p.z, r: p.r, iso: p.iso });
            }
        });
        pts = cleaned;
        var color = colors[idx % colors.length];

        var xs, ys;
        if (simetria) {
            // Contorno cerrado clásico del bulbo:
            // centro profundo (0, zmax) → sube lado izquierdo → superficie → baja lado derecho → vuelve al centro
            var xsL = [], ysL = [], xsR = [], ysR = [];
            for (var i = pts.length - 1; i >= 0; i--) {
                xsL.push(-pts[i].r);
                ysL.push(pts[i].z);
            }
            for (var j = 0; j < pts.length; j++) {
                xsR.push(pts[j].r);
                ysR.push(pts[j].z);
            }
            // unir: izq (de profundo a superficial) + der (de superficial a profundo)
            xs = xsL.concat(xsR);
            ys = ysL.concat(ysR);
            // cerrar en el fondo si ambos extremos están cerca de r=0
            if (xs.length >= 2) {
                xs.push(xs[0]);
                ys.push(ys[0]);
            }
        } else {
            xs = pts.map(function(p) { return p.r; });
            ys = pts.map(function(p) { return p.z; });
        }

        if (showCurvas) {
            // Suavizado fuerte solo para visualización (los puntos originales se mantienen en la tabla)
            var smooth = bulbosSuavizarXY(xs, ys, 16);
            traces.push({
                x: smooth.x,
                y: smooth.y,
                mode: 'lines',
                name: 'Isobara ' + k,
                line: {
                    color: color,
                    width: 2.6,
                    shape: 'spline',
                    smoothing: 1.3
                },
                hovertemplate: 'r=%{x:.4f}<br>z=%{y:.4f}<br>Δσ/q = ' + k + '<extra></extra>'
            });
            // Puntos experimentales encima (sin unir en zigzag)
            if (showPts) {
                var pxs = simetria
                    ? pts.map(function(p) { return -p.r; }).concat(pts.map(function(p) { return p.r; }))
                    : pts.map(function(p) { return p.r; });
                var pys = simetria
                    ? pts.map(function(p) { return p.z; }).concat(pts.map(function(p) { return p.z; }))
                    : pts.map(function(p) { return p.z; });
                traces.push({
                    x: pxs,
                    y: pys,
                    mode: 'markers',
                    name: 'Isobara ' + k + ' (datos)',
                    marker: { size: 5, color: color, line: { width: 0.5, color: '#0f1612' } },
                    showlegend: false,
                    hovertemplate: 'r=%{x:.4f}<br>z=%{y:.4f}<br>Δσ/q = ' + k + ' (dato)<extra></extra>'
                });
            }
        } else if (showPts) {
            var px = simetria
                ? pts.map(function(p) { return p.r; }).concat(pts.map(function(p) { return -p.r; }))
                : pts.map(function(p) { return p.r; });
            var py = simetria
                ? pts.map(function(p) { return p.z; }).concat(pts.map(function(p) { return p.z; }))
                : pts.map(function(p) { return p.z; });
            traces.push({
                x: px, y: py, mode: 'markers', name: 'Isobara ' + k,
                marker: { size: 6, color: color },
                hovertemplate: 'r=%{x:.4f}<br>z=%{y:.4f}<br>Δσ/q = ' + k + '<extra></extra>'
            });
        }

        if (showLab && pts.length) {
            // etiqueta en el punto de máximo radio (costado del bulbo)
            var wide = pts[0];
            pts.forEach(function(p) { if (p.r > wide.r) wide = p; });
            traces.push({
                x: [wide.r * (simetria ? 1 : 1)],
                y: [wide.z],
                mode: 'text',
                text: [String(k)],
                textposition: 'middle right',
                textfont: { color: color, size: 12 },
                showlegend: false,
                hoverinfo: 'skip'
            });
        }
    });

    var tipoLabels = { puntual: 'Carga puntual', circular: 'Carga circular', lineal: 'Carga lineal' };
    var title = 'Bulbo de presión — ' + (tipoLabels[__bulbosState.tipo] || '');

    var layout = {
        title: { text: title, font: { color: '#c4b5a0', size: 16 } },
        paper_bgcolor: '#0f1612',
        plot_bgcolor: '#0c1210',
        font: { color: '#d5e0d8' },
        xaxis: {
            title: 'r — distancia radial',
            gridcolor: showGrid ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0)',
            zeroline: true,
            zerolinecolor: 'rgba(255,204,0,0.65)',
            zerolinewidth: 1.5,
            color: '#d5e0d8',
            scaleanchor: 'y',
            scaleratio: 1
        },
        yaxis: {
            title: 'z — profundidad',
            autorange: 'reversed',
            gridcolor: showGrid ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0)',
            zeroline: true,
            zerolinecolor: 'rgba(255,255,255,0.4)',
            color: '#d5e0d8'
        },
        legend: { orientation: 'h', y: -0.2, font: { size: 11 } },
        margin: { t: 50, r: 24, b: 80, l: 60 },
        hovermode: 'closest',
        annotations: [{
            x: 0, y: 0, xref: 'x', yref: 'y',
            text: __bulbosState.tipo === 'lineal' ? '' : '',
            showarrow: false
        }]
    };
    // scaleanchor can distort if ranges differ a lot — only for puntual/circular
    if (__bulbosState.tipo === 'lineal') {
        delete layout.xaxis.scaleanchor;
        delete layout.xaxis.scaleratio;
    }

    Plotly.newPlot('bulbosPlot', traces, layout, {
        responsive: true,
        displayModeBar: true,
        modeBarButtonsToRemove: ['lasso2d', 'select2d'],
        displaylogo: false
    });
}

function bulbosDescargarPNG() {
    if (typeof Plotly === 'undefined' || !__bulbosState.points.length) {
        bulbosMsg('Genere la gráfica antes de descargar.');
        return;
    }
    Plotly.downloadImage('bulbosPlot', {
        format: 'png',
        width: 1200,
        height: 800,
        filename: 'bulbo_presion_' + (__bulbosState.tipo || 'geometrics')
    });
}




// =========================================
// INCREMENTOS DE ESFUERZO (MS2)
// =========================================

var __incState = {
    fileName: '',
    params: { P: null, X: null, Y: null, paso: null, zRango: null },
    points: [],
    headers: [],
    rows: [],
    map: { z: null, lam: null },
    bound: false
};

function incrementosEsfuerzoInit() {
    if (__incState.bound) return;
    __incState.bound = true;
    var fin = document.getElementById('incFileInput');
    if (fin) fin.addEventListener('change', function(e) {
        var f = e.target.files && e.target.files[0];
        if (f) incCargarArchivo(f);
    });
    var btnMap = document.getElementById('btnIncAplicarMapa');
    if (btnMap) btnMap.addEventListener('click', function() {
        __incState.map.z = document.getElementById('incColZ').value;
        __incState.map.lam = document.getElementById('incColLam').value;
        if (!__incState.map.z || !__incState.map.lam) {
            incMsg('Seleccione las columnas de z y Δσz.');
            return;
        }
        incProcesarYGraficar();
    });
    ['incChkPuntos', 'incChkGrid', 'incChkCurva'].forEach(function(id) {
        var el = document.getElementById(id);
        if (el) el.addEventListener('change', function() {
            if (__incState.points.length) incRenderGrafica();
        });
    });
    var btnDl = document.getElementById('btnIncDescargar');
    if (btnDl) btnDl.addEventListener('click', incDescargarPNG);
    var btnCh = document.getElementById('btnIncCambiar');
    if (btnCh) btnCh.addEventListener('click', function() {
        document.getElementById('incResultados').hidden = true;
        document.getElementById('incPasoMapa').hidden = true;
        var fi = document.getElementById('incFileInput');
        if (fi) fi.value = '';
        document.getElementById('incFileName').textContent = 'Ningún archivo seleccionado';
        incMsg('');
    });
    var btnRe = document.getElementById('btnIncReiniciar');
    if (btnRe) btnRe.addEventListener('click', function() {
        __incState.points = [];
        __incState.params = { P: null, X: null, Y: null, paso: null, zRango: null };
        document.getElementById('incResultados').hidden = true;
        document.getElementById('incPasoMapa').hidden = true;
        var fi = document.getElementById('incFileInput');
        if (fi) fi.value = '';
        document.getElementById('incFileName').textContent = 'Ningún archivo seleccionado';
        incMsg('');
        if (window.Plotly && document.getElementById('incPlot')) {
            try { Plotly.purge('incPlot'); } catch (e) {}
        }
    });
}

function incMsg(t) {
    var el = document.getElementById('incMsg');
    if (el) el.textContent = t || '';
}

function incCargarArchivo(file) {
    if (typeof XLSX === 'undefined') {
        incMsg('No se pudo cargar la librería de Excel.');
        return;
    }
    __incState.fileName = file.name || 'datos.xlsx';
    document.getElementById('incFileName').textContent = 'Archivo: ' + __incState.fileName;
    incMsg('Leyendo archivo…');

    var reader = new FileReader();
    reader.onload = function(ev) {
        try {
            var data = new Uint8Array(ev.target.result);
            var wb = XLSX.read(data, { type: 'array' });
            var sheet = wb.Sheets[wb.SheetNames[0]];
            var matrix = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', raw: true });

            // Parámetros en cabecera (P, X, Y, PASO, Z rango)
            var params = { P: null, X: null, Y: null, paso: null, zRango: null };
            var dataStart = -1;
            for (var i = 0; i < Math.min(matrix.length, 25); i++) {
                var row = matrix[i] || [];
                var a = String(row[0] == null ? '' : row[0]).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
                var b = row[1];
                if (a.indexOf('p [') === 0 || a === 'p' || a.indexOf('p [kn') === 0 || a.replace(/\s/g, '').indexOf('p[kn') === 0) {
                    params.P = bulbosToNum(b);
                } else if (a.indexOf('x[') === 0 || a === 'x' || a.indexOf('x [') === 0) {
                    params.X = bulbosToNum(b);
                } else if (a.indexOf('y[') === 0 || a === 'y' || a.indexOf('y [') === 0) {
                    params.Y = bulbosToNum(b);
                } else if (a.indexOf('paso') === 0) {
                    params.paso = bulbosToNum(b);
                } else if (a.indexOf('z[') === 0 || a.indexOf('z [') === 0) {
                    if (typeof b === 'string' && b.indexOf('-') >= 0) params.zRango = String(b);
                    else if (bulbosToNum(b) != null && dataStart < 0) { /* could be data */ }
                }
                // Fila de encabezados de tabla: Z | Λ
                var c0 = String(row[0] == null ? '' : row[0]).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
                var c1 = String(row[1] == null ? '' : row[1]).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
                if ((c0 === 'z' || c0.indexOf('z [') === 0 || c0 === 'z [m]' || c0 === 'z [m]') &&
                    (c1 === 'l' || c1 === 'λ' || c1 === 'Λ'.toLowerCase() || c1.indexOf('lambda') >= 0 ||
                     c1 === 'i' || c1.indexOf('delta') >= 0 || c1 === 'Λ' || row[1] === 'Λ' ||
                     c1.indexOf('sigma') >= 0 || c1.indexOf('dsigma') >= 0 || c1.indexOf('Δσ') >= 0 ||
                     c1.indexOf('dsz') >= 0 || c1 === 'Δσz' || String(row[1]).indexOf('Δσ') >= 0 ||
                     String(row[1]).indexOf('σ') >= 0)) {
                    dataStart = i + 1;
                }
                // Also match if B is literally Λ character
                if ((c0 === 'z' || c0.indexOf('z [') === 0) && row[1] != null && String(row[1]).trim() !== '' && isNaN(Number(row[1])) && dataStart < 0) {
                    // header-like second col
                    if (c1.length <= 6) dataStart = i + 1;
                }
            }
            // Fallback: find first row where both cols are numeric after a header row
            if (dataStart < 0) {
                for (var k = 0; k < matrix.length - 1; k++) {
                    var r0 = matrix[k] || [];
                    var r1 = matrix[k + 1] || [];
                    var h0 = String(r0[0] || '').toLowerCase();
                    if (h0.indexOf('z') === 0 && bulbosToNum(r1[0]) != null && bulbosToNum(r1[1]) != null) {
                        dataStart = k + 1;
                        break;
                    }
                }
            }

            __incState.params = params;

            if (dataStart >= 0) {
                var points = [];
                for (var r = dataStart; r < matrix.length; r++) {
                    var rr = matrix[r] || [];
                    var z = bulbosToNum(rr[0]);
                    var lam = bulbosToNum(rr[1]);
                    if (z == null || lam == null) continue;
                    points.push({ z: z, lam: lam });
                }
                if (points.length >= 2) {
                    points.sort(function(a, b) { return a.z - b.z; });
                    __incState.points = points;
                    document.getElementById('incPasoMapa').hidden = true;
                    document.getElementById('incResultados').hidden = false;
                    incMsg('');
                    incActualizarInfo();
                    incRenderTabla();
                    incRenderGrafica();
                    return;
                }
            }

            // Formato tabular genérico
            var json = matrix.filter(function(row) {
                return row && row.some(function(c) { return String(c).trim() !== ''; });
            });
            var headers = (json[0] || []).map(function(h, i) {
                var t = String(h == null ? '' : h).trim();
                return t || ('Columna_' + (i + 1));
            });
            var rows = [];
            for (var ri = 1; ri < json.length; ri++) {
                var obj = {};
                headers.forEach(function(h, i) { obj[h] = json[ri][i]; });
                rows.push(obj);
            }
            __incState.headers = headers;
            __incState.rows = rows;
            var zCol = null, lamCol = null;
            headers.forEach(function(h) {
                var n = bulbosNormHeader(h);
                if (n === 'z' || n.indexOf('z [') === 0 || n === 'profundidad') zCol = h;
                if (n === 'l' || n === 'lambda' || n.indexOf('lambda') >= 0 || n === 'i' || n.indexOf('delta') >= 0 ||
                    n.indexOf('sigma') >= 0 || n.indexOf('dsigma') >= 0 || n.indexOf('Δσ') >= 0 ||
                    n === 'Δσz' || n.indexOf('dsz') >= 0 || h.indexOf('Δσ') >= 0 || h.indexOf('σ') >= 0) lamCol = h;
            });
            __incState.map = { z: zCol, lam: lamCol };
            if (zCol && lamCol) {
                incProcesarYGraficar();
            } else {
                var selZ = document.getElementById('incColZ');
                var selL = document.getElementById('incColLam');
                if (selZ && selL) {
                    selZ.innerHTML = '';
                    selL.innerHTML = '';
                    headers.forEach(function(h) {
                        var o1 = document.createElement('option'); o1.value = h; o1.textContent = h; selZ.appendChild(o1);
                        var o2 = document.createElement('option'); o2.value = h; o2.textContent = h; selL.appendChild(o2);
                    });
                }
                document.getElementById('incPasoMapa').hidden = false;
                document.getElementById('incResultados').hidden = true;
                incMsg('Seleccione manualmente las columnas de z y Δσz.');
            }
        } catch (err) {
            console.error(err);
            incMsg('No se pudo leer el Excel.');
        }
    };
    reader.onerror = function() { incMsg('Error al leer el archivo.'); };
    reader.readAsArrayBuffer(file);
}

function incProcesarYGraficar() {
    var map = __incState.map;
    var points = [];
    __incState.rows.forEach(function(row) {
        var z = bulbosToNum(row[map.z]);
        var lam = bulbosToNum(row[map.lam]);
        if (z == null || lam == null) return;
        points.push({ z: z, lam: lam });
    });
    if (points.length < 2) {
        incMsg('Se necesitan al menos 2 puntos numéricos (z, Δσz).');
        return;
    }
    points.sort(function(a, b) { return a.z - b.z; });
    __incState.points = points;
    document.getElementById('incPasoMapa').hidden = true;
    document.getElementById('incResultados').hidden = false;
    incMsg('');
    incActualizarInfo();
    incRenderTabla();
    incRenderGrafica();
}

function incActualizarInfo() {
    var p = __incState.params;
    var set = function(id, v) { var el = document.getElementById(id); if (el) el.textContent = v; };
    set('incInfoFile', __incState.fileName || '—');
    set('incInfoP', p.P != null ? p.P + ' kN' : '—');
    set('incInfoX', p.X != null ? p.X + ' m' : '—');
    set('incInfoY', p.Y != null ? p.Y + ' m' : '—');
    set('incInfoPaso', p.paso != null ? p.paso + ' m' : '—');
    set('incInfoN', String(__incState.points.length));
    var maxP = __incState.points[0];
    __incState.points.forEach(function(pt) { if (pt.lam > maxP.lam) maxP = pt; });
    set('incInfoLamMax', maxP ? maxP.lam.toFixed(3) : '—');
    set('incInfoZatMax', maxP ? maxP.z.toFixed(2) + ' m' : '—');
}

function incRenderTabla() {
    var tbody = document.querySelector('#incTabla tbody');
    if (!tbody) return;
    tbody.innerHTML = __incState.points.map(function(p) {
        return '<tr><td>' + p.z + '</td><td>' + p.lam + '</td></tr>';
    }).join('');
}

function incRenderGrafica() {
    if (typeof Plotly === 'undefined') {
        incMsg('No se pudo cargar Plotly.');
        return;
    }
    var pts = __incState.points;
    var showPts = document.getElementById('incChkPuntos').checked;
    var showGrid = document.getElementById('incChkGrid').checked;
    var showCurva = document.getElementById('incChkCurva').checked;

    var zs = pts.map(function(p) { return p.z; });
    var ls = pts.map(function(p) { return p.lam; });
    var traces = [];

    if (showCurva) {
        var smooth = (typeof bulbosSuavizarXY === 'function')
            ? bulbosSuavizarXY(ls, zs, 14)
            : { x: ls, y: zs };
        // bulbosSuavizarXY takes (xs, ys) — we want x=Λ, y=z
        traces.push({
            x: smooth.x,
            y: smooth.y,
            mode: 'lines',
            name: 'Δσz(z)',
            line: { color: '#c4b5a0', width: 2.8, shape: 'spline', smoothing: 1.2 },
            hovertemplate: 'Δσz=%{x:.4f}<br>z=%{y:.3f} m<extra></extra>'
        });
    }
    if (showPts || !showCurva) {
        traces.push({
            x: ls,
            y: zs,
            mode: 'markers',
            name: 'Datos',
            marker: { size: 8, color: '#4d8fd9', line: { width: 1, color: '#0f1612' } },
            hovertemplate: 'Δσz=%{x:.4f}<br>z=%{y:.3f} m<extra></extra>'
        });
    }

    var p = __incState.params;
    var sub = [];
    if (p.P != null) sub.push('P = ' + p.P + ' kN');
    if (p.X != null) sub.push('X = ' + p.X + ' m');
    if (p.Y != null) sub.push('Y = ' + p.Y + ' m');

    var layout = {
        title: {
            text: 'Incremento de esfuerzo — Δσz vs profundidad' + (sub.length ? '<br><span style="font-size:12px;color:#a8b8ae">' + sub.join(' · ') + '</span>' : ''),
            font: { color: '#c4b5a0', size: 15 }
        },
        paper_bgcolor: '#0f1612',
        plot_bgcolor: '#0c1210',
        font: { color: '#d5e0d8' },
        xaxis: {
            title: 'Δσz — incremento de esfuerzo vertical',
            gridcolor: showGrid ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0)',
            zeroline: true,
            zerolinecolor: 'rgba(255,204,0,0.4)',
            color: '#d5e0d8'
        },
        yaxis: {
            title: 'z — profundidad (m)',
            autorange: 'reversed',
            gridcolor: showGrid ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0)',
            zeroline: true,
            color: '#d5e0d8'
        },
        legend: { orientation: 'h', y: -0.18 },
        margin: { t: 60, r: 20, b: 60, l: 60 },
        hovermode: 'closest'
    };

    Plotly.newPlot('incPlot', traces, layout, {
        responsive: true,
        displayModeBar: true,
        modeBarButtonsToRemove: ['lasso2d', 'select2d'],
        displaylogo: false
    });
}

function incDescargarPNG() {
    if (typeof Plotly === 'undefined' || !__incState.points.length) {
        incMsg('Genere la gráfica antes de descargar.');
        return;
    }
    Plotly.downloadImage('incPlot', {
        format: 'png',
        width: 1200,
        height: 800,
        filename: 'incremento_esfuerzo_geometrics'
    });
}




/* =========================================
   DISEÑO DE MEZCLAS — ensayos y simuladores
========================================= */
function dmShowPanel(id) {
    document.querySelectorAll('#dmEnsayoDetalle .ensayo-panel').forEach(function(p) {
        p.hidden = true;
        p.style.display = 'none';
    });
    var el = document.getElementById(id);
    if (el) {
        el.hidden = false;
        el.style.display = 'block';
    }
}
function abrirEnsayoDM(nombre) {
    var grid = document.getElementById('dmEnsayosGrid');
    var det = document.getElementById('dmEnsayoDetalle');
    if (grid) { grid.hidden = true; grid.style.display = 'none'; }
    if (det) { det.hidden = false; det.style.display = 'block'; }
    dmShowPanel('dm-panel-' + nombre);
    try { det.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) {}
}
function volverEnsayosDM() {
    var grid = document.getElementById('dmEnsayosGrid');
    var det = document.getElementById('dmEnsayoDetalle');
    if (grid) { grid.hidden = false; grid.style.display = ''; }
    if (det) { det.hidden = true; det.style.display = 'none'; }
    document.querySelectorAll('#dmEnsayoDetalle .ensayo-panel').forEach(function(p) {
        p.hidden = true;
        p.style.display = 'none';
    });
}

function dmCalcSlump() {
    var H = parseFloat((document.getElementById('dmSlumpH') || {}).value);
    var Hf = parseFloat((document.getElementById('dmSlumpHf') || {}).value);
    if (isNaN(H) || isNaN(Hf)) {
        var b = document.getElementById('dmSlumpRes');
        if (b) b.innerHTML = '<p class="mensaje-error">Completa altura del cono y altura final.</p>';
        return;
    }
    var s = Math.max(0, H - Hf);
    var clase = s < 25 ? 'Muy bajo / seco' : s < 50 ? 'Bajo' : s < 100 ? 'Medio' : s < 150 ? 'Alto' : 'Muy alto / fluido';
    var box = document.getElementById('dmSlumpRes');
    if (box) box.innerHTML =
        '<p><strong>Revenimiento:</strong> ' + s.toFixed(0) + ' mm</p>' +
        '<p><strong>Clasificación:</strong> ' + clase + '</p>' +
        '<p class="login-hint">Referencia: ASTM C143 / NTC. Útil para control de trabajabilidad en obra.</p>';
}
function dmCalcFc() {
    var d = parseFloat((document.getElementById('dmFcD') || {}).value);
    var P = parseFloat((document.getElementById('dmFcP') || {}).value);
    var edad = parseFloat((document.getElementById('dmFcEdad') || {}).value) || 28;
    if (isNaN(d) || isNaN(P) || d <= 0) {
        var b0 = document.getElementById('dmFcRes');
        if (b0) b0.innerHTML = '<p class="mensaje-error">Ingresa diámetro y carga válidos.</p>';
        return;
    }
    var A = Math.PI * Math.pow(d / 2, 2);
    var fc = (P * 1000) / A;
    var box = document.getElementById('dmFcRes');
    if (box) box.innerHTML =
        '<p><strong>Área A:</strong> ' + A.toFixed(1) + ' mm²</p>' +
        '<p><strong>f\'c:</strong> ' + fc.toFixed(2) + ' MPa &nbsp;(' + (fc * 10.197).toFixed(1) + ' kgf/cm²)</p>' +
        '<p><strong>Edad:</strong> ' + edad + ' días</p>' +
        '<p class="login-hint">f\'c = P / A · ASTM C39 / NTC. Compara con la resistencia de diseño.</p>';
}
function dmCalcGran() {
    var inputs = document.querySelectorAll('.dm-gran');
    var rows = [];
    var total = 0;
    inputs.forEach(function(inp) {
        var m = parseFloat(inp.value) || 0;
        total += m;
        rows.push({ ab: parseFloat(inp.getAttribute('data-ab')) || 0, m: m });
    });
    var box = document.getElementById('dmGranRes');
    if (total <= 0) {
        if (box) box.innerHTML = '<p class="mensaje-error">Ingresa masas retenidas mayores que cero.</p>';
        return;
    }
    var acum = 0;
    var html = '<div style="overflow-x:auto"><table class="tabla-resultados"><thead><tr><th>Abertura</th><th>Ret (g)</th><th>% ret</th><th>% acum</th><th>% pasa</th></tr></thead><tbody>';
    var sumAcumMF = 0;
    rows.forEach(function(r) {
        var pct = 100 * r.m / total;
        acum += pct;
        var pasa = Math.max(0, 100 - acum);
        html += '<tr><td>' + (r.ab > 0 ? r.ab + ' mm' : 'Fondo') + '</td><td>' + r.m.toFixed(1) + '</td><td>' + pct.toFixed(1) + '</td><td>' + acum.toFixed(1) + '</td><td>' + pasa.toFixed(1) + '</td></tr>';
        if (r.ab > 0 && r.ab <= 4.75) sumAcumMF += acum;
    });
    html += '</tbody></table></div>';
    html += '<p><strong>Módulo de finura (aprox.):</strong> ' + (sumAcumMF / 100).toFixed(2) + '</p>';
    if (box) box.innerHTML = html;
}
function dmCalcPu() {
    var mr = parseFloat((document.getElementById('dmPuMr') || {}).value);
    var mt = parseFloat((document.getElementById('dmPuMt') || {}).value);
    var V = parseFloat((document.getElementById('dmPuV') || {}).value);
    var box = document.getElementById('dmPuRes');
    if (isNaN(mr) || isNaN(mt) || isNaN(V) || V <= 0) {
        if (box) box.innerHTML = '<p class="mensaje-error">Completa masas y volumen (&gt; 0).</p>';
        return;
    }
    var pu = (mt - mr) / V;
    if (box) box.innerHTML =
        '<p><strong>Masa neta:</strong> ' + (mt - mr).toFixed(3) + ' kg</p>' +
        '<p><strong>Peso unitario:</strong> ' + pu.toFixed(1) + ' kg/m³</p>';
}
function dmCalcAci() {
    var fc = parseFloat((document.getElementById('dmAciFc') || {}).value) || 28;
    var slump = parseFloat((document.getElementById('dmAciSlump') || {}).value) || 100;
    var tm = parseFloat((document.getElementById('dmAciTm') || {}).value) || 19;
    var gsc = parseFloat((document.getElementById('dmAciGsc') || {}).value) || 3.15;
    var gsg = parseFloat((document.getElementById('dmAciGsg') || {}).value) || 2.70;
    var gsf = parseFloat((document.getElementById('dmAciGsf') || {}).value) || 2.65;
    var pug = parseFloat((document.getElementById('dmAciPug') || {}).value) || 1600;
    var vgFac = parseFloat((document.getElementById('dmAciVg') || {}).value) || 0.62;
    var ac = Math.max(0.35, Math.min(0.70, 0.55 - (fc - 21) * 0.008));
    var agua = Math.max(140, Math.min(230, 180 + (slump - 75) * 0.15 - (tm - 19) * 1.2));
    var cemento = agua / ac;
    var masaG = vgFac * pug;
    var volG = masaG / (gsg * 1000);
    var volC = cemento / (gsc * 1000);
    var volW = agua / 1000;
    var volAir = 0.02;
    var volF = Math.max(0.05, 1 - volC - volW - volG - volAir);
    var masaF = volF * gsf * 1000;
    var box = document.getElementById('dmAciRes');
    if (box) box.innerHTML =
        '<p><strong>a/c estimada:</strong> ' + ac.toFixed(3) + '</p>' +
        '<p><strong>Agua:</strong> ' + agua.toFixed(1) + ' kg/m³</p>' +
        '<p><strong>Cemento:</strong> ' + cemento.toFixed(1) + ' kg/m³</p>' +
        '<p><strong>Agregado grueso:</strong> ' + masaG.toFixed(1) + ' kg/m³</p>' +
        '<p><strong>Agregado fino:</strong> ' + masaF.toFixed(1) + ' kg/m³</p>' +
        '<p class="login-hint">Estimación educativa. Ajustar con tablas ACI 211.1 y mezcla de prueba.</p>';
}

window.__dmSim = { tipo: null, anim: null, t: 0, running: false };

function dmSimAbrir(tipo) {
    var grid = document.getElementById('dmSimGrid');
    var det = document.getElementById('dmSimDetalle');
    if (grid) { grid.hidden = true; grid.style.display = 'none'; }
    if (det) { det.hidden = false; det.style.display = 'block'; }
    window.__dmSim.tipo = tipo;
    window.__dmSim.t = 0;
    window.__dmSim.running = false;
    if (window.__dmSim.anim) cancelAnimationFrame(window.__dmSim.anim);

    var tit = document.getElementById('dmSimTitulo');
    var ctrl = document.getElementById('dmSimControles');
    var names = { revenimiento: 'Simulador de revenimiento (cono de Abrams)', compresion: 'Simulador de compresión de cilindros', aci211: 'Simulador de proporciones ACI 211.1' };
    if (tit) tit.textContent = names[tipo] || 'Simulador';
    if (ctrl) {
        if (tipo === 'revenimiento') {
            ctrl.innerHTML =
                '<label>Asentamiento objetivo (mm)<input type="number" id="dmSimVal" value="90" min="0" max="250"></label>' +
                '<label>Velocidad<select id="dmSimVel"><option value="1">Normal</option><option value="0.6">Rápida</option><option value="1.6">Lenta</option></select></label>';
        } else if (tipo === 'compresion') {
            ctrl.innerHTML =
                '<label>Carga máxima (kN)<input type="number" id="dmSimVal" value="400" min="10"></label>' +
                '<label>Diámetro (mm)<input type="number" id="dmSimD" value="150" min="50"></label>' +
                '<label>Velocidad<select id="dmSimVel"><option value="1">Normal</option><option value="0.55">Rápida</option><option value="1.7">Lenta</option></select></label>';
        } else {
            ctrl.innerHTML =
                '<label>f\'c deseada (MPa)<input type="number" id="dmSimVal" value="28" min="10" max="60"></label>' +
                '<label>Asentamiento (mm)<input type="number" id="dmSimSlump" value="100" min="25" max="200"></label>' +
                '<label>Velocidad<select id="dmSimVel"><option value="1">Normal</option><option value="0.6">Rápida</option><option value="1.5">Lenta</option></select></label>';
        }
    }
    var btn = document.getElementById('btnDmSimStart');
    if (btn) btn.textContent = 'INICIAR';
    var info = document.getElementById('dmSimInfo');
    if (info) info.innerHTML = '<p class="login-hint">Ajusta los parámetros y pulsa <strong>INICIAR</strong>.</p>';
    dmSimDraw(0);
    try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) { window.scrollTo(0, 0); }
}
function dmSimVolver() {
    if (window.__dmSim.anim) cancelAnimationFrame(window.__dmSim.anim);
    window.__dmSim.running = false;
    window.__dmSim.t = 0;
    var grid = document.getElementById('dmSimGrid');
    var det = document.getElementById('dmSimDetalle');
    if (grid) { grid.hidden = false; grid.style.display = ''; }
    if (det) { det.hidden = true; det.style.display = 'none'; }
}

function dmSimDraw(p) {
    var c = document.getElementById('dmSimCanvas');
    if (!c || !c.getContext) return;
    var ctx = c.getContext('2d');
    var W = c.width, H = c.height;
    ctx.clearRect(0, 0, W, H);
    // fondo
    var grd = ctx.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, '#0f172a');
    grd.addColorStop(1, '#0B1220');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, W, H);
    // grid suave
    ctx.strokeStyle = 'rgba(43,58,80,0.45)';
    ctx.lineWidth = 1;
    for (var gx = 0; gx < W; gx += 24) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke(); }
    for (var gy = 0; gy < H; gy += 24) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke(); }

    var tipo = window.__dmSim.tipo;
    var ease = p * p * (3 - 2 * p);

    if (tipo === 'revenimiento') {
        var slump = parseFloat((document.getElementById('dmSimVal') || {}).value) || 90;
        var drop = Math.min(130, (slump / 250) * 160) * ease;
        // mesa
        ctx.fillStyle = '#334155';
        ctx.fillRect(W/2 - 110, H - 48, 220, 14);
        ctx.fillStyle = '#1E293B';
        ctx.fillRect(W/2 - 100, H - 40, 200, 8);
        // concreto asentado (montículo)
        ctx.fillStyle = '#78716c';
        ctx.beginPath();
        ctx.ellipse(W/2, H - 50 - drop * 0.15, 70 + drop * 0.15, 22, 0, 0, Math.PI * 2);
        ctx.fill();
        // cono (tronco)
        var topY = H - 200 - drop * 0.05;
        var botY = H - 52 - drop;
        ctx.fillStyle = '#a8a29e';
        ctx.beginPath();
        ctx.moveTo(W/2 - 55, botY);
        ctx.lineTo(W/2 + 55, botY);
        ctx.lineTo(W/2 + 28, topY);
        ctx.lineTo(W/2 - 28, topY);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#2DD4BF';
        ctx.lineWidth = 2;
        ctx.stroke();
        // cota slump
        ctx.strokeStyle = '#3B82F6';
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(W/2 + 80, H - 48);
        ctx.lineTo(W/2 + 80, botY);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#F1F5F9';
        ctx.font = 'bold 15px system-ui,sans-serif';
        ctx.fillText('Slump ≈ ' + (slump * ease).toFixed(0) + ' mm', 24, 32);
        ctx.font = '12px system-ui,sans-serif';
        ctx.fillStyle = '#A7B4C8';
        ctx.fillText('Cono de Abrams · ASTM C143', 24, 52);
    } else if (tipo === 'compresion') {
        var Pmax = parseFloat((document.getElementById('dmSimVal') || {}).value) || 400;
        var d = parseFloat((document.getElementById('dmSimD') || {}).value) || 150;
        var def = ease * 22;
        // platos
        ctx.fillStyle = '#64748b';
        ctx.fillRect(W/2 - 90, 50 + def * 0.3, 180, 16);
        ctx.fillRect(W/2 - 90, H - 70, 180, 16);
        // columnas guía
        ctx.fillStyle = '#475569';
        ctx.fillRect(W/2 - 100, 66, 10, H - 150);
        ctx.fillRect(W/2 + 90, 66, 10, H - 150);
        // cilindro
        var cy = 70 + def * 0.4;
        var ch = H - 150 - def;
        var cgrd = ctx.createLinearGradient(W/2 - 45, 0, W/2 + 45, 0);
        cgrd.addColorStop(0, '#94a3b8');
        cgrd.addColorStop(0.5, '#e2e8f0');
        cgrd.addColorStop(1, '#94a3b8');
        ctx.fillStyle = cgrd;
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(W/2 - 42, cy, 84, ch, 6) : ctx.rect(W/2 - 42, cy, 84, ch);
        ctx.fill();
        if (ease > 0.85) {
            ctx.strokeStyle = '#F87171';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(W/2 - 20, cy + ch * 0.3);
            ctx.lineTo(W/2 + 10, cy + ch * 0.55);
            ctx.lineTo(W/2 - 5, cy + ch * 0.7);
            ctx.stroke();
        }
        var A = Math.PI * Math.pow(d / 2, 2);
        var fc = (Pmax * 1000 * ease) / A;
        ctx.fillStyle = '#F1F5F9';
        ctx.font = 'bold 15px system-ui,sans-serif';
        ctx.fillText('P = ' + (Pmax * ease).toFixed(0) + ' kN', 24, 28);
        ctx.fillText('σ ≈ ' + fc.toFixed(2) + ' MPa', 24, 50);
        ctx.fillStyle = '#A7B4C8';
        ctx.font = '12px system-ui,sans-serif';
        ctx.fillText('Cilindro Ø ' + d + ' mm', 24, 70);
    } else {
        var fc = parseFloat((document.getElementById('dmSimVal') || {}).value) || 28;
        var slump = parseFloat((document.getElementById('dmSimSlump') || {}).value) || 100;
        var ac = Math.max(0.35, Math.min(0.70, 0.55 - (fc - 21) * 0.008));
        var agua = Math.max(140, Math.min(230, 180 + (slump - 75) * 0.15));
        var cem = agua / ac;
        var g = 1050, f = 780;
        var tot = agua + cem + g + f;
        var parts = [
            { n: 'Agua', v: agua, col: '#3B82F6' },
            { n: 'Cemento', v: cem, col: '#94a3b8' },
            { n: 'Grueso', v: g, col: '#78716c' },
            { n: 'Fino', v: f, col: '#d6d3d1' }
        ];
        ctx.fillStyle = '#F1F5F9';
        ctx.font = 'bold 15px system-ui,sans-serif';
        ctx.fillText('Proporciones por m³  ·  a/c ≈ ' + ac.toFixed(3), 24, 28);
        var x0 = 40, y0 = 60, bw = W - 80, bh = 42;
        parts.forEach(function(pt, i) {
            var w = Math.max(8, (pt.v / tot) * bw * (0.15 + 0.85 * ease));
            ctx.fillStyle = '#1E293B';
            ctx.fillRect(x0, y0 + i * 70, bw, bh);
            ctx.fillStyle = pt.col;
            ctx.fillRect(x0, y0 + i * 70, w, bh);
            ctx.fillStyle = '#F1F5F9';
            ctx.font = '13px system-ui,sans-serif';
            ctx.fillText(pt.n + '  ' + (pt.v * ease).toFixed(0) + ' kg/m³', x0 + 8, y0 + i * 70 - 8);
        });
    }
}

function dmSimToggle() {
    var btn = document.getElementById('btnDmSimStart');
    if (window.__dmSim.running) {
        window.__dmSim.running = false;
        if (window.__dmSim.anim) cancelAnimationFrame(window.__dmSim.anim);
        if (btn) btn.textContent = 'CONTINUAR';
        return;
    }
    if (window.__dmSim.t >= 1) window.__dmSim.t = 0;
    window.__dmSim.running = true;
    if (btn) btn.textContent = 'PAUSAR';
    var vel = parseFloat((document.getElementById('dmSimVel') || {}).value) || 1;
    var dur = 2800 * vel;
    var start = performance.now() - (window.__dmSim.t || 0) * dur;
    function frame(now) {
        if (!window.__dmSim.running) return;
        window.__dmSim.t = Math.min(1, (now - start) / dur);
        dmSimDraw(window.__dmSim.t);
        var info = document.getElementById('dmSimInfo');
        if (info && window.__dmSim.t >= 1) {
            if (window.__dmSim.tipo === 'revenimiento') {
                var s = parseFloat((document.getElementById('dmSimVal') || {}).value) || 0;
                info.innerHTML = '<p><strong>Ensayo terminado.</strong> Revenimiento simulado: ' + s.toFixed(0) + ' mm.</p>';
            } else if (window.__dmSim.tipo === 'compresion') {
                var P = parseFloat((document.getElementById('dmSimVal') || {}).value) || 0;
                var d = parseFloat((document.getElementById('dmSimD') || {}).value) || 150;
                var fc = (P * 1000) / (Math.PI * Math.pow(d / 2, 2));
                info.innerHTML = '<p><strong>Falla alcanzada.</strong> f\'c ≈ ' + fc.toFixed(2) + ' MPa.</p>';
            } else {
                info.innerHTML = '<p><strong>Dosificación lista.</strong> Revisa las barras de proporciones (valores orientativos ACI 211.1).</p>';
            }
        }
        if (window.__dmSim.t < 1) window.__dmSim.anim = requestAnimationFrame(frame);
        else {
            window.__dmSim.running = false;
            if (btn) btn.textContent = 'REINICIAR';
        }
    }
    window.__dmSim.anim = requestAnimationFrame(frame);
}

function dmBindUI() {
    if (window.__dmBound) return;
    window.__dmBound = true;
    var root = document.getElementById('pantallaDisenoMezclas') || document;
    root.addEventListener('click', function(e) {
        var t = e.target;
        if (!t) return;
        var card = t.closest ? t.closest('[data-ensayo-dm]') : null;
        if (card) {
            e.preventDefault();
            abrirEnsayoDM(card.getAttribute('data-ensayo-dm'));
            return;
        }
        var simBtn = t.closest ? t.closest('.btn-abrir-sim-dm') : null;
        if (simBtn || (t.classList && t.classList.contains('btn-abrir-sim-dm'))) {
            e.preventDefault();
            var el = simBtn || t;
            dmSimAbrir(el.getAttribute('data-sim-dm'));
            return;
        }
        if (t.id === 'btnVolverEnsayosDM') { e.preventDefault(); volverEnsayosDM(); }
        if (t.id === 'btnVolverSimDM') { e.preventDefault(); dmSimVolver(); }
        if (t.id === 'btnDmCalcSlump') { e.preventDefault(); dmCalcSlump(); }
        if (t.id === 'btnDmCalcFc') { e.preventDefault(); dmCalcFc(); }
        if (t.id === 'btnDmCalcGran') { e.preventDefault(); dmCalcGran(); }
        if (t.id === 'btnDmCalcPu') { e.preventDefault(); dmCalcPu(); }
        if (t.id === 'btnDmCalcAci') { e.preventDefault(); dmCalcAci(); }
        if (t.id === 'btnDmSimStart') { e.preventDefault(); dmSimToggle(); }
    });
    // Enter avanza al siguiente input en ensayos DM
    root.addEventListener('keydown', function(e) {
        if (e.key !== 'Enter') return;
        var t = e.target;
        if (!t || t.tagName !== 'INPUT') return;
        if (!t.closest || !t.closest('#dmEnsayoDetalle')) return;
        e.preventDefault();
        var inputs = Array.prototype.slice.call(document.querySelectorAll('#dmEnsayoDetalle .ensayo-panel:not([hidden]) input[type="number"]'));
        var i = inputs.indexOf(t);
        if (i >= 0 && i < inputs.length - 1) inputs[i + 1].focus();
        else {
            var panel = t.closest('.ensayo-panel');
            var btn = panel && panel.querySelector('.btn-calcular');
            if (btn) btn.click();
        }
    });
}
document.addEventListener('DOMContentLoaded', function() { try { dmBindUI(); } catch (e) { console.warn(e); } });
try { dmBindUI(); } catch (e0) {}


/* --- Puente 3D prensa inconfinada --- */
function simUCUpdate3D(eps, sig) {
    if (!window.GeoSim3DPrensa || !window.GeoSim3DPrensa.isReady()) return;
    var d = parseFloat((document.getElementById('sim-uc-d') || {}).value) || 38;
    var L0 = parseFloat((document.getElementById('sim-uc-l0') || {}).value) || 76;
    try {
        window.GeoSim3DPrensa.update(eps || 0, sig || 0, { d_mm: d, L0_mm: L0 });
    } catch (e) {}
}
function simUCMount3D() {
    var box = document.getElementById('sim3d-prensa-container');
    if (!box || !window.GeoSim3DPrensa) return;
    if (!window.GeoSim3DPrensa.isReady()) {
        window.GeoSim3DPrensa.mount('sim3d-prensa-container');
    } else {
        window.GeoSim3DPrensa.resize();
        simUCUpdate3D(0, 0);
    }
}
function simUCSetVista(modo) {
    var v3 = document.getElementById('sim-uc-vista-3d');
    var v2 = document.getElementById('sim-uc-vista-2d');
    var b3 = document.getElementById('btnVista3DInconf');
    var b2 = document.getElementById('btnVista2DInconf');
    if (modo === '2d') {
        if (v3) {
            v3.hidden = true;
            v3.style.display = 'none';
        }
        if (v2) {
            v2.hidden = false;
            v2.style.display = 'grid';
        }
        if (b2) b2.classList.add('active');
        if (b3) b3.classList.remove('active');
        setTimeout(function () {
            try {
                var hist = (window.__simUC && window.__simUC.history) || [];
                var last = hist.length ? hist[hist.length - 1] : { eps: 0, sig: 0 };
                dibujarPrensaUC(last.eps || 0, last.sig || 0);
            } catch (e) {
                try { dibujarPrensaUC(0, 0); } catch (e2) {}
            }
        }, 30);
    } else {
        if (v2) {
            v2.hidden = true;
            v2.style.display = 'none';
        }
        if (v3) {
            v3.hidden = false;
            v3.style.display = 'block';
        }
        if (b3) b3.classList.add('active');
        if (b2) b2.classList.remove('active');
        setTimeout(simUCMount3D, 80);
        setTimeout(simUCMount3D, 250);
    }
}
(function bindVistaUC() {
    if (window.__vistaUCBound) return;
    window.__vistaUCBound = true;
    document.addEventListener('click', function(e) {
        var t = e.target;
        if (!t) return;
        if (t.id === 'btnVista3DInconf' || (t.getAttribute && t.getAttribute('data-vista-uc') === '3d')) {
            simUCSetVista('3d');
        }
        if (t.id === 'btnVista2DInconf' || (t.getAttribute && t.getAttribute('data-vista-uc') === '2d')) {
            simUCSetVista('2d');
        }
    });
})();


/* ===== Teoría MS1: navegación por temas ===== */
function initTeoriaNav() {
    document.querySelectorAll('.teoria-nav-item[data-teo]').forEach(function(btn) {
        if (btn.__teoBound) return;
        btn.__teoBound = true;
        btn.addEventListener('click', function() {
            var id = btn.getAttribute('data-teo');
            var root = btn.closest('.teoria-layout') || document;
            root.querySelectorAll('.teoria-nav-item').forEach(function(b) {
                b.classList.toggle('active', b === btn);
            });
            root.querySelectorAll('.teoria-panel').forEach(function(p) {
                var on = p.id === id;
                p.classList.toggle('active', on);
                if (on) {
                    p.hidden = false;
                    p.style.display = 'block';
                    p.removeAttribute('hidden');
                    try { p.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e) {}
                } else {
                    p.hidden = true;
                    p.style.display = 'none';
                    p.setAttribute('hidden', '');
                }
            });
        });
    });
    // al cargar: mostrar solo el primer panel activo de cada layout
    document.querySelectorAll('.teoria-layout').forEach(function(layout) {
        var panels = layout.querySelectorAll('.teoria-panel');
        var act = layout.querySelector('.teoria-panel.active') || panels[0];
        panels.forEach(function(p) {
            var on = act && p === act;
            p.classList.toggle('active', on);
            p.hidden = !on;
            p.style.display = on ? 'block' : 'none';
        });
        var nav = layout.querySelector('.teoria-nav-item[data-teo="' + (act && act.id) + '"]');
        if (nav) {
            layout.querySelectorAll('.teoria-nav-item').forEach(function(b) {
                b.classList.toggle('active', b === nav);
            });
        }
    });
}
document.addEventListener('DOMContentLoaded', function() {
    try { initTeoriaNav(); } catch (e) {}
});
