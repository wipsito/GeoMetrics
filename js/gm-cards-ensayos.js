/* Convierte las tarjetas de ensayo (.ensayo-card.ms2-card) al diseño de las tarjetas de simuladores (.simcard).
   Mantiene el <button> original, así que los manejadores de clic de cada materia siguen funcionando. */
(function () {
    'use strict';
    function esc(t) { return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
    function def(btn) {
        var k = btn.getAttribute('data-ensayo') || btn.getAttribute('data-ensayo-ms2') || btn.getAttribute('data-ens');
        var D = window.GeoSim2D && window.GeoSim2D.defs;
        return (D && k && D[k]) || null;
    }
    function transformar(btn) {
        if (btn.dataset.gmCard === '1') return;
        var h3 = btn.querySelector('h3'), p = btn.querySelector('.ms2-card-text p, p');
        if (!h3) return;
        btn.dataset.gmCard = '1';
        var num = (btn.querySelector('.ms2-card-num') || {}).textContent || '';
        var g = btn.querySelector('.ms2-glyph');
        var d = def(btn);
        var glyph = (d && typeof d.glyph === 'string' && d.glyph.indexOf('<svg') === 0) ? d.glyph : (g ? g.innerHTML : '');
        var chips = btn.querySelector('.ms2-chips');
        var cta = btn.querySelector('.ms2-card-cta');
        var ctaTxt = cta ? cta.textContent.replace('→', '').trim() : 'INICIAR ENSAYO';
        ctaTxt = ctaTxt.charAt(0) + ctaTxt.slice(1).toLowerCase();
        var norma = d && d.norma ? d.norma : '';
        btn.classList.remove('ms2-card');
        btn.classList.add('simcard', 'gm-ecard');
        btn.innerHTML =
            '<div class="simcard-glow"></div>' +
            '<div class="simcard-head"><em class="simcard-num">' + esc(num) + '</em><div class="simcard-glyph">' + glyph + '</div></div>' +
            '<h4>' + h3.innerHTML + '</h4>' +
            '<p>' + (p ? p.innerHTML : '') + '</p>' +
            '<div class="simcard-chips">' + (chips ? chips.innerHTML : '') + '</div>' +
            (norma ? '<small class="simcard-norma">' + esc(norma) + '</small>' : '') +
            '<div class="simcard-btns gm-solo"><span class="simcard-btn is-2d"><b>▶</b><span>' + esc(ctaTxt) + '</span><i>Laboratorio paso a paso</i></span></div>';
    }
    function barrer(root) {
        (root || document).querySelectorAll('button.ensayo-card.ms2-card').forEach(transformar);
    }
    function iniciar() {
        barrer(document);
        new MutationObserver(function (muts) {
            for (var i = 0; i < muts.length; i++) { if (muts[i].addedNodes.length) { barrer(document); break; } }
        }).observe(document.body, { childList: true, subtree: true });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
    window.addEventListener('load', function () { barrer(document); });
})();
