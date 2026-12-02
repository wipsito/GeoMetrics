/**
 * GeoMetrics — MODO TUTOR de los simuladores (2D y 3D): «Con tutor» o «Sin tutor».
 *
 * · Con tutor : el simulador se ve como siempre (tutor Elisa/Rafael en 3D, paso a paso y guía detallada).
 * · Sin tutor : el simulador se ve completo y sin interrupciones: no aparece el tutor, no habla, el ensayo
 *               no se detiene a esperar explicaciones y se ocultan el paso a paso y la guía de debajo.
 *
 * La elección es del estudiante o docente, se recuerda en el navegador y se puede cambiar cuando quiera con el
 * selector que aparece en cada simulador (en los 3D, la casilla «Tutor» de los controles).
 * La primera vez se pregunta con una ventana. Cargar ANTES de lab3d-estudiante.js.
 *
 * API: GeoTutorModo.get() → 'con' | 'sin' | null · .con() → true si debe verse el tutor · .set('con'|'sin')
 *      Evento en document: 'gm-tutor-modo' (detail: 'con' | 'sin').
 */
(function (global) {
    'use strict';
    var doc = document, KEY = 'gm-tutor-modo', modo = null;
    try { var g = localStorage.getItem(KEY); if (g === 'con' || g === 'sin') modo = g; } catch (e) { }

    function aplicar() {
        var r = doc.documentElement;
        r.setAttribute('data-tutor-modo', modo === 'sin' ? 'sin' : 'con');
        if (doc.body) doc.body.classList.toggle('gm-sin-tutor', modo === 'sin');
        [].forEach.call(doc.querySelectorAll('.gm-tm-bar'), pintarBarra);
    }
    var API = global.GeoTutorModo = {
        get: function () { return modo; },
        con: function () { return modo !== 'sin'; },
        set: function (m) {
            if (m !== 'con' && m !== 'sin') return;
            var cambio = m !== modo; modo = m;
            try { localStorage.setItem(KEY, m); } catch (e) { }
            aplicar(); cerrarPregunta();
            if (cambio) { try { doc.dispatchEvent(new CustomEvent('gm-tutor-modo', { detail: m })); } catch (e) { } }
        }
    };

    /* ---------------- selector «Con tutor / Sin tutor» ---------------- */
    function pintarBarra(b) {
        var sin = modo === 'sin';
        [].forEach.call(b.querySelectorAll('button[data-m]'), function (x) {
            var on = x.getAttribute('data-m') === (sin ? 'sin' : 'con');
            x.classList.toggle('on', on); x.setAttribute('aria-pressed', String(on));
        });
    }
    function crearBarra() {
        var b = doc.createElement('div'); b.className = 'gm-tm-bar'; b.setAttribute('role', 'group'); b.setAttribute('aria-label', 'Modo del simulador');
        b.innerHTML = '<span class="gm-tm-lab">Ver el simulador</span>' +
            '<button type="button" data-m="con" title="Con la explicación del tutor y el paso a paso">🎓 Con tutor</button>' +
            '<button type="button" data-m="sin" title="Simulador completo, sin explicaciones ni interrupciones">🖥 Sin tutor</button>';
        b.addEventListener('click', function (e) { var x = e.target.closest('button[data-m]'); if (x) API.set(x.getAttribute('data-m')); });
        pintarBarra(b); return b;
    }

    /* ---------------- pregunta de la primera vez ---------------- */
    var dlg = null;
    function cerrarPregunta() { if (dlg) { dlg.remove(); dlg = null; } }
    function preguntar() {
        if (modo || dlg || !doc.body) return;
        dlg = doc.createElement('div'); dlg.className = 'gm-tm-ov'; dlg.setAttribute('role', 'dialog'); dlg.setAttribute('aria-modal', 'true');
        dlg.innerHTML = '<div class="gm-tm-card"><h3>¿Cómo quieres ver los simuladores?</h3>' +
            '<p>Puedes cambiarlo cuando quieras con el selector «Con tutor / Sin tutor» de cada simulador.</p>' +
            '<div class="gm-tm-opc">' +
            '<button type="button" data-m="con"><b>🎓 Con tutor</b><span>Te explica cada etapa paso a paso, con voz y texto. El ensayo espera a que termine de explicar.</span></button>' +
            '<button type="button" data-m="sin"><b>🖥 Sin tutor</b><span>El simulador completo, sin explicaciones ni pausas. Tú manejas todo.</span></button>' +
            '</div></div>';
        dlg.addEventListener('click', function (e) { var x = e.target.closest('button[data-m]'); if (x) API.set(x.getAttribute('data-m')); });
        doc.body.appendChild(dlg);
        var p = dlg.querySelector('button[data-m]'); if (p) p.focus();
    }

    /* ---------------- detectar simuladores y poner el selector ---------------- */
    function poner(ref) {
        if (!ref || !ref.parentNode || ref.__tm) return;
        ref.__tm = true;
        ref.parentNode.insertBefore(crearBarra(), ref);
    }
    function escanear() {
        var hay = false;
        /* 3D: la casilla «Tutor» de los controles ya hace de selector (la sincroniza lab3d-estudiante.js) */
        if (doc.querySelector('.lab3d[data-tipo]')) hay = true;
        /* 2D de Suelos / Resistencia (sim-hub) */
        [].forEach.call(doc.querySelectorAll('.s2d'), function (s) { if (s.offsetParent !== null) { hay = true; poner(s); } });
        /* Estructuras 2D */
        var es = doc.getElementById('esimStep');
        if (es) { var sec = es.closest('.est-simstage') || es; if (sec.offsetParent !== null) { hay = true; var grid = sec.parentElement; poner(grid && grid.id !== 'pantallaEstructuras' ? grid : sec); } }
        /* Mezclas 2D */
        var st = doc.getElementById('smStage');
        if (st) { var gm = st.closest('.dm-simgrid'); if (gm && gm.offsetParent !== null) { hay = true; poner(gm); } }
        /* prensa 3D y simuladores de bulbos / incrementos de esfuerzo */
        ['sim3d-prensa-container', 'card-sim-bulbos', 'card-sim-incrementos'].forEach(function (id) {
            var n = doc.getElementById(id); if (n && n.offsetParent !== null) { hay = true; poner(n); }
        });
        if (hay && !modo) preguntar();
    }
    var t = 0;
    function programar() { clearTimeout(t); t = setTimeout(escanear, 300); }

    function estilos() {
        var s = doc.createElement('style'); s.id = 'gm-tm-css';
        s.textContent = [
            '.gm-tm-bar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:0 0 10px;padding:6px 10px;border-radius:12px;background:rgba(15,23,42,.72);border:1px solid rgba(148,163,184,.25);width:fit-content;max-width:100%}',
            '.gm-tm-lab{font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:#94a3b8}',
            '.gm-tm-bar button{appearance:none;border:1px solid rgba(148,163,184,.35);background:rgba(2,6,23,.6);color:#e2e8f0;border-radius:999px;padding:6px 12px;font-size:12.5px;font-weight:600;cursor:pointer;font-family:inherit;width:auto;min-height:0}',
            '.gm-tm-bar button.on{background:#0e7490;border-color:#22d3ee;color:#fff}',
            '.gm-tm-ov{position:fixed;inset:0;z-index:20000;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(2,6,23,.78);backdrop-filter:blur(3px)}',
            '.gm-tm-card{max-width:560px;width:100%;padding:22px;border-radius:18px;background:#0f172a;border:1px solid #334155;color:#e2e8f0;box-shadow:0 24px 60px rgba(0,0,0,.55);font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif}',
            '.gm-tm-card h3{margin:0 0 6px;font-size:19px;color:#fff}.gm-tm-card p{margin:0 0 16px;font-size:13.5px;color:#94a3b8;line-height:1.5}',
            '.gm-tm-opc{display:grid;grid-template-columns:1fr 1fr;gap:12px}',
            '.gm-tm-opc button{appearance:none;text-align:left;padding:14px;border-radius:14px;border:1px solid #334155;background:#111c33;color:#e2e8f0;cursor:pointer;font-family:inherit;display:flex;flex-direction:column;gap:6px}',
            '.gm-tm-opc button:hover,.gm-tm-opc button:focus-visible{border-color:#22d3ee;background:#12304a;outline:none}',
            '.gm-tm-opc b{font-size:15px}.gm-tm-opc span{font-size:12.5px;color:#a9b8cc;line-height:1.45}',
            '@media (max-width:560px){.gm-tm-opc{grid-template-columns:1fr}}',
            /* SIN TUTOR: simulador completo, sin tutor, paso a paso ni guía debajo */
            'html[data-tutor-modo="sin"] .tt-tutor,html[data-tutor-modo="sin"] .gg,html[data-tutor-modo="sin"] .s2d-pasos,html[data-tutor-modo="sin"] .est-stepbar,html[data-tutor-modo="sin"] #smSteps{display:none!important}'
        ].join('\n');
        doc.head.appendChild(s);
    }

    function iniciar() {
        estilos(); aplicar(); escanear();
        new MutationObserver(programar).observe(doc.body, { childList: true, subtree: true });
    }
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})(window);
