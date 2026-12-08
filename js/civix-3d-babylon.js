/**
 * Civix 3D · Babylon.js — visor de renders del apartado Planos.
 *
 * Toma la MISMA geometría del anteproyecto que arma js/civix-3d.js (Civix3D.build: muros, vanos, losas, escalera,
 * cubierta, entorno) y la dibuja con Babylon.js: materiales PBR con texturas procedurales (estuco, concreto, madera
 * oscura, piedra, césped, asfalto), cielo en hora azul / día / noche, vidrio reflectante, LED lineales empotrados con
 * bloom, sombras suaves, tonemapping ACES, árboles volumétricos y recorrido en primera persona.
 * Además envía una captura al Worker (/api/render) para obtener una imagen fotorrealista con IA.
 *
 * Sustituye a Civix3D.abrir. Si Babylon no carga (sin internet y sin js/vendor/babylon.js) o algo falla al
 * construir la escena, se usa automáticamente el visor anterior (WebGL propio), que sigue en civix-3d.js.
 *
 * Babylon se busca en js/vendor/babylon.js (recomendado, funciona sin internet) y, si no está, en cdn.babylonjs.com.
 */
(function (global) {
    'use strict';
    var Base = global.Civix3D;
    if (!Base || Base.__babylon) return;
    var doc = global.document;
    var legacyAbrir = Base.abrir, legacyCerrar = Base.cerrar, legacyEstado = Base.estado;
    var activo = null;

    /* ------------------------------------------------------------------ constantes (mismas que civix-3d.js) */
    var H = 3.0, EYE = 1.62, RAD = 0.28, PASO = 0.5;
    var EXT = /^(patio|retiro|piscina|jacuzzi|bbq)$/;
    var CLR = {
        muro: [.94, .92, .87], conc: [.70, .70, .68], col: [.80, .79, .76], techo: [.58, .59, .58],
        vidrio: [.50, .72, .84], marco: [.15, .16, .18], puerta: [.47, .32, .20], porton: [.22, .24, .27],
        pasto: [.38, .56, .28], acera: [.74, .74, .72], calle: [.20, .20, .22], raya: [.92, .88, .70],
        bordillo: [.60, .60, .58], vecino: [.89, .89, .88], tronco: [.36, .25, .16], copa: [.27, .49, .24],
        agua: [.22, .62, .82], escalon: [.82, .80, .76]
    };
    function igual(a, b) { return Math.abs(a[0] - b[0]) < 1e-3 && Math.abs(a[1] - b[1]) < 1e-3 && Math.abs(a[2] - b[2]) < 1e-3; }
    function clave(c) {
        for (var k in CLR) { if (igual(c, CLR[k])) return k; }
        /* acabados de piso por tipo de ambiente */
        if (c[0] > c[2] + .12 && c[0] > .5) return 'piso_madera';
        if (c[2] >= c[0] - .02 && c[1] > .78) return 'piso_porcelanato';
        return 'piso_concreto';
    }
    /* claves que trae la geometría (campo k) → material del visor */
    var MATK = { madera: 'fachada_madera', piedra: 'col', blanco: 'muro', tela: 'tela', tela2: 'tela2', enc: 'enc', coche: 'coche', vidrioauto: 'vidrioauto',
        goma: 'goma', seto: 'seto', mueble: 'mueble', cromo: 'cromo', led: 'led', ledagua: 'ledagua' };
    function esc(t) { return String(t == null ? '' : t).replace(/[<>&"]/g, ''); }

    /* ------------------------------------------------------------------ carga de Babylon */
    function cargarBabylon() {
        return new Promise(function (ok, err) {
            if (global.BABYLON && global.BABYLON.Engine) return ok();
            var fuentes = ['js/vendor/babylon.js', 'https://cdn.babylonjs.com/babylon.js'];
            (function prox(i) {
                if (i >= fuentes.length) return err(new Error('No se pudo cargar Babylon.js'));
                var s = doc.createElement('script');
                s.src = fuentes[i]; s.async = true;
                s.onload = function () { (global.BABYLON && global.BABYLON.Engine) ? ok() : prox(i + 1); };
                s.onerror = function () { s.remove(); prox(i + 1); };
                doc.head.appendChild(s);
            })(0);
        });
    }

    /* ------------------------------------------------------------------ texturas procedurales (sin descargas) */
    function rng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
    function rgb(c, k) { k = k == null ? 1 : k; return 'rgb(' + Math.max(0, Math.min(255, Math.round(c[0] * 255 * k))) + ',' + Math.max(0, Math.min(255, Math.round(c[1] * 255 * k))) + ',' + Math.max(0, Math.min(255, Math.round(c[2] * 255 * k))) + ')'; }
    function textura(scene, nombre, tam, metros, dibujar) {
        var B = global.BABYLON;
        var t = new B.DynamicTexture(nombre, { width: tam, height: tam }, scene, true);
        var g = t.getContext();
        dibujar(g, tam, rng(nombre.length * 7919 + 13));
        t.update();
        t.uScale = t.vScale = 1 / metros;
        t.anisotropicFilteringLevel = 8;
        return t;
    }
    /* mapa de normales a partir de la luminancia de la misma textura: da relieve real al estuco, la piedra y la madera */
    var BUMP = { estuco: 1.4, concreto: 2.4, piedra: 4.5, madera_oscura: 3.2, madera_piso: 1.6, pasto: 3.2, asfalto: 2, acera: 1.6, corteza: 4, follaje: 3 };
    function normalDesde(scene, nombre, tam, metros, dibujar, fuerza, semilla) {
        var B = global.BABYLON, cv = doc.createElement('canvas'); cv.width = cv.height = tam;
        var g = cv.getContext('2d'); dibujar(g, tam, rng(semilla.length * 7919 + 13));
        var d = g.getImageData(0, 0, tam, tam).data, h = new Float32Array(tam * tam), i, x, y;
        for (i = 0; i < tam * tam; i++) h[i] = (d[4 * i] * .3 + d[4 * i + 1] * .59 + d[4 * i + 2] * .11) / 255;
        var t = new B.DynamicTexture(nombre, { width: tam, height: tam }, scene, true), ctx = t.getContext(), out = ctx.createImageData(tam, tam), o = out.data;
        for (y = 0; y < tam; y++) for (x = 0; x < tam; x++) {
            var xl = (x + tam - 1) % tam, xr = (x + 1) % tam, yu = (y + tam - 1) % tam, yd = (y + 1) % tam;
            var dx = (h[y * tam + xl] - h[y * tam + xr]) * fuerza, dy = (h[yu * tam + x] - h[yd * tam + x]) * fuerza, len = Math.sqrt(dx * dx + dy * dy + 1), k = 4 * (y * tam + x);
            o[k] = (dx / len * .5 + .5) * 255; o[k + 1] = (dy / len * .5 + .5) * 255; o[k + 2] = (1 / len * .5 + .5) * 255; o[k + 3] = 255;
        }
        ctx.putImageData(out, 0, 0); t.update(); t.uScale = t.vScale = 1 / metros; t.anisotropicFilteringLevel = 8;
        return t;
    }
    function ruido(g, n, base, amp, r, tamPunto) {
        g.fillStyle = rgb(base); g.fillRect(0, 0, n, n);
        for (var i = 0; i < n * n / 6; i++) {
            var v = 1 + (r() - .5) * amp, x = r() * n, y = r() * n, s = tamPunto * (.5 + r());
            g.fillStyle = rgb(base, v); g.fillRect(x, y, s, s);
        }
    }
    var DIB = {
        estuco: function (g, n, r) { ruido(g, n, [.93, .92, .90], .09, r, 3); },
        concreto: function (g, n, r) { ruido(g, n, [.66, .66, .65], .16, r, 4); for (var i = 0; i < 40; i++) { g.fillStyle = 'rgba(0,0,0,.05)'; g.beginPath(); g.arc(r() * n, r() * n, 2 + r() * 5, 0, 7); g.fill(); } },
        piedra: function (g, n, r) {
            g.fillStyle = '#2b2d30'; g.fillRect(0, 0, n, n);
            for (var i = 0; i < 170; i++) { var s = .78 + r() * .5, w = 28 + r() * 60, h = 14 + r() * 26; g.fillStyle = rgb([.17, .18, .19], s); g.fillRect(r() * n, r() * n, w, h); }
            for (var j = 0; j < 4000; j++) { g.fillStyle = 'rgba(' + (r() > .5 ? '255,255,255,.05' : '0,0,0,.18') + ')'; g.fillRect(r() * n, r() * n, 2, 2); }
        },
        madera_oscura: function (g, n, r) {   /* tablones verticales con juntas */
            var ancho = n / 8;
            for (var i = 0; i < 8; i++) {
                var k = .8 + r() * .35; g.fillStyle = rgb([.20, .12, .075], k); g.fillRect(i * ancho, 0, ancho, n);
                for (var j = 0; j < 90; j++) { g.fillStyle = 'rgba(0,0,0,' + (.05 + r() * .12) + ')'; g.fillRect(i * ancho + r() * ancho, 0, 1 + r() * 1.5, n); }
                g.fillStyle = 'rgba(0,0,0,.65)'; g.fillRect(i * ancho, 0, 2, n);
            }
        },
        madera_piso: function (g, n, r) {
            var alto = n / 10;
            for (var i = 0; i < 10; i++) {
                var k = .85 + r() * .3; g.fillStyle = rgb([.62, .44, .27], k); g.fillRect(0, i * alto, n, alto);
                for (var j = 0; j < 70; j++) { g.fillStyle = 'rgba(60,35,15,' + (.05 + r() * .1) + ')'; g.fillRect(0, i * alto + r() * alto, n, 1); }
                g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, i * alto, n, 1.5); g.fillRect(r() * n, i * alto, 1.5, alto);
            }
        },
        porcelanato: function (g, n, r) {
            ruido(g, n, [.86, .87, .88], .05, r, 2);
            g.strokeStyle = 'rgba(90,100,110,.55)'; g.lineWidth = 2; g.strokeRect(0, 0, n, n);
            g.beginPath(); g.moveTo(n / 2, 0); g.lineTo(n / 2, n); g.moveTo(0, n / 2); g.lineTo(n, n / 2); g.stroke();
        },
        pasto: function (g, n, r) {
            ruido(g, n, [.30, .50, .22], .35, r, 2);
            for (var i = 0; i < 9000; i++) { g.fillStyle = 'rgba(' + (r() > .5 ? '120,170,70' : '25,60,20') + ',.35)'; g.fillRect(r() * n, r() * n, 1, 3 + r() * 5); }
        },
        asfalto: function (g, n, r) { ruido(g, n, [.17, .17, .18], .28, r, 2); },
        acera: function (g, n, r) {
            ruido(g, n, [.74, .74, .72], .1, r, 3);
            g.strokeStyle = 'rgba(70,70,70,.5)'; g.lineWidth = 3; g.strokeRect(0, 0, n, n);
        },
        corteza: function (g, n, r) { ruido(g, n, [.30, .21, .13], .45, r, 3); for (var i = 0; i < 80; i++) { g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(r() * n, 0, 2, n); } },
        follaje: function (g, n, r) {
            ruido(g, n, [.17, .35, .14], .5, r, 4);
            for (var i = 0; i < 5000; i++) { g.fillStyle = 'rgba(' + (r() > .5 ? '95,150,60' : '10,40,12') + ',.4)'; g.fillRect(r() * n, r() * n, 3 + r() * 3, 3 + r() * 3); }
        }
    };

    /* ------------------------------------------------------------------ materiales PBR */
    function materiales(scene) {
        var B = global.BABYLON, M = {};
        function pbr(nombre, o) {
            var m = new B.PBRMaterial(nombre, scene);
            m.albedoColor = new B.Color3(o.c[0], o.c[1], o.c[2]);
            if (o.tex) m.albedoTexture = textura(scene, 't_' + o.tex + nombre, 512, o.m || 2, DIB[o.tex]);
            if (o.tex && BUMP[o.tex]) { try { m.bumpTexture = normalDesde(scene, 'n_' + o.tex + nombre, 512, o.m || 2, DIB[o.tex], BUMP[o.tex], 't_' + o.tex + nombre); } catch (eB) { } }
            m.metallic = o.metal || 0; m.roughness = o.rough == null ? .8 : o.rough;
            m.environmentIntensity = o.env == null ? .6 : o.env;
            m.maxSimultaneousLights = 8;
            m.backFaceCulling = true;
            return m;
        }
        M.muro = pbr('muro', { c: [.97, .96, .94], tex: 'estuco', m: 2, rough: .92, env: .5 });
        M.conc = pbr('conc', { c: [1, 1, 1], tex: 'concreto', m: 2, rough: .88 });
        M.col = pbr('col', { c: [1, 1, 1], tex: 'piedra', m: 1.5, rough: .72, env: .7 });
        M.techo = pbr('techo', { c: [.92, .92, .92], tex: 'concreto', m: 2, rough: .9 });
        M.marco = pbr('marco', { c: [.05, .055, .06], metal: .85, rough: .35, env: 1 });
        M.puerta = pbr('puerta', { c: [1, 1, 1], tex: 'madera_oscura', m: 1, rough: .5 });
        M.porton = pbr('porton', { c: [.10, .11, .12], metal: .6, rough: .42, env: 1 });
        M.pasto = pbr('pasto', { c: [1, 1, 1], tex: 'pasto', m: 1.5, rough: 1, env: .3 });
        M.acera = pbr('acera', { c: [1, 1, 1], tex: 'acera', m: 1.2, rough: .9 });
        M.calle = pbr('calle', { c: [1, 1, 1], tex: 'asfalto', m: 2, rough: .96, env: .3 });
        M.raya = pbr('raya', { c: [.92, .88, .70], rough: .6 });
        M.bordillo = pbr('bordillo', { c: [1, 1, 1], tex: 'concreto', m: 1, rough: .9 });
        M.vecino = pbr('vecino', { c: [1, 1, 1], tex: 'estuco', m: 2, rough: .95, env: .4 });
        M.tronco = pbr('tronco', { c: [1, 1, 1], tex: 'corteza', m: 1, rough: 1, env: .3 });
        M.escalon = pbr('escalon', { c: [.9, .9, .88], tex: 'concreto', m: 1, rough: .85 });
        M.piso_madera = pbr('pisomad', { c: [1, 1, 1], tex: 'madera_piso', m: 1.5, rough: .45, env: .8 });
        M.piso_porcelanato = pbr('pisopor', { c: [1, 1, 1], tex: 'porcelanato', m: 1, rough: .18, env: 1 });
        M.piso_concreto = pbr('pisocon', { c: [.9, .9, .9], tex: 'concreto', m: 2, rough: .6, env: .6 });
        M.tela = pbr('tela', { c: [.38, .40, .44], rough: .95, env: .25 });
        M.tela2 = pbr('tela2', { c: [.86, .81, .72], rough: .95, env: .25 });
        M.enc = pbr('enc', { c: [.07, .07, .08], rough: .22, env: 1.0 });
        M.coche = pbr('coche', { c: [.07, .08, .10], metal: .92, rough: .22, env: 1.4 });
        M.vidrioauto = pbr('vidrioauto', { c: [.02, .03, .04], metal: .9, rough: .04, env: 1.6 });
        M.goma = pbr('goma', { c: [.03, .03, .03], rough: .85, env: .2 });
        M.seto = pbr('seto', { c: [1, 1, 1], tex: 'follaje', m: 1, rough: 1, env: .25 });
        M.mueble = pbr('mueble', { c: [1, 1, 1], tex: 'madera_piso', m: 1, rough: .5, env: .6 });
        M.cromo = pbr('cromo', { c: [.78, .80, .83], metal: .9, rough: .25, env: 1.2 });
        M.fachada_madera = pbr('fachmad', { c: [1, 1, 1], tex: 'madera_oscura', m: 1, rough: .42, env: .7 });
        M.copa = pbr('copa', { c: [1, 1, 1], tex: 'follaje', m: 1.2, rough: 1, env: .25 });
        M.agua = pbr('agua', { c: [.12, .45, .62], rough: .03, env: 1.4 });
        M.agua.alpha = .78; M.agua.transparencyMode = B.PBRMaterial.PBRMATERIAL_ALPHABLEND;
        M.vidrio = pbr('vidrio', { c: [.55, .72, .82], rough: .03, env: 1.6 });
        M.vidrio.alpha = .28; M.vidrio.transparencyMode = B.PBRMaterial.PBRMATERIAL_ALPHABLEND; M.vidrio.backFaceCulling = false;
        M.vidrio.emissiveColor = new B.Color3(0, 0, 0);
        var led = new B.StandardMaterial('led', scene);
        led.disableLighting = true; led.emissiveColor = new B.Color3(1, .72, .42); led.diffuseColor = new B.Color3(0, 0, 0);
        M.led = led;
        var la = new B.StandardMaterial('ledagua', scene);
        la.disableLighting = true; la.emissiveColor = new B.Color3(.35, .85, 1); la.diffuseColor = new B.Color3(0, 0, 0);
        M.ledagua = la;
        return M;
    }

    /* ------------------------------------------------------------------ geometría: cajas → mallas fusionadas por material */
    /* Sistema del modelo: x ancho, y fondo (la calle está en y<0), z altura.  Babylon: X=x, Y=z, Z=y (sin espejar). */
    var CARAS = [   /* [normal, 4 esquinas en (x,y,z) sobre la caja] */
        [[1, 0, 0], [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]]],
        [[-1, 0, 0], [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]]],
        [[0, 1, 0], [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]]],
        [[0, -1, 0], [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]]],
        [[0, 0, 1], [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]]],
        [[0, 0, -1], [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]]]
    ];
    function nuevoGrupo() { return { p: [], n: [], uv: [], i: [] }; }
    function agregarCaja(g, b) {
        var x = [b.x0, b.x1], y = [b.y0, b.y1], z = [b.z0, b.z1];
        for (var f = 0; f < 6; f++) {
            var nrm = CARAS[f][0], es = CARAS[f][1], base = g.p.length / 3, P = [];
            for (var k = 0; k < 4; k++) {
                var wx = x[es[k][0]], wy = y[es[k][1]], wz = z[es[k][2]];
                P.push([wx, wz, wy]);                                   /* a coordenadas Babylon (X, Y=z, Z=y) */
                g.p.push(wx, wz, wy);
                g.n.push(nrm[0], nrm[2], nrm[1]);
                /* UV en metros reales, según el eje de la cara, para que las texturas tengan escala constante */
                if (nrm[0] !== 0) g.uv.push(wy, wz); else if (nrm[1] !== 0) g.uv.push(wx, wz); else g.uv.push(wx, wy);
            }
            /* orden de caras que Babylon considera frontales: (b-a)×(c-a)·n > 0 */
            var a = P[0], bb = P[1], c = P[2], n = [nrm[0], nrm[2], nrm[1]];
            var ux = bb[0] - a[0], uy = bb[1] - a[1], uz = bb[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
            var cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
            if (cx * n[0] + cy * n[1] + cz * n[2] > 0) g.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
            else g.i.push(base, base + 2, base + 1, base, base + 3, base + 2);
        }
    }
    function mallaDe(scene, nombre, g, mat) {
        var B = global.BABYLON, m = new B.Mesh(nombre, scene), vd = new B.VertexData();
        vd.positions = new Float32Array(g.p); vd.normals = new Float32Array(g.n); vd.uvs = new Float32Array(g.uv); vd.indices = new Uint32Array(g.i);
        vd.applyToMesh(m, false);
        m.material = mat; m.receiveShadows = true; m.freezeWorldMatrix(); m.isPickable = false;
        return m;
    }
    function solapa(a, b, m) { return a.x0 < b.x1 + m && a.x1 > b.x0 - m && a.y0 < b.y1 + m && a.y1 > b.y0 - m; }

    /* detalles de fachada que dan el carácter "contemporáneo": celosía de madera oscura junto al acceso y dintel */
    function detallesFachada(data, extra) {
        var puertas = data.opq.filter(function (b) { return igual(b.c, CLR.puerta) && b.f === 1; });
        if (!puertas.length) return;
        puertas.sort(function (a, b) { return a.y0 - b.y0; });
        var d = puertas[0];
        if (d.y0 > 1.2) return;                                         /* la puerta principal debe dar al frente */
        var y0 = d.y0 - 0.14, y1 = d.y0 - 0.04, vidrios = data.gls || [];
        function lado(xa, xb) {
            xa = Math.max(0.2, xa); xb = Math.min(data.W - 0.2, xb);
            if (xb - xa < 0.35) return;
            var panel = { x0: xa, x1: xb, y0: y0, y1: y1, z0: 0, z1: 2.85, c: 'fachada_madera' };
            for (var i = 0; i < vidrios.length; i++) { if (solapa(panel, vidrios[i], 0.05)) return; }   /* no tapar ventanas */
            extra.push(panel);
        }
        lado(d.x0 - 1.5, d.x0 - 0.08); lado(d.x1 + 0.08, d.x1 + 1.5);
        extra.push({ x0: Math.max(0.2, d.x0 - 1.5), x1: Math.min(data.W - 0.2, d.x1 + 1.5), y0: y0, y1: y1, z0: 2.15, z1: 2.85, c: 'fachada_madera' });
    }

    /* ------------------------------------------------------------------ cielo y presets de hora */
    var HORAS = {
        dia: {
            n: 'Día', cielo: [[0, '#2f6fb3'], [.55, '#7fb2e0'], [.85, '#cfe6f7'], [1, '#e8f1f8']], niebla: [.78, .87, .95], fog: .0016,
            sol: { dir: [-.45, -.78, .55], col: [1, .95, .86], int: 3.2 }, amb: { int: .75, col: [.88, .93, 1], suelo: [.42, .40, .36] },
            expo: 1.0, led: 0, vidrioLuz: 0, bloom: .25, env: 1, inter: 0
        },
        azul: {
            n: 'Hora azul', cielo: [[0, '#040a26'], [.45, '#0b2a66'], [.78, '#3c68a8'], [.93, '#b88a78'], [1, '#e2a070']], niebla: [.10, .17, .34], fog: .0042,
            sol: { dir: [-.35, -.55, .75], col: [.50, .60, 1], int: .85 }, amb: { int: .42, col: [.35, .48, .85], suelo: [.10, .12, .16] },
            expo: 1.18, led: 1, vidrioLuz: .8, bloom: .62, env: .55, inter: .9
        },
        noche: {
            n: 'Noche', cielo: [[0, '#01030b'], [.6, '#060e22'], [1, '#101b36']], niebla: [.03, .05, .10], fog: .0042,
            sol: { dir: [-.3, -.7, .6], col: [.45, .55, .95], int: .30 }, amb: { int: .22, col: [.25, .33, .6], suelo: [.05, .06, .09] },
            expo: 1.25, led: 1, vidrioLuz: 1, bloom: .7, env: .3, inter: 1.15
        }
    };
    function pintarCielo(S, h) {
        var g = S.cieloTex.getContext(), n = 512, gr = g.createLinearGradient(0, 0, 0, n);
        h.cielo.forEach(function (p) { gr.addColorStop(p[0], p[1]); });
        g.fillStyle = gr; g.fillRect(0, 0, n, n);
        if (h.led) { var r = rng(5); for (var i = 0; i < 160; i++) { g.fillStyle = 'rgba(255,255,255,' + (.15 + r() * .6) + ')'; g.fillRect(r() * n, r() * n * .55, 1.2, 1.2); } }
        S.cieloTex.update();
    }
    function aplicarHora(S, clave) {
        var B = global.BABYLON, h = HORAS[clave] || HORAS.azul, sc = S.scene;
        S.hora = clave;
        pintarCielo(S, h);
        S.sol.direction = new B.Vector3(h.sol.dir[0], h.sol.dir[1], h.sol.dir[2]).normalize();
        S.sol.diffuse = new B.Color3(h.sol.col[0], h.sol.col[1], h.sol.col[2]); S.sol.intensity = h.sol.int;
        S.sol.position = S.centro.subtract(S.sol.direction.scale(90));
        S.amb.intensity = h.amb.int; S.amb.diffuse = new B.Color3(h.amb.col[0], h.amb.col[1], h.amb.col[2]); S.amb.groundColor = new B.Color3(h.amb.suelo[0], h.amb.suelo[1], h.amb.suelo[2]);
        sc.clearColor = new B.Color4(h.niebla[0], h.niebla[1], h.niebla[2], 1);
        sc.fogColor = new B.Color3(h.niebla[0], h.niebla[1], h.niebla[2]); sc.fogDensity = h.fog;
        (S.luces || []).forEach(function (l) { l.intensity = h.inter || 0; });
        S.M.led.emissiveColor = new B.Color3(1, .72, .42).scale(h.led ? 1.6 : 0.0);
        S.M.ledagua.emissiveColor = new B.Color3(.35, .85, 1).scale(h.led ? 1.4 : 0.0);
        S.ledMeshes.forEach(function (m) { m.setEnabled(!!h.led); });
        S.M.vidrio.emissiveColor = new B.Color3(1, .78, .5).scale(h.vidrioLuz * .75);
        S.M.vidrio.alpha = h.vidrioLuz ? .42 : .28;
        if (S.pipe) {
            try { S.pipe.bloomWeight = h.bloom; S.pipe.imageProcessing.exposure = h.expo; } catch (e) { }
        }
        try { if (S.probe) { S.probe.refreshRate = B.RenderTargetTexture.REFRESHRATE_RENDER_ONCE; } sc.environmentIntensity = h.env; } catch (e) { }
        S.ov.querySelectorAll('[data-h]').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-h') === clave); });
    }

    /* ------------------------------------------------------------------ escena */
    function construir(S, data) {
        var B = global.BABYLON, canvas = S.cv;
        var engine = new B.Engine(canvas, true, { preserveDrawingBuffer: true, stencil: true, antialias: true, powerPreference: 'high-performance' }, true);
        engine.setHardwareScalingLevel(1 / Math.min(global.devicePixelRatio || 1, 2));
        var scene = new B.Scene(engine);
        S.engine = engine; S.scene = scene; S.data = data;
        var W = data.W, L = data.L, N = data.N, alto = N * H + 1.2;
        S.centro = new B.Vector3(W / 2, Math.max(1.4, alto / 2.4), L / 2);
        scene.fogMode = B.Scene.FOGMODE_EXP2;
        S.M = materiales(scene);

        /* cielo (esfera con degradado) */
        S.cieloTex = new B.DynamicTexture('cielo', { width: 512, height: 512 }, scene, true);
        var sky = B.MeshBuilder.CreateSphere('cielo', { diameter: 900, segments: 24 }, scene);
        var sm = new B.StandardMaterial('cieloM', scene);
        sm.backFaceCulling = false; sm.disableLighting = true; sm.diffuseColor = new B.Color3(0, 0, 0); sm.specularColor = new B.Color3(0, 0, 0);
        sm.emissiveTexture = S.cieloTex; sm.fogEnabled = false;
        sky.material = sm; sky.infiniteDistance = true; sky.applyFog = false; sky.isPickable = false; S.sky = sky;

        /* luces y sombras */
        S.amb = new B.HemisphericLight('amb', new B.Vector3(0, 1, 0), scene);
        S.sol = new B.DirectionalLight('sol', new B.Vector3(-.4, -.7, .6), scene);
        S.sol.autoCalcShadowZBounds = true; S.sol.autoUpdateExtends = true;
        S.sombras = new B.ShadowGenerator(2048, S.sol);
        try { S.sombras.usePercentageCloserFiltering = true; S.sombras.filteringQuality = B.ShadowGenerator.QUALITY_HIGH; } catch (e) { S.sombras.useBlurExponentialShadowMap = true; }
        S.sombras.bias = 0.0006; S.sombras.normalBias = 0.02; S.sombras.darkness = .1;

        /* geometría: una malla por (material, piso) para poder cortar por niveles */
        var extra = []; data.__extra = extra;   /* revestimientos, ventanales y vegetación ya vienen en la geometría */
        var grupos = {};
        function poner(b, key) {
            var f = b.f == null ? -1 : b.f, k = key + '|' + f;
            (grupos[k] = grupos[k] || { key: key, f: f, g: nuevoGrupo() });
            agregarCaja(grupos[k].g, b);
        }
        var copas = [], leds = [], ledsP = [], ledsA = [];
        data.opq.forEach(function (b) {
            var key = b.k ? (MATK[b.k] || b.k) : clave(b.c);
            if (key === 'led') { ledsP.push(b); return; }
            if (key === 'ledagua') { ledsA.push(b); return; }
            if (key === 'vecino') return;                                /* sin muros ni edificios vecinos alrededor de la vivienda */
            if (key === 'copa') { copas.push(b); return; }
            poner(b, key);
            if (key === 'techo' && (b.z1 - b.z0) < 0.6) leds.push(b);
        });
        extra.forEach(function (b) { poner(b, b.c); });
        S.mallas = [];
        Object.keys(grupos).forEach(function (k) {
            var gr = grupos[k], mat = S.M[gr.key] || S.M.muro;
            var m = mallaDe(scene, 'g_' + k, gr.g, mat); m.metadata = { f: gr.f, key: gr.key };
            S.sombras.addShadowCaster(m);
            S.mallas.push(m);
        });
        /* vidrio */
        var gvs = {}; (data.gls || []).forEach(function (b) { var f = b.f == null ? 1 : b.f; (gvs[f] = gvs[f] || nuevoGrupo()); agregarCaja(gvs[f], b); });
        Object.keys(gvs).forEach(function (f) { var mv = mallaDe(scene, 'vidrio_' + f, gvs[f], S.M.vidrio); mv.receiveShadows = false; mv.metadata = { f: +f, key: 'vidrio' }; mv.alphaIndex = 10; S.mallas.push(mv); });

        /* LED lineal empotrado bajo los bordes de las cubiertas */
        S.ledMeshes = [];
        var gl = nuevoGrupo(), e = 0.05, k0 = 0.08;
        leds.forEach(function (b) {
            var zt = b.z0 - 0.02;
            [{ x0: b.x0 + k0, x1: b.x1 - k0, y0: b.y0 + k0, y1: b.y0 + k0 + e }, { x0: b.x0 + k0, x1: b.x1 - k0, y0: b.y1 - k0 - e, y1: b.y1 - k0 },
                { x0: b.x0 + k0, x1: b.x0 + k0 + e, y0: b.y0 + k0, y1: b.y1 - k0 }, { x0: b.x1 - k0 - e, x1: b.x1 - k0, y0: b.y0 + k0, y1: b.y1 - k0 }].forEach(function (s) {
                if (s.x1 - s.x0 > 0.2 && s.y1 - s.y0 > 0.04) agregarCaja(gl, { x0: s.x0, x1: s.x1, y0: s.y0, y1: s.y1, z0: zt - 0.03, z1: zt });
            });
        });
        /* línea de LED al pie de la fachada (zócalo luminoso) */
        agregarCaja(gl, { x0: 0.3, x1: W - 0.3, y0: -0.12, y1: -0.07, z0: 0.02, z1: 0.07 });
        /* luminarias empotradas: una cada ~1.7 m en el cielorraso de cada ambiente cubierto */
        var porPiso = {};
        (data.rooms || []).forEach(function (r) {
            if (EXT.test(r.tipo) || r.w < 1.2 || r.h < 1.2) return;
            (porPiso[r.n] = porPiso[r.n] || []).push(r);
            var nx = Math.max(1, Math.floor(r.w / 1.7)), ny = Math.max(1, Math.floor(r.h / 1.7)), zc = r.n * H - 0.15 - 0.002;
            for (var ix = 0; ix < nx; ix++) for (var iy = 0; iy < ny; iy++) {
                var lx = r.x + r.w * (ix + .5) / nx, ly = r.y + r.h * (iy + .5) / ny;
                ledsP.push({ x0: lx - .07, x1: lx + .07, y0: ly - .07, y1: ly + .07, z0: zc - .025, z1: zc, f: r.n });
            }
        });
        ledsP.forEach(function (b) { agregarCaja(gl, b); });
        if (gl.p.length) { var ml = mallaDe(scene, 'led', gl, S.M.led); ml.receiveShadows = false; S.ledMeshes.push(ml); }
        if (ledsA.length) { var ga = nuevoGrupo(); ledsA.forEach(function (b) { agregarCaja(ga, b); }); var ma = mallaDe(scene, 'ledagua', ga, S.M.ledagua); ma.receiveShadows = false; S.ledMeshes.push(ma); }

        /* luz cálida interior: hasta 5 luces por piso (las de los ambientes más grandes), solo sobre las mallas de ese piso */
        S.luces = [];
        try {
            Object.keys(porPiso).forEach(function (n) {
                var rs = porPiso[n].sort(function (a, b) { return b.w * b.h - a.w * a.h; });
                var delPiso = S.mallas.filter(function (m) { return m.metadata && m.metadata.f === +n && m.metadata.key !== 'vidrio'; });
                rs.slice(0, 5).forEach(function (r, i) {
                    var pl = new B.PointLight('luz_' + n + '_' + i, new B.Vector3(r.x + r.w / 2, (r.n - 1) * H + 2.3, r.y + r.h / 2), scene);
                    pl.diffuse = new B.Color3(1, .77, .5); pl.specular = new B.Color3(.55, .42, .3); pl.intensity = 0;
                    pl.range = Math.max(r.w, r.h) * 1.25 + 2.2;
                    try { pl.falloffType = B.Light.FALLOFF_STANDARD; } catch (eF) { }
                    pl.includedOnlyMeshes = delPiso.slice();
                    S.luces.push(pl);
                });
            });
        } catch (eL) { S.luces = []; }
        /* árboles: copa volumétrica con varias esferas por árbol */
        var base = B.MeshBuilder.CreateSphere('copaBase', { diameter: 1, segments: 14 }, scene);
        base.material = S.M.copa; base.setEnabled(false);
        var r = rng(42);
        S.copas = [];
        copas.forEach(function (b, ix) {
            var cx = (b.x0 + b.x1) / 2, cy = (b.z0 + b.z1) / 2, cz = (b.y0 + b.y1) / 2;
            var rad = Math.max(b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0) / 2;
            for (var j = 0; j < 5; j++) {
                var inst = base.createInstance('copa' + ix + '_' + j), s = rad * (j === 0 ? 1.15 : .6 + r() * .35) * 2;
                inst.position = new B.Vector3(cx + (j ? (r() - .5) * rad * 1.1 : 0), cy + (j ? (r() - .35) * rad * .9 : 0), cz + (j ? (r() - .5) * rad * 1.1 : 0));
                inst.scaling = new B.Vector3(s, s * .86, s);
                inst.metadata = { f: -1, key: 'copa' }; inst.receiveShadows = true; inst.isPickable = false;
                S.sombras.addShadowCaster(inst);
                S.copas.push(inst);
            }
        });

        /* arboleda de fondo: rodea el lote (menos el frente, donde está la calle) para que el horizonte no quede vacío */
        try {
            var tb = B.MeshBuilder.CreateCylinder('troncoBase', { height: 1, diameter: 1, tessellation: 10 }, scene); tb.material = S.M.tronco; tb.setEnabled(false);
            var rb = rng(7);
            for (var ib = 0; ib < 34; ib++) {
                var ang = ib / 34 * Math.PI * 2 + rb() * .15, dist = Math.max(W, L) * 1.1 + 16 + rb() * 34, sn = Math.sin(ang);
                if (sn < -0.3) continue;
                var tx = W / 2 + Math.cos(ang) * dist, tz = L / 2 + sn * dist, es = 1.2 + rb() * 1.3, th = 3.2 * es;
                var tr = tb.createInstance('tb' + ib); tr.position = new B.Vector3(tx, th / 2, tz); tr.scaling = new B.Vector3(.3 * es, th, .3 * es); tr.isPickable = false; tr.metadata = { f: -1, key: 'copa' }; S.copas.push(tr);
                for (var jb = 0; jb < 4; jb++) {
                    var ci = base.createInstance('cb' + ib + '_' + jb), cs = es * (jb === 0 ? 4.6 : 3 + rb() * 1.6);
                    ci.position = new B.Vector3(tx + (jb ? (rb() - .5) * es * 2.4 : 0), th + es * (jb ? (rb() - .2) * 1.8 : .5), tz + (jb ? (rb() - .5) * es * 2.4 : 0));
                    ci.scaling = new B.Vector3(cs, cs * .85, cs); ci.isPickable = false; ci.metadata = { f: -1, key: 'copa' }; S.copas.push(ci);
                }
            }
        } catch (eT) { }
        /* terreno de fondo para que no se vea el vacío */
        var suelo = B.MeshBuilder.CreateGround('terreno', { width: 700, height: 700 }, scene);
        suelo.position = new B.Vector3(W / 2, -0.06, L / 2);
        var ms = new B.PBRMaterial('terrenoM', scene);
        ms.albedoColor = new B.Color3(.30, .38, .26); ms.roughness = 1; ms.metallic = 0; ms.environmentIntensity = .2;
        suelo.material = ms; suelo.receiveShadows = true; suelo.isPickable = false;

        /* reflejos del cielo para el vidrio y los acabados (probe procedural, sin archivos .env) */
        try {
            var probe = new B.ReflectionProbe('probe', 256, scene);
            probe.renderList.push(sky);
            probe.position = new B.Vector3(W / 2, 1.6, L / 2);
            probe.refreshRate = B.RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
            scene.environmentTexture = probe.cubeTexture;
            S.probe = probe;
        } catch (eP) { }

        /* cámaras */
        var rad0 = Math.max(W, L, alto) * 1.9;
        S.orb = new B.ArcRotateCamera('orb', -Math.PI / 2 + .55, 1.28, rad0, S.centro.clone(), scene);
        S.orb.lowerRadiusLimit = 3; S.orb.upperRadiusLimit = 220; S.orb.wheelPrecision = 12; S.orb.minZ = .1; S.orb.maxZ = 1500; S.orb.fov = .85;
        S.orb.upperBetaLimit = Math.PI / 2 + .12; S.orb.panningSensibility = 700; S.orb.inertia = .85;
        S.orb.attachControl(canvas, true);
        S.walk = new B.UniversalCamera('walk', new B.Vector3(W / 2, EYE, -4), scene);
        S.walk.minZ = .05; S.walk.maxZ = 1500; S.walk.fov = 1.1; S.walk.inputs.clear();
        scene.activeCamera = S.orb;

        /* post-proceso: tonemapping ACES, bloom (LED), antialias y ligera nitidez */
        try {
            var pipe = new B.DefaultRenderingPipeline('pipe', true, scene, [S.orb, S.walk]);
            pipe.samples = 4; pipe.fxaaEnabled = true;
            pipe.bloomEnabled = true; pipe.bloomThreshold = .72; pipe.bloomKernel = 56; pipe.bloomScale = .6; pipe.bloomWeight = .5;
            pipe.sharpenEnabled = true; pipe.sharpen.edgeAmount = .22;
            pipe.imageProcessingEnabled = true;
            pipe.imageProcessing.toneMappingEnabled = true;
            pipe.imageProcessing.toneMappingType = B.ImageProcessingConfiguration.TONEMAPPING_ACES;
            pipe.imageProcessing.contrast = 1.18; pipe.imageProcessing.exposure = 1.1;
            pipe.imageProcessing.vignetteEnabled = true; pipe.imageProcessing.vignetteWeight = 1.6; pipe.imageProcessing.vignetteStretch = .4;
            try { pipe.grainEnabled = true; pipe.grain.intensity = 3.5; pipe.grain.animated = false; } catch (eG) { }
            S.pipe = pipe;
        } catch (eD) { S.pipe = null; }
        S.maxPiso = N + 1;
        aplicarHora(S, 'azul');
        aplicarPisos(S);
        S.engine.runRenderLoop(function () { if (activo !== S) return; paso(S); S.scene.render(); });
    }

    function aplicarPisos(S) {
        S.mallas.forEach(function (m) { var f = m.metadata && m.metadata.f; m.setEnabled(f == null || f < 0 || f <= S.maxPiso); });
        S.copas.forEach(function (m) { m.setEnabled(true); });
        if (S.rec) S.mallas.forEach(function (m) { if (m.metadata && m.metadata.key === 'puerta') m.setEnabled(false); });   /* las puertas quedan abiertas al recorrer */
    }

    /* ------------------------------------------------------------------ vistas con transición */
    function vistaPreset(S, v) {
        var d = S.data, W = d.W, L = d.L, alto = d.N * H, r = Math.max(W, L, alto);
        var T = {
            perspectiva: [-Math.PI / 2 + .55, 1.28, r * 1.9], fachada: [-Math.PI / 2, 1.47, r * 1.75], aerea: [-Math.PI / 2 + .5, .62, r * 2.1],
            posterior: [Math.PI / 2, 1.38, r * 1.9], lateral: [0, 1.38, r * 1.9], planta: [-Math.PI / 2, .001, r * 2.2]
        }[v] || [0, 1.2, r * 2];
        S.tween = { a: T[0], b: T[1], r: T[2], t: 0, a0: S.orb.alpha, b0: S.orb.beta, r0: S.orb.radius };
        S.ov.querySelectorAll('[data-v]').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-v') === v); });
    }
    function animarVista(S, dt) {
        var t = S.tween; if (!t) return;
        t.t = Math.min(1, t.t + dt / .9); var k = t.t < .5 ? 2 * t.t * t.t : 1 - Math.pow(-2 * t.t + 2, 2) / 2;
        S.orb.alpha = t.a0 + (t.a - t.a0) * k; S.orb.beta = t.b0 + (t.b - t.b0) * k; S.orb.radius = t.r0 + (t.r - t.r0) * k;
        if (t.t >= 1) S.tween = null;
    }

    /* ------------------------------------------------------------------ recorrido en primera persona */
    function sueloZ(S, x, y, ref) {
        var best = -0.6, a = S.data.opq;
        for (var i = 0; i < a.length; i++) { var b = a[i]; if (x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1 && b.z1 <= ref + PASO && b.z1 > best) best = b.z1; }
        return best;
    }
    function bloqueado(S, x, y, z) {
        var a = S.col;
        for (var i = 0; i < a.length; i++) { var b = a[i]; if (x > b.x0 - RAD && x < b.x1 + RAD && y > b.y0 - RAD && y < b.y1 + RAD && b.z1 > z + PASO && b.z0 < z + 1.75) return true; }
        return false;
    }
    function irAmbiente(S, v) {
        var R = S.rec; if (!R) return;
        if (v === 'calle') { R.x = S.data.W / 2; R.y = -4; R.z = 0; R.yaw = 0; R.pitch = 0; }
        else {
            var r = (S.data.rooms || [])[+v]; if (!r) return;
            R.x = r.x + r.w / 2; R.y = r.y + r.h / 2; R.z = EXT.test(r.tipo) ? 0 : (r.n - 1) * H; R.yaw = 0; R.pitch = 0;
        }
    }
    function entrarRec(S) {
        S.col = S.data.opq.filter(function (b) { return !igual(b.c, CLR.puerta) && !igual(b.c, CLR.vecino) && (b.z1 - b.z0) > 0.25; });
        (S.data.__extra || []).forEach(function (b) { S.col.push(b); });
        S.rec = { x: S.data.W / 2, y: -4, z: 0, yaw: 0, pitch: 0, keys: {} };
        S.maxPiso = S.data.N + 1; var sel = S.ov.querySelector('[data-s="pisos"]'); if (sel) sel.value = String(S.maxPiso);
        S.orb.detachControl();
        S.scene.activeCamera = S.walk;
        S.ov.classList.add('cxb-walk');
        aplicarPisos(S);
        var nota = S.ov.querySelector('[data-nota]'); if (nota) { S.notaOrig = nota.textContent; nota.textContent = 'Recorrido: W A S D o flechas para caminar · arrastra para mirar · Mayús para correr · las puertas están abiertas · sube por la escalera · «Ir a» salta a un ambiente · Esc para salir.'; }
        if (!S.ov.querySelector('.cxb-pad')) {
            var pad = doc.createElement('div'); pad.className = 'cxb-pad';
            pad.innerHTML = '<button type="button" class="f" data-k="w" aria-label="Avanzar">▲</button><button type="button" class="b" data-k="s" aria-label="Retroceder">▼</button><button type="button" class="l" data-k="arrowleft" aria-label="Girar a la izquierda">◀</button><button type="button" class="r" data-k="arrowright" aria-label="Girar a la derecha">▶</button>';
            S.ov.appendChild(pad);
            var soltar = function () { if (S.rec) S.rec.keys = {}; };
            pad.addEventListener('pointerdown', function (e) { var b = e.target.closest('[data-k]'); if (!b || !S.rec) return; e.preventDefault(); S.rec.keys[b.getAttribute('data-k')] = true; });
            pad.addEventListener('pointerup', soltar); pad.addEventListener('pointerleave', soltar); pad.addEventListener('pointercancel', soltar);
        }
        var ir = S.ov.querySelector('[data-s="ir"]'); if (ir) ir.value = 'calle';
        try { S.cv.focus(); } catch (e) { }
    }
    function salirRec(S) {
        S.rec = null; S.col = null;
        S.ov.classList.remove('cxb-walk');
        var nota = S.ov.querySelector('[data-nota]'); if (nota && S.notaOrig) nota.textContent = S.notaOrig;
        var pad = S.ov.querySelector('.cxb-pad'); if (pad) pad.remove();
        S.scene.activeCamera = S.orb; S.orb.attachControl(S.cv, true);
        aplicarPisos(S); vistaPreset(S, 'perspectiva');
    }
    function paso(S) {
        var dt = Math.min(.05, Math.max(0, S.engine.getDeltaTime() / 1000));
        animarVista(S, dt);
        var R = S.rec; if (!R) return;
        var k = R.keys, giro = (k.arrowright ? 1 : 0) - (k.arrowleft ? 1 : 0);
        if (giro) R.yaw += giro * 1.9 * dt;
        var f = (k.w || k.arrowup ? 1 : 0) - (k.s || k.arrowdown ? 1 : 0), st = (k.d ? 1 : 0) - (k.a ? 1 : 0);
        if (f || st) {
            var v = (k.shift ? 4.2 : 2.1) * dt, n = Math.hypot(f, st) || 1;
            var dx = (Math.sin(R.yaw) * f + Math.cos(R.yaw) * st) / n * v, dy = (Math.cos(R.yaw) * f - Math.sin(R.yaw) * st) / n * v;
            if (!bloqueado(S, R.x + dx, R.y, R.z)) R.x += dx;
            if (!bloqueado(S, R.x, R.y + dy, R.z)) R.y += dy;
        }
        var tz = sueloZ(S, R.x, R.y, R.z);
        if (Math.abs(tz - R.z) > .002) R.z += (tz - R.z) * Math.min(1, dt * 12);
        S.walk.position.set(R.x, R.z + EYE, R.y);
        S.walk.rotation.set(-R.pitch, R.yaw, 0);
    }

    /* ------------------------------------------------------------------ capturas y render con IA */
    function captura(S, factor) {
        var eng = S.engine, lvl = eng.getHardwareScalingLevel();
        if (factor && factor !== 1) { eng.setHardwareScalingLevel(lvl / factor); }
        S.scene.render();
        var url = S.cv.toDataURL('image/png');
        if (factor && factor !== 1) { eng.setHardwareScalingLevel(lvl); S.scene.render(); }
        return url;
    }
    function descargar(url, nombre) { var a = doc.createElement('a'); a.href = url; a.download = nombre; doc.body.appendChild(a); a.click(); a.remove(); }
    function nombreBase(S) { return 'render_' + String(S.data.titulo || 'vivienda').toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 30); }
    function reducir(url, ancho) {
        return new Promise(function (ok) {
            var im = new Image();
            im.onload = function () {
                var k = Math.min(1, ancho / im.width), c = doc.createElement('canvas');
                c.width = Math.max(128, Math.min(512, Math.floor(im.width * k / 16) * 16)); c.height = Math.max(128, Math.min(512, Math.floor(im.height * k / 16) * 16));
                c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); var u = c.toDataURL('image/jpeg', .92); u = { url: u, w: c.width, h: c.height }; ok(u);
            };
            im.onerror = function () { ok({ url: url, w: 768, h: 512 }); };
            im.src = url;
        });
    }
    function urlRender() {
        try {
            if (typeof AI_CONFIG !== 'undefined') {
                if (AI_CONFIG.renderUrl) return String(AI_CONFIG.renderUrl).trim();
                if (AI_CONFIG.backendUrl) return String(AI_CONFIG.backendUrl).trim().replace(/\/api\/chat\/?$/, '').replace(/\/$/, '') + '/api/render';
            }
        } catch (e) { }
        return '';
    }
    function tokenSesion() {
        try { if (global.GMAuth && typeof global.GMAuth.token === 'function') return global.GMAuth.token(); } catch (e) { }
        try { if (global.GeoAuth && typeof global.GeoAuth.token === 'function') return global.GeoAuth.token(); } catch (e) { }
        return Promise.resolve(null);
    }
    function promptPorDefecto(S) {
        var n = S.data.N || 2;
        return 'Photorealistic architectural photography of a modern luxury ' + n + '-storey single-family house, white stucco and light grey concrete volumes, dark vertical wood slat cladding, dark textured stone accents, floor-to-ceiling glazing, warm 3000K recessed linear LED strips along the eaves and base, blue hour dusk sky with deep blue gradient, landscaped front garden with mature tree and shrubs, driveway and sidewalk, cinematic but realistic, 8k, sharp details, no people, no text overlays';
    }
    function aBlob(dataUrl) {
        var p = String(dataUrl).split(','), mime = (/data:([^;]+)/.exec(p[0]) || [0, 'image/jpeg'])[1], bin = atob(p[1]), u = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
        return new Blob([u], { type: mime });
    }
    /* si el envío falla, pregunta al Worker qué pasa para decir la causa real */
    function diagnostico(url) {
        var st = url.replace(/\/api\/render\/?$/, '/api/render/status');
        return fetch(st).then(function (r) {
            if (r.status === 404) return 'El Worker responde pero NO tiene /api/render: falta desplegar la versión nueva (en backend/cloudflare-worker ejecuta «npx wrangler deploy»).';
            return r.json().then(function (d) {
                if (!d.enabled) return 'El Worker está actualizado pero no tiene clave de imágenes: ejecuta «npx wrangler secret put OPENAI_API_KEY» (o GEMINI_API_KEY / STABILITY_API_KEY) y vuelve a desplegar.';
                return 'El Worker y la clave (' + (d.providers || []).join(', ') + ') están bien, pero la petición fue cortada: casi seguro el Worker superó su límite de CPU o de tiempo. Revisa «npx wrangler tail» mientras generas el render.';
            }).catch(function () { return 'El Worker respondió algo inesperado en /api/render/status.'; });
        }).catch(function () { return 'No hay conexión con el Worker (' + st.replace(/\/api\/render\/status$/, '') + '). Comprueba la URL en js/config.js, que el Worker esté desplegado y que la dirección de esta página esté en ALLOWED_ORIGINS del worker.js.'; });
    }
    function modal(S, html) {
        var m = S.ov.querySelector('.cxb-modal'); if (m) m.remove();
        m = doc.createElement('div'); m.className = 'cxb-modal'; m.innerHTML = '<div class="cxb-modal-in">' + html + '</div>';
        S.ov.appendChild(m);
        m.addEventListener('click', function (e) { if (e.target === m || e.target.closest('[data-cerrarmodal]')) m.remove(); });
        return m;
    }
    function renderIA(S) {
        var url = urlRender();
        if (!url) { modal(S, '<p>Falta configurar <b>AI_CONFIG.backendUrl</b> en js/config.js.</p><button data-cerrarmodal class="cxb-b">Cerrar</button>'); return; }
        var prompt = String(global.__civixRenderPrompt || promptPorDefecto(S));
        var m = modal(S, '<p class="cxb-cargando">✨ Generando el render fotorrealista… puede tardar entre 20 y 60 segundos.</p>');
        var captura0 = captura(S, 1);
        Promise.all([reducir(captura0, 512), tokenSesion()]).then(function (rr) {
            var r = [rr[0].url, rr[1], rr[0]];
            var h = {}; if (r[1]) h.Authorization = 'Bearer ' + r[1];
            var fd = new FormData();
            fd.append('image', aBlob(r[0]), 'vista.jpg'); fd.append('prompt', prompt);
            fd.append('w', String(r[2].w)); fd.append('h', String(r[2].h));
            return fetch(url, { method: 'POST', headers: h, body: fd });
        }).then(function (resp) { return resp.json().catch(function () { return {}; }).then(function (d) { if (!resp.ok || !d.image) throw new Error(d.error || ('HTTP ' + resp.status)); return d; }); })
            .then(function (d) {
                m.remove();
                var mm = modal(S, '<img class="cxb-res" alt="Render fotorrealista" src="' + d.image + '"><div class="cxb-row"><button class="cxb-b ok" data-dl>⬇ Descargar PNG</button><button class="cxb-b" data-orb>🔄 Volver al 3D y girar</button><button class="cxb-b" data-cerrarmodal>Cerrar</button></div><small>Imagen 2D generada con IA (' + esc(d.provider) + ') a partir de la vista actual: interpreta la maqueta y puede cambiar detalles. El modelo 3D que está detrás es el real: se puede girar y recorrer.</small>');
                mm.querySelector('[data-dl]').addEventListener('click', function () { descargar(d.image, nombreBase(S) + '_ia.png'); });
                mm.querySelector('[data-orb]').addEventListener('click', function () { mm.remove(); if (S.rec) salirRec(S); else vistaPreset(S, 'perspectiva'); });
            }).catch(function (e) {
                var msg = e && e.message ? e.message : String(e);
                var red = (e && e.name === 'TypeError') || /failed to fetch|networkerror|load failed/i.test(msg);
                (red ? diagnostico(url) : Promise.resolve(msg)).then(function (txt) {
                    m.remove();
                    modal(S, '<p><b>No se pudo generar el render.</b></p><p style="max-width:560px;text-align:center">' + esc(txt) + '</p><button data-cerrarmodal class="cxb-b">Cerrar</button>');
                });
            });
    }

    /* ------------------------------------------------------------------ interfaz */
    function estilos() {
        if (doc.getElementById('cxb-css')) return;
        var s = doc.createElement('style'); s.id = 'cxb-css';
        s.textContent = [
            '.cxb{position:fixed;inset:0;z-index:12000;display:flex;flex-direction:column;background:#070b14;color:#e8eef7;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif}',
            '.cxb *{box-sizing:border-box}',
            '.cxb-top{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 16px;background:linear-gradient(180deg,#121a28,#0d1420);border-bottom:1px solid rgba(148,163,184,.18)}',
            '.cxb-top small{display:block;font-size:10px;letter-spacing:.18em;color:#67e8f9;font-weight:600}.cxb-top b{font-size:14px;color:#f1f5f9}',
            '.cxb-acts{display:flex;gap:8px;flex-wrap:wrap}',
            '.cxb button,.cxb select{appearance:none;border:1px solid rgba(148,163,184,.35);background:rgba(15,23,42,.85);color:#e2e8f0;border-radius:10px;padding:8px 12px;font-size:12.5px;cursor:pointer;font-family:inherit}',
            '.cxb button:hover{border-color:#22d3ee}.cxb button.on{background:#0e7490;border-color:#22d3ee;color:#fff}',
            '.cxb-ia{background:linear-gradient(135deg,#7c3aed,#06b6d4)!important;border:none!important;color:#fff!important;font-weight:650}',
            '.cxb-wrap{position:relative;flex:1;min-height:0}.cxb-cv{width:100%;height:100%;display:block;outline:none;touch-action:none}',
            '.cxb-bar{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center;padding:9px 16px;background:#0d1420;border-top:1px solid rgba(148,163,184,.18)}',
            '.cxb-grp{display:flex;gap:6px;align-items:center}.cxb-grp>span{font-size:10px;letter-spacing:.14em;text-transform:uppercase;color:#7dd3fc;margin-right:2px}',
            '.cxb-nota{font-size:11px;color:#94a3b8;padding:0 16px 10px;background:#0d1420}',
            '.cxb-grp.walk{display:none}.cxb.cxb-walk .cxb-grp.walk{display:flex}',
            '.cxb.cxb-walk .orb,.cxb.cxb-walk [data-t=recorrer]{display:none!important}',
            '.cxb-load{position:absolute;inset:0;display:grid;place-items:center;color:#94a3b8;font-size:14px;background:#070b14;z-index:4}',
            '.cxb-pad{position:absolute;left:14px;bottom:128px;display:grid;grid-template-columns:repeat(3,54px);grid-template-rows:repeat(2,54px);gap:6px;z-index:3;touch-action:none;user-select:none}',
            '.cxb-pad button{border-radius:14px;font-size:20px;background:rgba(15,23,42,.72)}',
            '.cxb-pad .f{grid-column:2;grid-row:1}.cxb-pad .b{grid-column:2;grid-row:2}.cxb-pad .l{grid-column:1;grid-row:2}.cxb-pad .r{grid-column:3;grid-row:2}',
            '.cxb-modal{position:absolute;inset:0;z-index:6;display:grid;place-items:center;background:rgba(2,6,14,.82);padding:16px}',
            '.cxb-modal-in{max-width:min(1100px,96vw);max-height:92vh;overflow:auto;background:#0f1726;border:1px solid rgba(148,163,184,.3);border-radius:16px;padding:16px;display:grid;gap:10px;justify-items:center}',
            '.cxb-res{max-width:100%;max-height:72vh;border-radius:10px}.cxb-row{display:flex;gap:8px}.cxb-modal small{color:#94a3b8;font-size:11px;text-align:center}',
            '.cxb-b.ok{background:#0e7490!important;border-color:#22d3ee!important;color:#fff}',
            '.cxb-cargando{animation:cxbp 1.4s ease-in-out infinite}@keyframes cxbp{50%{opacity:.45}}',
            'body.cxb-open{overflow:hidden!important}'
        ].join('\n');
        doc.head.appendChild(s);
    }

    function abrirBabylon(Pl, opts) {
        if (activo) cerrar();
        var data;
        try { data = Base.build(Pl); } catch (e) { return legacyAbrir(Pl, opts); }
        if (!data || !data.opq || !data.opq.length) return legacyAbrir(Pl, opts);
        estilos();
        var N = data.N, ov = doc.createElement('div'); ov.className = 'cxb';
        var vistas = [['perspectiva', 'Perspectiva'], ['fachada', 'Fachada'], ['aerea', 'Aérea'], ['posterior', 'Posterior'], ['lateral', 'Lateral'], ['planta', 'Planta']];
        var pisosOpt = ''; for (var i = 1; i <= N; i++) pisosOpt += '<option value="' + i + '">Hasta el piso ' + i + '</option>';
        pisosOpt += '<option value="' + (N + 1) + '" selected>Edificio completo</option>';
        var irOpt = '<option value="calle">Calle · frente de la vivienda</option>';
        (data.rooms || []).forEach(function (r, ix) { irOpt += '<option value="' + ix + '">Piso ' + r.n + ' · ' + esc(r.nombre) + '</option>'; });
        ov.innerHTML =
            '<div class="cxb-top"><div><small>RENDER 3D · BABYLON</small><b>' + esc(data.titulo) + '</b></div><div class="cxb-acts">' +
            '<button type="button" class="cxb-ia" data-t="ia" title="Convierte la vista actual en una imagen fotorrealista con IA">✨ Render fotorrealista (IA)</button>' +
            '<button type="button" data-t="png">⬇ PNG</button><button type="button" data-t="cerrar">✕ Cerrar</button></div></div>' +
            '<div class="cxb-wrap"><canvas class="cxb-cv" tabindex="0"></canvas><div class="cxb-load">Cargando motor 3D…</div></div>' +
            '<div class="cxb-bar"><div class="cxb-grp orb"><span>Vista</span>' + vistas.map(function (v) { return '<button type="button" data-v="' + v[0] + '">' + v[1] + '</button>'; }).join('') + '</div>' +
            '<div class="cxb-grp"><span>Hora</span><button type="button" data-h="dia">Día</button><button type="button" data-h="azul" class="on">Hora azul</button><button type="button" data-h="noche">Noche</button></div>' +
            '<div class="cxb-grp orb"><span>Pisos</span><select data-s="pisos">' + pisosOpt + '</select></div>' +
            '<div class="cxb-grp walk"><span>Ir a</span><select data-s="ir">' + irOpt + '</select><button type="button" data-t="orbitar">↩ Vista aérea</button></div>' +
            '<div class="cxb-grp"><button type="button" data-t="recorrer" class="on">🚶 Recorrer por dentro</button><button type="button" data-t="calidad" title="Cambia entre resolución normal y alta">Calidad: alta</button></div></div>' +
            '<div class="cxb-nota" data-nota>Maqueta del anteproyecto con acabados genéricos: arrastra para orbitar, rueda para acercar, clic derecho para desplazar. El botón ✨ la convierte en imagen fotorrealista con IA.</div>';
        doc.body.appendChild(ov); doc.body.classList.add('cxb-open');
        var S = { ov: ov, cv: ov.querySelector('canvas'), off: [], calidad: 1 };
        activo = S;

        function fallar(e) {
            try { if (global.console) console.warn('Civix 3D Babylon:', e); } catch (x) { }
            if (activo === S) { cerrar(); }
            legacyAbrir(Pl, opts);
        }
        cargarBabylon().then(function () {
            if (activo !== S) return;
            construir(S, data);
            ov.querySelector('.cxb-load').remove();
            conectar(S);
            if (opts && opts.recorrer) entrarRec(S);
        }).catch(fallar);
        return true;
    }

    function on(S, t, ev, fn, o) { t.addEventListener(ev, fn, o); S.off.push(function () { t.removeEventListener(ev, fn, o); }); }
    function conectar(S) {
        var ov = S.ov, cv = S.cv, drag = null;
        on(S, global, 'resize', function () { try { S.engine.resize(); } catch (e) { } });
        setTimeout(function () { try { S.engine.resize(); } catch (e) { } }, 60);
        on(S, ov, 'click', function (e) {
            var b = e.target.closest('button'); if (!b) return;
            var v = b.getAttribute('data-v'), h = b.getAttribute('data-h'), t = b.getAttribute('data-t');
            if (v) { vistaPreset(S, v); return; }
            if (h) { aplicarHora(S, h); return; }
            if (t === 'cerrar') cerrar();
            else if (t === 'png') descargar(captura(S, 2), nombreBase(S) + '.png');
            else if (t === 'ia') renderIA(S);
            else if (t === 'recorrer') entrarRec(S);
            else if (t === 'orbitar') salirRec(S);
            else if (t === 'calidad') {
                S.calidad = S.calidad ? 0 : 1;
                S.engine.setHardwareScalingLevel(S.calidad ? 1 / Math.min(global.devicePixelRatio || 1, 2) : 1.4);
                b.textContent = 'Calidad: ' + (S.calidad ? 'alta' : 'normal');
            }
        });
        on(S, ov, 'change', function (e) {
            var q = e.target.closest('[data-s="ir"]'); if (q) { irAmbiente(S, q.value); return; }
            var s = e.target.closest('[data-s="pisos"]'); if (s) { S.maxPiso = +s.value; aplicarPisos(S); }
        });
        /* mirar con el puntero en el recorrido (en la vista aérea lo hace Babylon) */
        on(S, cv, 'pointerdown', function (e) { if (S.rec) { drag = { x: e.clientX, y: e.clientY }; try { cv.setPointerCapture(e.pointerId); } catch (x) { } } });
        on(S, cv, 'pointermove', function (e) {
            if (!S.rec || !drag) return;
            S.rec.yaw += (e.clientX - drag.x) * .005; S.rec.pitch = Math.max(-1.25, Math.min(1.25, S.rec.pitch - (e.clientY - drag.y) * .005));
            drag.x = e.clientX; drag.y = e.clientY;
        });
        on(S, cv, 'pointerup', function () { drag = null; }); on(S, cv, 'pointercancel', function () { drag = null; });
        on(S, global, 'keydown', function (e) {
            if (e.key === 'Escape') { if (S.rec) salirRec(S); else cerrar(); return; }
            if (!S.rec) return;
            var k = String(e.key).toLowerCase();
            if (k === 'shift' || /^(w|a|s|d|arrowup|arrowdown|arrowleft|arrowright)$/.test(k)) { S.rec.keys[k] = true; if (k.indexOf('arrow') === 0) e.preventDefault(); }
        });
        on(S, global, 'keyup', function (e) { if (S.rec) delete S.rec.keys[String(e.key).toLowerCase()]; });
        on(S, global, 'blur', function () { if (S.rec) S.rec.keys = {}; });
        vistaPreset(S, 'perspectiva');
    }

    function cerrar() {
        var S = activo; if (!S) { try { legacyCerrar(); } catch (e) { } return; }
        activo = null;
        try { S.off.forEach(function (f) { f(); }); } catch (e) { }
        try { if (S.engine) { S.engine.stopRenderLoop(); S.scene.dispose(); S.engine.dispose(); } } catch (e) { }
        try { S.ov.remove(); } catch (e) { }
        doc.body.classList.remove('cxb-open');
    }

    /* ------------------------------------------------------------------ API: reemplaza al visor anterior */
    Base.abrirLegacy = legacyAbrir;
    Base.abrir = function (Pl, opts) { try { return abrirBabylon(Pl, opts); } catch (e) { try { cerrar(); } catch (x) { } return legacyAbrir(Pl, opts); } };
    Base.cerrar = cerrar;
    Base.estado = function () { return activo || (legacyEstado && legacyEstado()); };
    Base.__babylon = true;
})(typeof window !== 'undefined' ? window : this);
