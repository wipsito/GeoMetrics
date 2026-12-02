// =========================================
// GeoMetrics — Aula (login, docente, estudiante)
// Datos en localStorage del navegador
// =========================================

var AULA_KEYS = {
    users: 'geometrics_users',
    session: 'geometrics_session',
    tareas: 'geometrics_tareas',
    presentaciones: 'geometrics_presentaciones',
    entregas: 'geometrics_entregas',
    notificaciones: 'geometrics_notificaciones',
    docentesExtra: 'geometrics_docentes_extra',
    admins: 'geometrics_admins',
    quices: 'geometrics_quices'
};

/** Versión de esquema: al cambiar, limpia datos no oficiales y fuerza re-registro */
var GEOMETRICS_DB_VERSION = 4;
(function migrarBaseDatosGeoMetrics() {
    try {
        var v = parseInt(localStorage.getItem('geometrics_db_version') || '0', 10);
        if (v < GEOMETRICS_DB_VERSION) {
            // Limpieza completa de datos locales (usuarios, sesión, quices, entregas, chats…)
            var keys = [];
            for (var i = 0; i < localStorage.length; i++) {
                var k = localStorage.key(i);
                if (k && (k.indexOf('geometrics_') === 0 || k.indexOf('aula_') === 0 || k.indexOf('gm_') === 0)) {
                    keys.push(k);
                }
            }
            keys.forEach(function (k) { localStorage.removeItem(k); });
            localStorage.setItem('geometrics_db_version', String(GEOMETRICS_DB_VERSION));
            console.info('[GeoMetrics] Base de datos reiniciada (v' + GEOMETRICS_DB_VERSION + '). Solo correos oficiales @unipamplona.edu.co.');
        }
    } catch (e) {}
})();


/** Superadministrador fijo de la aplicación */

var AULA_SUPER_ADMIN = 'andres.enriquezval@unipamplona.edu.co';

/** Confirmación con modal propio (sustituye window.confirm) */
function gmConfirm(mensaje, opts) {
    opts = opts || {};
    return new Promise(function (resolve) {
        var modal = document.getElementById('gmConfirmModal');
        var msg = document.getElementById('gmConfirmMsg');
        var title = document.getElementById('gmConfirmTitle');
        var btnOk = document.getElementById('gmConfirmOk');
        var btnCancel = document.getElementById('gmConfirmCancel');
        if (!modal || !msg || !btnOk || !btnCancel) {
            resolve(window.confirm(mensaje));
            return;
        }
        if (title) title.textContent = opts.titulo || 'Confirmar acción';
        msg.textContent = mensaje || '¿Estás seguro?';
        btnOk.textContent = opts.okTexto || 'Eliminar';
        btnCancel.textContent = opts.cancelTexto || 'Cancelar';
        modal.hidden = false;
        function close(val) {
            modal.hidden = true;
            btnOk.onclick = null;
            btnCancel.onclick = null;
            modal.onclick = null;
            document.removeEventListener('keydown', onKey);
            resolve(!!val);
        }
        function onKey(e) {
            if (e.key === 'Escape') close(false);
            if (e.key === 'Enter') close(true);
        }
        btnOk.onclick = function () { close(true); };
        btnCancel.onclick = function () { close(false); };
        modal.onclick = function (e) { if (e.target === modal) close(false); };
        document.addEventListener('keydown', onKey);
        setTimeout(function () { try { btnCancel.focus(); } catch (e) {} }, 30);
    });
}

/** Género del usuario: 'mujer' | 'hombre' | '' */
function aulaGeneroUsuario(user) {
    if (!user) return '';
    var g = String(user.genero || user.sexo || '').toLowerCase().trim();
    if (g === 'mujer' || g === 'femenino' || g === 'f' || g === 'female') return 'mujer';
    if (g === 'hombre' || g === 'masculino' || g === 'm' || g === 'male') return 'hombre';
    return '';
}

/** Saludo del menú según rol y género */
function aulaTextoSaludo(user) {
    if (!user) return 'Bienvenido';
    var nombre = (user.nombre || user.nombres || '').trim();
    // Solo primer nombre compuesto razonable
    var corto = nombre.split(/\s+/).slice(0, 2).join(' ');
    var g = aulaGeneroUsuario(user);
    var esDoc = user.rol === 'docente';
    if (g === 'mujer') {
        return esDoc
            ? ('Bienvenida Ingeniera ' + corto)
            : ('Bienvenida futura Ingeniera ' + corto);
    }
    if (g === 'hombre') {
        return esDoc
            ? ('Bienvenido Ingeniero ' + corto)
            : ('Bienvenido futuro Ingeniero ' + corto);
    }
    // Sin género definido
    return esDoc
        ? ('Bienvenido/a ' + corto)
        : ('Bienvenido/a ' + corto);
}

/** Texto de bienvenida de Civix según género */
function aulaTextoCivixHola(user) {
    var g = aulaGeneroUsuario(user);
    var nombre = '';
    if (user) {
        nombre = (user.nombres || user.nombre || '').trim().split(/\s+/)[0] || '';
    }
    var hola = nombre ? ('¡Hola, ' + nombre + '!') : '¡Hola!';
    if (g === 'mujer') {
        return hola + ' Soy <strong>Civix</strong>. Pregúntame sobre suelos, materiales, diseño estructural o adjunta un archivo. Estoy aquí para acompañarte, futura ingeniera.';
    }
    if (g === 'hombre') {
        return hola + ' Soy <strong>Civix</strong>. Pregúntame sobre suelos, materiales, diseño estructural o adjunta un archivo. Estoy aquí para acompañarte, futuro ingeniero.';
    }
    return hola + ' Soy <strong>Civix</strong>. Pregúntame sobre suelos, materiales, diseño estructural o adjunta un archivo con el clip para corregir errores.';
}


function aulaLoad(key, fallback) {
    try {
        var raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : (fallback || []);
    } catch (e) {
        return fallback || [];
    }
}

function aulaSave(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
    // Subir a Firebase lo compartido entre dispositivos
    try {
        if (window.GeoCloud && GeoCloud.isOn()) {
            if (key === 'geometrics_users') GeoCloud.syncUpUsers();
            else if (key === 'geometrics_docentes_extra') GeoCloud.pushDocentesExtra(value);
            else if (key === 'geometrics_admins') GeoCloud.pushAdmins(value);
            else if (key === 'geometrics_tareas' && GeoCloud.pushTareas) GeoCloud.pushTareas(value);
            else if (key === 'geometrics_presentaciones' && GeoCloud.pushPresentaciones) GeoCloud.pushPresentaciones(value);
            else if (key === 'geometrics_entregas' && GeoCloud.pushEntregas) GeoCloud.pushEntregas(value);
            else if (key === 'geometrics_quices' && GeoCloud.pushQuices) GeoCloud.pushQuices(value);
        }
    } catch (e) {}
}

/* ---------- Usuarios compartidos en la nube ---------- */
function aulaAvisoNube(msg) {
    try {
        var n = document.getElementById('aulaAvisoNube');
        if (!n) {
            n = document.createElement('div'); n.id = 'aulaAvisoNube';
            n.style.cssText = 'position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:100000;max-width:90vw;padding:12px 18px;border-radius:12px;background:#7f1d1d;color:#fff;font:600 14px/1.4 system-ui,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.45)';
            document.body.appendChild(n);
        }
        n.textContent = msg; n.style.display = 'block';
        clearTimeout(n._t); n._t = setTimeout(function () { n.style.display = 'none'; }, 9000);
    } catch (e) {}
}
/* Sube el usuario y avisa si la base de datos lo rechazó (reglas, conexión…) */
function aulaConfirmarNube(user) {
    if (!(window.GeoCloud && GeoCloud.isOn && GeoCloud.isOn() && user)) return;
    GeoCloud.pushUser(user).then(function (ok) {
        if (!ok) aulaAvisoNube('Tu cuenta se creó en este equipo, pero no se pudo guardar en la base de datos. Revisa la conexión o las reglas de Firebase.');
    });
}
/* Antes de validar correo/contraseña o duplicados, trae los usuarios de la nube */
function aulaSubmitConNube(fn) {
    return function (e) {
        if (e && e.preventDefault) e.preventDefault();
        var self = this, run = function () { fn.call(self, e); };
        if (window.GeoCloud && GeoCloud.isOn && GeoCloud.isOn() && GeoCloud.pullUsersAndApply) GeoCloud.pullUsersAndApply().then(run, run);
        else run();
    };
}
/* Cuando llega un usuario nuevo desde otro equipo, se refrescan los paneles docente/estudiante */
(function () {
    var t = null;
    window.addEventListener('geometrics-users-updated', function () {
        clearTimeout(t);
        t = setTimeout(function () {
            try {
                var vis = function (id) { var n = document.getElementById(id); return n && n.offsetParent !== null; };
                if (vis('listaEstudiantes') && typeof aulaRenderEstudiantes === 'function') aulaRenderEstudiantes();
                if (vis('listaIntegrantes') && typeof aulaRenderIntegrantes === 'function') aulaRenderIntegrantes();
                if (typeof aulaActualizarResumenDocente === 'function' && aulaGetSession && aulaGetSession()) aulaActualizarResumenDocente();
                if (window.DocenteDashboard && DocenteDashboard.refresh) DocenteDashboard.refresh();
            } catch (e) { console.warn('refresco de usuarios', e); }
        }, 350);
    });
})();

function aulaUid() {
    return 'id_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
}

function aulaSeed() {
    var users = aulaLoad(AULA_KEYS.users, null);
    if (!users || !Array.isArray(users)) users = [];
    // Solo correos oficiales @unipamplona.edu.co; eliminar perfiles demo
    var dom = (typeof aulaDominio === 'function' ? aulaDominio() : 'unipamplona.edu.co').toLowerCase();
    users = users.filter(function (u) {
        var em = String((u && u.email) || '').toLowerCase();
        if (!em.endsWith('@' + dom)) return false;
        // Sin cuentas demo
        if (em.indexOf('demo') >= 0 || em.indexOf('test') >= 0) return false;
        if (u && (u.id === 'doc_demo' || u.grupo === 'DEMO')) return false;
        return true;
    });
    aulaSave(AULA_KEYS.users, users);
    // Superadmin por correo (Andrés); la cuenta la crea él al registrarse como estudiante
    try {
        if (typeof aulaAdminsLoad === 'function' && typeof aulaAdminsSave === 'function') {
            var ads = aulaAdminsLoad();
            aulaAdminsSave(ads);
        } else {
            var adm = aulaLoad(AULA_KEYS.admins || 'geometrics_admins', []);
            var superE = 'andres.enriquezval@unipamplona.edu.co';
            if (!Array.isArray(adm)) adm = [];
            if (adm.map(function(x){return String(x).toLowerCase();}).indexOf(superE) < 0) adm.unshift(superE);
            aulaSave(AULA_KEYS.admins || 'geometrics_admins', adm);
        }
    } catch (e) {}
}

function aulaLimpiarTodosLosResultados() {
    try {
        var keys = [];
        for (var i = 0; i < localStorage.length; i++) {
            var k = localStorage.key(i);
            if (k && k.indexOf('geometrics_historial') === 0) keys.push(k);
        }
        keys.forEach(function(k) { localStorage.removeItem(k); });
    } catch (e) {}
}



/** Nombre para UI: nunca devolver correo. */
function aulaNombreVisible(user) {
    if (!user) return 'Usuario';
    function bad(s) { return !s || String(s).indexOf('@') >= 0; }
    var pref = (user.preferenciaNombre || user.nombrePreferido || '').trim();
    if (!bad(pref)) return pref;
    var full = ((user.nombres || '') + ' ' + (user.apellidos || '')).trim();
    if (!bad(full)) return full;
    var nom = (user.nombre || '').trim();
    if (!bad(nom)) return nom;
    var email = String(user.email || '');
    if (email.indexOf('@') > 0) {
        var local = email.split('@')[0].replace(/[._]+/g, ' ').trim();
        if (local) return local.replace(/\b\w/g, function (c) { return c.toUpperCase(); });
    }
    return user.rol === 'docente' ? 'Docente' : 'Estudiante';
}

function aulaGetSession() {
    try {
        // sessionStorage: sobrevive F5, se borra al cerrar la pestaña/ventana
        var raw = sessionStorage.getItem(AULA_KEYS.session);
        if (!raw) {
            // migración puntual desde localStorage (solo si hay marca de pestaña activa)
            try {
                if (sessionStorage.getItem('geometrics_tab_alive') === '1') {
                    raw = localStorage.getItem(AULA_KEYS.session);
                }
            } catch (e2) {}
        }
        return raw ? JSON.parse(raw) : null;
    } catch (e) {
        return null;
    }
}

function aulaSetSession(user) {
    try {
        /* Aislamiento entre cuentas: si cambia el usuario (o se cierra sesión) se borra el estado en memoria de la sesión anterior */
        var prevMail = '';
        try { prevMail = sessionStorage.getItem('geometrics_prev_user') || ''; } catch (eP) {}
        var newMail = user && user.email ? String(user.email).trim().toLowerCase() : '';
        if (!user || (prevMail && prevMail !== newMail)) {
            try { if (typeof civixResetearEstado === 'function') civixResetearEstado(); } catch (eR) {}
            try { sessionStorage.removeItem('geometrics_last_pantalla'); } catch (eL) {}
        }
        try { if (newMail) sessionStorage.setItem('geometrics_prev_user', newMail); else sessionStorage.removeItem('geometrics_prev_user'); } catch (eS) {}
        if (!user) {
            sessionStorage.removeItem(AULA_KEYS.session);
            try { localStorage.removeItem(AULA_KEYS.session); } catch (e0) {}
            return;
        }
        var payload = JSON.stringify({
            id: user.id,
            nombre: user.nombre,
            email: user.email,
            rol: user.rol,
            codigo: user.codigo || '',
            materia: user.materia || '',
            grupo: user.grupo || '',
            materias: user.materias || [],
            foto: user.foto || ''
        });
        sessionStorage.setItem(AULA_KEYS.session, payload);
        sessionStorage.setItem('geometrics_tab_alive', '1');
        // no persistir sesión en localStorage → cerrar pestaña = fin de sesión
        try { localStorage.removeItem(AULA_KEYS.session); } catch (e1) {}
    } catch (e) {
        console.warn('aulaSetSession', e);
    }
}

function aulaRequireSession() {
    var s = aulaGetSession();
    if (!s) {
        if (typeof mostrarPantalla === 'function') mostrarPantalla('inicio');
        return null;
    }
    return s;
}

function aulaReadFileAsDataURL(file, maxBytes) {
    return new Promise(function(resolve, reject) {
        if (!file) return reject(new Error('Selecciona un archivo'));
        var max = maxBytes || (100 * 1024 * 1024);
        if (file.size > max) {
            return reject(new Error('El archivo supera el tamaño máximo permitido (100 MB).'));
        }
        var reader = new FileReader();
        reader.onload = function() { resolve({ name: file.name, type: file.type || 'application/octet-stream', data: reader.result, size: file.size }); };
        reader.onerror = function() { reject(new Error('No se pudo leer el archivo')); };
        reader.readAsDataURL(file);
    });
}

/** IndexedDB para archivos grandes (entregas / presentaciones). localStorage solo guarda metadatos. */
var AULA_IDB_NAME = 'geometrics_files_v1';
var AULA_IDB_STORE = 'files';

function aulaIdbOpen() {
    return new Promise(function(resolve, reject) {
        if (!window.indexedDB) return reject(new Error('Este navegador no soporta IndexedDB'));
        var req = indexedDB.open(AULA_IDB_NAME, 1);
        req.onupgradeneeded = function() {
            var db = req.result;
            if (!db.objectStoreNames.contains(AULA_IDB_STORE)) {
                db.createObjectStore(AULA_IDB_STORE, { keyPath: 'id' });
            }
        };
        req.onsuccess = function() { resolve(req.result); };
        req.onerror = function() { reject(req.error || new Error('No se pudo abrir IndexedDB')); };
    });
}

function aulaIdbPut(id, record) {
    return aulaIdbOpen().then(function(db) {
        return new Promise(function(resolve, reject) {
            var tx = db.transaction(AULA_IDB_STORE, 'readwrite');
            tx.oncomplete = function() { resolve(id); };
            tx.onerror = function() { reject(tx.error); };
            tx.objectStore(AULA_IDB_STORE).put(Object.assign({ id: id }, record));
        });
    });
}

function aulaIdbGet(id) {
    return aulaIdbOpen().then(function(db) {
        return new Promise(function(resolve, reject) {
            var tx = db.transaction(AULA_IDB_STORE, 'readonly');
            var req = tx.objectStore(AULA_IDB_STORE).get(id);
            req.onsuccess = function() { resolve(req.result || null); };
            req.onerror = function() { reject(req.error); };
        });
    });
}

function aulaIdbDelete(id) {
    return aulaIdbOpen().then(function(db) {
        return new Promise(function(resolve, reject) {
            var tx = db.transaction(AULA_IDB_STORE, 'readwrite');
            tx.oncomplete = function() { resolve(); };
            tx.onerror = function() { reject(tx.error); };
            tx.objectStore(AULA_IDB_STORE).delete(id);
        });
    }).catch(function() {});
}

/** Guarda archivo grande en IDB; devuelve referencia liviana para localStorage/Firebase meta. */
function aulaGuardarArchivoGrande(fileObj) {
    var id = 'file_' + Date.now() + '_' + Math.random().toString(36).slice(2, 10);
    return aulaIdbPut(id, {
        name: fileObj.name,
        type: fileObj.type,
        size: fileObj.size,
        data: fileObj.data,
        created: new Date().toISOString()
    }).then(function() {
        return {
            id: id,
            name: fileObj.name,
            type: fileObj.type,
            size: fileObj.size,
            // Marca de referencia (no embeber base64 en localStorage)
            storage: 'idb',
            dataRef: id
        };
    });
}

/* Guarda en IndexedDB con tiempo límite; si el navegador lo bloquea (p. ej. abriendo index.html como archivo local)
   usa localStorage para archivos pequeños y, si no cabe, avisa con un mensaje claro. */
function aulaGuardarArchivoSeguro(fileObj) {
    var limite = new Promise(function (_, reject) { setTimeout(function () { reject(new Error('timeout-idb')); }, 6000); });
    return Promise.race([aulaGuardarArchivoGrande(fileObj), limite]).catch(function (e) {
        console.warn('IndexedDB no disponible, se usa localStorage', e);
        if (fileObj.data && fileObj.data.length <= 3500000) {
            return { name: fileObj.name, type: fileObj.type, size: fileObj.size, data: fileObj.data };
        }
        throw new Error('Tu navegador bloqueó el almacenamiento de archivos grandes. Abre la página con iniciar.bat (servidor local) o sube un archivo de menos de 2 MB.');
    });
}

function aulaResolverUrlArchivo(entregaOFile) {
    return new Promise(function(resolve) {
        if (!entregaOFile) return resolve(null);
        // Compat: entregas antiguas con data URL completo
        if (entregaOFile.data && String(entregaOFile.data).indexOf('data:') === 0) {
            return resolve(entregaOFile.data);
        }
        var ref = entregaOFile.dataRef || entregaOFile.fileRef ||
            (entregaOFile.storage === 'idb' ? entregaOFile.id : null);
        if (!ref) return resolve(entregaOFile.data || null);
        aulaIdbGet(ref).then(function(rec) {
            resolve(rec && rec.data ? rec.data : null);
        }).catch(function() { resolve(null); });
    });
}

function aulaFormatDate(iso) {
    if (!iso) return '—';
    try {
        return new Date(iso).toLocaleString('es-CO');
    } catch (e) {
        return iso;
    }
}


function aulaEsc(s) {
    return String(s == null ? '' : s)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

/** Config institucional */
function aulaDominio() {
    return (typeof AULA_CONFIG !== 'undefined' && AULA_CONFIG.dominio)
        ? AULA_CONFIG.dominio
        : 'unipamplona.edu.co';
}

function aulaDocentesBase() {
    return (typeof AULA_CONFIG !== 'undefined' && AULA_CONFIG.docentes)
        ? AULA_CONFIG.docentes.map(function(e) { return String(e).toLowerCase(); })
        : [];
}
function aulaDocentesExtraLoad() {
    var list = aulaLoad(AULA_KEYS.docentesExtra, []);
    return Array.isArray(list) ? list : [];
}
function aulaDocentesExtraSave(list) {
    aulaSave(AULA_KEYS.docentesExtra, list);
}
/** Lista completa de correos docentes (config + panel admin) */
function aulaDocentesLista() {
    var set = {};
    aulaDocentesBase().forEach(function(e) { set[aulaNormalizarEmail(e)] = true; });
    aulaDocentesExtraLoad().forEach(function(item) {
        var e = typeof item === 'string' ? item : (item && item.email);
        if (e) set[aulaNormalizarEmail(e)] = true;
    });
    // Usuarios con rol docente también
    aulaLoad(AULA_KEYS.users, []).forEach(function(u) {
        if (u && u.rol === 'docente' && u.email) set[aulaNormalizarEmail(u.email)] = true;
    });
    return Object.keys(set);
}
function aulaAdminsLoad() {
    try {
        var list = aulaLoad(AULA_KEYS.admins || 'geometrics_admins', []);
        if (!Array.isArray(list)) list = [];
        var superE = aulaNormalizarEmail(typeof AULA_SUPER_ADMIN !== 'undefined' ? AULA_SUPER_ADMIN : 'andres.enriquezval@unipamplona.edu.co');
        if (list.indexOf(superE) < 0) list.unshift(superE);
        return list.map(aulaNormalizarEmail);
    } catch (e) {
        return ['andres.enriquezval@unipamplona.edu.co'];
    }
}
function aulaAdminsSave(list) {
    var superE = aulaNormalizarEmail(AULA_SUPER_ADMIN);
    list = (list || []).map(aulaNormalizarEmail).filter(Boolean);
    if (list.indexOf(superE) < 0) list.unshift(superE);
    // unique
    var seen = {}, out = [];
    list.forEach(function(e) { if (!seen[e]) { seen[e] = true; out.push(e); } });
    aulaSave(AULA_KEYS.admins, out);
    // Forzar sincronización inmediata a Firebase (además del hook de aulaSave)
    try {
        if (window.GeoCloud && GeoCloud.isOn && GeoCloud.isOn() && typeof GeoCloud.pushAdmins === 'function') {
            GeoCloud.pushAdmins(out).then(function (ok) {
                if (ok) console.info('[GeoMetrics] Admins sincronizados en Firebase:', out.length);
                else console.warn('[GeoMetrics] No se pudo confirmar push de admins');
            }).catch(function (err) {
                console.warn('[GeoMetrics] Error subiendo admins a Firebase', err);
            });
        }
    } catch (ePush) {
        console.warn('[GeoMetrics] pushAdmins', ePush);
    }
}
function aulaEsAdminEmail(email) {
    try {
        email = aulaNormalizarEmail(email);
        if (!email) return false;
        var superE = aulaNormalizarEmail(typeof AULA_SUPER_ADMIN !== 'undefined' ? AULA_SUPER_ADMIN : 'andres.enriquezval@unipamplona.edu.co');
        if (email === superE) return true;
        return aulaAdminsLoad().indexOf(email) >= 0;
    } catch (e) { return false; }
}

function aulaNormalizarEmail(email) {
    return String(email || '').trim().toLowerCase();
}

function aulaEmailInstitucional(email) {
    return aulaNormalizarEmail(email).endsWith('@' + aulaDominio());
}

function aulaNombreDesdeEmail(email) {
    var local = aulaNormalizarEmail(email).split('@')[0] || '';
    local = local.replace(/[0-9]+$/g, '').replace(/[._+\-]+/g, ' ').trim();
    if (!local) return '';
    return local.split(/\s+/).map(function(part) {
        return part ? part.charAt(0).toUpperCase() + part.slice(1).toLowerCase() : '';
    }).join(' ');
}

function aulaIniciales(nombre) {
    var parts = String(nombre || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '?';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function aulaEsDocenteEmail(email) {
    email = aulaNormalizarEmail(email);
    if (!email) return false;
    // Superadmin también puede operar como docente si quiere panel docente
    if (aulaEsAdminEmail(email) && email === aulaNormalizarEmail(AULA_SUPER_ADMIN)) {
        /* no fuerza docente; solo lista */
    }
    return aulaDocentesLista().indexOf(email) >= 0;
}


function aulaPerfilKey(email) {
    return 'geometrics_perfil_' + aulaNormalizarEmail(email);
}

function aulaGetPerfil(email) {
    try {
        return JSON.parse(localStorage.getItem(aulaPerfilKey(email)) || 'null');
    } catch (e) {
        return null;
    }
}

function aulaSavePerfil(email, perfil) {
    try {
        localStorage.setItem(aulaPerfilKey(email), JSON.stringify(perfil || {}));
    } catch (e) {}
}

function aulaNormGrupo(g) {
    return String(g || '').trim().toLowerCase().replace(/^grupo\s+/i, '');
}



function aulaUsuarioCompleto(user) {
    if (!user) return user;
    var users = aulaLoad(AULA_KEYS.users, []);
    var full = users.find(function(u) {
        return (user.id && u.id === user.id) || (user.email && u.email === user.email);
    });
    if (!full) return user;
    // Fusionar datos frescos (materias, foto, etc.)
    var merged = Object.assign({}, full);
    // session no necesita password
    delete merged.password;
    return merged;
}

function aulaMateriasUsuario(user) {
    if (!user) return [];
    if (user.materias && user.materias.length) return user.materias;
    if (user.materia) return [{ nombre: user.materia, grupo: user.grupo || '' }];
    return [];
}

function aulaNombresMaterias(user) {
    return aulaMateriasUsuario(user).map(function(m) { return m.nombre; });
}

function aulaGrupoDeMateria(user, materia) {
    var list = aulaMateriasUsuario(user);
    for (var i = 0; i < list.length; i++) {
        if (list[i].nombre === materia) return list[i].grupo || '';
    }
    return user && user.grupo ? user.grupo : '';
}

function aulaUsuarioCoincideMateriaGrupo(user, materia, grupo) {
    var list = aulaMateriasUsuario(user);
    if (!list.length) return false;
    var gFiltro = String(grupo || '').trim().toUpperCase();
    return list.some(function(m) {
        var okMat = !materia || m.nombre === materia;
        if (!okMat) return false;
        if (!gFiltro) return true;
        var gruposUser = (m.grupos && m.grupos.length) ? m.grupos : aulaParseGrupos(m.grupo);
        if (!gruposUser.length) {
            // un solo grupo en campo plano
            var g = String(m.grupo || '').trim().toUpperCase();
            return !g || g === gFiltro || g.split(/[,;]/).map(function(x){return x.trim();}).indexOf(gFiltro) >= 0;
        }
        return gruposUser.some(function(g) {
            return String(g).trim().toUpperCase() === gFiltro;
        });
    });
}

function aulaSetAvatarEl(el, user, fallbackText) {
    if (!el) return;
    var color = (user && user.avatarColor) || '#3B82F6';
    try {
        el.style.boxShadow = '0 0 0 2px ' + color;
        el.style.borderColor = color;
    } catch (e) {}
    if (user && user.foto) {
        el.classList.add('con-foto');
        el.style.backgroundImage = 'url(' + user.foto + ')';
        el.textContent = '';
    } else {
        el.classList.remove('con-foto');
        el.style.backgroundImage = '';
        el.style.backgroundColor = color;
        el.textContent = fallbackText || (user ? aulaIniciales(user.nombre) : '?');
    }
}

function aulaNormMateria(t) {
    return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

/* ¿el usuario puede ver esta materia? (docentes: todas; estudiantes: solo las marcadas al registrarse) */
function aulaUsuarioTieneMateria(user, nombre) {
    user = user || aulaGetSession();
    if (!user) return true;
    if (user.rol === 'docente' || user.rol === 'admin') return true;
    /* administradores: ven todas las materias aunque no las hayan registrado (control de diseño) */
    try { if (typeof aulaEsAdminEmail === 'function' && aulaEsAdminEmail(user.email)) return true; } catch (e) { }
    var n = aulaNormMateria(nombre);
    return aulaNombresMaterias(user).some(function(m) { return aulaNormMateria(m) === n; });
}

function aulaActualizarMenuMaterias(user) {
    user = user || aulaGetSession();
    if (user && typeof aulaUsuarioCompleto === 'function') { try { user = aulaUsuarioCompleto(user) || user; } catch (e) {} }
    var cards = document.querySelectorAll('.menu-card[data-materia]');
    cards.forEach(function(c) {
        var visible = !user || aulaUsuarioTieneMateria(user, c.getAttribute('data-materia'));
        /* !important: el rediseño del menú fija display:flex!important y un display:none normal no lo vencía */
        if (visible) { c.removeAttribute('hidden'); c.style.removeProperty('display'); }
        else { c.setAttribute('hidden', ''); c.style.setProperty('display', 'none', 'important'); }
    });
}

/* el menú se vuelve a filtrar cada vez que se muestra o se rehace (login, cambio de usuario, rediseño) */
(function() {
    function reaplicar() { try { aulaActualizarMenuMaterias(); } catch (e) {} }
    function iniciar() {
        var menu = document.getElementById('pantallaMenu');
        if (!menu) return;
        reaplicar();
        new MutationObserver(function(muts) {
            for (var i = 0; i < muts.length; i++) {
                var m = muts[i];
                if (m.type === 'attributes' && m.target === menu) { reaplicar(); return; }
                if (m.type === 'childList' && m.addedNodes.length) { reaplicar(); return; }
            }
        }).observe(menu, { attributes: true, attributeFilter: ['style', 'class', 'hidden'], childList: true, subtree: true });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();

function aulaNombresAleatorios() {
    var nombres = ['Andrés Felipe', 'Camila Andrea', 'Juan Pablo', 'María José', 'Santiago', 'Valentina', 'Diego Alejandro', 'Laura Sofía', 'Carlos Andrés', 'Isabella'];
    var apellidos = ['Enríquez Valbuena', 'García López', 'Martínez Ríos', 'Pérez Gómez', 'Rodríguez Díaz', 'Sánchez Torres', 'Ramírez Cruz', 'Hernández Mora', 'Jiménez Ruiz', 'Castro Peña'];
    var n = nombres[Math.floor(Math.random() * nombres.length)];
    var a = apellidos[Math.floor(Math.random() * apellidos.length)];
    var rn = document.getElementById('regNombres');
    var ra = document.getElementById('regApellidos');
    if (rn) rn.placeholder = 'Ej. ' + n;
    if (ra) ra.placeholder = 'Ej. ' + a;
}


function aulaActualizarIdentidadLogin() {
    var email = aulaNormalizarEmail((document.getElementById('loginEmail') || {}).value);
    var box = document.getElementById('loginIdentidad');
    var nom = document.getElementById('loginNombreDetectado');
    var rol = document.getElementById('loginRolDetectado');
    var av = document.getElementById('loginAvatar');
    if (!box || !nom) return;

    if (!email || email.indexOf('@') < 0) {
        box.hidden = true;
        return;
    }
    box.hidden = false;

    var users = aulaLoad(AULA_KEYS.users, []);
    var existing = users.find(function(u) { return u.email === email; });
    var nombre = (existing && existing.nombre) ? existing.nombre : (aulaNombreDesdeEmail(email) || email);
    nom.textContent = nombre;
    av.textContent = aulaIniciales(nombre);
    /* foto de perfil cargada por el usuario (la misma del menú y del aula); si no tiene, se ven sus iniciales */
    var foto = existing ? String(existing.foto || existing.photo || existing.photoURL || existing.avatarUrl || '') : '';
    if (foto) {
        av.textContent = '';
        av.classList.add('con-foto');
        av.style.setProperty('background-image', 'url("' + foto.replace(/"/g, '%22') + '")', 'important');
        av.style.setProperty('background-size', 'cover', 'important');
        av.style.setProperty('background-position', 'center', 'important');
    } else {
        av.classList.remove('con-foto');
        av.style.removeProperty('background-image');
        av.style.removeProperty('background-size');
        av.style.removeProperty('background-position');
    }

    if (!aulaEmailInstitucional(email)) {
        rol.textContent = 'El correo debe ser @' + aulaDominio();
        rol.style.color = '#4a3224';
        return;
    }
    rol.style.color = '';
    if (existing) {
        rol.textContent = existing.rol === 'docente' ? 'Cuenta de docente' : 'Cuenta de estudiante';
    } else if (aulaEsDocenteEmail(email)) {
        rol.textContent = 'Docente autorizado — activa tu cuenta en la pestaña «Docente»';
    } else {
        rol.textContent = 'Correo no registrado. Usa la pestaña «Estudiante».';
    }
}

function aulaSugerirNombreRegistro() {
    var email = aulaNormalizarEmail((document.getElementById('regEmail') || {}).value);
    var nombres = document.getElementById('regNombres');
    var apellidos = document.getElementById('regApellidos');
    if (!nombres || !apellidos || !email) return;
    // solo autocompletar si están vacíos
    if (nombres.value.trim() || apellidos.value.trim()) return;
    var full = aulaNombreDesdeEmail(email);
    if (!full) return;
    var parts = full.split(/\s+/);
    if (parts.length === 1) {
        nombres.value = parts[0];
    } else if (parts.length === 2) {
        nombres.value = parts[0];
        apellidos.value = parts[1];
    } else {
        var mid = Math.ceil(parts.length / 2);
        nombres.value = parts.slice(0, mid).join(' ');
        apellidos.value = parts.slice(mid).join(' ');
    }
}


// ---------- Recuperar contraseña ----------
var AULA_RESET_KEY = 'geometrics_reset_codes';

function aulaLoadResets() {
    try {
        return JSON.parse(localStorage.getItem(AULA_RESET_KEY) || '{}');
    } catch (e) {
        return {};
    }
}

function aulaSaveResets(map) {
    localStorage.setItem(AULA_RESET_KEY, JSON.stringify(map));
}

function aulaGenerarCodigo() {
    return String(Math.floor(100000 + Math.random() * 900000));
}

function aulaEmailJsListo() {
    return typeof EMAILJS_CONFIG !== 'undefined'
        && EMAILJS_CONFIG.enabled
        && EMAILJS_CONFIG.publicKey
        && EMAILJS_CONFIG.publicKey.indexOf('PEGAR_') !== 0
        && EMAILJS_CONFIG.serviceId
        && EMAILJS_CONFIG.serviceId.indexOf('PEGAR_') !== 0
        && EMAILJS_CONFIG.templateId
        && EMAILJS_CONFIG.templateId.indexOf('PEGAR_') !== 0
        && typeof emailjs !== 'undefined';
}

function aulaMostrarRecupero(show) {
    var forms = ['formLogin', 'formRegistro', 'formDocente'];
    forms.forEach(function(id) {
        var el = document.getElementById(id);
        if (el) el.classList.remove('active');
    });
    document.querySelectorAll('.login-tab').forEach(function(t) { t.classList.remove('active'); });
    var rec = document.getElementById('formRecupero');
    if (!rec) return;
    if (show) {
        rec.classList.add('active');
        document.getElementById('recuperoPaso1').hidden = false;
        document.getElementById('recuperoPaso2').hidden = true;
        document.getElementById('recError').textContent = '';
        document.getElementById('recOk').textContent = '';
        document.getElementById('recCodigo').value = '';
        document.getElementById('recPass').value = '';
        document.getElementById('recPass2').value = '';
        var loginEmail = document.getElementById('loginEmail');
        if (loginEmail && loginEmail.value) {
            document.getElementById('recEmail').value = loginEmail.value;
        }
    } else {
        rec.classList.remove('active');
        var fl = document.getElementById('formLogin');
        if (fl) fl.classList.add('active');
        var tab = document.querySelector('.login-tab[data-login-tab="entrar"]');
        if (tab) tab.classList.add('active');
    }
}

async function aulaEnviarCodigoRecupero() {
    var err = document.getElementById('recError');
    var ok = document.getElementById('recOk');
    err.textContent = '';
    ok.textContent = '';

    var email = aulaNormalizarEmail(document.getElementById('recEmail').value);
    if (!aulaEmailInstitucional(email)) {
        err.textContent = 'Usa un correo @' + aulaDominio();
        return;
    }
    // Con Firebase Authentication el restablecimiento lo hace Firebase con un enlace al correo.
    if (aulaAuthDisponible()) {
        var btnR = document.getElementById('btnEnviarCodigo');
        if (btnR) { btnR.disabled = true; btnR.textContent = 'Enviando...'; }
        try {
            await GeoAuth.resetPassword(email);
            ok.textContent = 'Si ' + email + ' tiene una cuenta activa, te llegará un enlace para crear una contraseña nueva (revisa también spam).';
        } catch (eR) {
            err.textContent = GeoAuth.message(eR);
        } finally {
            if (btnR) { btnR.disabled = false; btnR.textContent = 'ENVIAR ENLACE'; }
        }
        return;
    }
    var users = aulaLoad(AULA_KEYS.users, []);
    var user = users.find(function(u) { return u.email === email; });
    if (!user) {
        err.textContent = 'No hay una cuenta registrada con ese correo.';
        return;
    }

    var code = aulaGenerarCodigo();
    var expires = Date.now() + 15 * 60 * 1000;
    var map = aulaLoadResets();
    map[email] = { code: code, expires: expires };
    aulaSaveResets(map);

    var btn = document.getElementById('btnEnviarCodigo');
    if (btn) { btn.disabled = true; btn.textContent = 'Enviando...'; }

    try {
        if (aulaEmailJsListo()) {
            emailjs.init({ publicKey: EMAILJS_CONFIG.publicKey });
            await emailjs.send(EMAILJS_CONFIG.serviceId, EMAILJS_CONFIG.templateId, {
                // compatibles con plantilla One-Time Password de EmailJS
                email: email,
                to_email: email,
                user_name: user.nombre || email,
                passcode: code,
                code: code,
                time: '15 minutos'
            });
            ok.textContent = 'Código enviado a ' + email + '. Revisa tu bandeja (y spam). Válido 15 minutos.';
        } else {
            // Modo prueba: el navegador no puede enviar correos solo
            ok.textContent = 'Modo prueba (EmailJS no configurado). Tu código es: ' + code + ' (válido 15 min). Configura EMAILJS_CONFIG en el panel Administrador para enviarlo al correo real.';
        }
        document.getElementById('recuperoPaso1').hidden = true;
        document.getElementById('recuperoPaso2').hidden = false;
    } catch (e) {
        err.textContent = 'No se pudo enviar el correo. ' + (e && e.text ? e.text : (e.message || String(e)));
        // Aun así permitir continuar en prueba si se generó código
        if (!aulaEmailJsListo()) {
            document.getElementById('recuperoPaso1').hidden = true;
            document.getElementById('recuperoPaso2').hidden = false;
            ok.textContent = 'Código de prueba: ' + code;
        }
    } finally {
        if (btn) { btn.disabled = false; btn.textContent = 'ENVIAR CÓDIGO'; }
    }
}

function aulaRestablecerPassword() {
    var err = document.getElementById('recError');
    var ok = document.getElementById('recOk');
    err.textContent = '';
    ok.textContent = '';

    var email = aulaNormalizarEmail(document.getElementById('recEmail').value);
    var codigo = String(document.getElementById('recCodigo').value || '').trim();
    var pass = document.getElementById('recPass').value || '';
    var pass2 = document.getElementById('recPass2').value || '';

    var map = aulaLoadResets();
    var entry = map[email];
    if (!entry) {
        err.textContent = 'No hay un código activo. Solicita uno de nuevo.';
        return;
    }
    if (Date.now() > entry.expires) {
        delete map[email];
        aulaSaveResets(map);
        err.textContent = 'El código expiró. Solicita uno nuevo.';
        return;
    }
    if (codigo !== String(entry.code)) {
        err.textContent = 'Código incorrecto.';
        return;
    }
    if (pass.length < 6) {
        err.textContent = 'La nueva contraseña debe tener al menos 6 caracteres.';
        return;
    }
    if (pass !== pass2) {
        err.textContent = 'Las contraseñas no coinciden.';
        return;
    }

    var users = aulaLoad(AULA_KEYS.users, []);
    var idx = users.findIndex(function(u) { return u.email === email; });
    if (idx < 0) {
        err.textContent = 'Cuenta no encontrada.';
        return;
    }
    users[idx].password = pass;
    aulaSave(AULA_KEYS.users, users);
    delete map[email];
    aulaSaveResets(map);

    ok.textContent = 'Contraseña actualizada. Ya puedes iniciar sesión.';
    setTimeout(function() {
        aulaMostrarRecupero(false);
        var loginEmail = document.getElementById('loginEmail');
        if (loginEmail) loginEmail.value = email;
    }, 1200);
}

// ---------- Identidad segura (Firebase Authentication) ----------
function aulaAuthDisponible() {
    return !!(window.GeoAuth && window.GeoCloud && GeoCloud.isOn && GeoCloud.isOn());
}
function aulaPendienteKey(email) { return 'gm_registro_pendiente_' + aulaNormalizarEmail(email); }
function aulaGuardarPendiente(perfil) {
    try {
        var p = Object.assign({}, perfil);
        delete p.password;
        localStorage.setItem(aulaPendienteKey(p.email), JSON.stringify(p));
    } catch (e) {}
}
function aulaLeerPendiente(email) {
    try { return JSON.parse(localStorage.getItem(aulaPendienteKey(email)) || 'null'); } catch (e) { return null; }
}
function aulaBorrarPendiente(email) { try { localStorage.removeItem(aulaPendienteKey(email)); } catch (e) {} }

/** Mensaje con botón para reenviar el correo de confirmación. */
function aulaAvisoVerificacion(errEl, email) {
    if (!errEl) return;
    errEl.innerHTML = 'Te enviamos un enlace de confirmación a <b>' + aulaEsc(email) + '</b>. Ábrelo (revisa también spam) y después inicia sesión aquí. ' +
        '<button type="button" class="btn-link-recupero" data-gm-reenviar>Reenviar el correo</button>';
    var b = errEl.querySelector('[data-gm-reenviar]');
    if (b) b.addEventListener('click', function () {
        b.disabled = true;
        GeoAuth.resendVerification().then(function () { b.textContent = 'Correo reenviado ✓'; })
            .catch(function (e) { b.disabled = false; b.textContent = GeoAuth.message(e); });
    });
}

function aulaBotonesAuth(form, ocupado) {
    if (!form) return;
    form.querySelectorAll('button[type="submit"]').forEach(function (b) {
        if (ocupado) { b.dataset.txt = b.dataset.txt || b.textContent; b.disabled = true; b.textContent = 'Un momento…'; }
        else { b.disabled = false; if (b.dataset.txt) b.textContent = b.dataset.txt; }
    });
}

/**
 * Tras autenticarse con un correo verificado: trae los datos, completa el perfil
 * (registro pendiente o cuenta anterior) y entra a GeoMetrics.
 */
function aulaTrasAutenticar(email, errEl) {
    email = aulaNormalizarEmail(email);
    var eliminada = (GeoCloud.amIDeleted ? GeoCloud.amIDeleted() : Promise.resolve(false));
    return eliminada.then(function (fue) {
        if (!fue) return GeoCloud.syncDown();
        if (errEl) errEl.textContent = 'Tu cuenta fue eliminada por un administrador. Si crees que es un error, comunícate con el equipo de GeoMetrics.';
        GeoAuth.signOut();
        throw { gmEliminada: true };
    }).then(function () {
        var users = aulaLoad(AULA_KEYS.users, []);
        var idx = users.findIndex(function (u) { return u && aulaNormalizarEmail(u.email) === email; });
        var existing = idx >= 0 ? users[idx] : null;
        var pend = aulaLeerPendiente(email);
        var user = null;

        if (pend && pend.rol === 'docente') {
            if (!aulaEsDocenteEmail(email)) {
                if (errEl) errEl.textContent = 'Este correo no está autorizado como docente. Un administrador debe agregarlo desde el panel Administrador.';
                GeoAuth.signOut();
                return null;
            }
            if (existing) {
                user = Object.assign(existing, { nombre: pend.nombre, nombres: pend.nombres, apellidos: pend.apellidos, genero: pend.genero, rol: 'docente', materias: pend.materias, materia: pend.materia, grupo: pend.grupo, mustSetPassword: false });
                users[idx] = user;
            } else {
                user = pend;
                users.push(user);
            }
            try {
                var extra = aulaDocentesExtraLoad(), foundE = false;
                extra = extra.map(function (item) {
                    var em = typeof item === 'string' ? item : (item && item.email);
                    if (aulaNormalizarEmail(em) !== email) return item;
                    foundE = true;
                    if (typeof item === 'string') return { email: email, nombre: user.nombre };
                    item.nombre = user.nombre;
                    return item;
                });
                if (!foundE && aulaDocentesBase().indexOf(email) < 0) extra.push({ email: email, nombre: user.nombre });
                aulaDocentesExtraSave(extra);
            } catch (eX) {}
        } else if (existing) {
            user = existing;
        } else if (pend) {
            user = pend;
            users.push(user);
        } else {
            if (errEl) errEl.textContent = 'Tu correo está confirmado, pero no encontramos tu registro en GeoMetrics. Completa el formulario de la pestaña «Estudiante» o «Docente» con este mismo correo y contraseña.';
            GeoAuth.signOut();
            return null;
        }
        aulaBorrarPendiente(email);
        var teniaPassword = user.password !== undefined;
        delete user.password;
        if (aulaEsDocenteEmail(email)) user.rol = 'docente';
        aulaSave(AULA_KEYS.users, users.map(function (u) { var c = Object.assign({}, u); delete c.password; return c; }));
        if (teniaPassword && GeoCloud.cloudSet) GeoCloud.cloudSet('users/' + GeoCloud.emailKey(email) + '/password', null);
        user = aulaUsuarioCompleto(user) || user;
        aulaSetSession(user);
        aulaEnterApp(user);
        try { if (window.GeoQuiz && GeoQuiz.alIniciarSesion) GeoQuiz.alIniciarSesion(user); } catch (eQ) {}
        try { if (aulaEsAdminEmail(email) && window.GeoSecure) GeoSecure.stripLegacyPasswords(); } catch (eS) {}
        return user;
    }).catch(function (ex) {
        if (ex && ex.gmEliminada) return null;
        throw ex;
    });
}

/* ---------- Inicio de sesión sin internet ----------
 * Tras entrar con internet se guarda en ESTE equipo una huella de la contraseña (PBKDF2-SHA256 con sal; la contraseña
 * nunca se guarda). Sin conexión, la misma cuenta puede volver a entrar si la contraseña coincide con esa huella.
 * Vale 30 días desde el último inicio con internet. Nada de esto se sube a la nube. */
var AULA_OFFLINE_KEY = 'gm_acceso_sin_conexion';
var AULA_OFFLINE_DIAS = 30;
function aulaOfflineMapa() { try { return JSON.parse(localStorage.getItem(AULA_OFFLINE_KEY) || '{}') || {}; } catch (e) { return {}; } }
function aulaOfflineHuella(pass, sal) {
    if (!(window.crypto && crypto.subtle && window.TextEncoder)) return Promise.reject(new Error('sin-crypto'));
    var enc = new TextEncoder();
    return crypto.subtle.importKey('raw', enc.encode(String(pass)), 'PBKDF2', false, ['deriveBits']).then(function (k) {
        return crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(sal), iterations: 150000 }, k, 256);
    }).then(function (b) { return Array.prototype.map.call(new Uint8Array(b), function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); });
}
function aulaOfflineRecordar(email, pass) {
    try {
        var sal = Array.prototype.map.call(crypto.getRandomValues(new Uint8Array(16)), function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
        aulaOfflineHuella(pass, sal).then(function (h) {
            var m = aulaOfflineMapa();
            m[aulaNormalizarEmail(email)] = { sal: sal, huella: h, fecha: Date.now() };
            localStorage.setItem(AULA_OFFLINE_KEY, JSON.stringify(m));
        }).catch(function () {});
    } catch (e) {}
}
function aulaOfflineOlvidar(email) {
    try { var m = aulaOfflineMapa(); delete m[aulaNormalizarEmail(email)]; localStorage.setItem(AULA_OFFLINE_KEY, JSON.stringify(m)); } catch (e) {}
}
/** Resuelve con el usuario si pudo entrar sin conexión; con null si no hay acceso guardado; rechaza si la contraseña no coincide. */
function aulaEntrarSinConexion(email, pass) {
    email = aulaNormalizarEmail(email);
    var reg = aulaOfflineMapa()[email];
    if (!reg || Date.now() - reg.fecha > AULA_OFFLINE_DIAS * 864e5) return Promise.resolve(null);
    var user = aulaLoad(AULA_KEYS.users, []).find(function (u) { return aulaNormalizarEmail(u && u.email) === email; });
    if (!user) return Promise.resolve(null);
    return aulaOfflineHuella(pass, reg.sal).then(function (h) {
        if (h !== reg.huella) { var e = new Error('clave'); e.gmClave = true; throw e; }
        user = aulaUsuarioCompleto(Object.assign({}, user)) || user;
        delete user.password;
        if (aulaEsDocenteEmail(email)) user.rol = 'docente';
        aulaSetSession(user);
        aulaEnterApp(user);
        return user;
    });
}
function aulaSinRed(ex) {
    return navigator.onLine === false || /network-request-failed|internal-error|unavailable/.test((ex && ex.code) || '');
}

/** Inicia sesión con Firebase y, si el correo está verificado, entra. Sin internet usa el acceso guardado en el equipo. */
function aulaEntrarConAuth(email, pass, errEl, form) {
    aulaBotonesAuth(form, true);
    var intento = navigator.onLine === false ? Promise.reject({ code: 'auth/network-request-failed' }) : GeoAuth.signIn(email, pass);
    return intento.then(function (u) {
        if (!u || !u.emailVerified) { aulaAvisoVerificacion(errEl, email); return null; }
        return aulaTrasAutenticar(email, errEl).then(function (user) { if (user) aulaOfflineRecordar(email, pass); return user; });
    }).catch(function (ex) {
        var code = ex && ex.code || '';
        if (aulaSinRed(ex)) {
            return aulaEntrarSinConexion(email, pass).then(function (user) {
                if (!user) errEl.textContent = 'Sin conexión: esta cuenta aún no ha iniciado sesión con internet en este equipo (o pasaron más de ' + AULA_OFFLINE_DIAS + ' días). Conéctate una vez y después podrás entrar sin internet.';
                return user;
            }, function () {
                errEl.textContent = 'Sin conexión: la contraseña no coincide con la que usaste la última vez en este equipo.';
                return null;
            });
        }
        if (/invalid-credential|wrong-password|user-not-found|invalid-login/.test(code)) {
            aulaOfflineOlvidar(email);
            errEl.innerHTML = 'Correo o contraseña incorrectos. ¿Tu cuenta es anterior a la actualización de seguridad? ' +
                '<button type="button" class="btn-link-recupero" data-gm-activar>Actívala con este correo y esta contraseña</button>';
            var b = errEl.querySelector('[data-gm-activar]');
            if (b) b.addEventListener('click', function () { aulaActivarCuentaAnterior(email, pass, errEl); });
        } else {
            errEl.textContent = GeoAuth.message(ex);
        }
        return null;
    }).then(function (r) { aulaBotonesAuth(form, false); return r; });
}

/** Cuentas creadas antes de la migración: se crea la identidad en Firebase y se confirma el correo. */
function aulaActivarCuentaAnterior(email, pass, errEl) {
    if (String(pass || '').length < 6) { errEl.textContent = 'Escribe una contraseña nueva de al menos 6 caracteres en el campo de contraseña.'; return; }
    GeoAuth.crearCuenta(email, pass).then(function () { aulaAvisoVerificacion(errEl, email); })
        .catch(function (ex) {
            errEl.textContent = (ex && ex.code === 'auth/email-already-in-use')
                ? 'Esta cuenta ya está activada. Si no recuerdas la contraseña, usa «¿Olvidaste tu contraseña?».'
                : GeoAuth.message(ex);
        });
}

/** Registro (estudiante o docente): crea la identidad, guarda el perfil pendiente y pide confirmar el correo. */
function aulaRegistrarConAuth(perfil, pass, errEl, form) {
    var email = aulaNormalizarEmail(perfil.email);
    aulaBotonesAuth(form, true);
    return GeoAuth.crearCuenta(email, pass).then(function () {
        aulaGuardarPendiente(perfil);
        aulaAvisoVerificacion(errEl, email);
    }).catch(function (ex) {
        if (ex && ex.code === 'auth/email-already-in-use') {
            // Puede estar completando el registro desde otro equipo
            return GeoAuth.signIn(email, pass).then(function (u) {
                aulaGuardarPendiente(perfil);
                if (!u.emailVerified) { aulaAvisoVerificacion(errEl, email); return; }
                return aulaTrasAutenticar(email, errEl);
            }).catch(function () { errEl.textContent = 'Ese correo ya está registrado. Usa Iniciar sesión.'; });
        }
        errEl.textContent = GeoAuth.message(ex);
    }).then(function () { aulaBotonesAuth(form, false); });
}

// ---------- Login / Registro local ----------
function aulaInitLogin() {
    try {
        if (window.GeoCloud && GeoCloud.isOn()) {
            GeoCloud.syncDown().then(function () {
                try { if (typeof aulaSeed === 'function') aulaSeed(); } catch (e) {}
            });
        }
    } catch (e) {}

    aulaSeed();

    function aulaBindPasswordToggles(root) {
        (root || document).querySelectorAll('.btn-toggle-pass').forEach(function(btn) {
            if (btn.dataset.bound === '1') return;
            btn.dataset.bound = '1';
            btn.addEventListener('click', function(e) {
                e.preventDefault();
                e.stopPropagation();
                var id = btn.getAttribute('data-pass-target');
                var input = document.getElementById(id);
                if (!input) {
                    input = btn.parentElement ? btn.parentElement.querySelector('input') : null;
                }
                if (!input) return;
                var show = input.type === 'password';
                input.type = show ? 'text' : 'password';
                btn.textContent = show ? '🙉' : '🙈';
                btn.title = show ? 'Ocultar contraseña' : 'Mostrar contraseña';
                btn.setAttribute('aria-label', btn.title);
            });
        });
    }
    aulaBindPasswordToggles(document);
    // Por si las pestañas se muestran después
    document.querySelectorAll('.login-tab, .tab-login, [data-tab]').forEach(function(tab) {
        tab.addEventListener('click', function() {
            setTimeout(function() { aulaBindPasswordToggles(document); }, 50);
        });
    });

    // Materias: habilitar grupo al marcar (estudiante)
    document.querySelectorAll('input[name="regMat"]').forEach(function(cb) {
        cb.addEventListener('change', function() {
            var inp = document.querySelector('.reg-grupo-input[data-mat="' + cb.value + '"]');
            if (inp) {
                inp.disabled = !cb.checked;
                if (!cb.checked) inp.value = '';
            }
        });
    });
    // Materias que dicta (docente) — grupos separados por comas
    document.querySelectorAll('input[name="docMat"]').forEach(function(cb) {
        cb.addEventListener('change', function() {
            var inp = document.querySelector('.doc-grupo-input[data-mat="' + cb.value + '"]');
            if (inp) {
                inp.disabled = !cb.checked;
                if (!cb.checked) inp.value = '';
            }
        });
    });
    aulaNombresAleatorios();


    var btnOlvido = document.getElementById('btnOlvidoPass');
    if (btnOlvido) {
        btnOlvido.addEventListener('click', function() {
            aulaMostrarRecupero(true);
        });
    }
    var btnVolverLogin = document.getElementById('btnVolverLogin');
    if (btnVolverLogin) {
        btnVolverLogin.addEventListener('click', function() {
            aulaMostrarRecupero(false);
        });
    }
    var btnEnviarCodigo = document.getElementById('btnEnviarCodigo');
    if (btnEnviarCodigo) {
        btnEnviarCodigo.addEventListener('click', function() {
            aulaEnviarCodigoRecupero();
        });
    }
    var btnReenviar = document.getElementById('btnReenviarCodigo');
    if (btnReenviar) {
        btnReenviar.addEventListener('click', function() {
            document.getElementById('recuperoPaso1').hidden = false;
            document.getElementById('recuperoPaso2').hidden = true;
            document.getElementById('recError').textContent = '';
            document.getElementById('recOk').textContent = '';
        });
    }
    var btnRestablecer = document.getElementById('btnRestablecer');
    if (btnRestablecer) {
        btnRestablecer.addEventListener('click', function() {
            aulaRestablecerPassword();
        });
    }


    document.querySelectorAll('.login-tab').forEach(function(tab) {
        tab.addEventListener('click', function() {
            document.querySelectorAll('.login-tab').forEach(function(t) { t.classList.remove('active'); });
            tab.classList.add('active');
            var which = tab.getAttribute('data-login-tab');
            var fl = document.getElementById('formLogin');
            var fr = document.getElementById('formRegistro');
            var fd = document.getElementById('formDocente');
            if (fl) fl.classList.toggle('active', which === 'entrar');
            if (fr) fr.classList.toggle('active', which === 'registro');
            if (fd) fd.classList.toggle('active', which === 'docente');
            var frec = document.getElementById('formRecupero');
            if (frec) frec.classList.remove('active');
            ['loginError', 'regError', 'docError'].forEach(function(id) {
                var el = document.getElementById(id);
                if (el) el.textContent = '';
            });
        });
    });

    var loginEmail = document.getElementById('loginEmail');
    if (loginEmail) {
        loginEmail.addEventListener('input', aulaActualizarIdentidadLogin);
        loginEmail.addEventListener('blur', aulaActualizarIdentidadLogin);
        loginEmail.addEventListener('change', aulaActualizarIdentidadLogin);   /* autocompletado del navegador */
    }

    var regEmail = document.getElementById('regEmail');
    if (regEmail) {
        regEmail.addEventListener('blur', aulaSugerirNombreRegistro);
        regEmail.addEventListener('change', aulaSugerirNombreRegistro);
    }

    var formLogin = document.getElementById('formLogin');
    if (formLogin) {
        formLogin.addEventListener('submit', aulaSubmitConNube(function(e) {
            e.preventDefault();
            var email = aulaNormalizarEmail(document.getElementById('loginEmail').value);
            var pass = document.getElementById('loginPass').value || '';
            var err = document.getElementById('loginError');
            if (err) err.textContent = '';

            if (!aulaEmailInstitucional(email)) {
                if (err) err.textContent = 'Debes usar un correo @' + aulaDominio();
                return;
            }
            if (aulaAuthDisponible()) {
                aulaEntrarConAuth(email, pass, err, formLogin);
                return;
            }
            var users = aulaLoad(AULA_KEYS.users, []);
            var existing = users.find(function(u) { return u.email === email; });
            var user = users.find(function(u) { return u.email === email && u.password === pass; });
            if (!user) {
                if (aulaEsDocenteEmail(email) && !existing) {
                    if (err) err.textContent = 'Docente sin contraseña aún. Ve a la pestaña «Docente» y activa tu cuenta.';
                } else if (aulaEsDocenteEmail(email) && existing) {
                    if (err) err.textContent = 'Contraseña incorrecta.';
                } else if (!existing) {
                    if (err) err.textContent = 'Correo no registrado. Si eres estudiante, usa la pestaña «Estudiante».';
                } else {
                    if (err) err.textContent = 'Contraseña incorrecta.';
                }
                return;
            }
            // rol fijo: whitelist docente tiene prioridad
            if (aulaEsDocenteEmail(email)) user.rol = 'docente';
            user = aulaUsuarioCompleto(user) || user;
            aulaSetSession(user);
            aulaEnterApp(user);
        }));
    }

    var formReg = document.getElementById('formRegistro');
    if (formReg) {
        formReg.addEventListener('submit', aulaSubmitConNube(function(e) {
            e.preventDefault();
            var err = document.getElementById('regError');
            err.textContent = '';

            var email = aulaNormalizarEmail(document.getElementById('regEmail').value);
            var nombres = (document.getElementById('regNombres').value || '').trim();
            var apellidos = (document.getElementById('regApellidos').value || '').trim();
            var pass = document.getElementById('regPass').value || '';
            var pass2 = document.getElementById('regPass2').value || '';
            var materias = [];
            document.querySelectorAll('input[name="regMat"]:checked').forEach(function(cb) {
                var gInput = document.querySelector('.reg-grupo-input[data-mat="' + cb.value + '"]');
                var g = gInput ? (gInput.value || '').trim() : '';
                materias.push({ nombre: cb.value, grupo: g });
            });

            if (!aulaEmailInstitucional(email)) {
                err.textContent = 'Solo se permiten correos @' + aulaDominio();
                return;
            }
            if (aulaEsDocenteEmail(email)) {
                err.textContent = 'Ese correo está reservado para docentes. Usa Iniciar sesión.';
                return;
            }
            if (nombres.length < 2) {
                err.textContent = 'Ingresa tus nombres.';
                return;
            }
            if (apellidos.length < 2) {
                err.textContent = 'Ingresa tus apellidos.';
                return;
            }
            if (pass.length < 6) {
                err.textContent = 'La contraseña debe tener al menos 6 caracteres.';
                return;
            }
            if (pass !== pass2) {
                err.textContent = 'Las contraseñas no coinciden.';
                return;
            }
            if (!materias.length) {
                err.textContent = 'Selecciona al menos una materia.';
                return;
            }
            for (var mi = 0; mi < materias.length; mi++) {
                if (!materias[mi].grupo) {
                    err.textContent = 'Indica el grupo de: ' + materias[mi].nombre;
                    return;
                }
            }

            var users = aulaLoad(AULA_KEYS.users, []);
            if (!aulaAuthDisponible() && users.some(function(u) { return u.email === email; })) {
                err.textContent = 'Ese correo ya está registrado. Usa Iniciar sesión.';
                return;
            }

            var codigo = (document.getElementById('regCodigo') && document.getElementById('regCodigo').value || '').trim();
            if (!codigo || codigo.length < 4) {
                err.textContent = 'Ingresa tu código estudiantil (mínimo 4 caracteres).';
                return;
            }
            var genero = ((document.getElementById('regGenero') || {}).value || '').trim();
            if (genero !== 'mujer' && genero !== 'hombre') {
                err.textContent = 'Selecciona tu género.';
                return;
            }
            var user = {
                id: aulaUid(),
                nombre: nombres + ' ' + apellidos,
                nombres: nombres,
                apellidos: apellidos,
                codigo: codigo,
                genero: genero,
                email: email,
                password: pass,
                rol: 'estudiante',
                materias: materias,
                materia: materias[0].nombre,
                grupo: materias[0].grupo,
                foto: ''
            };
            if (aulaAuthDisponible()) {
                delete user.password;
                aulaRegistrarConAuth(user, pass, err, formReg);
                return;
            }
            var terminarRegistro = function () {
                users.push(user);
                aulaSave(AULA_KEYS.users, users);
                aulaSetSession(user);
                aulaEnterApp(user);
            };
            if (window.GeoCloud && GeoCloud.isOn && GeoCloud.isOn() && GeoCloud.registerUser) {
                GeoCloud.registerUser(user).then(function (r) {
                    if (r && r.exists) {
                        err.textContent = 'Ese correo ya está registrado. Usa Iniciar sesión.';
                        GeoCloud.pullUsersAndApply();
                        return;
                    }
                    if (!r || !r.ok) aulaAvisoNube('No se pudo guardar tu cuenta en la base de datos (' + ((r && r.error) || 'sin respuesta') + '). Se creó solo en este equipo.');
                    terminarRegistro();
                });
            } else {
                terminarRegistro();
            }
        }));
    }

    var formDoc = document.getElementById('formDocente');
    if (formDoc) {
        formDoc.addEventListener('submit', aulaSubmitConNube(function(e) {
            e.preventDefault();
            var err = document.getElementById('docError');
            err.textContent = '';

            var email = aulaNormalizarEmail(document.getElementById('docEmail').value);
            var nombres = (document.getElementById('docNombres').value || '').trim();
            var apellidos = (document.getElementById('docApellidos').value || '').trim();
            var pass = document.getElementById('docPass').value || '';
            var pass2 = document.getElementById('docPass2').value || '';

            if (!aulaEmailInstitucional(email)) {
                err.textContent = 'Solo correos @' + aulaDominio();
                return;
            }
            // Con Firebase, la autorización se comprueba al confirmar el correo (antes la lista no es legible).
            if (!aulaAuthDisponible() && !aulaEsDocenteEmail(email)) {
                err.textContent = 'Este correo no está autorizado como docente. Un administrador debe agregarlo desde el panel Administrador.';
                return;
            }
            if (nombres.length < 2 || apellidos.length < 2) {
                err.textContent = 'Completa nombres y apellidos.';
                return;
            }
            if (pass.length < 6) {
                err.textContent = 'La contraseña debe tener al menos 6 caracteres.';
                return;
            }
            if (pass !== pass2) {
                err.textContent = 'Las contraseñas no coinciden.';
                return;
            }

            // Materias y grupos que dicta (varios grupos por comas)
            var materiasDoc = [];
            document.querySelectorAll('input[name="docMat"]:checked').forEach(function(cb) {
                var inp = document.querySelector('.doc-grupo-input[data-mat="' + cb.value + '"]');
                var raw = inp ? (inp.value || '').trim() : '';
                var grupos = aulaParseGrupos(raw);
                materiasDoc.push({
                    nombre: cb.value,
                    grupo: grupos.join(', '),
                    grupos: grupos
                });
            });
            if (!materiasDoc.length) {
                err.textContent = 'Selecciona al menos una materia que dictas.';
                return;
            }
            for (var di = 0; di < materiasDoc.length; di++) {
                if (!materiasDoc[di].grupos.length) {
                    err.textContent = 'Indica al menos un grupo para: ' + materiasDoc[di].nombre + ' (ej. A, B)';
                    return;
                }
            }

            var generoDoc = ((document.getElementById('docGenero') || {}).value || '').trim();
            if (generoDoc !== 'mujer' && generoDoc !== 'hombre') {
                err.textContent = 'Selecciona tu género.';
                return;
            }
            if (aulaAuthDisponible()) {
                aulaRegistrarConAuth({
                    id: aulaUid(), nombre: nombres + ' ' + apellidos, nombres: nombres, apellidos: apellidos,
                    genero: generoDoc, email: email, rol: 'docente', materias: materiasDoc,
                    materia: materiasDoc[0].nombre, grupo: materiasDoc[0].grupo, foto: ''
                }, pass, err, formDoc);
                return;
            }
            var users = aulaLoad(AULA_KEYS.users, []);
            var idx = users.findIndex(function(u) { return aulaNormalizarEmail(u.email) === email; });
            var user;
            if (idx >= 0) {
                var existing = users[idx];
                if (existing.rol === 'docente' && !existing.mustSetPassword) {
                    err.textContent = 'Esta cuenta docente ya está registrada. Usa Iniciar sesión.';
                    return;
                }
                user = existing;
                user.nombre = nombres + ' ' + apellidos;
                user.nombres = nombres;
                user.apellidos = apellidos;
                user.genero = generoDoc;
                user.password = pass;
                user.rol = 'docente';
                user.materias = materiasDoc;
                user.materia = materiasDoc[0].nombre;
                user.grupo = materiasDoc[0].grupo;
                user.mustSetPassword = false;
                users[idx] = user;
            } else {
                user = {
                    id: aulaUid(),
                    nombre: nombres + ' ' + apellidos,
                    nombres: nombres,
                    apellidos: apellidos,
                    genero: generoDoc,
                    email: email,
                    password: pass,
                    rol: 'docente',
                    materias: materiasDoc,
                    materia: materiasDoc[0].nombre,
                    grupo: materiasDoc[0].grupo,
                    foto: ''
                };
                users.push(user);
            }
            // Guardar nombre en la lista de autorizados para el panel admin
            try {
                var extra = aulaDocentesExtraLoad();
                var foundE = false;
                extra = extra.map(function(item) {
                    var em = typeof item === 'string' ? item : (item && item.email);
                    if (aulaNormalizarEmail(em) === email) {
                        foundE = true;
                        if (typeof item === 'string') return { email: email, nombre: user.nombre };
                        item.nombre = user.nombre;
                        return item;
                    }
                    return item;
                });
                if (!foundE && aulaDocentesBase().indexOf(email) < 0) {
                    extra.push({ email: email, nombre: user.nombre });
                }
                aulaDocentesExtraSave(extra);
            } catch (e) {}
            aulaSave(AULA_KEYS.users, users);
            aulaConfirmarNube(user);
            aulaSetSession(user);
            aulaEnterApp(user);
        }));
    }

    // Restaurar sesión si existe (F5 no cierra sesión ni saca del panel)
    try {
        var session = typeof aulaGetSession === 'function' ? aulaGetSession() : null;
        if (session && session.email) {
            var go = function() {
                var full = typeof aulaUsuarioCompleto === 'function' ? (aulaUsuarioCompleto(session) || session) : session;
                if (typeof aulaSetSession === 'function') aulaSetSession(full);
                var last = null;
                try {
                    last = sessionStorage.getItem('geometrics_last_pantalla')
                        || localStorage.getItem('geometrics_last_pantalla');
                } catch (e2) {}
                // Restaurar UI de usuario (header, etc.) sin pisar la pantalla guardada
                if (typeof aulaEnterApp === 'function') {
                    // entrar sin forzar menú si hay última pantalla válida
                    aulaEnterApp(full, { skipMenu: !!(last && last !== 'inicio' && last !== 'menu') });
                }
                setTimeout(function() {
                    try {
                        last = sessionStorage.getItem('geometrics_last_pantalla')
                            || localStorage.getItem('geometrics_last_pantalla');
                    } catch (e3) {}
                    if (!last || last === 'inicio') {
                        if (typeof mostrarPantalla === 'function') mostrarPantalla('menu');
                        return;
                    }
                    if (last === 'docente' || last === 'estudiante') {
                        if (typeof mostrarPantalla === 'function') mostrarPantalla(last);
                        if (typeof aulaOpenPanel === 'function') aulaOpenPanel();
                        return;
                    }
                    if (typeof mostrarPantalla === 'function') {
                        mostrarPantalla(last);
                        if (last === 'suelos') {
                            if (typeof activarTabsSeccion === 'function') activarTabsSeccion('pantallaSuelos');
                        }
                        if (last === 'suelos2') {
                            if (typeof activarTabsSeccion === 'function') activarTabsSeccion('pantallaSuelos2');
                        }
                        if (last === 'resistencia') {
                            if (typeof activarTabsSeccion === 'function') activarTabsSeccion('pantallaResistencia');
                        }
                        if (last === 'resultados' && typeof cargarHistorial === 'function') cargarHistorial();
                        if (last === 'simuladores' && typeof actualizarSimFlujo === 'function') setTimeout(actualizarSimFlujo, 80);
                        if (last === 'recursos') { /* ok */ }
                        if (last === 'docente' || last === 'estudiante' || last === 'admin') {
                            if (typeof aulaOpenPanel === 'function') aulaOpenPanel();
                        }
                    }
                }, 80);
            };
            if (aulaAuthDisponible()) {
                // La sesión solo es válida si Firebase confirma la misma cuenta verificada
                GeoAuth.ready().then(function (u) {
                    if (!u || !u.emailVerified || aulaNormalizarEmail(u.email) !== aulaNormalizarEmail(session.email)) {
                        aulaSetSession(null);
                        if (typeof mostrarPantalla === 'function') mostrarPantalla('inicio');
                        return;
                    }
                    GeoCloud.syncDown().then(go).catch(go).then(function () {
                        try { if (window.GeoQuiz && GeoQuiz.alIniciarSesion) GeoQuiz.alIniciarSesion(aulaGetSession()); } catch (eQ) {}
                    });
                });
            } else if (window.GeoCloud && GeoCloud.isOn()) {
                GeoCloud.syncDown().then(go).catch(go);
            } else {
                go();
            }
        }
    } catch (e) {}
}

function aulaEnterApp(user, opts) {
    opts = opts || {};
    // Cerrar overlays del aula que bloquean el menú (display:!important)
    try {
        var pe = document.getElementById('pantallaEstudiante');
        var pd = document.getElementById('pantallaDocente');
        if (pe) {
            pe.classList.remove('av-visible', 'av-root');
            pe.style.display = 'none';
            pe.setAttribute('hidden', '');
        }
        if (pd) {
            pd.classList.remove('av-doc-visible', 'av-docente', 'av-doc-pro');
            pd.style.display = 'none';
            pd.setAttribute('hidden', '');
        }
        if (window.GeoMetricsAulaVirtual && typeof GeoMetricsAulaVirtual.hide === 'function') {
            GeoMetricsAulaVirtual.hide();
        }
    } catch (eAv) {}
    try {
        var ini = document.getElementById('pantallaInicio');
        if (ini) {
            ini.style.display = 'none';
            ini.setAttribute('hidden', '');
        }
    } catch (e) {}
    if (!opts.skipMenu) {
        if (typeof mostrarPantalla === 'function') {
            mostrarPantalla('menu');
        } else {
            var menu = document.getElementById('pantallaMenu');
            if (menu) {
                menu.removeAttribute('hidden');
                menu.style.display = 'block';
            }
        }
    }
    // si skipMenu: no tocar pantallas; el restore posterior hace mostrarPantalla(last)
    try { aulaUpdateMenuUser(user); } catch (eU) { console.warn('aulaUpdateMenuUser', eU); }
    try {
        if (typeof civixSyncFromCloud === 'function') {
            civixSyncFromCloud().then(function () {
                if (typeof civixStartRealtime === 'function') civixStartRealtime();
            });
        }
    } catch (eCx) {}
}


function aulaUpdateMenuUser(user) {
    user = user || aulaGetSession();
    var info = document.getElementById('menuUserInfo');
    var saludo = document.getElementById('menuSaludoTexto');
    var avatar = document.getElementById('menuUserAvatar');
    if (user) {
        var nombre = (user.nombre || '').trim() || 'Usuario';
        if (saludo) saludo.textContent = aulaTextoSaludo(user);
        if (user.rol === 'docente') {
            if (info) info.textContent = 'Docente · Gestiona tu aula y materiales.';
        } else {
            if (info) {
                var mats = aulaNombresMaterias(user);
                info.textContent = mats.length
                    ? ('Estudiante · ' + mats.join(', '))
                    : 'Selecciona el área que deseas explorar.';
            }
        }
        aulaSetAvatarEl(avatar, user, aulaIniciales(nombre));
        aulaActualizarMenuMaterias(user);
    } else if (saludo) {
        saludo.textContent = 'Bienvenido/a';
        aulaSetAvatarEl(avatar, null, '?');
    }

    var btnAula = document.getElementById('btnAula');
    if (btnAula && user) {
        btnAula.textContent = user.rol === 'docente' ? '📚 Panel docente' : '📚 Mi aula';
    }
    var btnAdm = document.getElementById('btnAdminPanel');
    if (btnAdm) {
        try {
            var isAdm = !!(user && typeof aulaEsAdminEmail === 'function' && aulaEsAdminEmail(user.email));
            btnAdm.hidden = !isAdm;
        } catch (e) { btnAdm.hidden = true; }
    }
    try { window.dispatchEvent(new CustomEvent('geometrics-perfil-actualizado', { detail: { email: user && user.email } })); } catch (eEv) {}
}

/** Correo de un usuario a partir de su id interno (entregas antiguas no guardaban el correo). */
function aulaEmailPorId(id) {
    if (!id) return '';
    try {
        var u = (aulaLoad(AULA_KEYS.users, []) || []).find(function (x) { return x && x.id === id; });
        return u ? aulaNormalizarEmail(u.email) : '';
    } catch (e) { return ''; }
}

/** Registro completo del usuario (sesión + lista de usuarios), para mostrar nombre y foto reales. */
function aulaRegistroUsuario(u) {
    u = u || aulaGetSession();
    if (!u) return null;
    var reg = null;
    try {
        var e = aulaNormalizarEmail(u.email);
        reg = (aulaLoad(AULA_KEYS.users, []) || []).find(function (x) { return x && aulaNormalizarEmail(x.email) === e; }) || null;
    } catch (eR) {}
    return Object.assign({}, reg || {}, u);
}
/** Nombre con el que se registró (nombres + apellidos); nunca el correo. */
function aulaNombreRegistro(u) {
    var r = aulaRegistroUsuario(u);
    if (!r) return 'Usuario';
    var limpio = function (s) { s = String(s || '').replace(/\s+/g, ' ').trim(); return s && s.indexOf('@') < 0 ? s : ''; };
    var full = limpio((r.nombres || '') + ' ' + (r.apellidos || ''));
    var nom = limpio(r.nombre);
    /* si el nombre guardado es más completo que nombres+apellidos, se usa ese */
    var n = (nom.split(' ').length > full.split(' ').length ? nom : full) || nom || full;
    if (n) return n;
    return aulaNombreDesdeEmail(r.email) || 'Usuario';
}
/** Foto de perfil cargada en la página (o '' si no tiene). */
function aulaFotoUsuario(u) {
    var r = aulaRegistroUsuario(u);
    return r ? String(r.foto || r.photo || r.photoURL || r.avatarUrl || '') : '';
}

function aulaLogout() {
    aulaSetSession(null);
    try { if (window.GeoAuth) GeoAuth.signOut(); } catch (eA) {}
    try { if (window.GeoQuiz && GeoQuiz.alCerrarSesion) GeoQuiz.alCerrarSesion(); } catch (eQ) {}
    if (typeof mostrarPantalla === 'function') mostrarPantalla('inicio');
    var formLogin = document.getElementById('formLogin');
    var formReg = document.getElementById('formRegistro');
    var formDoc = document.getElementById('formDocente');
    if (formLogin) formLogin.reset();
    if (formReg) formReg.reset();
    if (formDoc) formDoc.reset();
    var idBox = document.getElementById('loginIdentidad');
    if (idBox) idBox.hidden = true;
    var le = document.getElementById('loginError');
    var re = document.getElementById('regError');
    if (le) le.textContent = '';
    if (re) re.textContent = '';
}


function aulaOpenPanel() {
    var user = aulaRequireSession();
    if (!user) return;
    try {
        localStorage.setItem('geometrics_last_pantalla', user.rol === 'docente' ? 'docente' : 'estudiante');
        sessionStorage.setItem('geometrics_last_pantalla', user.rol === 'docente' ? 'docente' : 'estudiante');
    } catch (e) {}
    function _showMain(id) {
        document.querySelectorAll('main').forEach(function(m) {
            try {
                m.style.display = 'none';
                m.setAttribute('hidden', '');
            } catch (e0) {}
        });
        var el = document.getElementById(id);
        if (!el) {
            console.error('[GeoMetrics] No se encontró #' + id);
            return null;
        }
        el.removeAttribute('hidden');
        if (id === 'pantallaEstudiante' && el.querySelector && el.querySelector('.av-top')) {
            el.classList.add('av-root', 'av-visible');
            el.style.display = 'grid';
            el.style.position = 'fixed';
            el.style.inset = '0';
            el.style.zIndex = '9999';
            try { if (window.GeoMetricsAulaVirtual && GeoMetricsAulaVirtual.show) setTimeout(function(){ GeoMetricsAulaVirtual.show(); }, 0); } catch (eS) {}
        } else if (id === 'pantallaDocente') {
            el.classList.add('av-docente', 'av-doc-pro', 'av-doc-visible');
            el.style.display = 'block';
            el.style.position = 'fixed';
            el.style.inset = '0';
            el.style.zIndex = '9998';
            try { if (window.GeoMetricsAulaVirtual && GeoMetricsAulaVirtual.showDocente) setTimeout(function(){ GeoMetricsAulaVirtual.showDocente(); }, 0); } catch (eD) {}
        } else {
            el.style.display = 'block';
            el.style.zIndex = '5';
        }
        el.style.visibility = 'visible';
        el.style.opacity = '1';
        el.style.pointerEvents = 'auto';
        return el;
    }
    function _activateAulaTab(rootId, preferredTab) {
        var root = document.getElementById(rootId);
        if (!root) return;
        try {
            if (typeof activarTabsSeccion === 'function') activarTabsSeccion(rootId);
        } catch (e1) {}
        var btn = preferredTab ? root.querySelector('.tab-btn[data-tab="' + preferredTab + '"]') : null;
        if (!btn) btn = root.querySelector('.submenu-tabs .tab-btn, .aula-tabs .tab-btn');
        if (btn) {
            try { btn.click(); } catch (e2) {}
            // fallback manual if click handler missing
            var tabId = btn.getAttribute('data-tab');
            root.querySelectorAll('.tab-btn').forEach(function(t) { t.classList.remove('active'); });
            btn.classList.add('active');
            root.querySelectorAll('.tab-content').forEach(function(c) {
                c.classList.remove('active');
                c.style.display = 'none';
                c.setAttribute('hidden', '');
            });
            var panel = tabId ? document.getElementById(tabId) : null;
            if (panel) {
                panel.classList.add('active');
                panel.style.display = 'block';
                panel.removeAttribute('hidden');
            }
        }
    }
    if (user.rol === 'docente') {
        if (typeof mostrarPantalla === 'function') {
            try { mostrarPantalla('docente'); } catch (e) {}
        }
        _showMain('pantallaDocente');
        try { if (window.GeoMetricsAulaVirtual && typeof GeoMetricsAulaVirtual.showDocente === 'function') GeoMetricsAulaVirtual.showDocente(); } catch (eAVD) {}
        var sub = document.getElementById('docenteSubtitulo');
        if (sub) sub.textContent = 'Hola, ' + user.nombre + '. Publica tareas y revisa entregas.';
        aulaSetAvatarEl(document.getElementById('docIconoAula'), user, '👩‍🏫');
        _activateAulaTab('pantallaDocente', 'doc-tareas');
        try { aulaRenderDocente(); } catch (eR) { console.error('aulaRenderDocente', eR); }
        try { if (window.DocenteDashboard) DocenteDashboard.setView('dashboard'); } catch (eD) {}
    } else {
        if (typeof mostrarPantalla === 'function') {
            try { mostrarPantalla('estudiante'); } catch (e) {}
        }
        _showMain('pantallaEstudiante');
        try { if (window.GeoMetricsAulaVirtual && typeof GeoMetricsAulaVirtual.show === 'function') GeoMetricsAulaVirtual.show(); } catch (eAV) {}
        var sub2 = document.getElementById('estudianteSubtitulo');
        if (sub2) {
            var mats = typeof aulaNombresMaterias === 'function' ? aulaNombresMaterias(user) : [];
            sub2.textContent = user.nombre + (mats.length ? (' · ' + mats.join(', ')) : '');
        }
        aulaSetAvatarEl(document.getElementById('estIconoAula'), user, '🎓');
        // permitir precarga limpia de filtros al entrar al aula
        var fm = document.getElementById('estFiltroMateria');
        var fg = document.getElementById('estFiltroGrupo');
        if (fm) delete fm.dataset.iniciado;
        if (fg) delete fg.dataset.iniciado;
        _activateAulaTab('pantallaEstudiante', 'est-tareas');
        function _renderEst() { try { aulaRenderEstudiante(); } catch (eR) { console.error('aulaRenderEstudiante', eR); } }
        if (window.GeoCloud && GeoCloud.isOn() && GeoCloud.syncDown) {
            GeoCloud.syncDown().then(_renderEst).catch(_renderEst);
        } else {
            _renderEst();
        }
        // Escuchar tareas en tiempo real
        try {
            if (window.GeoCloud && GeoCloud.isOn() && GeoCloud.listenTareas && !window.__tareasListening) {
                window.__tareasListening = true;
                GeoCloud.listenTareas(function (arr) {
                    try {
                        var local = [];
                        try { local = JSON.parse(localStorage.getItem('geometrics_tareas') || '[]') || []; } catch (e) {}
                        var byId = {};
                        (local || []).forEach(function (t) { if (t && t.id) byId[t.id] = t; });
                        (arr || []).forEach(function (t) {
                            if (!t || !t.id) return;
                            var prev = byId[t.id];
                            if (!prev || (t.creada || '') >= (prev.creada || '')) byId[t.id] = t;
                        });
                        var merged = Object.keys(byId).map(function (k) { return byId[k]; });
                        localStorage.setItem('geometrics_tareas', JSON.stringify(merged));
                        if (typeof aulaRenderEstudiante === 'function') aulaRenderEstudiante();
                        if (typeof aulaRenderDocente === 'function') {
                            var s = aulaGetSession();
                            if (s && s.rol === 'docente') aulaRenderDocente();
                        }
                    } catch (eL) {}
                });
            }
        } catch (eL2) {}
    }
    window.scrollTo(0, 0);
}

// ---------- Docente ----------
function aulaRenderDocente() {
    try { if (typeof aulaChatBind === "function") aulaChatBind(); if (typeof aulaChatUpdateBadges === "function") aulaChatUpdateBadges(); } catch (e) {}
    aulaActualizarResumenDocente();
    aulaRenderTareasDocente();
    aulaRenderPresDocente();
    aulaRenderEstudiantes();
    aulaRenderEntregasDocente();
    try { if (typeof aulaRenderIntegrantesDocente === 'function') aulaRenderIntegrantesDocente(); } catch (e) {}
    try { if (typeof aulaRenderQuicesDocente === 'function') aulaRenderQuicesDocente(); } catch (eQ) {}
    try { if (typeof aulaQuizCivixBind === 'function') aulaQuizCivixBind(); } catch (eQC) {}
    try { if (typeof aulaQuizBuilderBind === 'function') aulaQuizBuilderBind(); } catch (eQB) {}
    try { if (typeof aulaRenderCorreccionQuices === 'function') aulaRenderCorreccionQuices(); } catch (eQR) {}
}

function aulaActualizarResumenDocente() {
    var user = aulaGetSession();
    if (!user) return;
    var tareas = aulaLoad(AULA_KEYS.tareas, []).filter(function(t) { return t.docenteId === user.id; });
    var ids = {};
    tareas.forEach(function(t) { ids[t.id] = true; });
    var entregas = aulaLoad(AULA_KEYS.entregas, []).filter(function(e) { return ids[e.tareaId]; });
    var pendientes = entregas.filter(function(e) { return e.nota == null || e.nota === ''; }).length;
    // Estudiantes matriculados en las materias y grupos del docente (no el total del sistema)
    var estudiantes;
    if (user && user.rol === 'docente') {
        estudiantes = aulaEstudiantesDeDocente(user).length;
    } else {
        estudiantes = aulaLoad(AULA_KEYS.users, []).filter(function(u) { return u.rol === 'estudiante'; }).length;
    }

    var el = function(id, val) { var n = document.getElementById(id); if (n) n.textContent = String(val); };
    el('kpiTareas', tareas.length);
    el('kpiEstudiantes', estudiantes);
    el('kpiEntregas', entregas.length);
    el('kpiPendientes', pendientes);

    var badge = document.getElementById('badgeEntregas');
    if (badge) {
        if (pendientes > 0) {
            badge.hidden = false;
            badge.textContent = String(pendientes);
        } else {
            badge.hidden = true;
        }
    }
}

function aulaRenderTareasDocente() {
    var box = document.getElementById('listaTareasDocente');
    if (!box) return;
    var user = aulaGetSession();
    var mat = (document.getElementById('filtroMateriaTareas') || {}).value || '';
    var grp = ((document.getElementById('filtroGrupoTareas') || {}).value || '').trim().toLowerCase();

    var tareas = aulaLoad(AULA_KEYS.tareas, []).filter(function(t) { return t.docenteId === user.id; });
    if (mat) tareas = tareas.filter(function(t) { return t.materia === mat; });
    if (grp) tareas = tareas.filter(function(t) { return aulaNormGrupo(t.grupo) === grp || !t.grupo; });

    if (!tareas.length) {
        box.innerHTML = '<p class="aula-vacio">Aún no has publicado tareas' + (mat || grp ? ' con ese filtro' : '') + '.</p>';
        return;
    }
    box.innerHTML = tareas.slice().reverse().map(function(t) {
        return '<div class="aula-item">' +
            '<strong>' + aulaEsc(t.titulo) + '</strong>' +
            '<p>' + aulaEsc(t.descripcion || '') + '</p>' + aulaAdjuntoTareaHtml(t) +
            '<small>' + aulaEsc(t.materia) + ' · Grupo ' + aulaEsc(t.grupo || 'Todos') +
            ' · Límite: ' + aulaEsc(t.fechaLimite || '—') + (t.horaLimite ? (' ' + aulaEsc(t.horaLimite)) : '') + '</small>' +
            '<div class="aula-item-acciones">' +
            '<button type="button" class="btn-item-edit" data-edit-tarea="' + t.id + '">Editar</button>' +
            '<button type="button" class="btn-item-del" data-del-tarea="' + t.id + '">Eliminar</button>' +
            '</div></div>';
    }).join('');

    box.querySelectorAll('[data-del-tarea]').forEach(function(btn) {
        btn.addEventListener('click', function() {
            var id = btn.getAttribute('data-del-tarea');
            gmConfirm('¿Eliminar esta tarea? También se ocultará para los estudiantes.', { titulo: 'Eliminar tarea' }).then(function(ok) {
                if (!ok) return;
                var viejo = aulaLoad(AULA_KEYS.tareas, []).find(function(t) { return t.id === id; });
                if (viejo && viejo.adjunto) {
                    if (viejo.adjunto.dataRef) { try { aulaIdbDelete(viejo.adjunto.dataRef); } catch (eD) {} }
                    if (window.GeoCloud && GeoCloud.isOn && GeoCloud.isOn() && GeoCloud.cloudSet) GeoCloud.cloudSet('tareaArchivos/' + id, null);
                }
                var list = aulaLoad(AULA_KEYS.tareas, []).filter(function(t) { return t.id !== id; });
                aulaSave(AULA_KEYS.tareas, list);
                aulaRenderDocente();
            });
        });
    });
    box.querySelectorAll('[data-edit-tarea]').forEach(function(btn) {
        btn.addEventListener('click', function() {
            var id = btn.getAttribute('data-edit-tarea');
            var t = aulaLoad(AULA_KEYS.tareas, []).find(function(x) { return x.id === id; });
            if (!t) return;
            document.getElementById('tareaEditId').value = t.id;
            document.getElementById('tareaTitulo').value = t.titulo || '';
            document.getElementById('tareaDesc').value = t.descripcion || '';
            document.getElementById('tareaMateria').value = t.materia || 'Mecánica de Suelos I';
            document.getElementById('tareaGrupo').value = t.grupo || '';
            document.getElementById('tareaFecha').value = t.fechaLimite || '';
            var th = document.getElementById('tareaHora'); if (th) th.value = t.horaLimite || '';
            var tac2 = document.getElementById('tareaArchivoActual');
            if (tac2) { if (t.adjunto && t.adjunto.name) { tac2.hidden = false; tac2.textContent = 'Adjunto actual: ' + t.adjunto.name + ' (elige otro archivo para reemplazarlo)'; } else { tac2.hidden = true; } }
            document.getElementById('formTareaTitulo').textContent = 'Editar tarea';
            document.getElementById('btnCrearTarea').textContent = 'GUARDAR CAMBIOS';
            var cancel = document.getElementById('btnCancelarEditTarea');
            if (cancel) cancel.hidden = false;
            window.scrollTo({ top: 0, behavior: 'smooth' });
        });
    });
}

function aulaCancelarEditTarea() {
    document.getElementById('tareaEditId').value = '';
    document.getElementById('tareaTitulo').value = '';
    document.getElementById('tareaDesc').value = '';
    document.getElementById('tareaGrupo').value = '';
    document.getElementById('tareaFecha').value = '';
    var th2 = document.getElementById('tareaHora'); if (th2) th2.value = '';
    document.getElementById('formTareaTitulo').textContent = 'Publicar tarea';
    document.getElementById('btnCrearTarea').textContent = 'PUBLICAR TAREA';
    var cancel = document.getElementById('btnCancelarEditTarea');
    if (cancel) cancel.hidden = true;
    var err = document.getElementById('tareaError');
    if (err) err.textContent = '';
    var ta = document.getElementById('tareaArchivo'); if (ta) { try { ta.value = ''; } catch (e) {} }
    var tac = document.getElementById('tareaArchivoActual'); if (tac) { tac.hidden = true; tac.textContent = ''; }
}

/* ---------- Adjuntos de tareas ---------- */
function aulaAdjuntoTareaHtml(t) {
    if (!t || !t.adjunto || !t.adjunto.name) return '';
    var kb = t.adjunto.size ? (' · ' + (t.adjunto.size > 1048576 ? (t.adjunto.size / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(t.adjunto.size / 1024)) + ' KB')) : '';
    return '<p class="aula-adjunto">📎 <a href="#" class="btn-descarga" data-adj-tarea="' + aulaEsc(t.id) + '">' + aulaEsc(t.adjunto.name) + '</a><small>' + kb + '</small></p>';
}
function aulaDescargarAdjuntoTarea(id) {
    var t = (aulaLoad(AULA_KEYS.tareas, []) || []).find(function (x) { return x && x.id === id; });
    if (!t || !t.adjunto) return;
    var a = t.adjunto;
    function descargar(dataUrl) {
        if (!dataUrl) { aulaAvisoNube('El archivo adjunto no está disponible. Pide al docente que lo vuelva a cargar.'); return; }
        var link = document.createElement('a');
        link.href = dataUrl; link.download = a.name || 'adjunto';
        document.body.appendChild(link); link.click(); link.remove();
    }
    var local = a.dataRef ? aulaIdbGet(a.dataRef).then(function (rec) { return rec && rec.data ? rec.data : null; }).catch(function () { return null; }) : Promise.resolve(null);
    local.then(function (d) {
        if (d) return descargar(d);
        if (window.GeoCloud && GeoCloud.isOn && GeoCloud.isOn() && a.cloud) {
            return GeoCloud.cloudGet('tareaArchivos/' + id).then(function (rec) { descargar(rec && rec.data); });
        }
        descargar(null);
    });
}
document.addEventListener('click', function (e) {
    var el = e.target && e.target.closest ? e.target.closest('[data-adj-tarea]') : null;
    if (!el) return;
    e.preventDefault();
    aulaDescargarAdjuntoTarea(el.getAttribute('data-adj-tarea'));
});


/* ========== Notificaciones (panel desplegable) ========== */
function aulaNotifStorageKey(user) {
    user = user || (typeof aulaGetSession === 'function' ? aulaGetSession() : null);
    var em = (user && (user.email || user.id)) ? String(user.email || user.id).toLowerCase() : 'anon';
    return 'geometrics_notificaciones_' + em.replace(/[^a-z0-9@._-]/g, '_');
}
function aulaLoadNotifs(user) {
    try {
        var raw = localStorage.getItem(aulaNotifStorageKey(user));
        var list = raw ? JSON.parse(raw) : [];
        return Array.isArray(list) ? list : [];
    } catch (e) { return []; }
}
function aulaSaveNotifs(user, list) {
    try {
        localStorage.setItem(aulaNotifStorageKey(user), JSON.stringify(list || []));
    } catch (e) { console.warn('notif save', e); }
}
function aulaPushNotif(targetUser, payload) {
    if (!targetUser || !payload) return;
    var list = aulaLoadNotifs(targetUser);
    list.unshift({
        id: (typeof aulaUid === 'function' ? aulaUid() : ('n' + Date.now() + Math.random().toString(16).slice(2))),
        title: payload.title || 'Aviso',
        body: payload.body || '',
        type: payload.type || 'info',
        ref: payload.ref || '',
        createdAt: Date.now(),
        read: false
    });
    if (list.length > 100) list = list.slice(0, 100);
    aulaSaveNotifs(targetUser, list);
}
function aulaNotifUnreadCount(user) {
    return aulaLoadNotifs(user).filter(function (n) { return n && !n.read; }).length;
}
function aulaMarkNotifsRead(user, id) {
    var list = aulaLoadNotifs(user);
    list.forEach(function (n) {
        if (!id || (n && n.id === id)) n.read = true;
    });
    aulaSaveNotifs(user, list);
}
function aulaRefreshNotifBadges() {
    var user = typeof aulaGetSession === 'function' ? aulaGetSession() : null;
    if (!user) return;
    var n = aulaNotifUnreadCount(user);
    ['avNotifBadge', 'dpNotifBadge', 'dpNotifBadge2'].forEach(function (id) {
        var b = document.getElementById(id);
        if (!b) return;
        if (n > 0) {
            b.hidden = false;
            b.removeAttribute('hidden');
            b.textContent = String(n);
            b.style.display = '';
        } else {
            b.hidden = true;
            b.setAttribute('hidden', '');
            b.textContent = '0';
        }
    });
}
function aulaRenderNotifPanel(listId, badgeId) {
    var user = typeof aulaGetSession === 'function' ? aulaGetSession() : null;
    var listEl = document.getElementById(listId);
    var list = aulaLoadNotifs(user);
    aulaRefreshNotifBadges();
    if (!listEl) return;
    if (!list.length) {
        listEl.innerHTML = '<div class="av-notif-empty">No tienes notificaciones nuevas.<br><small>Cuando publiquen tareas o lleguen entregas, aparecerán aquí.</small></div>';
        return;
    }
    listEl.innerHTML = list.slice(0, 40).map(function (n) {
        var when = '';
        try {
            when = new Date(n.createdAt).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' });
        } catch (e) {}
        var title = (typeof aulaEsc === 'function' ? aulaEsc(n.title) : String(n.title || ''));
        var body = (typeof aulaEsc === 'function' ? aulaEsc(n.body) : String(n.body || ''));
        var id = (typeof aulaEsc === 'function' ? aulaEsc(n.id) : String(n.id || ''));
        var ref = (typeof aulaEsc === 'function' ? aulaEsc(n.ref || '') : String(n.ref || ''));
        return '<button type="button" class="av-notif-item' + (n.read ? '' : ' unread') + '" data-notif-id="' + id + '" data-notif-ref="' + ref + '">' +
            '<strong>' + title + '</strong>' +
            '<span>' + body + (when ? (' · ' + when) : '') + '</span></button>';
    }).join('');
    listEl.querySelectorAll('[data-notif-id]').forEach(function (btn) {
        btn.addEventListener('click', function (ev) {
            ev.preventDefault();
            ev.stopPropagation();
            var id = btn.getAttribute('data-notif-id');
            aulaMarkNotifsRead(user, id);
            aulaRenderNotifPanel(listId, badgeId);
            var ref = btn.getAttribute('data-notif-ref') || '';
            if (ref === 'tareas' && user && user.rol === 'estudiante') {
                try {
                    if (window.GeoMetricsAulaVirtual && GeoMetricsAulaVirtual.setView) GeoMetricsAulaVirtual.setView('tareas');
                } catch (e) {}
            }
            if (ref === 'entregas' && user && user.rol === 'docente') {
                try {
                    if (window.DocenteDashboard && DocenteDashboard.setView) DocenteDashboard.setView('entregas');
                } catch (e2) {}
            }
        });
    });
}
function aulaCloseAllNotifPanels() {
    ['avNotifPanel', 'dpNotifPanel'].forEach(function (id) {
        var el = document.getElementById(id);
        if (!el) return;
        el.hidden = true;
        el.setAttribute('hidden', '');
        el.classList.remove('is-open');
        el.style.display = 'none';
    });
}
function aulaOpenNotifPanel(panelId, listId, badgeId) {
    var p = document.getElementById(panelId);
    if (!p) return;
    aulaCloseAllNotifPanels();
    p.hidden = false;
    p.removeAttribute('hidden');
    p.classList.add('is-open');
    p.style.display = 'block';
    aulaRenderNotifPanel(listId, badgeId);
}
function aulaToggleNotifPanel(panelId, listId, badgeId) {
    var p = document.getElementById(panelId);
    if (!p) return;
    var isOpen = !p.hidden && p.classList.contains('is-open');
    if (isOpen) {
        aulaCloseAllNotifPanels();
    } else {
        aulaOpenNotifPanel(panelId, listId, badgeId);
    }
}
function aulaBindNotifUI() {
    var b1 = document.getElementById('avBtnNotif');
    if (b1 && !b1._notifBound) {
        b1._notifBound = true;
        b1.addEventListener('click', function (e) {
            e.preventDefault();
            e.stopPropagation();
            aulaToggleNotifPanel('avNotifPanel', 'avNotifList', 'avNotifBadge');
        });
    }
    var b2 = document.getElementById('dpBtnNotif');
    if (b2 && !b2._notifBound) {
        b2._notifBound = true;
        b2.addEventListener('click', function (e) {
            e.preventDefault();
            e.stopPropagation();
            if (e.stopImmediatePropagation) e.stopImmediatePropagation();
            // Nunca cambiar de vista al abrir el panel
            aulaToggleNotifPanel('dpNotifPanel', 'dpNotifList', 'dpNotifBadge');
        }, true);
    }
    var b3 = document.getElementById('dpBtnNotif2');
    if (b3 && !b3._notifBound) {
        b3._notifBound = true;
        b3.addEventListener('click', function (e) {
            e.preventDefault();
            e.stopPropagation();
            aulaToggleNotifPanel('dpNotifPanel', 'dpNotifList', 'dpNotifBadge');
        });
    }
    var m1 = document.getElementById('avNotifMarkAll');
    if (m1 && !m1._notifBound) {
        m1._notifBound = true;
        m1.addEventListener('click', function (e) {
            e.preventDefault();
            e.stopPropagation();
            aulaMarkNotifsRead(typeof aulaGetSession === 'function' ? aulaGetSession() : null);
            aulaRenderNotifPanel('avNotifList', 'avNotifBadge');
        });
    }
    var m2 = document.getElementById('dpNotifMarkAll');
    if (m2 && !m2._notifBound) {
        m2._notifBound = true;
        m2.addEventListener('click', function (e) {
            e.preventDefault();
            e.stopPropagation();
            aulaMarkNotifsRead(typeof aulaGetSession === 'function' ? aulaGetSession() : null);
            aulaRenderNotifPanel('dpNotifList', 'dpNotifBadge');
        });
    }
    if (!document._gmNotifOutside) {
        document._gmNotifOutside = true;
        document.addEventListener('click', function (e) {
            var t = e.target;
            if (t && t.closest && (t.closest('#avNotifWrap') || t.closest('#dpNotifWrap'))) return;
            aulaCloseAllNotifPanels();
        });
        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape') aulaCloseAllNotifPanels();
        });
    }
    aulaRefreshNotifBadges();
}
function aulaNotifyStudentsNewTask(tarea) {
    if (!tarea) return;
    var users = typeof aulaLoad === 'function' ? aulaLoad(AULA_KEYS.users, []) : [];
    users.forEach(function (u) {
        if (!u || u.rol === 'docente') return;
        if (u.notifTareas === false) return;
        var ok = false;
        try {
            if (typeof aulaTareasParaEstudiante === 'function') {
                ok = (aulaTareasParaEstudiante(u) || []).some(function (t) { return t.id === tarea.id; });
            }
            if (!ok && typeof aulaMateriasUsuario === 'function') {
                var mats = aulaMateriasUsuario(u) || [];
                ok = mats.some(function (m) {
                    var nom = (m && (m.nombre || m)) || '';
                    var misma = !tarea.materia || String(tarea.materia) === String(nom);
                    var gT = String(tarea.grupo || '').trim().toLowerCase();
                    var gU = String((m && m.grupo) || '').trim().toLowerCase();
                    return misma && (!gT || !gU || gT === gU);
                });
            }
        } catch (e) { ok = true; }
        if (!ok) return;
        aulaPushNotif(u, {
            title: 'Nueva tarea: ' + (tarea.titulo || 'Actividad'),
            body: (tarea.materia || 'GeoMetrics') + (tarea.fechaLimite ? (' · Límite ' + tarea.fechaLimite) : ''),
            type: 'tarea',
            ref: 'tareas'
        });
    });
    aulaRefreshNotifBadges();
}
function aulaNotifyDocenteNuevaEntrega(entrega, tarea) {
    if (!tarea || !tarea.docenteId) return;
    var users = typeof aulaLoad === 'function' ? aulaLoad(AULA_KEYS.users, []) : [];
    var doc = users.find(function (u) { return u && u.id === tarea.docenteId; });
    if (!doc) return;
    aulaPushNotif(doc, {
        title: 'Nueva entrega recibida',
        body: (entrega && entrega.estudianteNombre ? entrega.estudianteNombre : 'Estudiante') + ' · ' + (tarea.titulo || 'Tarea'),
        type: 'entrega',
        ref: 'entregas'
    });
}
function aulaNotifyEstudianteNota(entrega, tarea) {
    if (!entrega || !entrega.estudianteId) return;
    var users = typeof aulaLoad === 'function' ? aulaLoad(AULA_KEYS.users, []) : [];
    var est = users.find(function (u) { return u && u.id === entrega.estudianteId; });
    if (!est) return;
    aulaPushNotif(est, {
        title: 'Calificación registrada',
        body: (tarea && tarea.titulo ? tarea.titulo + ' · ' : '') + 'Nota: ' + String(entrega.nota),
        type: 'nota',
        ref: 'tareas'
    });
}

function aulaCrearTarea() {
    var user = aulaRequireSession();
    if (!user || user.rol !== 'docente') return;
    var err = document.getElementById('tareaError');
    if (err) err.textContent = '';
    var editId = (document.getElementById('tareaEditId') || {}).value || '';
    var titulo = (document.getElementById('tareaTitulo').value || '').trim();
    var desc = (document.getElementById('tareaDesc').value || '').trim();
    var materia = document.getElementById('tareaMateria').value;
    var grupo = (document.getElementById('tareaGrupo').value || '').trim();
    var fecha = document.getElementById('tareaFecha').value || '';
    var hora = (document.getElementById('tareaHora') || {}).value || '';
    if (!titulo) { err.textContent = 'Escribe un título.'; return; }

    var adjIn = document.getElementById('tareaArchivo');
    var adjFile = adjIn && adjIn.files && adjIn.files[0];
    if (adjFile && !aulaCrearTarea._adj) {
        if (adjFile.size > 100 * 1024 * 1024) { err.textContent = 'El archivo adjunto supera 100 MB.'; return; }
        var btnC = document.getElementById('btnCrearTarea');
        if (btnC) btnC.disabled = true;
        err.textContent = 'Subiendo archivo adjunto…';
        aulaReadFileAsDataURL(adjFile, 100 * 1024 * 1024).then(function (fd) {
            return aulaGuardarArchivoGrande(fd).then(function (meta) {
                aulaCrearTarea._adj = { name: fd.name, type: fd.type, size: fd.size, dataRef: meta.dataRef, _data: fd.data };
            });
        }).then(function () {
            if (btnC) btnC.disabled = false;
            aulaCrearTarea();
        }).catch(function (e) {
            if (btnC) btnC.disabled = false;
            err.textContent = (e && e.message) ? e.message : 'No se pudo leer el archivo adjunto.';
        });
        return;
    }
    var adjMeta = aulaCrearTarea._adj || null;
    aulaCrearTarea._adj = null;
    if (adjMeta) {
        /* base64 compartido en la nube (hasta ~6 MB); la tarea guarda solo los metadatos */
        var adjData = adjMeta._data; delete adjMeta._data;
        adjMeta.cloud = false;
        adjMeta._pending = adjData;
    }

    var tareas = aulaLoad(AULA_KEYS.tareas, []);
    if (editId) {
        var idx = tareas.findIndex(function(t) { return t.id === editId; });
        if (idx >= 0) {
            tareas[idx].titulo = titulo;
            tareas[idx].descripcion = desc;
            tareas[idx].materia = materia;
            tareas[idx].grupo = grupo;
            tareas[idx].fechaLimite = fecha;
            tareas[idx].horaLimite = hora;
            if (adjMeta) tareas[idx].adjunto = adjMeta;
        }
    } else {
        tareas.push({
            id: aulaUid(),
            titulo: titulo,
            descripcion: desc,
            materia: materia,
            grupo: grupo,
            fechaLimite: fecha,
            horaLimite: hora,
            docenteId: user.id,
            docenteNombre: (typeof aulaNombreVisible === 'function' ? aulaNombreVisible(user) : (user.nombre || user.nombres || 'Docente')),
            creada: new Date().toISOString()
        });
        if (adjMeta) tareas[tareas.length - 1].adjunto = adjMeta;
    }
    /* subir el adjunto a la nube y quitar el base64 temporal de los metadatos */
    (function () {
        var tt = editId ? tareas.find(function (t) { return t.id === editId; }) : tareas[tareas.length - 1];
        if (!tt || !tt.adjunto || !tt.adjunto._pending) return;
        var data = tt.adjunto._pending; delete tt.adjunto._pending;
        if (window.GeoCloud && GeoCloud.isOn && GeoCloud.isOn() && data.length <= 8 * 1024 * 1024) {
            tt.adjunto.cloud = true;
            GeoCloud.cloudSet('tareaArchivos/' + tt.id, { name: tt.adjunto.name, type: tt.adjunto.type, size: tt.adjunto.size, data: data }).then(function (ok) {
                if (!ok) aulaAvisoNube('La tarea se publicó, pero el archivo adjunto no se pudo subir a la nube: solo lo verás tú en este equipo.');
            });
        } else if (window.GeoCloud && GeoCloud.isOn && GeoCloud.isOn()) {
            aulaAvisoNube('El adjunto supera 8 MB: la tarea se publicó, pero los estudiantes no podrán descargarlo desde otros equipos.');
        }
    })();
    aulaSave(AULA_KEYS.tareas, tareas);
    try {
        if (window.GeoCloud && GeoCloud.isOn() && GeoCloud.pushTareas) {
            GeoCloud.pushTareas(tareas).then(function () {
                console.info('Tareas sincronizadas en la nube:', tareas.length);
            });
        }
    } catch (ePush) {}
    try {
        if (!editId) {
            var publicada = tareas[tareas.length - 1];
            if (typeof aulaNotifyStudentsNewTask === 'function') aulaNotifyStudentsNewTask(publicada);
        }
    } catch (eN) {}
    aulaCancelarEditTarea();
    aulaRenderDocente();
    try { if (window.GeoMetricsAulaVirtual && GeoMetricsAulaVirtual.refresh) GeoMetricsAulaVirtual.refresh(); } catch (eR) {}
    try { if (typeof aulaRefreshNotifBadges === 'function') aulaRefreshNotifBadges(); } catch (eB) {}
}

function aulaRenderPresDocente() {
    var box = document.getElementById('listaPresDocente');
    if (!box) return;
    var user = aulaGetSession();
    var list = aulaLoad(AULA_KEYS.presentaciones, []).filter(function(p) { return p.docenteId === user.id; });
    if (!list.length) {
        box.innerHTML = '<p class="aula-vacio">No hay presentaciones cargadas.</p>';
        return;
    }
    box.innerHTML = list.slice().reverse().map(function(p) {
        return '<div class="aula-item">' +
            '<strong>' + aulaEsc(p.titulo) + '</strong>' +
            '<p>' + aulaEsc(p.materia) + ' · Grupo ' + aulaEsc(p.grupo || 'Todos') + '</p>' +
            '<small>' + aulaEsc(p.fileName) + ' · ' + aulaFormatDate(p.creada) + '</small>' +
            '<div class="aula-item-acciones">' +
            (p.data ? '<a class="btn-descarga" download="' + aulaEsc(p.fileName) + '" href="' + p.data + '">Descargar</a>' : '') +
            ' <button type="button" class="btn-item-del" data-del-pres="' + p.id + '">Eliminar</button>' +
            '</div></div>';
    }).join('');
    box.querySelectorAll('[data-del-pres]').forEach(function(btn) {
        btn.addEventListener('click', function() {
            var id = btn.getAttribute('data-del-pres');
            gmConfirm('¿Eliminar esta presentación?', { titulo: 'Eliminar presentación' }).then(function(ok) {
                if (!ok) return;
                var list2 = aulaLoad(AULA_KEYS.presentaciones, []).filter(function(p) { return p.id !== id; });
                aulaSave(AULA_KEYS.presentaciones, list2);
                aulaRenderPresDocente();
                aulaActualizarResumenDocente();
            });
        });
    });
}


function aulaSubirPres() {
    var user = aulaRequireSession();
    if (!user || user.rol !== 'docente') return;
    var err = document.getElementById('presError');
    if (err) err.textContent = '';
    var titulo = (document.getElementById('presTitulo').value || '').trim();
    var materia = document.getElementById('presMateria').value;
    var grupo = (document.getElementById('presGrupo').value || '').trim();
    var fileInput = document.getElementById('presArchivo');
    if (!titulo) {
        if (err) err.textContent = 'Escribe un título.';
        return;
    }
    if (!fileInput || !fileInput.files || !fileInput.files[0]) {
        if (err) err.textContent = 'Selecciona un archivo.';
        return;
    }
    var file = fileInput.files[0];
    // Permitir hasta ~4MB; avisar si es muy grande
    if (file.size > 100 * 1024 * 1024) {
        if (err) err.textContent = 'El archivo supera 100 MB.';
        return;
    }
    aulaReadFileAsDataURL(file, 105 * 1024 * 1024).then(function(fileData) {
        var list = aulaLoad(AULA_KEYS.presentaciones, []);
        list.push({
            id: aulaUid(),
            titulo: titulo,
            materia: materia,
            grupo: grupo,
            docenteId: user.id,
            docenteNombre: user.nombre,
            fileName: fileData.name,
            data: fileData.data,
            creada: new Date().toISOString()
        });
        try {
            aulaSave(AULA_KEYS.presentaciones, list);
        } catch (e) {
            if (err) err.textContent = 'No se pudo guardar (almacenamiento lleno). Reduce el tamaño del archivo.';
            return;
        }
        document.getElementById('presTitulo').value = '';
        document.getElementById('presGrupo').value = '';
        fileInput.value = '';
        if (err) err.textContent = '';
        aulaRenderPresDocente();
        if (typeof aulaActualizarResumenDocente === 'function') aulaActualizarResumenDocente();
        alert('Presentación subida correctamente.');
    }).catch(function(e) {
        if (err) err.textContent = (e && e.message) ? e.message : 'Error al leer el archivo';
    });
}

function aulaRenderEstudiantes() {
    var box = document.getElementById('listaEstudiantes');
    if (!box) return;
    box.innerHTML = '<p class="aula-vacio">Cargando estudiantes…</p>';

    function pintar() {
    var materia = (document.getElementById('filtroMateriaEst') || {}).value || '';
    var grupo = ((document.getElementById('filtroGrupoEst') || {}).value || '').trim();
    var docUser = typeof aulaGetSession === 'function' ? aulaGetSession() : null;
    var students = aulaLoad(AULA_KEYS.users, []).filter(function(u) {
        return u && u.rol === 'estudiante' && u.email;
    });
    // El docente solo ve los estudiantes de SUS materias y SUS grupos
    var mapaDoc = null;
    if (docUser && docUser.rol === 'docente') {
        // Sin materias registradas no dicta ningún grupo: la lista queda vacía
        mapaDoc = aulaGruposDocente(docUser);
        students = students.filter(function(u) {
            return aulaEsEstudianteDeDocente(u, docUser, mapaDoc);
        });
    }
    if (materia || grupo) {
        students = students.filter(function(u) {
            return aulaUsuarioCoincideMateriaGrupo(u, materia, grupo);
        });
    }
    if (!students.length) {
        var aviso;
        if (mapaDoc && !Object.keys(mapaDoc).length) {
            aviso = 'No tienes materias ni grupos registrados. Vuelve a registrarte indicando las materias y los grupos que dictas.';
        } else {
            aviso = 'No hay estudiantes matriculados en tus materias y grupos' + ((materia || grupo) ? ' con ese filtro' : '') + '.';
        }
        box.innerHTML = '<p class="aula-vacio">' + aviso + '</p>';
        return;
    }
    // Columnas: si hay filtro de materia, solo mostrar esa materia + su grupo
    var colMateria = materia ? 'Materia' : 'Materias';
    var colGrupo = 'Grupo';
    box.innerHTML = '<table class="aula-tabla"><thead><tr><th></th><th>Nombre</th><th>Correo</th><th>' + colMateria + '</th><th>' + colGrupo + '</th></tr></thead><tbody>' +
        students.map(function(s) {
            var mats = aulaMateriasUsuario(s);
            var matStr, grpStr;
            if (materia) {
                var found = mats.find(function(m) { return m.nombre === materia; });
                matStr = materia;
                grpStr = found ? (found.grupo || '—') : (s.grupo || '—');
                if (grupo) grpStr = grupo; // el filtro de grupo ya limitó la lista
            } else {
                var propias = mapaDoc ? aulaMateriasDeDocente(s, docUser, mapaDoc) : mats;
                if (!propias.length) propias = mats;
                matStr = propias.map(function(m) { return m.nombre; }).join(', ') || (s.materia || '—');
                grpStr = propias.map(function(m) { return (m.grupo || '—'); }).join(', ') || (s.grupo || '—');
            }
            var foto = (s.foto || s.photo)
                ? '<img class="tabla-foto" src="' + String(s.foto || s.photo).replace(/"/g, '&quot;') + '" alt="">'
                : '<span class="tabla-foto tabla-foto-ini">' + aulaEsc(aulaIniciales(s.nombre)) + '</span>';
            return '<tr><td>' + foto + '</td><td>' + aulaEsc(s.nombre) + (window.GMV ? GMV.slot(s.email, 'xs') : '') + '</td><td>' + aulaEsc(s.email) + '</td><td>' +
                aulaEsc(matStr) + '</td><td>' + aulaEsc(grpStr) + '</td></tr>';
        }).join('') + '</tbody></table>';

    }
    if (window.GeoCloud && GeoCloud.isOn() && typeof GeoCloud.pullUsersAndApply === 'function') {
        GeoCloud.pullUsersAndApply().then(pintar).catch(pintar);
    } else {
        pintar();
    }
}

function aulaGuardarCalificacion(id, box) {
    var notaEl = box.querySelector('.input-nota[data-nota-id="' + id + '"]');
    var comEl = box.querySelector('.input-comentario-doc[data-com-id="' + id + '"]');
    var nota = notaEl ? notaEl.value : '';
    var com = comEl ? comEl.value : '';
    if (nota === '' || isNaN(Number(nota))) {
        alert('Ingresa una nota numérica (0 a 5).');
        return;
    }
    var n = Number(nota);
    if (n < 0 || n > 5) {
        alert('La nota debe estar entre 0 y 5.');
        return;
    }
    var list = aulaLoad(AULA_KEYS.entregas, []);
    var i = list.findIndex(function(x) { return x.id === id; });
    if (i < 0) {
        alert('No se encontró la entrega.');
        return;
    }
    list[i].nota = n;
    list[i].comentarioDocente = com;
    list[i].calificadaEn = new Date().toISOString();
    aulaSave(AULA_KEYS.entregas, list);
    try {
        var tareaG = (aulaLoad(AULA_KEYS.tareas, []) || []).find(function (t) { return t.id === list[i].tareaId; });
        if (typeof aulaNotifyEstudianteNota === 'function') aulaNotifyEstudianteNota(list[i], tareaG || {});
    } catch (eNg) {}
    aulaRenderEntregasDocente();
    if (typeof aulaActualizarResumenDocente === 'function') aulaActualizarResumenDocente();
    try { if (typeof aulaRefreshNotifBadges === 'function') aulaRefreshNotifBadges(); } catch (eB) {}
}


/** Extrae texto de comentario + archivo (.txt o PDF con pdf.js). */
function aulaDataUrlToUint8(dataUrl) {
    try {
        var b64 = String(dataUrl).split('base64,')[1];
        if (!b64) return null;
        var bin = atob(b64);
        var arr = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        return arr;
    } catch (e) { return null; }
}

function aulaLoadPdfJs() {
    return new Promise(function(resolve, reject) {
        if (window.pdfjsLib) return resolve(window.pdfjsLib);
        var s = document.createElement('script');
        s.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
        s.onload = function() {
            if (window.pdfjsLib) {
                window.pdfjsLib.GlobalWorkerOptions.workerSrc =
                    'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
                resolve(window.pdfjsLib);
            } else reject(new Error('pdf.js no cargó'));
        };
        s.onerror = function() { reject(new Error('No se pudo cargar pdf.js')); };
        document.head.appendChild(s);
    });
}

function aulaExtraerTextoDeDataUrl(dataUrl, fileName) {
    return new Promise(function(resolve) {
        if (!dataUrl) return resolve('');
        var name = String(fileName || '').toLowerCase();
        var isText = /\.(txt|md|csv|json|log|py|js|html|css|tex)$/i.test(name) ||
            String(dataUrl).indexOf('data:text/') === 0;
        if (isText) {
            try {
                var raw = dataUrl;
                if (raw.indexOf('base64,') >= 0) {
                    var b64 = raw.split('base64,')[1] || '';
                    var bin = atob(b64);
                    try { resolve(decodeURIComponent(escape(bin))); }
                    catch (e1) { resolve(bin); }
                } else if (raw.indexOf(',') >= 0) {
                    resolve(decodeURIComponent(raw.split(',').slice(1).join(',') || ''));
                } else resolve('');
            } catch (e2) { resolve(''); }
            return;
        }
        if (/\.pdf$/i.test(name) || String(dataUrl).indexOf('application/pdf') >= 0) {
            var bytes = aulaDataUrlToUint8(dataUrl);
            if (!bytes) return resolve('');
            aulaLoadPdfJs().then(function(pdfjsLib) {
                return pdfjsLib.getDocument({ data: bytes }).promise;
            }).then(function(pdf) {
                var maxPages = Math.min(pdf.numPages || 1, 15);
                var parts = [];
                var chain = Promise.resolve();
                for (var p = 1; p <= maxPages; p++) {
                    (function(pageNum) {
                        chain = chain.then(function() {
                            return pdf.getPage(pageNum).then(function(page) {
                                return page.getTextContent().then(function(tc) {
                                    var line = (tc.items || []).map(function(it) { return it.str; }).join(' ');
                                    parts.push(line);
                                });
                            });
                        });
                    })(p);
                }
                return chain.then(function() { return parts.join('\n'); });
            }).then(function(txt) { resolve(txt || ''); })
              .catch(function() { resolve(''); });
            return;
        }
        resolve('');
    });
}

function aulaExtraerTextoEntregaAsync(e) {
    var partes = [];
    if (e.comentario) partes.push(String(e.comentario));
    return aulaResolverUrlArchivo(e).then(function(url) {
        if (!url) return partes.join('\n\n').trim();
        return aulaExtraerTextoDeDataUrl(url, e.fileName).then(function(t) {
            if (t) partes.push(t);
            return partes.join('\n\n').trim();
        });
    });
}

function aulaAnalizarTextoIA(texto) {
    var t = String(texto || '').trim();
    if (t.length < 40) {
        return {
            pct: 0,
            nivel: 'insuficiente',
            iaSugerida: 'No aplica',
            detalle: 'Texto demasiado corto para analizar. Pide al estudiante un archivo .txt/.pdf con texto seleccionable o pega el contenido en el comentario.',
            senales: [],
            fragmentos: [],
            textoMuestra: t,
            fuentesSugeridas: []
        };
    }

    var lower = t.toLowerCase();
    var words = t.split(/\s+/).filter(Boolean);
    var sentences = t.split(/[.!?…\n]+/).map(function(s) { return s.trim(); }).filter(function(s) { return s.length > 12; });
    var score = 0;
    var senales = [];
    var fragmentos = [];

    function contextoDe(frase) {
        var idx = lower.indexOf(frase.toLowerCase());
        if (idx < 0) return frase;
        var from = Math.max(0, idx - 60);
        var to = Math.min(t.length, idx + frase.length + 80);
        var slice = t.slice(from, to).replace(/\s+/g, ' ').trim();
        if (from > 0) slice = '…' + slice;
        if (to < t.length) slice = slice + '…';
        return slice;
    }

    // Frases típicas de LLM
    var frasesIA = [
        'en conclusión', 'en resumen', 'es importante destacar', 'cabe destacar',
        'en el contexto de', 'de manera significativa', 'a lo largo de este',
        'como se puede observar', 'es fundamental', 'resulta relevante',
        'en este sentido', 'por otro lado', 'además, es necesario',
        'desde una perspectiva', 'en el presente trabajo', 'el objetivo principal',
        'según la información proporcionada', 'de manera general', 'es preciso señalar',
        'a continuación se presenta', 'como se mencionó anteriormente'
    ];
    var hitsFrase = 0;
    frasesIA.forEach(function(f) {
        if (lower.indexOf(f) >= 0) {
            hitsFrase++;
            fragmentos.push({
                tipo: 'Frase formulaica (estilo IA)',
                frase: f,
                contexto: contextoDe(f)
            });
        }
    });
    if (hitsFrase >= 1) {
        score += Math.min(28, hitsFrase * 7);
        senales.push('Frases formulaicas típicas de texto generado (' + hitsFrase + ')');
    }

    // Uniformidad de oraciones
    if (sentences.length >= 4) {
        var lens = sentences.map(function(s) { return s.split(/\s+/).length; });
        var mean = lens.reduce(function(a, b) { return a + b; }, 0) / lens.length;
        var variance = lens.reduce(function(a, b) { return a + Math.pow(b - mean, 2); }, 0) / lens.length;
        var std = Math.sqrt(variance);
        if (std < 4 && mean > 12) {
            score += 18;
            senales.push('Longitud de oraciones muy uniforme');
            fragmentos.push({
                tipo: 'Estructura uniforme',
                frase: 'oraciones ~' + mean.toFixed(0) + ' palabras',
                contexto: sentences.slice(0, 2).join(' / ').slice(0, 180) + '…'
            });
        } else if (std < 6) {
            score += 8;
            senales.push('Variación moderada-baja en longitud de oraciones');
        }
    }

    // Conectores
    var conectorList = ['además', 'asimismo', 'por consiguiente', 'en consecuencia', 'no obstante', 'sin embargo', 'por lo tanto', 'en efecto', 'cabe señalar'];
    var hitsCon = [];
    conectorList.forEach(function(c) {
        var re = new RegExp('\\b' + c + '\\b', 'gi');
        var m;
        while ((m = re.exec(t)) !== null) {
            hitsCon.push(c);
            if (fragmentos.length < 20) {
                fragmentos.push({
                    tipo: 'Conector formal',
                    frase: c,
                    contexto: contextoDe(m[0])
                });
            }
        }
    });
    var dens = words.length ? (hitsCon.length / words.length) * 100 : 0;
    if (dens > 1.2) {
        score += 15;
        senales.push('Alta densidad de conectores formales (' + dens.toFixed(1) + '%)');
    } else if (dens > 0.6) {
        score += 7;
        senales.push('Uso frecuente de conectores formales');
    }

    // Bigrams repetidos
    var bigrams = {};
    for (var i = 0; i < words.length - 1; i++) {
        var bg = (words[i] + ' ' + words[i + 1]).toLowerCase();
        if (bg.length < 6) continue;
        bigrams[bg] = (bigrams[bg] || 0) + 1;
    }
    var repBgs = Object.keys(bigrams).filter(function(k) { return bigrams[k] >= 3; })
        .sort(function(a, b) { return bigrams[b] - bigrams[a]; });
    if (repBgs.length >= 2) {
        score += 12;
        senales.push('Repetición de expresiones (posible plantilla)');
        repBgs.slice(0, 4).forEach(function(bg) {
            fragmentos.push({
                tipo: 'Expresión repetida ×' + bigrams[bg],
                frase: bg,
                contexto: contextoDe(bg)
            });
        });
    }

    var primera = (lower.match(/\b(yo|nosotros|me|mi|creo que|pienso que|en mi opinión)\b/g) || []).length;
    if (words.length > 80 && primera === 0) {
        score += 10;
        senales.push('Ausencia de voz personal (estilo impersonal muy uniforme)');
    }

    var listas = (t.match(/^\s*(\d+[\.\)]|[-•])\s+/gm) || []).length;
    if (listas >= 5) {
        score += 8;
        senales.push('Estructura muy ordenada (listas frecuentes)');
    }

    // Pistas de posible copia de fuentes académicas conocidas (palabras clave + atribución sugerida)
    var fuentesSugeridas = [];
    var fuentesCatalogo = [
        { keys: ['mohr', 'coulomb', 'ángulo de fricción', 'cohesión', 'corte directo'], fuente: 'Guía FLA-23 / ASTM D 3080 — ensayo de corte directo; Das, Principles of Geotechnical Engineering' },
        { keys: ['límite líquido', 'límite plástico', 'atterberg', 'índice de plasticidad'], fuente: 'FLA-23 / ASTM D 4318 — límites de Atterberg; INV E-125' },
        { keys: ['contenido de humedad', 'contenido de agua', 'astm d 2216'], fuente: 'FLA-23 / ASTM D 2216 / INV E-122 — contenido de humedad' },
        { keys: ['granulometr', 'curva granulométrica', 'tamiz'], fuente: 'FLA-23 / ASTM D 422 / INV E-123 — granulometría' },
        { keys: ['nsr-10', 'estudio geotécnico', 'título h'], fuente: 'NSR-10 Título H — Estudios geotécnicos' },
        { keys: ['proctor', 'compactación', 'humedad óptima'], fuente: 'FLA-23 / ASTM D 698–1557 — compactación Proctor' },
        { keys: ['consolidación', 'edómetro', 'índice de compresión'], fuente: 'FLA-23 / ASTM D 2435 — consolidación unidimensional' },
        { keys: ['shelby', 'tubo de pared delgada', 'muestra inalterada'], fuente: 'FLA-23 / ASTM D 1587 / INV E-105 — tubos Shelby' }
    ];
    fuentesCatalogo.forEach(function(fc) {
        var ok = fc.keys.some(function(k) { return lower.indexOf(k) >= 0; });
        if (ok) {
            fuentesSugeridas.push(fc.fuente);
            var k0 = fc.keys.find(function(k) { return lower.indexOf(k) >= 0; });
            fragmentos.push({
                tipo: 'Posible origen temático (referencia de curso)',
                frase: k0,
                contexto: contextoDe(k0) + ' → ' + fc.fuente
            });
        }
    });
    // dedupe fuentes
    fuentesSugeridas = fuentesSugeridas.filter(function(v, i, arr) { return arr.indexOf(v) === i; });

    // Oraciones casi idénticas (auto-plagio / plantilla)
    var seen = {};
    sentences.forEach(function(s) {
        var key = s.toLowerCase().replace(/\s+/g, ' ').slice(0, 80);
        if (key.length < 30) return;
        if (seen[key]) {
            score += 5;
            fragmentos.push({
                tipo: 'Oración repetida / plantilla',
                frase: s.slice(0, 60) + '…',
                contexto: s.slice(0, 200)
            });
        }
        seen[key] = true;
    });

    score = Math.max(0, Math.min(95, Math.round(score)));

    var nivel, iaSugerida, detalle;
    if (score < 25) {
        nivel = 'bajo';
        iaSugerida = 'No se detectan indicios claros de IA';
        detalle = 'El texto muestra variación razonable o es corto. Revisa el contenido académicamente y las fuentes citadas.';
    } else if (score < 50) {
        nivel = 'medio';
        iaSugerida = 'Posible asistencia de IA (no identificable)';
        detalle = 'Hay señales mixtas. Podría ser texto humano formal, editado con IA o parcialmente generado. Revisa los fragmentos marcados abajo.';
    } else if (score < 75) {
        nivel = 'alto';
        iaSugerida = 'Patrones compatibles con LLM (ChatGPT / Claude / Gemini u otros)';
        detalle = 'Varias señales coinciden con texto generado o muy asistido. Abajo se listan fragmentos concretos del documento analizado.';
    } else {
        nivel = 'muy alto';
        iaSugerida = 'Muy probable texto generado por IA (LLM genérico)';
        detalle = 'Estilo altamente compatible con un LLM. La marca exacta no es certificable. Revisa fragmentos y fuentes temáticas sugeridas.';
    }

    if (!senales.length) senales.push('Análisis general de estilo y estructura');

    // Limitar fragmentos mostrados
    fragmentos = fragmentos.slice(0, 12);

    return {
        pct: score,
        nivel: nivel,
        iaSugerida: iaSugerida,
        detalle: detalle,
        senales: senales,
        fragmentos: fragmentos,
        textoMuestra: t.length > 2500 ? (t.slice(0, 2500) + '\n\n[… texto recortado para vista previa …]') : t,
        fuentesSugeridas: fuentesSugeridas,
        palabras: words.length
    };
}

function aulaDetectarIAEntrega(entregaId) {
    var box = document.getElementById('ai-res-' + entregaId);
    var list = aulaLoad(AULA_KEYS.entregas, []);
    var e = null;
    for (var i = 0; i < list.length; i++) {
        if (list[i].id === entregaId) { e = list[i]; break; }
    }
    if (!e) {
        alert('No se encontró la entrega.');
        return;
    }
    // Ocultar panel de calificación (el botón Calificar se mantiene)
    var calBox = document.getElementById('cal-box-' + entregaId);
    if (calBox) {
        calBox.hidden = true;
        calBox.style.display = 'none';
    }
    if (box) {
        box.hidden = false;
        box.style.display = '';
        box.innerHTML = '<p class="ai-loading">Analizando texto de la entrega…</p>';
    }

    aulaExtraerTextoEntregaAsync(e).then(function(texto) {
        var name = String(e.fileName || '').toLowerCase();
        var esBinario = !/\.(txt|md|csv|json|log|py|js|html|css|tex|pdf)$/i.test(name) && texto.length < 40;

        var r = aulaAnalizarTextoIA(texto);

        var color = r.pct >= 75 ? '#b91c1c' : (r.pct >= 50 ? '#c2410c' : (r.pct >= 25 ? '#a16207' : '#15803d'));

        var fragHtml = (r.fragmentos && r.fragmentos.length)
            ? r.fragmentos.map(function(f) {
                return '<div class="ai-frag">' +
                    '<div class="ai-frag-tipo">' + aulaEsc(f.tipo) + '</div>' +
                    '<div class="ai-frag-frase">«' + aulaEsc(f.frase) + '»</div>' +
                    '<div class="ai-frag-ctx">' + aulaEsc(f.contexto) + '</div>' +
                    '</div>';
            }).join('')
            : '<p class="ai-muted">No se extrajeron fragmentos concretos.</p>';

        var fuentesHtml = (r.fuentesSugeridas && r.fuentesSugeridas.length)
            ? '<ul class="ai-fuentes">' + r.fuentesSugeridas.map(function(f) {
                return '<li>' + aulaEsc(f) + '</li>';
            }).join('') + '</ul>'
            : '<p class="ai-muted">Sin coincidencias temáticas con el catálogo de la asignatura.</p>';

        var html = '<div class="ai-card">' +
            '<div class="ai-card-head">' +
            '<h4>Análisis orientativo de IA / similitud</h4>' +
            '<button type="button" class="btn-cerrar-ai" data-cerrar-ai="' + entregaId + '">Cerrar</button>' +
            '</div>' +
            '<p class="ai-pct" style="color:' + color + '"><strong>' + r.pct + '%</strong> probabilidad estimada de texto generado o muy asistido por IA</p>' +
            '<p><strong>Nivel:</strong> ' + aulaEsc(r.nivel) + ' · <strong>Palabras analizadas:</strong> ' + (r.palabras || 0) + '</p>' +
            '<p><strong>Indicación de origen:</strong> ' + aulaEsc(r.iaSugerida) + '</p>' +
            '<p>' + aulaEsc(r.detalle) + '</p>' +
            '<p><strong>Señales detectadas:</strong></p><ul class="ai-senales">' +
            r.senales.map(function(s) { return '<li>' + aulaEsc(s) + '</li>'; }).join('') +
            '</ul>' +
            '<h4 class="ai-sub">Fragmentos del documento (dónde aparece)</h4>' +
            '<div class="ai-frag-list">' + fragHtml + '</div>' +
            '<h4 class="ai-sub">Posibles fuentes temáticas de la asignatura</h4>' +
            fuentesHtml +
            '<h4 class="ai-sub">Texto extraído (vista previa)</h4>' +
            '<pre class="ai-texto">' + aulaEsc(r.textoMuestra || texto || '(vacío)') + '</pre>' +
            (esBinario && texto.length < 40
                ? '<p class="ai-warn">Poco texto extraíble. Preferible PDF con texto seleccionable o archivo .txt.</p>'
                : '') +
            '<p class="ai-disclaimer"><strong>Aviso:</strong> detector heurístico y educativo. No certifica plagio web ni identifica con certeza ChatGPT, Claude o Gemini. Las «fuentes temáticas» son coincidencias con el material del curso (FLA-23, ASTM, NSR-10), no una búsqueda en internet.</p>' +
            '</div>';

        if (box) {
            box.hidden = false;
            box.innerHTML = html;
            var btnCerrar = box.querySelector('[data-cerrar-ai]');
            if (btnCerrar) {
                btnCerrar.addEventListener('click', function(ev) {
                    ev.preventDefault();
                    ev.stopPropagation();
                    box.hidden = true;
                    box.style.display = 'none';
                    box.innerHTML = '';
                });
            }
        } else {
            alert('Probabilidad IA: ' + r.pct + '%\n' + r.iaSugerida + '\n\n' + r.detalle);
        }

        // Guardar último análisis en la entrega (opcional)
        e.aiDetect = {
            pct: r.pct,
            nivel: r.nivel,
            iaSugerida: r.iaSugerida,
            fecha: new Date().toISOString()
        };
        for (var j = 0; j < list.length; j++) {
            if (list[j].id === entregaId) list[j] = e;
        }
        aulaSave(AULA_KEYS.entregas, list);
        if (window.GeoCloud && typeof GeoCloud.syncUp === 'function') {
            try { GeoCloud.syncUp(); } catch (err) {}
        }
    }).catch(function() {
        if (box) box.innerHTML = '<p class="ai-warn">No se pudo analizar el archivo.</p>';
    });
}

function aulaRenderEntregasDocente() {
    var box = document.getElementById('listaEntregasDocente');
    if (!box) return;
    var user = aulaGetSession();
    if (!user) return;
    var mat = (document.getElementById('filtroMateriaEnt') || {}).value || '';
    var grp = ((document.getElementById('filtroGrupoEnt') || {}).value || '').trim().toLowerCase();

    var misTareas = aulaLoad(AULA_KEYS.tareas, []).filter(function(t) { return t.docenteId === user.id; });
    var ids = {};
    misTareas.forEach(function(t) { ids[t.id] = t; });
    var entregas = aulaLoad(AULA_KEYS.entregas, []).filter(function(e) { return ids[e.tareaId]; });
    if (mat) entregas = entregas.filter(function(e) {
        var t = ids[e.tareaId] || {};
        return (e.materia || t.materia) === mat;
    });
    if (grp) entregas = entregas.filter(function(e) {
        return aulaNormGrupo(e.grupo) === grp;
    });

    if (!entregas.length) {
        box.innerHTML = '<p class="aula-vacio">No hay entregas' + (mat || grp ? ' con ese filtro' : '') + '.</p>';
        return;
    }

    box.innerHTML = entregas.slice().reverse().map(function(e) {
        var t = ids[e.tareaId] || {};
        var calificada = e.nota != null && e.nota !== '';
        var plazo = typeof aulaPlazoInfo === 'function' ? aulaPlazoInfo(t, e.fecha) : { texto: '', clase: '' };
        return '<div class="aula-item entrega-item' + (calificada ? ' item-calificada' : '') + '">' +
            '<button type="button" class="entrega-toggle" data-toggle-ent="' + e.id + '" aria-expanded="false">' +
            '<span class="entrega-toggle-main">' +
            '<strong>' + aulaEsc(e.estudianteNombre) + '</strong>' + (window.GMV ? GMV.slot(e.estudianteEmail || aulaEmailPorId(e.estudianteId), 'xs') : '') + ' — ' + aulaEsc(t.titulo || 'Tarea') +
            (calificada ? ' <span class="badge-ok">Nota: ' + aulaEsc(String(e.nota)) + '</span>' : ' <span class="badge-pend">Sin calificar</span>') +
            '</span>' +
            '<span class="entrega-toggle-meta">' + aulaEsc(plazo.texto || '') + '</span>' +
            '<span class="entrega-flecha">▾</span>' +
            '</button>' +
            '<div class="entrega-detalle" id="ent-det-' + e.id + '" hidden>' +
            '<p>' + aulaEsc(e.comentario || 'Sin comentario del estudiante') + '</p>' +
            '<p class="plazo-info ' + (plazo.clase || '') + '">' + aulaEsc(plazo.texto || '') + '</p>' +
            '<small>Archivo: ' + aulaEsc(e.fileName || '—') + ' · Entregado: ' + aulaFormatDate(e.fecha) +
            ' · ' + aulaEsc(e.materia || t.materia || '') + ' · Grupo ' + aulaEsc(e.grupo || '') + '</small>' +
            '<div class="aula-item-acciones">' +
            ((e.data || e.dataRef) ? (
                '<button type="button" class="btn-preview-file" data-entrega-id="' + e.id + '" data-preview-name="' + aulaEsc(e.fileName || 'archivo') + '">Vista previa</button>' +
                '<button type="button" class="btn-descarga btn-descarga-ent" data-entrega-id="' + e.id + '" data-download-name="' + aulaEsc(e.fileName || 'archivo') + '">Descargar</button>'
            ) : '') +
            '<button type="button" class="btn-detect-ai" data-detect-ai="' + e.id + '">🔍 Detectar IA</button>' +
            '<button type="button" class="btn-calificar-rapido" data-focus-cal="' + e.id + '">' +
            (calificada ? '✎ Corregir nota' : '✓ Calificar') + '</button>' +
            '</div>' +
            '<div class="calificar-box' + (calificada ? ' calificada' : '') + '" data-cal-box="' + e.id + '" id="cal-box-' + e.id + '" hidden>' +
            (calificada ? '<p class="estado-calificada">✓ Calificada — Nota: ' + aulaEsc(String(e.nota)) + '</p>' : '<p class="calificar-titulo">Registrar calificación</p>') +
            '<div class="calificar-row">' +
            '<label>Nota (0-5)</label>' +
            '<input type="number" min="0" max="5" step="0.1" class="input-nota" data-nota-id="' + e.id + '" value="' + (calificada ? aulaEsc(String(e.nota)) : '') + '" placeholder="0-5">' +
            '</div>' +
            '<div class="calificar-row">' +
            '<label>Comentario docente</label>' +
            '<input type="text" class="input-comentario-doc" data-com-id="' + e.id + '" value="' + aulaEsc(e.comentarioDocente || '') + '" placeholder="Retroalimentación">' +
            '</div>' +
            '<div class="calificar-acciones-row">' +
            '<button type="button" class="btn-calcular btn-calificar" data-calificar="' + e.id + '">Guardar calificación</button>' +
            '<button type="button" class="btn-cerrar-cal" data-cerrar-cal="' + e.id + '">Cerrar</button>' +
            '</div>' +
            '</div>' +
            '<div class="ai-detect-result" id="ai-res-' + e.id + '" hidden></div>' +
            '</div></div>';
    }).join('');

    box.querySelectorAll('[data-calificar]').forEach(function(btn) {
        btn.addEventListener('click', function(ev) {
            ev.preventDefault();
            ev.stopPropagation();
            aulaGuardarCalificacion(btn.getAttribute('data-calificar'), box);
        });
    });

    box.querySelectorAll('[data-corregir]').forEach(function(btn) {
        btn.addEventListener('click', function(ev) {
            ev.preventDefault();
            ev.stopPropagation();
            var id = btn.getAttribute('data-corregir');
            var wrap = box.querySelector('[data-cal-box="' + id + '"]');
            if (!wrap) return;
            var notaEl = wrap.querySelector('.input-nota');
            var comEl = wrap.querySelector('.input-comentario-doc');
            if (notaEl) {
                notaEl.disabled = false;
                notaEl.focus();
            }
            if (comEl) comEl.disabled = false;
            var estado = wrap.querySelector('.estado-calificada');
            if (estado) estado.textContent = 'Editando calificación…';
            btn.textContent = 'Guardar calificación';
            btn.className = 'btn-calcular btn-calificar';
            btn.removeAttribute('data-corregir');
            btn.setAttribute('data-calificar', id);
            btn.onclick = function(e2) {
                e2.preventDefault();
                e2.stopPropagation();
                aulaGuardarCalificacion(id, box);
            };
        });
    });

    box.querySelectorAll('[data-toggle-ent]').forEach(function(btn) {
        btn.addEventListener('click', function() {
            var id = btn.getAttribute('data-toggle-ent');
            var det = document.getElementById('ent-det-' + id);
            if (!det) return;
            var open = det.hidden;
            det.hidden = !open;
            btn.setAttribute('aria-expanded', open ? 'true' : 'false');
            btn.classList.toggle('open', open);
        });
    });

    box.querySelectorAll('.btn-preview-file').forEach(function(btn) {
        btn.addEventListener('click', function(ev) {
            ev.preventDefault();
            ev.stopPropagation();
            var eid = btn.getAttribute('data-entrega-id');
            var nombre = btn.getAttribute('data-preview-name') || 'archivo';
            var ent = aulaLoad(AULA_KEYS.entregas, []).find(function(x) { return x.id === eid; });
            aulaResolverUrlArchivo(ent).then(function(url) {
                if (!url) { alert('No se encontró el archivo en este dispositivo. Si se entregó en otro PC, debe volver a subirse o sincronizarse.'); return; }
                aulaAbrirVistaPrevia(url, nombre);
            });
        });
    });

    box.querySelectorAll('.btn-descarga-ent').forEach(function(btn) {
        btn.addEventListener('click', function(ev) {
            ev.preventDefault();
            ev.stopPropagation();
            var eid = btn.getAttribute('data-entrega-id');
            var nombre = btn.getAttribute('data-download-name') || 'archivo';
            var ent = aulaLoad(AULA_KEYS.entregas, []).find(function(x) { return x.id === eid; });
            aulaResolverUrlArchivo(ent).then(function(url) {
                if (!url) { alert('Archivo no disponible en este navegador.'); return; }
                var a = document.createElement('a');
                a.href = url;
                a.download = nombre;
                document.body.appendChild(a);
                a.click();
                a.remove();
            });
        });
    });

    box.querySelectorAll('[data-detect-ai]').forEach(function(btn) {
        btn.addEventListener('click', function(ev) {
            ev.preventDefault();
            ev.stopPropagation();
            aulaDetectarIAEntrega(btn.getAttribute('data-detect-ai'));
        });
    });

    box.querySelectorAll('[data-focus-cal]').forEach(function(btn) {
        btn.addEventListener('click', function(ev) {
            ev.preventDefault();
            ev.stopPropagation();
            var id = btn.getAttribute('data-focus-cal');
            var det = document.getElementById('ent-det-' + id);
            var toggle = box.querySelector('[data-toggle-ent="' + id + '"]');
            if (det && det.hidden) {
                det.hidden = false;
                if (toggle) {
                    toggle.setAttribute('aria-expanded', 'true');
                    toggle.classList.add('open');
                }
            }
            // Ocultar análisis de IA (el botón Detectar IA se mantiene)
            var ai = document.getElementById('ai-res-' + id);
            if (ai) {
                ai.hidden = true;
                ai.style.display = 'none';
                ai.innerHTML = '';
            }
            var wrap = box.querySelector('[data-cal-box="' + id + '"]') || document.getElementById('cal-box-' + id);
            if (!wrap) return;
            wrap.hidden = false;
            wrap.style.display = 'grid';
            wrap.classList.add('calificar-highlight');
            var notaEl = wrap.querySelector('.input-nota');
            if (notaEl) {
                notaEl.disabled = false;
                notaEl.focus();
                try { notaEl.select(); } catch (e2) {}
            }
            var comEl = wrap.querySelector('.input-comentario-doc');
            if (comEl) comEl.disabled = false;
            try { wrap.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e) {}
            setTimeout(function() { wrap.classList.remove('calificar-highlight'); }, 1800);
        });
    });

    box.querySelectorAll('[data-cerrar-cal]').forEach(function(btn) {
        btn.addEventListener('click', function(ev) {
            ev.preventDefault();
            ev.stopPropagation();
            var id = btn.getAttribute('data-cerrar-cal');
            var wrap = document.getElementById('cal-box-' + id) || box.querySelector('[data-cal-box="' + id + '"]');
            if (wrap) {
                wrap.hidden = true;
                wrap.style.display = 'none';
            }
        });
    });
}

function aulaAbrirVistaPrevia(src, name) {
    if (!src) return;
    var modal = document.getElementById('modalVistaPrevia');
    var body = document.getElementById('modalVistaPreviaBody');
    var titulo = document.getElementById('modalVistaPreviaTitulo');
    if (!modal || !body) {
        window.open(src, '_blank');
        return;
    }
    if (titulo) titulo.textContent = name || 'Vista previa';
    var lower = (name || '').toLowerCase();
    var html = '';
    if (/\.(png|jpe?g|gif|webp|bmp)$/i.test(lower) || src.indexOf('data:image/') === 0) {
        html = '<img class="preview-img" src="' + src + '" alt="Vista previa">';
    } else if (/\.pdf$/i.test(lower) || src.indexOf('data:application/pdf') === 0) {
        html = '<iframe class="preview-frame" src="' + src + '" title="Vista previa PDF"></iframe>';
    } else {
        html = '<p>No hay vista previa para este tipo de archivo. Usa <strong>Descargar</strong>.</p>' +
            '<p><a class="btn-descarga" download="' + (name || 'archivo') + '" href="' + src + '">Descargar archivo</a></p>';
    }
    body.innerHTML = html;
    modal.hidden = false;
}


// ---------- Estudiante ----------
function aulaTareasParaEstudiante(user, materiaOverride, grupoOverride) {
    var mats = aulaMateriasUsuario(user);
    var all = aulaLoad(AULA_KEYS.tareas, []);
    if (materiaOverride) {
        var gUser = aulaNormGrupo(grupoOverride != null ? grupoOverride : aulaGrupoDeMateria(user, materiaOverride));
        return all.filter(function(t) {
            var matTarea = String(t.materia || '').trim();
            var mismaMateria = !matTarea || matTarea === materiaOverride;
            var gTarea = aulaNormGrupo(t.grupo);
            var mismoGrupo = !gTarea || !gUser || gTarea === gUser;
            return mismaMateria && mismoGrupo;
        });
    }
    // Todas las materias del estudiante
    return all.filter(function(t) {
        return mats.some(function(m) {
            var mismaMateria = !t.materia || t.materia === m.nombre;
            var gTarea = aulaNormGrupo(t.grupo);
            var gUser = aulaNormGrupo(m.grupo);
            var mismoGrupo = !gTarea || !gUser || gTarea === gUser;
            return mismaMateria && mismoGrupo;
        });
    });
}


function aulaParseLimite(t) {
    if (!t) return null;
    var f = String(t.fechaLimite || t.fecha_limite || '').trim();
    if (!f) return null;
    var h = String(t.horaLimite || t.hora_limite || '23:59').trim();
    if (/^\d{2}:\d{2}$/.test(h)) h = h + ':00';
    var d = new Date(f + 'T' + h);
    if (isNaN(d.getTime())) {
        // DD/MM/YYYY o DD-MM-YYYY
        var m = f.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
        if (m) {
            var iso = m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2) + 'T' + h;
            d = new Date(iso);
        }
    }
    if (isNaN(d.getTime())) return null;
    return d;
}

function aulaFormatearDuracion(ms) {
    var neg = ms < 0;
    ms = Math.abs(ms);
    var totalMin = Math.floor(ms / 60000);
    var dias = Math.floor(totalMin / (60 * 24));
    var horas = Math.floor((totalMin % (60 * 24)) / 60);
    var mins = totalMin % 60;
    var parts = [];
    if (dias) parts.push(dias + (dias === 1 ? ' día' : ' días'));
    if (horas) parts.push(horas + (horas === 1 ? ' hora' : ' horas'));
    parts.push(mins + (mins === 1 ? ' min' : ' min'));
    return parts.join(', ');
}

function aulaPlazoInfo(t, fechaEntregaIso) {
    if (!t) return { texto: 'Sin fecha límite', clase: 'plazo-sin', limite: null, tarde: false };
    var limite = aulaParseLimite(t);
    var fRaw = String(t.fechaLimite || t.fecha_limite || '').trim();
    var hRaw = String(t.horaLimite || t.hora_limite || '').trim();
    var limStr = fRaw ? (fRaw + (hRaw ? (' ' + hRaw) : '')) : '';
    if (!limite) {
        if (fRaw) {
            return { texto: 'Límite: ' + limStr, clase: 'plazo-sin', limite: null, tarde: false };
        }
        return { texto: 'Sin fecha límite', clase: 'plazo-sin', limite: null, tarde: false };
    }
    var ref = fechaEntregaIso ? new Date(fechaEntregaIso) : new Date();
    if (isNaN(ref.getTime())) ref = new Date();
    var diff = limite.getTime() - ref.getTime();
    if (!fechaEntregaIso) {
        if (diff >= 0) {
            return {
                texto: 'Límite: ' + limStr + ' · Quedan ' + aulaFormatearDuracion(diff),
                clase: diff < 24 * 3600 * 1000 ? 'plazo-urgente' : 'plazo-ok',
                limite: limite,
                tarde: false
            };
        }
        return {
            texto: 'Límite: ' + limStr + ' · Vencida hace ' + aulaFormatearDuracion(diff),
            clase: 'plazo-vencido',
            limite: limite,
            tarde: true
        };
    }
    // Ya entregada
    if (diff >= 0) {
        return {
            texto: 'Entregada a tiempo (límite ' + limStr + ')',
            clase: 'plazo-ok',
            limite: limite,
            tarde: false
        };
    }
    return {
        texto: 'Entregada con retraso de ' + aulaFormatearDuracion(diff) + ' (límite ' + limStr + ')',
        clase: 'plazo-vencido',
        limite: limite,
        tarde: true
    };
}

function aulaRenderEstudiante() {
    try { if (typeof aulaBindNotifUI === 'function') aulaBindNotifUI(); } catch (eBN) {}

    try { var _s = document.getElementById("estChatMateria"); if (_s) _s.dataset.filled = ""; if (typeof aulaChatBind === "function") aulaChatBind(); if (typeof aulaChatUpdateBadges === "function") aulaChatUpdateBadges(); } catch (e) {}
    var user = aulaUsuarioCompleto(aulaGetSession());
    if (!user) return;
    aulaSetSession(user); // mantener materias actualizadas en sesión
    // Reset filtro de integrantes para forzar recarga de materias/grupos
    try {
        var _intSel = document.getElementById('intFiltroMateria');
        if (_intSel) delete _intSel.dataset.filled;
    } catch (eInt) {}

    var filtroMat = document.getElementById('estFiltroMateria');
    var filtroGrp = document.getElementById('estFiltroGrupo');

    var mats = aulaMateriasUsuario(user);
    function llenarSelectMaterias(sel, keepValue) {
        if (!sel) return;
        var cur = keepValue && sel.value ? sel.value : '';
        var opts = '<option value="">Todas mis materias</option>';
        mats.forEach(function(m) {
            opts += '<option value="' + String(m.nombre).replace(/"/g, '&quot;') + '">' + m.nombre + '</option>';
        });
        sel.innerHTML = opts;
        if (cur) {
            var exists = mats.some(function(m) { return m.nombre === cur; });
            if (exists) sel.value = cur;
        }
    }
    llenarSelectMaterias(filtroMat, true);
    if (filtroMat && !filtroMat.dataset.iniciado) {
        filtroMat.value = '';
        filtroMat.dataset.iniciado = '1';
    }

    // Integrantes del curso (siempre refrescar al entrar al aula)
    try {
        if (typeof aulaRenderIntegrantes === 'function') aulaRenderIntegrantes(true);
    } catch (eInt2) {}

    var materiaSel = filtroMat ? filtroMat.value : '';
    var grupoSel = '';
    if (materiaSel) {
        grupoSel = filtroGrp ? (filtroGrp.value || '').trim() : '';
        if (!grupoSel) {
            grupoSel = aulaGrupoDeMateria(user, materiaSel);
            if (filtroGrp && grupoSel) filtroGrp.value = grupoSel;
        }
        if (filtroGrp) {
            filtroGrp.disabled = false;
            filtroGrp.placeholder = 'Ej. A';
        }
    } else {
        if (filtroGrp) {
            filtroGrp.value = '';
            filtroGrp.disabled = true;
            filtroGrp.placeholder = 'N/A (todas las materias)';
        }
        grupoSel = '';
    }

    // Persistir la selección actual del estudiante
    try {
        if (materiaSel) {
            user.materia = materiaSel;
            user.grupo = grupoSel || user.grupo || '';
            if (typeof aulaSavePerfil === 'function') {
                aulaSavePerfil(user.email, { materia: materiaSel, grupo: user.grupo });
            }
            aulaSetSession(user);
            var users = aulaLoad(AULA_KEYS.users, []);
            var idx = users.findIndex(function(u) { return u.email === user.email; });
            if (idx >= 0) {
                // No borrar el arreglo materias[]; solo recordar última selección de filtro
                if (materiaSel) users[idx].ultimaMateria = materiaSel;
                if (grupoSel) users[idx].ultimoGrupo = grupoSel;
                aulaSave(AULA_KEYS.users, users);
            }
        }
    } catch (e) {
        console.warn('No se pudo guardar perfil estudiante', e);
    }

    // Subtítulo según filtro aplicado
    var sub = document.getElementById('estudianteSubtitulo');
    if (sub) {
        if (materiaSel) {
            sub.textContent = user.nombre + ' · ' + materiaSel + ' · Grupo ' + (grupoSel || '—');
        } else {
            var matsN = aulaNombresMaterias(user);
            sub.textContent = user.nombre + ' · Todas mis materias' + (matsN.length ? (' (' + matsN.join(', ') + ')') : '');
        }
    }

    var box = document.getElementById('listaTareasEstudiante');
    var tareas = aulaTareasParaEstudiante(user, materiaSel, grupoSel);
    var entregas = aulaLoad(AULA_KEYS.entregas, []).filter(function(e) { return e.estudianteId === user.id; });
    var entregadas = {};
    entregas.forEach(function(e) { entregadas[e.tareaId] = true; });

    // KPIs del estudiante
    try {
        var nPend = 0, nEnt = 0, nVen = 0;
        tareas.forEach(function(t) {
            var plazo = typeof aulaPlazoInfo === 'function' ? aulaPlazoInfo(t) : { clase: '' };
            if (entregadas[t.id]) nEnt++;
            else {
                nPend++;
                if (plazo.clase && String(plazo.clase).indexOf('vencid') >= 0) nVen++;
            }
        });
        var setK = function(id, v) {
            var el = document.getElementById(id);
            if (el) el.textContent = String(v);
        };
        setK('kpiEstTareas', tareas.length);
        setK('kpiEstPendientes', nPend);
        setK('kpiEstEntregadas', nEnt);
        setK('kpiEstVencidas', nVen);
    } catch (eKpi) {}

    if (box) {
        if (!tareas.length) {
            var todas = aulaLoad(AULA_KEYS.tareas, []);
            var totalTareas = todas.length;
            var detalle = todas.map(function(t) {
                return aulaEsc(t.titulo) + ' (' + aulaEsc(t.materia || 'sin materia') + ' / grupo ' + aulaEsc(t.grupo || 'todos') + ')';
            }).join('; ');
            var msg = totalTareas === 0
                ? 'Aún no hay tareas publicadas. Cuando tu docente publique, aparecerán aquí.'
                : ('No hay coincidencias para <strong>' + aulaEsc(materiaSel || 'todas') + '</strong>' +
                   (grupoSel ? (' / grupo <strong>' + aulaEsc(grupoSel) + '</strong>') : '') +
                   '.<br><small>Prueba «Todas mis materias» o revisa que el grupo coincida con el de la tarea.</small>');
            box.innerHTML = '<div class="aula-empty-state">' +
                '<div class="aula-empty-ico">📋</div>' +
                '<p class="aula-vacio">' + msg + '</p></div>';
        } else {
            box.innerHTML = tareas.slice().reverse().map(function(t) {
                var plazo = aulaPlazoInfo(t);
                var done = !!entregadas[t.id];
                var badgeCls = done ? 'badge-ok' : (plazo.clase && String(plazo.clase).indexOf('vencid') >= 0 ? 'badge-late' : 'badge-pend');
                var badgeTxt = done ? 'Entregada' : (badgeCls === 'badge-late' ? 'Vencida' : 'Pendiente');
                var btn = done
                    ? '<button type="button" class="btn-entregar-item" data-reentregar="' + t.id + '">Reemplazar entrega</button>'
                    : '<button type="button" class="btn-entregar-item" data-entregar="' + t.id + '">Entregar</button>';
                return '<div class="aula-item aula-item-task">' +
                    '<div class="aula-item-top">' +
                    '<strong>' + aulaEsc(t.titulo) + '</strong>' +
                    '<span class="' + badgeCls + '">' + badgeTxt + '</span></div>' +
                    '<p>' + aulaEsc(t.descripcion || '') + '</p>' + aulaAdjuntoTareaHtml(t) +
                    '<div class="aula-item-meta">' +
                    '<span>' + aulaEsc(t.materia) + '</span>' +
                    '<span>Grupo ' + aulaEsc(t.grupo || 'Todos') + '</span>' +
                    '<span>Prof. ' + aulaEsc(t.docenteNombre || '—') + '</span></div>' +
                    '<p class="plazo-info ' + plazo.clase + '">' + aulaEsc(plazo.texto) + '</p>' +
                    btn + '</div>';
            }).join('');
            box.querySelectorAll('[data-entregar], [data-reentregar]').forEach(function (btn) {
                btn.addEventListener('click', function () {
                    var id = btn.getAttribute('data-entregar') || btn.getAttribute('data-reentregar');
                    var sel = document.getElementById('entregaTarea');
                    var panel = document.getElementById('panelEntregaEstudiante');
                    if (sel) {
                        // asegurar opción en select
                        var has = false;
                        for (var i = 0; i < sel.options.length; i++) {
                            if (sel.options[i].value === id) { has = true; break; }
                        }
                        if (!has) {
                            var tObj = tareas.find(function (x) { return x.id === id; });
                            if (tObj) {
                                var opt = document.createElement('option');
                                opt.value = id;
                                opt.textContent = tObj.titulo || 'Tarea';
                                sel.appendChild(opt);
                            }
                        }
                        sel.value = id;
                        try { sel.dispatchEvent(new Event('change')); } catch (e) {}
                    }
                    if (panel) {
                        try { panel.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e2) {
                            panel.scrollIntoView(true);
                        }
                    }
                    var file = document.getElementById('entregaArchivo');
                    if (file) try { file.focus(); } catch (e3) {}
                });
            });
        }
    }

    var sel = document.getElementById('entregaTarea');
    if (sel) {
        var pendientes = tareas.filter(function(t) { return !entregadas[t.id]; });
        sel.innerHTML = pendientes.length
            ? pendientes.map(function(t) {
                var plazo = aulaPlazoInfo(t);
                // plazo.texto ya incluye «Límite: fecha hora» y el tiempo restante
                var extra = t.fechaLimite ? (' | ' + plazo.texto) : '';
                return '<option value="' + t.id + '">' + aulaEsc(t.titulo) + aulaEsc(extra) + '</option>';
            }).join('')
            : '<option value="">No hay tareas pendientes</option>';
    }
    // Panel de detalle de plazo junto al select
    var plazoBox = document.getElementById('entregaPlazoInfo');
    if (!plazoBox && sel && sel.parentNode) {
        plazoBox = document.createElement('p');
        plazoBox.id = 'entregaPlazoInfo';
        plazoBox.className = 'plazo-info';
        sel.parentNode.insertBefore(plazoBox, sel.nextSibling);
    }
    function actualizarPlazoSelect() {
        if (!plazoBox || !sel) return;
        var id = sel.value;
        var t = tareas.find(function(x) { return x.id === id; });
        if (!t) {
            t = aulaLoad(AULA_KEYS.tareas, []).find(function(x) { return x.id === id; });
        }
        if (!t) { plazoBox.textContent = ''; plazoBox.className = 'plazo-info'; return; }
        var plazo = aulaPlazoInfo(t);
        plazoBox.textContent = plazo.texto;
        plazoBox.className = 'plazo-info ' + plazo.clase;
    }
    if (sel && !sel.dataset.plazoBound) {
        sel.addEventListener('change', actualizarPlazoSelect);
        sel.dataset.plazoBound = '1';
    }
    actualizarPlazoSelect();

    // Presentaciones: filtros propios (o los de tareas si no existen)
    var filtroMatP = document.getElementById('estFiltroMateriaPres') || filtroMat;
    var filtroGrpP = document.getElementById('estFiltroGrupoPres') || filtroGrp;
    if (filtroMatP && filtroMatP !== filtroMat) {
        llenarSelectMaterias(filtroMatP, filtroMatP.dataset.iniciado ? filtroMatP.value : '');
        if (!filtroMatP.dataset.iniciado) {
            filtroMatP.value = '';
            filtroMatP.dataset.iniciado = '1';
        }
    }
    var materiaPres = filtroMatP ? filtroMatP.value : materiaSel;
    var grupoPres = '';
    if (materiaPres) {
        // Solo cuando hay materia específica se usa grupo
        grupoPres = filtroGrpP ? (filtroGrpP.value || '').trim() : '';
        if (!grupoPres) {
            grupoPres = aulaGrupoDeMateria(user, materiaPres);
            if (filtroGrpP && grupoPres) filtroGrpP.value = grupoPres;
        }
        if (filtroGrpP) filtroGrpP.disabled = false;
    } else {
        // Todas las materias: sin grupo
        if (filtroGrpP) {
            filtroGrpP.value = '';
            filtroGrpP.disabled = true;
            filtroGrpP.placeholder = 'N/A (todas las materias)';
        }
        grupoPres = '';
    }

    var presBox = document.getElementById('listaPresEstudiante');
    if (presBox) {
        var matsUser = aulaMateriasUsuario(user);
        var pres = aulaLoad(AULA_KEYS.presentaciones, []).filter(function(p) {
            if (materiaPres) {
                var mismaMateria = !p.materia || p.materia === materiaPres;
                var gP = aulaNormGrupo(p.grupo);
                var gU = aulaNormGrupo(grupoPres);
                var mismoGrupo = !gP || !gU || gP === gU;
                return mismaMateria && mismoGrupo;
            }
            // Todas: presentaciones de cualquiera de sus materias (sin filtrar por un solo grupo)
            return matsUser.some(function(m) {
                return !p.materia || p.materia === m.nombre;
            });
        });
        if (!pres.length) {
            presBox.innerHTML = '<p class="aula-vacio">No hay presentaciones disponibles.</p>';
        } else {
            presBox.innerHTML = pres.slice().reverse().map(function(p) {
                return '<div class="aula-item"><strong>' + aulaEsc(p.titulo) + '</strong>' +
                    '<p>' + aulaEsc(p.materia) + '</p>' +
                    '<small>' + aulaEsc(p.fileName) + ' · ' + aulaFormatDate(p.creada) + '</small>' +
                    (p.data ? ' <a class="btn-descarga" download="' + aulaEsc(p.fileName) + '" href="' + p.data + '">Descargar</a>' : '') +
                    '</div>';
            }).join('');
        }
    }

    var mis = document.getElementById('listaMisEntregas');
    if (mis) {
        if (!entregas.length) {
            mis.innerHTML = '<p class="aula-vacio">Aún no has entregado trabajos.</p>';
        } else {
            var allT = {};
            aulaLoad(AULA_KEYS.tareas, []).forEach(function(t) { allT[t.id] = t; });
            mis.innerHTML = entregas.slice().reverse().map(function(e) {
                var t = allT[e.tareaId] || {};
                var notaHtml = (e.nota != null && e.nota !== '')
                    ? ' <span class="badge-ok">Nota: ' + aulaEsc(String(e.nota)) + '</span>'
                    : ' <span class="badge-pend">Sin calificar</span>';
                var feed = e.comentarioDocente ? ('<p><em>Docente: ' + aulaEsc(e.comentarioDocente) + '</em></p>') : '';
                var plazo = aulaPlazoInfo(t, e.fecha);
                return '<div class="aula-item"><strong>' + aulaEsc(t.titulo || 'Tarea') + '</strong>' + notaHtml +
                    '<p>' + aulaEsc(e.comentario || '') + '</p>' + feed +
                    '<p class="plazo-info ' + plazo.clase + '">' + aulaEsc(plazo.texto) + '</p>' +
                    '<small>' + aulaEsc(e.fileName || '') + ' · Entregado: ' + aulaFormatDate(e.fecha) + '</small>' +
                    (e.data ? ' <a class="btn-descarga" download="' + aulaEsc(e.fileName) + '" href="' + e.data + '">Descargar</a>' : '') +
                    '</div>';
            }).join('');
        }
    }
}

document.addEventListener('change', function (e) {
    var t = e.target;
    if (!t || t.id !== 'entregaArchivo') return;
    var err = document.getElementById('entregaError');
    var f = t.files && t.files[0];
    if (err) err.textContent = f ? ('Archivo seleccionado: ' + f.name + ' (' + (f.size > 1048576 ? (f.size / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(f.size / 1024)) + ' KB') + ')') : '';
});

function aulaEntregar() {
    var user = aulaRequireSession();
    if (!user || user.rol !== 'estudiante') return;
    var err = document.getElementById('entregaError');
    if (err) err.textContent = '';
    var tareaId = document.getElementById('entregaTarea').value;
    var comentario = (document.getElementById('entregaComentario').value || '').trim();
    var fileInput = document.getElementById('entregaArchivo');
    if (!tareaId) { if (err) err.textContent = 'Selecciona una tarea.'; return; }
    if (!fileInput.files || !fileInput.files[0]) { if (err) err.textContent = 'Adjunta un archivo.'; return; }

    var rawFile = fileInput.files[0];
    if (rawFile.size > 100 * 1024 * 1024) {
        if (err) err.textContent = 'El archivo supera 100 MB.';
        return;
    }
    if (err) err.textContent = 'Subiendo archivo…';

    aulaReadFileAsDataURL(rawFile, 100 * 1024 * 1024).then(function(file) {
        // Archivos > ~400 KB van a IndexedDB para no saturar localStorage
        var usarIdb = file.size > 400 * 1024 || (file.data && file.data.length > 500000);
        var guardarMeta = function(fileMeta) {
            var list = aulaLoad(AULA_KEYS.entregas, []);
            // eliminar entrega previa misma tarea + borrar blob viejo si había
            var prev = list.filter(function(e) { return e.tareaId === tareaId && e.estudianteId === user.id; });
            prev.forEach(function(p) {
                if (p.dataRef) aulaIdbDelete(p.dataRef);
            });
            list = list.filter(function(e) { return !(e.tareaId === tareaId && e.estudianteId === user.id); });
            var row = {
                id: aulaUid(),
                tareaId: tareaId,
                estudianteId: user.id,
                estudianteEmail: user.email,
                estudianteNombre: user.nombre,
                materia: user.materia,
                grupo: user.grupo,
                comentario: comentario,
                fileName: fileMeta.name || file.name,
                fileType: fileMeta.type || file.type,
                fileSize: fileMeta.size || file.size,
                fecha: new Date().toISOString()
            };
            if (fileMeta.storage === 'idb') {
                row.storage = 'idb';
                row.dataRef = fileMeta.dataRef || fileMeta.id;
                // no guardar data base64 en localStorage
            } else {
                row.data = fileMeta.data || file.data;
            }
            list.push(row);
            try {
                aulaSave(AULA_KEYS.entregas, list);
            } catch (e2) {
                // Si aún falla, forzar IDB
                if (!row.dataRef) {
                    return aulaGuardarArchivoSeguro(file).then(function(meta) {
                        row.storage = 'idb';
                        row.dataRef = meta.dataRef;
                        delete row.data;
                        list = list.filter(function(e) { return e.id !== row.id; });
                        list.push(row);
                        aulaSave(AULA_KEYS.entregas, list);
                    });
                }
                throw e2;
            }
            if (err) err.textContent = '';
            try {
                var elCom = document.getElementById('entregaComentario');
                if (elCom) elCom.value = '';
            } catch (eC) {}
            try { fileInput.value = ''; } catch (eF) {}
            try {
                var tareaObj = (aulaLoad(AULA_KEYS.tareas, []) || []).find(function (t) { return t.id === tareaId; });
                if (typeof aulaNotifyDocenteNuevaEntrega === 'function') {
                    aulaNotifyDocenteNuevaEntrega(row, tareaObj || {});
                }
                if (err) err.textContent = '¡Entrega enviada correctamente!';
                else if (typeof gmToast === 'function') gmToast('Entrega enviada');
                else try { alert('Entrega enviada correctamente'); } catch (eA) {}
            } catch (eN) {}
            try { aulaRenderEstudiante(); } catch (eR) {}
            try {
                if (window.GeoMetricsAulaVirtual && GeoMetricsAulaVirtual.refresh) GeoMetricsAulaVirtual.refresh();
            } catch (eAV) {}
            try { if (typeof aulaRefreshNotifBadges === 'function') aulaRefreshNotifBadges(); } catch (eB) {}
            if (window.GeoCloud && typeof GeoCloud.syncUp === 'function') {
                try { GeoCloud.syncUp(); } catch (e3) {}
            }
        };

        if (usarIdb) {
            return aulaGuardarArchivoSeguro(file).then(guardarMeta);
        }
        try {
            guardarMeta({ name: file.name, type: file.type, size: file.size, data: file.data });
        } catch (e4) {
            return aulaGuardarArchivoSeguro(file).then(guardarMeta);
        }
    }).catch(function(e) {
        var msg = (e && e.name === 'QuotaExceededError') ? 'No hay espacio en el navegador para este archivo. Prueba con uno más liviano.' :
            ((e && e.message) ? e.message : 'Error al entregar. Prueba un PDF más liviano o exporta a PDF comprimido.');
        if (err) err.textContent = msg;
        aulaAvisoNube('No se pudo entregar: ' + msg);
    });
}


function aulaPerfilColorActual(user) {
    return (user && user.avatarColor) || '#3B82F6';
}

function aulaPerfilSetTab(tab) {
    document.querySelectorAll('#perfilTabs .perfil-tab').forEach(function (b) {
        b.classList.toggle('active', b.getAttribute('data-ptab') === tab);
    });
    var map = { datos: 'Datos', academico: 'Academico', aula: 'Aula', prefs: 'Prefs' };
    Object.keys(map).forEach(function (t) {
        var pane = document.getElementById('perfilPane' + map[t]);
        if (!pane) return;
        var on = t === tab;
        pane.hidden = !on;
        pane.classList.toggle('active', on);
    });
}


function aulaPerfilRegistrarActividad(user) {
    if (!user || !user.email) return;
    try {
        var key = 'geometrics_racha_' + String(user.email).toLowerCase();
        var today = new Date().toISOString().slice(0, 10);
        var data = {};
        try { data = JSON.parse(localStorage.getItem(key) || '{}'); } catch (e) { data = {}; }
        var days = Array.isArray(data.days) ? data.days : [];
        if (days.indexOf(today) < 0) days.push(today);
        days = days.sort().slice(-60);
        var racha = 0;
        var d = new Date();
        for (var i = 0; i < 60; i++) {
            var iso = d.toISOString().slice(0, 10);
            if (days.indexOf(iso) >= 0) racha++;
            else if (i > 0) break;
            d.setDate(d.getDate() - 1);
        }
        data.days = days;
        data.racha = racha;
        data.ultimoAcceso = new Date().toISOString();
        localStorage.setItem(key, JSON.stringify(data));
    } catch (e2) {}
}
function aulaPerfilGetRacha(user) {
    if (!user || !user.email) return { racha: 0, ultimoAcceso: null };
    try {
        var key = 'geometrics_racha_' + String(user.email).toLowerCase();
        var data = JSON.parse(localStorage.getItem(key) || '{}');
        return { racha: data.racha || 0, ultimoAcceso: data.ultimoAcceso || null };
    } catch (e) { return { racha: 0, ultimoAcceso: null }; }
}
function aulaPerfilNivel(stats) {
    var total = (stats.tareas || 0) + (stats.quices || 0) + (stats.chats || 0);
    if (total >= 20) return { id: 'experto', label: 'Nivel Experto', emoji: '🏆' };
    if (total >= 10) return { id: 'avanzado', label: 'Nivel Avanzado', emoji: '📐' };
    if (total >= 4) return { id: 'intermedio', label: 'Nivel Intermedio', emoji: '🧱' };
    return { id: 'novato', label: 'Nivel Novato', emoji: '🚀' };
}
function aulaPerfilLogros(user, stats) {
    if (user && user.rol === 'docente') {
        return [
            { id: 'pub_tarea', emoji: '📋', label: 'Primera tarea', ok: (stats.tareas || 0) >= 1 },
            { id: 'pub_quiz', emoji: '❓', label: 'Primer quiz', ok: (stats.quices || 0) >= 1 },
            { id: 'civix_doc', emoji: '🤖', label: 'Usa Civix', ok: (stats.chats || 0) >= 1 },
            { id: 'productivo', emoji: '⚡', label: 'Productivo', ok: ((stats.tareas || 0) + (stats.quices || 0)) >= 5 },
            { id: 'racha_3', emoji: '🔥', label: 'Racha 3 días', ok: (stats.racha || 0) >= 3 },
            { id: 'mentor', emoji: '🎓', label: 'Mentor activo', ok: ((stats.tareas || 0) + (stats.quices || 0)) >= 12 }
        ];
    }
    return [
        { id: 'primera_entrega', emoji: '📝', label: 'Primera entrega', ok: (stats.tareas || 0) >= 1 },
        { id: 'quiz_hecho', emoji: '✅', label: 'Primer quiz', ok: (stats.quices || 0) >= 1 },
        { id: 'civix_10', emoji: '🤖', label: '10 chats Civix', ok: (stats.chats || 0) >= 10 },
        { id: 'quiz_perfecto', emoji: '⭐', label: 'Quiz perfecto', ok: !!stats.quizPerfecto },
        { id: 'racha_3', emoji: '🔥', label: 'Racha 3 días', ok: (stats.racha || 0) >= 3 },
        { id: 'activo_15', emoji: '💪', label: 'Muy activo', ok: ((stats.tareas || 0) + (stats.quices || 0) + (stats.chats || 0)) >= 15 }
    ];
}

function aulaPerfilBindUI() {
    if (window.__perfilUIBound) return;
    window.__perfilUIBound = true;
    var tabs = document.getElementById('perfilTabs');
    if (tabs) {
        tabs.addEventListener('click', function (e) {
            var btn = e.target.closest('[data-ptab]');
            if (btn) aulaPerfilSetTab(btn.getAttribute('data-ptab'));
        });
    }
    var av = document.getElementById('perfilAvatarClick');
    var file = document.getElementById('perfilFotoInput');
    if (av && file) {
        av.addEventListener('click', function () { file.click(); });
        file.addEventListener('change', function () {
            if (!file.files || !file.files[0]) return;
            var f = file.files[0];
            if (f.size > 8 * 1024 * 1024) {
                var err = document.getElementById('perfilError');
                if (err) err.textContent = 'La foto debe pesar menos de 8 MB.';
                file.value = '';
                return;
            }
            var okType = /image\/(jpeg|jpg|png|webp)/i.test(f.type || '');
            if (!okType) {
                var err2 = document.getElementById('perfilError');
                if (err2) err2.textContent = 'Formato no permitido. Usa JPG, PNG o WebP.';
                file.value = '';
                return;
            }
            // Recorte interactivo: el usuario elige qué parte de la foto se ve
            openGeoPhotoCrop(f, { size: 320, quality: 0.84 }).then(function (cropped) {
                file.value = '';
                if (!cropped) return;
                window.__perfilFotoPendiente = cropped;
                window.__perfilQuitarFoto = false;
                var prev = document.getElementById('perfilFotoPreview');
                var ph = document.getElementById('perfilFotoPlaceholder');
                if (prev) { prev.src = cropped; prev.hidden = false; }
                if (ph) ph.hidden = true;
                var err3 = document.getElementById('perfilError');
                if (err3) err3.textContent = '';
            });
        });
    }
    var quit = document.getElementById('btnPerfilQuitarFoto');
    if (quit) {
        quit.addEventListener('click', function () {
            window.__perfilFotoPendiente = '';
            window.__perfilQuitarFoto = true;
            var prev = document.getElementById('perfilFotoPreview');
            var ph = document.getElementById('perfilFotoPlaceholder');
            if (prev) { prev.removeAttribute('src'); prev.hidden = true; }
            if (ph) {
                ph.hidden = false;
                var u = aulaGetSession();
                ph.textContent = (typeof aulaIniciales === 'function' && u) ? aulaIniciales(u.nombre || '?') : '?';
            }
        });
    }
    var colors = document.getElementById('perfilColores');
    if (colors) {
        colors.addEventListener('click', function (e) {
            var btn = e.target.closest('.perfil-color');
            if (!btn) return;
            colors.querySelectorAll('.perfil-color').forEach(function (c) { c.classList.remove('active'); });
            btn.classList.add('active');
            window.__perfilColorPendiente = btn.getAttribute('data-color');
            var wrap = document.getElementById('perfilAvatarClick');
            if (wrap) wrap.style.setProperty('--perfil-ring', window.__perfilColorPendiente);
            var hero = document.getElementById('perfilHero');
            if (hero) hero.style.setProperty('--perfil-ring', window.__perfilColorPendiente);
        });
    }
    var cancel = document.getElementById('btnPerfilCancelar');
    if (cancel) {
        cancel.addEventListener('click', function () {
            var modal = document.getElementById('modalPerfil');
            if (modal) modal.hidden = true;
        });
    }

    var exp = document.getElementById('btnPerfilExportar');
    if (exp) {
        exp.addEventListener('click', function () {
            var user = aulaGetSession();
            if (!user) return;
            if (typeof aulaUsuarioCompleto === 'function') user = aulaUsuarioCompleto(user) || user;
            var full = Object.assign({}, user);
            delete full.password;
            var blob = new Blob([JSON.stringify(full, null, 2)], { type: 'application/json' });
            var a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = 'geometrics-perfil-' + String(user.email || 'usuario').replace(/[@.]/g, '_') + '.json';
            a.click();
            setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
        });
    }
    document.querySelectorAll('.perfil-atajo').forEach(function (btn) {
        btn.addEventListener('click', function () {
            var tipo = btn.getAttribute('data-atajo');
            var modal = document.getElementById('modalPerfil');
            if (modal) modal.hidden = true;
            try {
                var tabMap = { tareas: 'doc-tareas', quices: 'doc-quices', pres: 'doc-presentaciones' };
                var tab = tabMap[tipo];
                var btnTab = tab ? document.querySelector('.tab-btn[data-tab="' + tab + '"]') : null;
                var btnAula = document.getElementById('btnAula');
                if (btnAula) btnAula.click();
                setTimeout(function () { if (btnTab) btnTab.click(); }, 200);
            } catch (e) {}
        });
    });

}

function aulaPerfilFunMessage(user, stats) {
    var g = typeof aulaGeneroUsuario === 'function' ? aulaGeneroUsuario(user) : '';
    var total = (stats.tareas || 0) + (stats.quices || 0) + (stats.chats || 0);
    var emoji = '🏗️';
    var title = 'Ingeniería en marcha';
    var text = 'Explora ensayos, Civix y tu aula para subir de nivel.';
    if (total === 0) {
        emoji = '🚀';
        title = g === 'mujer' ? '¡Tu camino empieza hoy, ingeniera!' : (g === 'hombre' ? '¡Tu camino empieza hoy, ingeniero!' : '¡Tu camino empieza hoy!');
        text = 'Entrega una tarea, resuelve un quiz o pregunta a Civix. Cada paso cuenta.';
    } else if (total < 5) {
        emoji = '🧱';
        title = 'Cimentando conocimientos';
        text = 'Ya tienes actividad. Sigue practicando: la constancia construye criterio técnico.';
    } else if (total < 15) {
        emoji = '📐';
        title = 'Nivel intermedio desbloqueado';
        text = 'Buen ritmo. Revisa quices y entregas para reforzar lo aprendido.';
    } else {
        emoji = '🏆';
        title = g === 'mujer' ? '¡Referente del laboratorio!' : '¡Referente del laboratorio!';
        text = 'Tu participación es excelente. Comparte dudas con Civix o en el aula.';
    }
    return { emoji: emoji, title: title, text: text };
}

function aulaPerfilCalcularStats(user) {
    var stats = { tareas: 0, quices: 0, chats: 0, promedio: null, quizPerfecto: false, racha: 0, total: 0, pendientes: 0 };
    if (!user) return stats;
    var r = typeof aulaPerfilGetRacha === 'function' ? aulaPerfilGetRacha(user) : { racha: 0 };
    stats.racha = r.racha || 0;
    try {
        var entregas = aulaLoad(AULA_KEYS.entregas, []) || [];
        if (user.rol === 'docente') {
            var tareas = aulaLoad(AULA_KEYS.tareas, []) || [];
            stats.tareas = tareas.filter(function (t) { return t.docenteId === user.id; }).length;
            stats.pendientes = entregas.filter(function (e) {
                var t = tareas.find(function (x) { return x.id === e.tareaId; });
                return t && t.docenteId === user.id && !e.calificada && e.nota == null;
            }).length;
        } else {
            stats.tareas = entregas.filter(function (e) {
                return e.estudianteId === user.id || e.estudianteEmail === user.email;
            }).length;
        }
    } catch (e1) {}
    try {
        var qe = (typeof aulaQuizLoadEntregas === 'function' ? aulaQuizLoadEntregas() : aulaLoad('geometrics_quiz_entregas', [])) || [];
        if (user.rol === 'docente') {
            var quices = (typeof aulaLoadQuices === 'function' ? aulaLoadQuices() : []) || [];
            stats.quices = quices.filter(function (q) { return q.docenteId === user.id; }).length;
            var misIds = {};
            quices.forEach(function (q) { if (q.docenteId === user.id) misIds[q.id] = true; });
            qe.forEach(function (e) {
                if (!misIds[e.quizId]) return;
                (e.respuestas || []).forEach(function (r) {
                    if (r.tipo === 'abierta' && r.notaAbierta == null && r.correcta == null) stats.pendientes++;
                });
            });
        } else {
            var mine = qe.filter(function (e) {
                return e.estudianteId === user.id || e.estudianteEmail === user.email;
            });
            stats.quices = mine.length;
            var scores = [];
            mine.forEach(function (e) {
                var auto = e.autoMax > 0 ? (e.autoScore / e.autoMax) : null;
                var abiertas = (e.respuestas || []).filter(function (r) { return r.tipo === 'abierta' && r.notaAbierta != null; });
                var sum = 0, n = 0;
                if (auto != null) { sum += auto; n++; }
                abiertas.forEach(function (r) { sum += r.notaAbierta; n++; });
                if (n) {
                    var p = sum / n;
                    scores.push(p);
                    if (p >= 0.99) stats.quizPerfecto = true;
                }
            });
            if (scores.length) stats.promedio = scores.reduce(function (a, b) { return a + b; }, 0) / scores.length;
        }
    } catch (e2) {}
    try {
        var key = 'civix_chats_' + String(user.email || user.id || '').toLowerCase();
        var raw = localStorage.getItem(key);
        if (raw) {
            var list = JSON.parse(raw);
            stats.chats = Array.isArray(list) ? list.length : 0;
        }
    } catch (e3) {}
    stats.total = (stats.tareas || 0) + (stats.quices || 0) + (stats.chats || 0);
    return stats;
}

function aulaAbrirPerfil() {
    try { if (typeof window.bindPerfilHorarioBtn === 'function') setTimeout(window.bindPerfilHorarioBtn, 30); } catch (eBH) {}

    var user = aulaGetSession();
    if (!user) return;
    // datos frescos
    if (typeof aulaUsuarioCompleto === 'function') {
        user = aulaUsuarioCompleto(user) || user;
    }
    aulaPerfilBindUI();
    if (typeof aulaPerfilRegistrarActividad === 'function') aulaPerfilRegistrarActividad(user);
    window.__perfilFotoPendiente = null;
    window.__perfilQuitarFoto = false;
    window.__perfilColorPendiente = aulaPerfilColorActual(user);

    var modal = document.getElementById('modalPerfil');
    if (!modal) return;
    modal.hidden = false;
    try {
        modal.removeAttribute('hidden');
        modal.style.zIndex = '10050';
        modal.style.display = 'flex';
    } catch (eM) {}
    aulaPerfilSetTab('datos');

    var err = document.getElementById('perfilError');
    if (err) err.textContent = '';
    var ok = document.getElementById('perfilOk');
    if (ok) ok.hidden = true;

    var fileInput = document.getElementById('perfilFotoInput');
    if (fileInput) fileInput.value = '';

    var esDoc = user.rol === 'docente';
    var ce = document.getElementById('perfilCamposEstudiante');
    var cd = document.getElementById('perfilCamposDocente');
    if (ce) ce.hidden = !!esDoc;
    if (cd) cd.hidden = !esDoc;
    var be = document.getElementById('perfilBloqueEstudianteAcad');
    var bd = document.getElementById('perfilBloqueDocenteAcad');
    if (be) be.hidden = !!esDoc;
    if (bd) bd.hidden = !esDoc;
    var ad = document.getElementById('perfilAulaDocente');
    if (ad) ad.hidden = !esDoc;
    var codWrap = document.getElementById('perfilCodigoWrap');
    if (codWrap) codWrap.style.display = esDoc ? 'none' : '';

    var setV = function(id, v) {
        var el = document.getElementById(id);
        if (el) el.value = (v == null ? '' : v);
    };
    setV('perfilSemestre', user.semestre || '');
    setV('perfilEstadoMatricula', user.estadoMatricula || 'activo');
    setV('perfilJornada', user.jornada || '');
    setV('perfilMateriaFavorita', user.materiaFavorita || '');
    setV('perfilHorarioEstudio', user.horarioEstudio || '');
    setV('perfilTitulo', user.titulo || '');
    setV('perfilPosgrado', user.posgrado || '');
    /* «Departamento» pasó a ser «Programa académico»; los valores antiguos se muestran como programa */
    var prog = String(user.programa || user.departamento || '').trim();
    if (!prog || /^(departamento de )?ingenier[ií]a civil$/i.test(prog)) prog = 'Programa de Ingeniería Civil';
    setV('perfilDepartamento', prog);
    try { window.dispatchEvent(new CustomEvent('geometrics-perfil-abierto')); } catch (eEv) {}
    setV('perfilHorarioAtencion', user.horarioAtencion || '');
    setV('perfilOficina', user.oficina || '');
    setV('perfilEstadoAula', user.estadoAula || 'disponible');
    setV('perfilFirma', user.firma || '');
    setV('perfilMsgBienvenida', user.msgBienvenida || '');
    setV('perfilTema', user.temaPerfil || 'auto');
    var mb = document.getElementById('perfilMostrarBio');
    if (mb) mb.checked = user.mostrarBio !== false;
    var nt = document.getElementById('perfilNotifTareas');
    if (nt) nt.checked = user.notifTareas !== false;

    // Hero
    var saludo = document.getElementById('perfilSaludo');
    if (saludo && typeof aulaTextoSaludo === 'function') {
        saludo.textContent = aulaTextoSaludo(user);
    }
    var nom = document.getElementById('perfilNombreTitulo');
    if (nom) nom.textContent = (typeof aulaNombreVisible === 'function' ? aulaNombreVisible(user) : (((user.nombres || '') + ' ' + (user.apellidos || '')).trim() || user.nombre || 'Usuario'));
    var badge = document.getElementById('perfilRolBadge');
    if (badge) {
        badge.textContent = user.rol === 'docente' ? 'Docente' : 'Estudiante';
        badge.classList.toggle('is-docente', user.rol === 'docente');
    }

    var color = window.__perfilColorPendiente;
    var wrap = document.getElementById('perfilAvatarClick');
    if (wrap) wrap.style.setProperty('--perfil-ring', color);
    var prev = document.getElementById('perfilFotoPreview');
    var ph = document.getElementById('perfilFotoPlaceholder');
    if (user.foto && prev) {
        prev.src = user.foto;
        prev.hidden = false;
        if (ph) ph.hidden = true;
    } else {
        if (prev) { prev.removeAttribute('src'); prev.hidden = true; }
        if (ph) {
            ph.hidden = false;
            ph.textContent = (typeof aulaIniciales === 'function') ? aulaIniciales(user.nombre || '?') : '?';
        }
    }

    // Campos
    var n = document.getElementById('perfilNombres');
    var a = document.getElementById('perfilApellidos');
    if (n) n.value = user.nombres || (user.nombre || '').split(/\s+/).slice(0, -1).join(' ') || user.nombre || '';
    if (a) a.value = user.apellidos || (user.nombre || '').split(/\s+/).slice(-1).join(' ') || '';
    var em = document.getElementById('perfilEmail');
    if (em) em.value = user.email || '';
    var gen = document.getElementById('perfilGenero');
    if (gen) gen.value = (typeof aulaGeneroUsuario === 'function' ? aulaGeneroUsuario(user) : '') || user.genero || '';
    var codWrap = document.getElementById('perfilCodigoWrap');
    var cod = document.getElementById('perfilCodigo');
    if (user.rol === 'docente') {
        if (codWrap) codWrap.style.display = 'none';
    } else {
        if (codWrap) codWrap.style.display = '';
        if (cod) cod.value = user.codigo || '';
    }
    var bio = document.getElementById('perfilBio');
    if (bio) bio.value = user.bio || '';

    // Académico
    var chips = document.getElementById('perfilMateriasChips');
    var mats = [];
    if (typeof aulaMateriasUsuario === 'function') mats = aulaMateriasUsuario(user) || [];
    else if (user.materias) mats = user.materias;
    if (chips) {
        if (!mats.length) {
            chips.innerHTML = '<span class="login-hint">Sin materias registradas.</span>';
        } else {
            chips.innerHTML = mats.map(function (m) {
                var nomM = m.nombre || m;
                var g = m.grupo ? (' <span>· ' + String(m.grupo) + '</span>') : '';
                return '<span class="perfil-chip">' + (typeof aulaEsc === 'function' ? aulaEsc(nomM) : nomM) + g + '</span>';
            }).join('');
        }
    }
    var stats = aulaPerfilCalcularStats(user);
    var nivel = typeof aulaPerfilNivel === 'function' ? aulaPerfilNivel(stats) : { label: 'Nivel Novato', emoji: '🚀' };
    var bn = document.getElementById('perfilBadgeNivel');
    if (bn) { bn.textContent = nivel.label; bn.classList.add('perfil-mini-nivel'); }
    var st = document.getElementById('perfilStatTareas');
    var sq = document.getElementById('perfilStatQuices');
    var sc = document.getElementById('perfilStatChats');
    if (st) st.textContent = String(stats.tareas);
    if (sq) sq.textContent = String(stats.quices);
    if (sc) sc.textContent = String(stats.chats);
    var stl = document.getElementById('perfilStatTareasLabel');
    var sql = document.getElementById('perfilStatQuicesLabel');
    if (stl) stl.textContent = esDoc ? 'Tareas publicadas' : 'Entregas';
    if (sql) sql.textContent = esDoc ? 'Quices publicados' : 'Quices enviados';
    var sp = document.getElementById('perfilStatPromedio');
    if (sp) {
        if (esDoc) sp.textContent = String(stats.pendientes || 0);
        else sp.textContent = stats.promedio != null ? Math.round(stats.promedio * 100) + '%' : '—';
        try {
            var promLabel = sp.parentElement && sp.parentElement.querySelector('span');
            if (promLabel) promLabel.textContent = esDoc ? 'Por calificar' : 'Promedio quices';
        } catch (eL) {}
    }
    var sr = document.getElementById('perfilStatRacha');
    if (sr) sr.textContent = String(stats.racha || 0);
    var fun = aulaPerfilFunMessage(user, stats);
    var fe = document.getElementById('perfilFunEmoji');
    var ft = document.getElementById('perfilFunTitle');
    var fx = document.getElementById('perfilFunText');
    if (fe) fe.textContent = fun.emoji || nivel.emoji;
    if (ft) ft.textContent = fun.title || nivel.label;
    if (fx) fx.textContent = fun.text;
    var hint = document.getElementById('perfilAcadHint');
    if (hint) {
        hint.textContent = esDoc
            ? 'Materias que dictas, carga publicada y pendientes de revisión.'
            : 'Tu matrícula, progreso, logros y actividad reciente.';
    }
    var logrosEl = document.getElementById('perfilLogros');
    if (logrosEl && typeof aulaPerfilLogros === 'function') {
        logrosEl.innerHTML = aulaPerfilLogros(user, stats).map(function (l) {
            return '<div class="perfil-logro' + (l.ok ? ' unlocked' : '') + '"><span>' + l.emoji + '</span> ' + l.label + '</div>';
        }).join('');
    }
    var rInfo = typeof aulaPerfilGetRacha === 'function' ? aulaPerfilGetRacha(user) : {};
    var ua = document.getElementById('perfilUltimoAcceso');
    if (ua) {
        var ts = rInfo.ultimoAcceso || user.ultimoAcceso;
        ua.textContent = ts ? ('Último acceso: ' + new Date(ts).toLocaleString('es-CO')) : 'Último acceso: ahora';
    }
    // Listas estudiante / docente
    if (!esDoc) {
        var ue = document.getElementById('perfilUltimasEntregas');
        if (ue) {
            var entregas = (aulaLoad(AULA_KEYS.entregas, []) || []).filter(function (e) {
                return e.estudianteId === user.id || e.estudianteEmail === user.email;
            }).sort(function (a, b) { return String(b.fecha || '').localeCompare(String(a.fecha || '')); }).slice(0, 3);
            var tareasAll = aulaLoad(AULA_KEYS.tareas, []) || [];
            if (!entregas.length) ue.innerHTML = '<p class="login-hint">Aún no hay entregas.</p>';
            else {
                ue.innerHTML = entregas.map(function (e) {
                    var t = tareasAll.find(function (x) { return x.id === e.tareaId; });
                    var titulo = (t && t.titulo) || 'Entrega';
                    var est = (e.calificada || e.nota != null) ? '<em class="ok">Calificada</em>' : '<em class="pend">Pendiente</em>';
                    return '<div class="perfil-lista-item"><span>' + (typeof aulaEsc === 'function' ? aulaEsc(titulo) : titulo) + '</span>' + est + '</div>';
                }).join('');
            }
        }
        var uq = document.getElementById('perfilQuicesRecientes');
        if (uq) {
            var qe = (typeof aulaQuizLoadEntregas === 'function' ? aulaQuizLoadEntregas() : []) || [];
            var mine = qe.filter(function (e) {
                return e.estudianteId === user.id || e.estudianteEmail === user.email;
            }).sort(function (a, b) { return String(b.fecha || '').localeCompare(String(a.fecha || '')); }).slice(0, 3);
            var quicesAll = (typeof aulaLoadQuices === 'function' ? aulaLoadQuices() : []) || [];
            if (!mine.length) uq.innerHTML = '<p class="login-hint">Aún no has enviado quices.</p>';
            else {
                uq.innerHTML = mine.map(function (e) {
                    var q = quicesAll.find(function (x) { return x.id === e.quizId; });
                    var titulo = (q && q.titulo) || 'Quiz';
                    var score = e.autoMax > 0 ? (Math.round((e.autoScore / e.autoMax) * 100) + '% auto') : 'Enviado';
                    return '<div class="perfil-lista-item"><span>' + (typeof aulaEsc === 'function' ? aulaEsc(titulo) : titulo) + '</span><em class="ok">' + score + '</em></div>';
                }).join('');
            }
        }
    } else {
        var ga = document.getElementById('perfilGruposActivos');
        if (ga) {
            var matsD = mats || [];
            var usersAll = aulaLoad(AULA_KEYS.users, []) || [];
            if (!matsD.length) ga.innerHTML = '<p class="login-hint">No hay grupos registrados.</p>';
            else {
                ga.innerHTML = matsD.map(function (m) {
                    var gWant = String(m.grupo || '').toUpperCase();
                    var count = usersAll.filter(function (u) {
                        if (!u || u.rol !== 'estudiante') return false;
                        var um = (typeof aulaMateriasUsuario === 'function' ? aulaMateriasUsuario(u) : u.materias) || [];
                        return um.some(function (x) {
                            return x.nombre === m.nombre && (!gWant || String(x.grupo || '').toUpperCase() === gWant);
                        });
                    }).length;
                    return '<div class="perfil-lista-item"><span>' + (m.nombre || '') + ' · Grupo ' + (m.grupo || '—') + '</span><em class="ok">' + count + ' est.</em></div>';
                }).join('');
            }
        }
        var pc = document.getElementById('perfilPendientesCalificar');
        if (pc) {
            pc.innerHTML = stats.pendientes > 0
                ? ('<div class="perfil-lista-item"><span>Entregas / abiertas sin nota</span><em class="pend">' + stats.pendientes + '</em></div>')
                : '<p class="login-hint">No tienes pendientes por calificar 🎉</p>';
        }
        var rs = document.getElementById('perfilResumenSemanal');
        if (rs) {
            rs.textContent = 'Publicaciones en historial: ' + stats.tareas + ' tarea(s) y ' + stats.quices + ' quiz(zes). Pendientes de revisar: ' + stats.pendientes + '.';
        }
    }

    // Preferencias
    document.querySelectorAll('#perfilColores .perfil-color').forEach(function (b) {
        b.classList.toggle('active', b.getAttribute('data-color') === color);
    });
    var showCod = document.getElementById('perfilMostrarCodigo');
    if (showCod) showCod.checked = user.mostrarCodigo !== false;
    var anim = document.getElementById('perfilAnimaciones');
    if (anim) anim.checked = user.animaciones !== false;
    var p1 = document.getElementById('perfilPassNueva');
    var p2 = document.getElementById('perfilPassNueva2');
    if (p1) p1.value = '';
    if (p2) p2.value = '';
}

function aulaGuardarPerfil() {
    var user = aulaGetSession();
    if (!user) return;
    var err = document.getElementById('perfilError');
    if (err) err.textContent = '';
    var okEl = document.getElementById('perfilOk');
    if (okEl) okEl.hidden = true;

    var nombres = ((document.getElementById('perfilNombres') || {}).value || '').trim();
    var apellidos = ((document.getElementById('perfilApellidos') || {}).value || '').trim();
    var genero = ((document.getElementById('perfilGenero') || {}).value || '').trim();
    var codigo = ((document.getElementById('perfilCodigo') || {}).value || '').trim();
    var bio = ((document.getElementById('perfilBio') || {}).value || '').trim().slice(0, 120);
    var pass1 = ((document.getElementById('perfilPassNueva') || {}).value || '');
    var pass2 = ((document.getElementById('perfilPassNueva2') || {}).value || '');
    var mostrarCodigo = !!(document.getElementById('perfilMostrarCodigo') || {}).checked;
    var animaciones = !!(document.getElementById('perfilAnimaciones') || {}).checked;
    var color = window.__perfilColorPendiente || aulaPerfilColorActual(user);

    if (nombres.length < 2) {
        if (err) err.textContent = 'Ingresa tus nombres.';
        aulaPerfilSetTab('datos');
        return;
    }
    if (apellidos.length < 2) {
        if (err) err.textContent = 'Ingresa tus apellidos.';
        aulaPerfilSetTab('datos');
        return;
    }
    if (genero && genero !== 'mujer' && genero !== 'hombre') genero = '';
    if (pass1 || pass2) {
        if (pass1.length < 6) {
            if (err) err.textContent = 'La contraseña debe tener al menos 6 caracteres.';
            aulaPerfilSetTab('prefs');
            return;
        }
        if (pass1 !== pass2) {
            if (err) err.textContent = 'Las contraseñas no coinciden.';
            aulaPerfilSetTab('prefs');
            return;
        }
    }

    var users = aulaLoad(AULA_KEYS.users, []);
    var idx = users.findIndex(function (u) { return u.id === user.id || u.email === user.email; });
    if (idx < 0) {
        if (err) err.textContent = 'No se encontró tu cuenta.';
        return;
    }

    users[idx].nombres = nombres;
    users[idx].apellidos = apellidos;
    users[idx].nombre = nombres + ' ' + apellidos;
    if (genero) users[idx].genero = genero;
    if (user.rol !== 'docente') users[idx].codigo = codigo;
    users[idx].bio = bio;
    users[idx].avatarColor = color;
    users[idx].mostrarCodigo = mostrarCodigo;
    users[idx].animaciones = animaciones;
    users[idx].mostrarBio = !!(document.getElementById('perfilMostrarBio') || {}).checked;
    users[idx].notifTareas = !!(document.getElementById('perfilNotifTareas') || {}).checked;
    users[idx].estadoAula = ((document.getElementById('perfilEstadoAula') || {}).value || 'disponible');
    users[idx].temaPerfil = ((document.getElementById('perfilTema') || {}).value || 'auto');
    users[idx].ultimoAcceso = new Date().toISOString();
    if (user.rol === 'docente') {
        users[idx].titulo = ((document.getElementById('perfilTitulo') || {}).value || '').trim().slice(0, 80);
        users[idx].posgrado = ((document.getElementById('perfilPosgrado') || {}).value || '').trim().slice(0, 100);
        users[idx].programa = ((document.getElementById('perfilDepartamento') || {}).value || '').trim().slice(0, 100);
        users[idx].departamento = users[idx].programa; /* compatibilidad con vistas anteriores */
        users[idx].horarioAtencion = ((document.getElementById('perfilHorarioAtencion') || {}).value || '').trim();
        users[idx].oficina = ((document.getElementById('perfilOficina') || {}).value || '').trim();
        users[idx].firma = ((document.getElementById('perfilFirma') || {}).value || '').trim();
        users[idx].msgBienvenida = ((document.getElementById('perfilMsgBienvenida') || {}).value || '').trim().slice(0, 240);
    } else {
        users[idx].semestre = ((document.getElementById('perfilSemestre') || {}).value || '').trim();
        users[idx].estadoMatricula = ((document.getElementById('perfilEstadoMatricula') || {}).value || 'activo');
        users[idx].jornada = ((document.getElementById('perfilJornada') || {}).value || '').trim();
        users[idx].materiaFavorita = ((document.getElementById('perfilMateriaFavorita') || {}).value || '').trim();
        users[idx].horarioEstudio = ((document.getElementById('perfilHorarioEstudio') || {}).value || '').trim();
    }
    if (pass1) users[idx].password = pass1;
    try {
        var hist = Array.isArray(users[idx].historialPerfil) ? users[idx].historialPerfil : [];
        hist.push({ fecha: new Date().toISOString(), accion: pass1 ? 'perfil+contraseña' : 'perfil' });
        users[idx].historialPerfil = hist.slice(-20);
    } catch (eH) {}

    if (window.__perfilQuitarFoto) {
        users[idx].foto = '';
    } else if (window.__perfilFotoPendiente) {
        users[idx].foto = window.__perfilFotoPendiente;
    }

    aulaSave(AULA_KEYS.users, users);
    var updated = Object.assign({}, users[idx]);
    delete updated.password;

    var session = aulaGetSession() || {};
    session.nombre = updated.nombre;
    session.nombres = updated.nombres;
    session.apellidos = updated.apellidos;
    session.genero = updated.genero;
    session.codigo = updated.codigo;
    session.bio = updated.bio;
    session.foto = updated.foto;
    session.avatarColor = updated.avatarColor;
    session.mostrarCodigo = updated.mostrarCodigo;
    session.animaciones = updated.animaciones;
    session.id = updated.id || session.id;
    session.email = updated.email || session.email;
    session.rol = updated.rol || session.rol;
    session.materias = updated.materias || session.materias;
    session.materia = updated.materia || session.materia;
    session.grupo = updated.grupo || session.grupo;
    session.semestre = updated.semestre;
    session.titulo = updated.titulo;
    session.posgrado = updated.posgrado;
    session.programa = updated.programa;
    session.departamento = updated.departamento;
    session.estadoAula = updated.estadoAula;
    session.avatarColor = updated.avatarColor;
    session.bio = updated.bio;
    session.genero = updated.genero;
    session.firma = updated.firma;
    session.msgBienvenida = updated.msgBienvenida;
    aulaSetSession(session);
    aulaUpdateMenuUser(session);

    // refrescar hero del modal
    var saludo = document.getElementById('perfilSaludo');
    if (saludo && typeof aulaTextoSaludo === 'function') saludo.textContent = aulaTextoSaludo(session);
    var nomT = document.getElementById('perfilNombreTitulo');
    if (nomT) nomT.textContent = session.nombre || 'Usuario';

    // Sincronizar foto de perfil → equipo creador (y resto de vistas que lean users)
    try {
        if (window.GeoCloud && typeof GeoCloud.pushUser === 'function') {
            GeoCloud.pushUser(updated);
        }
    } catch (eCloud) {}
    try {
        if (window.GeoMetricsEquipo && typeof GeoMetricsEquipo.syncProfilePhoto === 'function') {
            GeoMetricsEquipo.syncProfilePhoto(updated.email, updated.foto || '');
        } else if (window.GeoMetricsEquipo && typeof GeoMetricsEquipo.render === 'function') {
            GeoMetricsEquipo.render();
        }
    } catch (eEq) {}

    if (okEl) {
        okEl.hidden = false;
        setTimeout(function () { okEl.hidden = true; }, 2500);
    }
    window.__perfilFotoPendiente = null;
    window.__perfilQuitarFoto = false;
}

window.__simOrigen = null;

function aulaAbrirSimulador(tipo, origenId) {
    // Guardar origen de forma persistente (evita perder el contexto)
    if (!origenId) {
        // intentar detectar el main visible del curso
        ['pantallaSuelos', 'pantallaSuelos2', 'pantallaResistencia'].forEach(function(id) {
            var el = document.getElementById(id);
            if (el && el.style.display !== 'none' && el.offsetParent !== null) origenId = id;
        });
    }
    var tabPorCurso = {
        pantallaSuelos: 'ms1-simuladores',
        pantallaSuelos2: 'ms2-simuladores',
        pantallaResistencia: 'rm-simuladores'
    };
    window.__simOrigen = origenId || null;
    window.__simTab = origenId ? (tabPorCurso[origenId] || null) : null;
    try {
        if (origenId) {
            sessionStorage.setItem('gm_sim_origen', origenId);
            sessionStorage.setItem('gm_sim_tab', window.__simTab || '');
        }
    } catch (e) {}

    document.querySelectorAll('main').forEach(function(m) { m.style.display = 'none'; });
    var sim = document.getElementById('pantallaSimuladores');
    if (sim) sim.style.display = 'block';
    var btn = document.getElementById('btnVolverSimuladores');
    if (btn) btn.textContent = '← VOLVER';
    // Ocultar TODAS las tarjetas de simulador y mostrar solo la elegida
    try {
        var allCardIds = [
            'card-sim-mohr', 'card-sim-esfdef', 'card-sim-flujo',
            'card-sim-consolidacion', 'card-sim-consolidacion-ms2',
            'card-sim-corte', 'card-sim-inconfinada', 'card-sim-triaxial', 'card-sim-bulbos', 'card-sim-incrementos'
        ];
        allCardIds.forEach(function(id) {
            var el = document.getElementById(id);
            if (el) el.hidden = true;
        });
        var cards = {
            mohr: 'card-sim-mohr',
            esfdef: 'card-sim-esfdef',
            flujo: 'card-sim-flujo',
            consolidacion: 'card-sim-consolidacion-ms2',
            corte: 'card-sim-corte',
            inconfinada: 'card-sim-inconfinada',
            triaxial: 'card-sim-triaxial',
            bulbos: 'card-sim-bulbos',
            incrementos: 'card-sim-incrementos'
        };
        // Suelos I: canvas genérico U-t (si aún se usa)
        if (tipo === 'consolidacion' && origenId === 'pantallaSuelos') {
            cards.consolidacion = 'card-sim-consolidacion';
        }
        if (tipo && cards[tipo]) {
            var show = document.getElementById(cards[tipo]);
            if (show) show.hidden = false;
        } else if (!tipo) {
            ['card-sim-mohr','card-sim-esfdef','card-sim-flujo'].forEach(function(id) {
                var el = document.getElementById(id); if (el) el.hidden = false;
            });
        }
    } catch (e) {}

    setTimeout(function() {
        if (tipo === 'flujo' && typeof actualizarSimFlujo === 'function') actualizarSimFlujo();
        if (tipo === 'consolidacion') {
            if (typeof actualizarSimConsolidacion === 'function') actualizarSimConsolidacion();
            if (typeof simularCorteDirecto === 'function' && origenId === 'pantallaSuelos2') {
                /* consolidacion sim already */
            }
        }
        if (tipo === 'mohr' && typeof dibujarCirculoMohr === 'function') dibujarCirculoMohr(100, 50, 30);
        if (tipo === 'esfdef' && typeof dibujarDiagramaEsfDef === 'function') dibujarDiagramaEsfDef(200, 250, 400);
        if (tipo === 'corte' && typeof simularCorteDirecto === 'function') simularCorteDirecto();
        if (tipo === 'inconfinada') {
            if (typeof simularInconfinada === 'function') simularInconfinada();
            if (typeof simUCSetVista === 'function') simUCSetVista('3d');
            else if (typeof simUCMount3D === 'function') setTimeout(simUCMount3D, 100);
        }
        if (tipo === 'consolidacion' && typeof simularConsolidacionMaquina === 'function' && origenId !== 'pantallaSuelos') simularConsolidacionMaquina();
        if (tipo === 'triaxial' && typeof simularTriaxial === 'function') simularTriaxial();
        if (tipo === 'bulbos' && typeof bulbosPresionInit === 'function') bulbosPresionInit();
        if (tipo === 'incrementos' && typeof incrementosEsfuerzoInit === 'function') incrementosEsfuerzoInit();
    }, 80);
    window.scrollTo(0, 0);
}

function aulaVolverDesdeSimulador() {
    var origen = window.__simOrigen;
    var tabId = window.__simTab || null;
    try {
        if (!origen) origen = sessionStorage.getItem('gm_sim_origen');
        if (!tabId) tabId = sessionStorage.getItem('gm_sim_tab') || null;
    } catch (e) {}

    var tabPorCurso = {
        pantallaSuelos: 'ms1-simuladores',
        pantallaSuelos2: 'ms2-simuladores',
        pantallaResistencia: 'rm-simuladores'
    };
    if (!tabId && origen) tabId = tabPorCurso[origen] || null;

    document.querySelectorAll('main').forEach(function(m) { m.style.display = 'none'; });

    if (origen && document.getElementById(origen)) {
        var seccion = document.getElementById(origen);
        seccion.style.display = 'block';
        if (tabId) {
            seccion.querySelectorAll('.tab-btn').forEach(function(t) {
                t.classList.toggle('active', t.getAttribute('data-tab') === tabId);
            });
            seccion.querySelectorAll('.tab-content').forEach(function(c) {
                c.classList.toggle('active', c.id === tabId);
            });
        }
        window.scrollTo(0, 0);
    } else {
        // Fallback: intentar suelos 1 simuladores en vez del menú
        var fallback = document.getElementById('pantallaSuelos');
        if (fallback) {
            fallback.style.display = 'block';
            fallback.querySelectorAll('.tab-btn').forEach(function(t) {
                t.classList.toggle('active', t.getAttribute('data-tab') === 'ms1-simuladores');
            });
            fallback.querySelectorAll('.tab-content').forEach(function(c) {
                c.classList.toggle('active', c.id === 'ms1-simuladores');
            });
        } else if (typeof mostrarPantalla === 'function') {
            mostrarPantalla('menu');
        }
    }
    window.__simOrigen = null;
    window.__simTab = null;
}

function aulaInitUI() {
    aulaInitLogin();
    var btnCerrarPrev = document.getElementById('btnCerrarVistaPrevia');
    if (btnCerrarPrev) {
        btnCerrarPrev.addEventListener('click', function() {
            var m = document.getElementById('modalVistaPrevia');
            if (m) m.hidden = true;
            var b = document.getElementById('modalVistaPreviaBody');
            if (b) b.innerHTML = '';
        });
    }


    var btnVolverSim = document.getElementById('btnVolverSimuladores');
    if (btnVolverSim) {
        btnVolverSim.addEventListener('click', function(e) {
            e.preventDefault();
            e.stopPropagation();
            aulaVolverDesdeSimulador();
        });
    }


    var btnMenuUsuario = document.getElementById('btnMenuUsuario');
    var menuDropdown = document.getElementById('menuUserDropdown');
    if (btnMenuUsuario && menuDropdown) {
        btnMenuUsuario.addEventListener('click', function(e) {
            e.stopPropagation();
            var open = menuDropdown.hidden;
            menuDropdown.hidden = !open;
            btnMenuUsuario.setAttribute('aria-expanded', open ? 'true' : 'false');
            btnMenuUsuario.classList.toggle('open', open);
        });
        document.addEventListener('click', function() {
            menuDropdown.hidden = true;
            btnMenuUsuario.setAttribute('aria-expanded', 'false');
            btnMenuUsuario.classList.remove('open');
        });
        menuDropdown.addEventListener('click', function(e) {
            e.stopPropagation();
        });
    }

    var btnEditarPerfil = document.getElementById('btnEditarPerfil');
    if (btnEditarPerfil) {
        btnEditarPerfil.addEventListener('click', function(e) {
            e.preventDefault();
            e.stopPropagation();
            var dd = document.getElementById('menuUserDropdown');
            if (dd) dd.hidden = true;
            aulaAbrirPerfil();
        });
    }
    var btnCerrarPerfil = document.getElementById('btnCerrarPerfil');
    if (btnCerrarPerfil) btnCerrarPerfil.addEventListener('click', function() {
        document.getElementById('modalPerfil').hidden = true;
    });
    var btnGuardarPerfil = document.getElementById('btnGuardarPerfil');
    if (btnGuardarPerfil) btnGuardarPerfil.addEventListener('click', aulaGuardarPerfil);

    document.querySelectorAll('.btn-abrir-sim').forEach(function(btn) {
        btn.addEventListener('click', function() {
            var tipo = btn.getAttribute('data-sim');
            var main = btn.closest('main');
            var origen = main ? main.id : null;
            aulaAbrirSimulador(tipo, origen);
        });
    });

    var btnAula = document.getElementById('btnAula');
    if (btnAula) {
        btnAula.addEventListener('click', function(e) {
            e.preventDefault();
            e.stopPropagation();
            if (menuDropdown) {
                menuDropdown.hidden = true;
                if (btnMenuUsuario) {
                    btnMenuUsuario.setAttribute('aria-expanded', 'false');
                    btnMenuUsuario.classList.remove('open');
                }
            }
            aulaOpenPanel();
        });
    }

    var btnLogout = document.getElementById('btnCerrarSesion');
    if (btnLogout) {
        btnLogout.addEventListener('click', function(e) {
            e.preventDefault();
            e.stopPropagation();
            if (menuDropdown) {
                menuDropdown.hidden = true;
                if (btnMenuUsuario) {
                    btnMenuUsuario.setAttribute('aria-expanded', 'false');
                    btnMenuUsuario.classList.remove('open');
                }
            }
            aulaLogout();
        });
    }

    // Evitar que clics del dropdown activen tarjetas del menú debajo
    if (menuDropdown) {
        menuDropdown.style.zIndex = '9999';
    }

    var btnVolverDoc = document.getElementById('btnVolverDocente');
    if (btnVolverDoc) btnVolverDoc.addEventListener('click', function() {
        if (typeof mostrarPantalla === 'function') mostrarPantalla('menu');
    });
    var btnVolverEst = document.getElementById('btnVolverEstudiante');
    if (btnVolverEst) btnVolverEst.addEventListener('click', function() {
        if (typeof mostrarPantalla === 'function') mostrarPantalla('menu');
    });

    var btnCrearTarea = document.getElementById('btnCrearTarea');
    if (btnCrearTarea) btnCrearTarea.addEventListener('click', aulaCrearTarea);
    var btnCrearQuiz = document.getElementById('btnCrearQuiz');
    if (btnCrearQuiz) btnCrearQuiz.addEventListener('click', function() { if (typeof aulaCrearQuiz === 'function') aulaCrearQuiz(); });
    var btnSubirPres = document.getElementById('btnSubirPres');
    if (btnSubirPres) btnSubirPres.addEventListener('click', aulaSubirPres);
    var btnFiltrar = document.getElementById('btnFiltrarEst');
    if (btnFiltrar) btnFiltrar.addEventListener('click', aulaRenderEstudiantes);
    var btnFiltrarTareas = document.getElementById('btnFiltrarTareas');
    if (btnFiltrarTareas) btnFiltrarTareas.addEventListener('click', aulaRenderTareasDocente);
    var btnFiltrarEnt = document.getElementById('btnFiltrarEnt');
    if (btnFiltrarEnt) btnFiltrarEnt.addEventListener('click', aulaRenderEntregasDocente);
    var btnCancelEdit = document.getElementById('btnCancelarEditTarea');
    if (btnCancelEdit) btnCancelEdit.addEventListener('click', aulaCancelarEditTarea);
    var btnEntregar = document.getElementById('btnEntregar');
    if (btnEntregar && !btnEntregar._aulaBound) {
        btnEntregar._aulaBound = true;
        btnEntregar.addEventListener('click', aulaEntregar);
    }
    try { if (typeof aulaBindNotifUI === 'function') aulaBindNotifUI(); } catch (eNot) {}

    var btnEstFiltro = document.getElementById('btnEstAplicarFiltro');
    if (btnEstFiltro) {
        btnEstFiltro.addEventListener('click', function() {
            var fm = document.getElementById('estFiltroMateria');
            var fg = document.getElementById('estFiltroGrupo');
            if (fm) fm.dataset.iniciado = '1';
            if (fg) fg.dataset.iniciado = '1';
            aulaRenderEstudiante();
        });
    }

    var btnEstFiltroPres = document.getElementById('btnEstAplicarFiltroPres');
    if (btnEstFiltroPres) {
        btnEstFiltroPres.addEventListener('click', function() {
            var fm = document.getElementById('estFiltroMateriaPres');
            var fg = document.getElementById('estFiltroGrupoPres');
            if (fm) fm.dataset.iniciado = '1';
            if (fg) fg.dataset.iniciado = '1';
            aulaRenderEstudiante();
        });
    }
    var estMat = document.getElementById('estFiltroMateria');
    if (estMat) {
        estMat.addEventListener('change', function() {
            var user = aulaGetSession();
            if (!user) return;
            var g = aulaGrupoDeMateria(user, estMat.value);
            var fg = document.getElementById('estFiltroGrupo');
            if (fg) fg.value = g || '';
        });
    }
    var estMatP = document.getElementById('estFiltroMateriaPres');
    if (estMatP) {
        estMatP.addEventListener('change', function() {
            var user = aulaGetSession();
            if (!user) return;
            var g = aulaGrupoDeMateria(user, estMatP.value);
            var fg = document.getElementById('estFiltroGrupoPres');
            if (fg) fg.value = g || '';
        });
    }

}

document.addEventListener('DOMContentLoaded', function() {
    try { sessionStorage.setItem('geometrics_tab_alive', '1'); } catch (e) {}
    // Cerrar pestaña/ventana → cerrar sesión (F5 no aplica: sessionStorage se mantiene)
    window.addEventListener('pagehide', function(ev) {
        try {
            // Solo limpiar si la pestaña se cierra de verdad (persisted=false en bfcache a veces)
            if (ev.persisted) return;
            var nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
            // en pagehide no sabemos si es reload fácilmente; sessionStorage basta
        } catch (e) {}
    });
    window.addEventListener('beforeunload', function() {
        // marca que la pestaña se va; sessionStorage se limpia solo al cerrar
    });
    aulaInitUI();
});



// ---------- Integrantes del curso + chat entre compañeros ----------
function aulaIntegrantesDe(materia, grupo) {
    var users = [];
    try { users = aulaLoad(AULA_KEYS.users, []) || []; } catch (e) { users = []; }
    if (!Array.isArray(users)) users = [];
    // Normalizar foto desde posibles campos legacy
    users = users.map(function(u) {
        if (!u) return u;
        if (!u.foto && u.photo) u.foto = u.photo;
        if (!u.foto && u.avatarUrl) u.foto = u.avatarUrl;
        return u;
    });
    var mat = String(materia || '').trim();
    var grp = String(grupo || '').trim();

    var docentes = users.filter(function(u) {
        if (!u || u.rol !== 'docente') return false;
        if (typeof aulaDocenteDicta === 'function') {
            return aulaDocenteDicta(u, mat, grp) || (!grp && aulaDocenteDicta(u, mat, ''));
        }
        // fallback: materias del docente
        var ms = typeof aulaMateriasUsuario === 'function' ? aulaMateriasUsuario(u) : [];
        return ms.some(function(m) { return m.nombre === mat; });
    });
    var estudiantes = users.filter(function(u) {
        if (!u || u.rol !== 'estudiante') return false;
        if (typeof aulaUsuarioCoincideMateriaGrupo === 'function') {
            return aulaUsuarioCoincideMateriaGrupo(u, mat, grp);
        }
        var ms = typeof aulaMateriasUsuario === 'function' ? aulaMateriasUsuario(u) : [];
        return ms.some(function(m) {
            if (m.nombre !== mat) return false;
            if (!grp) return true;
            return String(m.grupo || '').toUpperCase().split(/[,;]/).map(function(x) {
                return x.trim();
            }).indexOf(grp.toUpperCase()) >= 0 || String(m.grupo || '').trim().toUpperCase() === grp.toUpperCase();
        });
    });
    // Docente siempre primero (comanda el curso)
    var lista = [];
    var seen = {};
    docentes.forEach(function(d) {
        var k = String(d.email || d.id || '').toLowerCase();
        if (seen[k]) return;
        seen[k] = true;
        lista.push(d);
    });
    estudiantes.sort(function(a, b) {
        return String(a.nombre || '').localeCompare(String(b.nombre || ''), 'es');
    });
    estudiantes.forEach(function(s) {
        var k = String(s.email || s.id || '').toLowerCase();
        if (seen[k]) return;
        seen[k] = true;
        lista.push(s);
    });
    return lista;
}


function aulaRenderIntegrantesDocente() {
    var box = document.getElementById('listaIntegrantesDoc');
    if (!box) return;
    var user = typeof aulaGetSession === 'function' ? aulaGetSession() : null;
    if (!user || user.rol !== 'docente') return;
    var full = typeof aulaUsuarioCompleto === 'function' ? (aulaUsuarioCompleto(user) || user) : user;
    var matEl = document.getElementById('docIntMateria');
    var grpEl = document.getElementById('docIntGrupo');
    var materia = matEl ? matEl.value : '';
    var grupo = grpEl ? (grpEl.value || '').trim() : '';

    // Rellenar materias del docente
    if (matEl && !matEl.dataset.filledDoc) {
        var mats = typeof aulaMateriasUsuario === 'function' ? aulaMateriasUsuario(full) : [];
        if (mats.length) {
            matEl.innerHTML = '<option value="">Seleccione materia</option>' + mats.map(function(m) {
                return '<option value="' + escHtml(m.nombre) + '">' + escHtml(m.nombre) +
                    (m.grupo ? ' (grupos: ' + escHtml(m.grupo) + ')' : '') + '</option>';
            }).join('');
        }
        matEl.dataset.filledDoc = '1';
        if (!materia && mats.length) {
            matEl.value = mats[0].nombre;
            materia = mats[0].nombre;
            if (grpEl && mats[0].grupo) {
                var gs = typeof aulaParseGrupos === 'function' ? aulaParseGrupos(mats[0].grupo) : [];
                if (gs.length === 1) grpEl.value = gs[0];
            }
        }
    }
    materia = matEl ? matEl.value : materia;
    grupo = grpEl ? (grpEl.value || '').trim() : grupo;

    if (!materia) {
        box.innerHTML = '<p class="aula-vacio">Selecciona una materia para ver el curso.</p>';
        return;
    }
    if (!grupo) {
        box.innerHTML = '<p class="aula-vacio">Indica el grupo (ej. A) para listar integrantes.</p>';
        return;
    }
    // Verificar que el docente dicta ese grupo
    if (typeof aulaDocenteDicta === 'function' && !aulaDocenteDicta(full, materia, grupo)) {
        box.innerHTML = '<p class="aula-vacio">No dictas el grupo ' + escHtml(grupo) + ' de ' + escHtml(materia) + '.</p>';
        return;
    }

    function pintar(lista) {
        if (!lista.length) {
            box.innerHTML = '<p class="aula-vacio">No hay integrantes en ' + escHtml(materia) + ' · Grupo ' + escHtml(grupo) + '.</p>';
            return;
        }
        var me = aulaNormalizarEmail(full.email);
        box.innerHTML = '<ul class="integrantes-lista">' + lista.map(function(u) {
            var rol = u.rol === 'docente' ? 'docente' : 'estudiante';
            var isMe = aulaNormalizarEmail(u.email) === me;
            var fotoSrc = u.foto || u.photo || '';
            if (!fotoSrc) { try { var _all = aulaLoad(AULA_KEYS.users, []) || []; var _fu = _all.find(function(x){ return x && aulaNormalizarEmail(x.email)===aulaNormalizarEmail(u.email); }); if (_fu) fotoSrc = _fu.foto || _fu.photo || ''; } catch(_e){} }
            var foto = fotoSrc
                ? '<img class="tabla-foto" src="' + String(fotoSrc).replace(/"/g, '&quot;') + '" alt="">'
                : '<span class="tabla-foto tabla-foto-ini">' + escHtml(aulaIniciales(u.nombre)) + '</span>';
            var btn = '';
            if (!isMe && rol === 'estudiante') {
                btn = '<button type="button" class="btn-secundario btn-chat-comp" data-doc-peer="' +
                    escHtml(u.email) + '" data-mat="' + escHtml(materia) + '" data-grp="' + escHtml(grupo) +
                    '">Chatear</button>';
            }
            return '<li class="integrante-item' + (rol === 'docente' ? ' es-docente' : '') + (isMe ? ' es-yo' : '') + '">' +
                foto +
                '<div class="integrante-info"><strong>' + escHtml(u.nombre || u.email) + '</strong>' +
                '<span class="integrante-rol">' + rol + (isMe ? ' · tú' : '') + '</span></div>' +
                btn + '</li>';
        }).join('') + '</ul>';
        box.querySelectorAll('[data-doc-peer]').forEach(function(btn) {
            btn.addEventListener('click', function() {
                var email = btn.getAttribute('data-doc-peer');
                var mat = btn.getAttribute('data-mat');
                var grp = btn.getAttribute('data-grp') || '';
                // Abrir chat docente con ese estudiante
                var tab = document.querySelector('#pantallaDocente .tab-btn[data-tab="doc-chat"]');
                if (tab) tab.click();
                setTimeout(function() {
                    // buscar o crear chat como si el estudiante hubiera escrito
                    var chat = null;
                    if (typeof aulaChatFindOrCreate === 'function') {
                        chat = aulaChatFindOrCreate(email, mat, grp);
                        if (chat) {
                            chat.teacherEmail = aulaNormalizarEmail(full.email);
                            chat.teacherName = full.nombre || full.email;
                            if (typeof aulaChatSaveOne === 'function') aulaChatSaveOne(chat);
                            if (typeof aulaChatAbrirDocente === 'function') aulaChatAbrirDocente(chat.id);
                        }
                    }
                }, 80);
            });
        });
    }

    if (window.GeoCloud && GeoCloud.isOn() && typeof GeoCloud.pullUsersAndApply === 'function') {
        GeoCloud.pullUsersAndApply().then(function() {
            pintar(aulaIntegrantesDe(materia, grupo));
        }).catch(function() { pintar(aulaIntegrantesDe(materia, grupo)); });
    } else {
        pintar(aulaIntegrantesDe(materia, grupo));
    }
}

function aulaRenderIntegrantes(forceRefill) {
    var box = document.getElementById('listaIntegrantes');
    if (!box) return;
    var user = typeof aulaGetSession === 'function' ? aulaGetSession() : null;
    if (!user) {
        box.innerHTML = '<p class="aula-vacio">Inicia sesión para ver los integrantes.</p>';
        return;
    }
    var full = typeof aulaUsuarioCompleto === 'function' ? (aulaUsuarioCompleto(user) || user) : user;
    var sel = document.getElementById('intFiltroMateria');
    var mats = typeof aulaMateriasUsuario === 'function' ? aulaMateriasUsuario(full) : [];

    // Rellenar selector de materia/grupo del estudiante
    if (sel && (forceRefill || !sel.dataset.filled || !sel.options.length)) {
        if (!mats.length) {
            sel.innerHTML = '<option value="">Sin materias registradas</option>';
        } else {
            sel.innerHTML = mats.map(function(m) {
                var nom = String(m.nombre || '');
                var grp = String(m.grupo || '');
                // value = materia|||grupo para no perder el grupo
                var val = nom + '|||' + grp;
                return '<option value="' + val.replace(/"/g, '&quot;') + '">' +
                    nom.replace(/</g, '&lt;') + (grp ? ' · Grupo ' + grp.replace(/</g, '&lt;') : '') +
                    '</option>';
            }).join('');
        }
        sel.dataset.filled = '1';
        if (!sel._boundIntegrantes) {
            sel._boundIntegrantes = true;
            sel.addEventListener('change', function() {
                aulaRenderIntegrantes(false);
            });
        }
    }

    var materia = '';
    var grupo = '';
    if (sel && sel.value) {
        var parts = String(sel.value).split('|||');
        materia = parts[0] || '';
        grupo = (parts[1] || '').trim();
    }
    if (!materia && mats.length) {
        materia = mats[0].nombre || '';
        grupo = String(mats[0].grupo || '').trim();
    }
    if (!grupo && materia) {
        grupo = typeof aulaGrupoDeMateria === 'function' ? (aulaGrupoDeMateria(full, materia) || '') : '';
    }

    function pintar(lista) {
        if (!materia) {
            box.innerHTML = '<p class="aula-vacio">No tienes materias registradas. Edita tu perfil o vuelve a registrarte con al menos una materia y grupo.</p>';
            return;
        }
        if (!lista.length) {
            box.innerHTML = '<p class="aula-vacio">No hay integrantes para <strong>' +
                (materia || '').replace(/</g, '&lt;') +
                (grupo ? ' · Grupo ' + grupo.replace(/</g, '&lt;') : '') +
                '</strong>. Cuando el docente y compañeros se registren en el mismo grupo, aparecerán aquí.</p>';
            return;
        }
        var me = aulaNormalizarEmail(full.email);
        box.innerHTML = '<ul class="integrantes-lista">' + lista.map(function(u) {
            var rol = u.rol === 'docente' ? 'docente' : 'estudiante';
            var isMe = aulaNormalizarEmail(u.email) === me;
            var fotoSrc = u.foto || u.photo || '';
            if (!fotoSrc) { try { var _all = aulaLoad(AULA_KEYS.users, []) || []; var _fu = _all.find(function(x){ return x && aulaNormalizarEmail(x.email)===aulaNormalizarEmail(u.email); }); if (_fu) fotoSrc = _fu.foto || _fu.photo || ''; } catch(_e){} }
            var foto = fotoSrc
                ? '<img class="tabla-foto" src="' + String(fotoSrc).replace(/"/g, '&quot;') + '" alt="">'
                : '<span class="tabla-foto tabla-foto-ini">' +
                    (typeof aulaIniciales === 'function' ? aulaIniciales(u.nombre) : '?') + '</span>';
            var btn = '';
            if (!isMe && rol === 'estudiante') {
                btn = '<button type="button" class="btn-secundario btn-chat-comp" data-peer="' +
                    String(u.email).replace(/"/g, '&quot;') + '" data-mat="' +
                    String(materia).replace(/"/g, '&quot;') + '" data-grp="' +
                    String(grupo).replace(/"/g, '&quot;') +
                    '">Chatear</button>';
            } else if (!isMe && rol === 'docente') {
                btn = '<button type="button" class="btn-secundario btn-chat-comp" data-peer="' +
                    String(u.email).replace(/"/g, '&quot;') + '" data-mat="' +
                    String(materia).replace(/"/g, '&quot;') + '" data-grp="' +
                    String(grupo).replace(/"/g, '&quot;') +
                    '">Mensaje al docente</button>';
            }
            var yo = isMe ? ' <span class="login-hint">(tú)</span>' : '';
            return '<li class="integrante-item">' +
                foto +
                '<div class="integrante-info">' +
                '<strong>' + String(u.nombre || u.email || '').replace(/</g, '&lt;') + yo + '</strong>' +
                '<span class="integrante-rol">' + rol + '</span>' +
                '</div>' + btn + '</li>';
        }).join('') + '</ul>';

        box.querySelectorAll('.btn-chat-comp').forEach(function(btn) {
            btn.addEventListener('click', function(ev) {
                ev.preventDefault();
                ev.stopPropagation();
                var peer = btn.getAttribute('data-peer');
                var mat = btn.getAttribute('data-mat') || '';
                var grp = btn.getAttribute('data-grp') || '';
                if (!peer) return;
                if (typeof aulaChatAbrirCompanero === 'function') {
                    aulaChatAbrirCompanero(peer, mat, grp);
                } else if (typeof window.aulaAbrirChatCompanero === 'function') {
                    window.aulaAbrirChatCompanero(peer, mat, grp);
                }
            });
        });
    }

    box.innerHTML = '<p class="login-hint">Cargando integrantes…</p>';

    function listar() {
        pintar(aulaIntegrantesDe(materia, grupo));
    }

    if (window.GeoCloud && GeoCloud.isOn() && typeof GeoCloud.pullUsersAndApply === 'function') {
        GeoCloud.pullUsersAndApply().then(listar).catch(listar);
    } else {
        listar();
    }
}

/** Chat entre dos estudiantes del mismo grupo */
function aulaChatPeerId(emailA, emailB, materia, grupo) {
    var a = aulaNormalizarEmail(emailA);
    var b = aulaNormalizarEmail(emailB);
    var pair = [a, b].sort().join('__');
    return 'peer_' + pair + '_' + String(materia || '').replace(/\s+/g, '_') + '_' + String(grupo || '');
}

function aulaChatFindOrCreatePeer(myEmail, peerEmail, materia, grupo) {
    var list = aulaChatLoad();
    var id = aulaChatPeerId(myEmail, peerEmail, materia, grupo);
    var found = list.find(function(c) { return c.id === id; });
    if (found) return found;
    var users = aulaLoad(AULA_KEYS.users, []);
    var peer = users.find(function(u) { return aulaNormalizarEmail(u.email) === aulaNormalizarEmail(peerEmail); });
    var me = users.find(function(u) { return aulaNormalizarEmail(u.email) === aulaNormalizarEmail(myEmail); });
    var chat = {
        id: id,
        type: 'peer',
        materia: materia,
        grupo: grupo || '',
        studentEmail: aulaNormalizarEmail(myEmail),
        studentName: me ? me.nombre : myEmail,
        peerEmail: aulaNormalizarEmail(peerEmail),
        peerName: peer ? peer.nombre : peerEmail,
        teacherEmail: '',
        teacherName: '',
        members: [aulaNormalizarEmail(myEmail), aulaNormalizarEmail(peerEmail)],
        messages: [],
        updatedAt: Date.now()
    };
    list.push(chat);
    aulaChatSaveOne(chat);
    return chat;
}

function aulaChatAbrirCompanero(peerEmail, materia, grupo) {
    var user = typeof aulaGetSession === 'function' ? aulaGetSession() : null;
    if (!user || !peerEmail) return;

    document.querySelectorAll('main').forEach(function(m) { m.style.display = 'none'; });
    var pe = document.getElementById('pantallaEstudiante');
    if (pe) pe.style.display = 'block';

    var root = document.getElementById('pantallaEstudiante');
    if (root) {
        root.querySelectorAll('.tab-btn').forEach(function(t) {
            t.classList.toggle('active', t.getAttribute('data-tab') === 'est-chat');
        });
        root.querySelectorAll('.tab-content').forEach(function(c) {
            c.classList.toggle('active', c.id === 'est-chat');
        });
    }

    var full = typeof aulaUsuarioCompleto === 'function' ? (aulaUsuarioCompleto(user) || user) : user;
    var users = [];
    try { users = aulaLoad(AULA_KEYS.users, []) || []; } catch (eU) { users = []; }
    var peerUser = users.find(function(u) {
        return u && aulaNormalizarEmail(u.email) === aulaNormalizarEmail(peerEmail);
    });
    var peerEsDocente = peerUser && peerUser.rol === 'docente';

    var c;
    // Si el destino es DOCENTE → chat oficial estudiante-docente (aparece en panel docente)
    if (peerEsDocente && typeof aulaChatFindOrCreate === 'function') {
        c = aulaChatFindOrCreate(full.email, materia, grupo || '');
        c.teacherEmail = aulaNormalizarEmail(peerEmail);
        c.teacherName = (peerUser && peerUser.nombre) || peerEmail;
        c.studentName = full.nombre || full.email;
        c.type = 'curso';
        if (!c.members) c.members = [aulaNormalizarEmail(full.email), aulaNormalizarEmail(peerEmail)];
    } else {
        c = aulaChatFindOrCreatePeer(full.email, peerEmail, materia, grupo || '');
    }
    window.__chatActivoId = c.id;
    aulaChatMarkRead(c.id, full.email);
    aulaChatSaveOne(c);

    var hdr = document.getElementById('estChatHeader');
    if (hdr) {
        if (peerEsDocente) {
            hdr.textContent = (c.teacherName || peerEmail) + ' · docente · ' + (materia || '') +
                (c.grupo ? ' · Grupo ' + c.grupo : '');
        } else {
            hdr.textContent = (c.peerName || peerEmail) + ' · compañero · ' + (materia || '') +
                (c.grupo ? ' · Grupo ' + c.grupo : '');
        }
    }
    var inp = document.getElementById('estChatInput');
    var btn = document.getElementById('btnEstChatEnviar');
    if (inp) { inp.disabled = false; try { inp.focus(); } catch (e) {} }
    if (btn) btn.disabled = false;
    var delBtn = document.getElementById('btnEstChatEliminar');
    if (delBtn) { delBtn.hidden = false; delBtn.dataset.chatId = c.id; }

    c = aulaChatLoad().find(function(x) { return x.id === c.id; }) || c;
    aulaChatRenderMsgs('estChatMsgs', c, full.email);
    if (typeof aulaChatRenderListaEstudiante === 'function') aulaChatRenderListaEstudiante();
    if (typeof aulaChatUpdateBadges === 'function') aulaChatUpdateBadges();

    window.scrollTo(0, 0);
}
// Alias por si algún botón antiguo usa otro nombre
function aulaAbrirChatCompanero(peerEmail, materia, grupo) {
    return aulaChatAbrirCompanero(peerEmail, materia, grupo);
}
window.aulaAbrirChatCompanero = aulaAbrirChatCompanero;
window.aulaChatAbrirCompanero = aulaChatAbrirCompanero;


// =========================================
// CHAT POR MATERIA (estudiante ↔ docente)
// =========================================
var CHAT_KEY = 'gm_chats_v1';
window.__chatActivoId = null;

function aulaChatLoad() {
    try {
        var raw = localStorage.getItem(CHAT_KEY);
        if (!raw) return [];
        var list = JSON.parse(raw);
        if (!Array.isArray(list)) return [];
        // solo objetos de chat válidos
        return list.filter(function(c) {
            return c && typeof c === 'object' && c.id && c.studentEmail;
        });
    } catch (e) { return []; }
}
function aulaChatSave(list) {
    try { localStorage.setItem(CHAT_KEY, JSON.stringify(list || [])); } catch (e) {}
    try {
        if (window.GeoCloud && GeoCloud.isOn()) {
            if (typeof GeoCloud.pushChats === 'function') GeoCloud.pushChats(list || []);
        }
    } catch (e) {}
}
/** Guarda y sube un solo chat a la nube (merge seguro) */
function aulaChatSaveOne(chat) {
    if (!chat || !chat.id) return;
    var list = aulaChatLoad();
    var idx = list.findIndex(function(x) { return x.id === chat.id; });
    if (idx >= 0) list[idx] = chat;
    else list.push(chat);
    try { localStorage.setItem(CHAT_KEY, JSON.stringify(list)); } catch (e) {}
    try {
        if (window.GeoCloud && GeoCloud.isOn() && typeof GeoCloud.pushChat === 'function') {
            GeoCloud.pushChat(chat);
        } else if (window.GeoCloud && GeoCloud.isOn()) {
            GeoCloud.pushChats([chat]);
        }
    } catch (e) {}
}

function aulaChatEliminar(chatId) {
    if (!chatId) return false;
    var list = aulaChatLoad().filter(function(c) { return c && c.id !== chatId; });
    aulaChatSave(list);
    if (window.__chatActivoId === chatId) {
        window.__chatActivoId = null;
        var hdr = document.getElementById('estChatHeader');
        if (hdr) hdr.textContent = 'Selecciona un chat';
        var box = document.getElementById('estChatMsgs');
        if (box) box.innerHTML = '<p class="login-hint" style="text-align:center;margin-top:40px;">Chat eliminado. Elige otra conversación.</p>';
        var inp = document.getElementById('estChatInput');
        var btn = document.getElementById('btnEstChatEnviar');
        var delBtn = document.getElementById('btnEstChatEliminar');
        if (inp) { inp.value = ''; inp.disabled = true; }
        if (btn) btn.disabled = true;
        if (delBtn) delBtn.hidden = true;
    }
    // Cloud: intentar borrar nodo si existe API
    try {
        if (window.GeoCloud && GeoCloud.isOn() && typeof GeoCloud.removeChat === 'function') {
            GeoCloud.removeChat(chatId);
        } else if (window.GeoCloud && GeoCloud.isOn() && window.firebase && firebase.database) {
            // best-effort path used by cloud chats
            try {
                var db = firebase.database();
                db.ref('chats/' + chatId).remove();
            } catch (e2) {}
        }
    } catch (e) {}
    return true;
}

function aulaChatId() {
    return 'c_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
}

/** Normaliza lista de grupos "A, B, C" → ["A","B","C"] */
function aulaParseGrupos(str) {
    return String(str || '')
        .split(',')
        .map(function(g) { return g.trim(); })
        .filter(Boolean);
}
/** ¿El docente dicta esta materia y este grupo exacto? */
/* ============================================================
   Filtro real docente → estudiantes (materia + GRUPO)
   Un docente solo ve los grupos que escribió al registrarse.
   Si marcó la materia pero no escribió ningún grupo, se entiende
   que dicta todos los grupos de esa materia.
   ============================================================ */

/** Grupos que dicta el docente, por materia: { "mecanica de suelos i": ["A","B"] | null } */
function aulaGruposDocente(docUser) {
    var mapa = {};
    if (!docUser) return mapa;
    var mats = aulaMateriasUsuario(docUser) || [];
    for (var i = 0; i < mats.length; i++) {
        var nom = String(mats[i].nombre || '').trim();
        if (!nom) continue;
        var k = nom.toLowerCase();
        var gs = (mats[i].grupos && mats[i].grupos.length) ? mats[i].grupos : aulaParseGrupos(mats[i].grupo);
        gs = gs.map(function(g) { return String(g).trim().toUpperCase(); }).filter(Boolean);
        if (!gs.length) { mapa[k] = null; continue; }          // null = todos los grupos
        if (mapa[k] === null) continue;                        // ya era "todos"
        mapa[k] = (mapa[k] || []).concat(gs);
    }
    return mapa;
}

/** Pares materia·grupo del estudiante que este docente realmente dicta. */
function aulaMateriasDeDocente(student, docUser, mapa) {
    mapa = mapa || aulaGruposDocente(docUser);
    var out = [];
    if (!student) return out;
    var mats = aulaMateriasUsuario(student) || [];
    for (var i = 0; i < mats.length; i++) {
        var nom = String(mats[i].nombre || '').trim();
        if (!nom) continue;
        var k = nom.toLowerCase();
        if (!(k in mapa)) continue;                            // el docente no dicta esa materia
        var permitidos = mapa[k];
        var gEst = String(mats[i].grupo || '').trim().toUpperCase();
        if (permitidos === null || !gEst) {                    // todos los grupos, o estudiante sin grupo asignado
            out.push({ nombre: nom, grupo: mats[i].grupo || '' });
            continue;
        }
        if (permitidos.indexOf(gEst) >= 0) out.push({ nombre: nom, grupo: mats[i].grupo || '' });
    }
    return out;
}

/** ¿El estudiante está matriculado en alguna materia Y grupo de este docente? */
function aulaEsEstudianteDeDocente(student, docUser, mapa) {
    return aulaMateriasDeDocente(student, docUser, mapa).length > 0;
}

/** Estudiantes matriculados en las materias y grupos de este docente. */
function aulaEstudiantesDeDocente(docUser) {
    if (!docUser || docUser.rol !== 'docente') return [];
    var mapa = aulaGruposDocente(docUser);
    if (!Object.keys(mapa).length) return [];                  // sin materias registradas → sin estudiantes
    return aulaLoad(AULA_KEYS.users, []).filter(function(u) {
        return u && u.rol === 'estudiante' && u.email && aulaEsEstudianteDeDocente(u, docUser, mapa);
    });
}

function aulaDocenteDicta(user, materia, grupo) {
    if (!user || user.rol !== 'docente') return false;
    var mats = aulaMateriasUsuario(user);
    // Sin materias en el registro → no dicta ningún grupo (evita que el demo capture todo)
    if (!mats.length) return false;
    var gWant = String(grupo || '').trim().toUpperCase();
    for (var i = 0; i < mats.length; i++) {
        if (mats[i].nombre !== materia) continue;
        var grupos = mats[i].grupos;
        if (!grupos || !grupos.length) {
            grupos = aulaParseGrupos(mats[i].grupo);
        }
        // Materia marcada pero sin grupos → no asignar chats de grupo concreto
        if (!grupos.length) {
            // Solo coincide si el estudiante tampoco tiene grupo
            if (!gWant) return true;
            continue;
        }
        if (!gWant) {
            // sin grupo pedido: el docente sí dicta esa materia
            return true;
        }
        if (grupos.some(function(g) { return String(g).trim().toUpperCase() === gWant; })) {
            return true;
        }
    }
    return false;
}
/**
 * Busca el docente de esa materia + grupo.
 * Solo coincide si el docente registró ese grupo (ej. "A, B").
 * No usa el demo como comodín.
 */
function aulaBuscarDocenteMateria(materia, grupo) {
    var users = aulaLoad(AULA_KEYS.users, []);
    var gWant = String(grupo || '').trim();
    // 1) Coincidencia exacta materia + grupo
    var candidatos = users.filter(function(u) {
        if (!u || u.rol !== 'docente') return false;
        // preferir docentes reales (con materias)
        return aulaDocenteDicta(u, materia, gWant);
    });
    if (candidatos.length) return candidatos[0];
    // Sin docente registrado para esa materia/grupo
    return null;
}

function aulaChatDocenteEmail() {
    var users = aulaLoad(AULA_KEYS.users, []);
    var d = users.find(function(u) {
        if (!u || u.rol !== 'docente' || !u.email) return false;
        var em = String(u.email).toLowerCase();
        return em.indexOf('demo') < 0 && em.indexOf('test') < 0;
    });
    return d ? d.email : '';
}
function aulaChatDocenteNombre() {
    var users = aulaLoad(AULA_KEYS.users, []);
    var email = aulaChatDocenteEmail();
    var d = users.find(function(u) { return aulaNormalizarEmail(u.email) === aulaNormalizarEmail(email); });
    if (d) {
        if (d.nombre && d.nombre !== 'Docente') return d.nombre;
        var full = ((d.nombres || '') + ' ' + (d.apellidos || '')).trim();
        if (full) return full;
        if (d.email) return d.email.split('@')[0];
    }
    // primer docente con nombre real
    var any = users.find(function(u) { return u.rol === 'docente' && u.nombre && u.nombre !== 'Docente'; });
    if (any) return any.nombre;
    return 'Docente';
}
function aulaChatFmtHora(ts) {
    try {
        var d = new Date(ts);
        return d.toLocaleString('es-CO', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
    } catch (e) { return ''; }
}

/** Nombre visible del docente para materia/grupo (desde registro real) */
function aulaNombreDocentePara(materia, grupo, chat) {
    if (chat && chat.teacherName && chat.teacherName !== 'Docente' && chat.teacherName.toLowerCase() !== 'docente') {
        return chat.teacherName;
    }
    if (chat && chat.teacherEmail) {
        var users = aulaLoad(AULA_KEYS.users, []);
        var u = users.find(function(x) {
            return aulaNormalizarEmail(x.email) === aulaNormalizarEmail(chat.teacherEmail);
        });
        if (u && u.nombre) return u.nombre;
        if (chat.teacherEmail) return chat.teacherEmail.split('@')[0];
    }
    var doc = typeof aulaBuscarDocenteMateria === 'function' ? aulaBuscarDocenteMateria(materia, grupo) : null;
    if (doc) {
        if (doc.nombre && doc.nombre !== 'Docente') return doc.nombre;
        if (doc.nombres || doc.apellidos) return ((doc.nombres || '') + ' ' + (doc.apellidos || '')).trim();
        if (doc.email) return doc.email.split('@')[0];
    }
    var n = typeof aulaChatDocenteNombre === 'function' ? aulaChatDocenteNombre() : '';
    if (n && n !== 'Docente') return n;
    return 'Docente';
}

function aulaChatFindOrCreate(studentEmail, materia, grupo) {
    var list = aulaChatLoad();
    var se = aulaNormalizarEmail(studentEmail);
    var g = String(grupo || '').trim();
    var gNorm = g.toUpperCase();
    var found = list.find(function(c) {
        if (!c || typeof c !== 'object') return false;
        var sameStudent = aulaNormalizarEmail(c.studentEmail) === se;
        var sameMat = (c.materia || '') === materia;
        var sameGrp = String(c.grupo || '').trim().toUpperCase() === gNorm;
        return sameStudent && sameMat && sameGrp;
    });
    // Asegurar usuarios frescos desde nube si es posible (sync ya corrió al iniciar)
    var doc = typeof aulaBuscarDocenteMateria === 'function' ? aulaBuscarDocenteMateria(materia, g) : null;
    var tEmail = doc ? aulaNormalizarEmail(doc.email) : aulaNormalizarEmail(aulaChatDocenteEmail());
    var tName = doc
        ? (doc.nombre && doc.nombre !== 'Docente' ? doc.nombre : (((doc.nombres || '') + ' ' + (doc.apellidos || '')).trim() || (doc.email || '').split('@')[0]))
        : aulaChatDocenteNombre();
    if (!tEmail) tEmail = '';
    if (found) {
        var changed = false;
        if (tEmail && aulaNormalizarEmail(found.teacherEmail || '') !== tEmail) {
            found.teacherEmail = tEmail;
            found.teacherName = tName;
            changed = true;
        }
        if (changed) aulaChatSaveOne(found);
        return found;
    }
    var user = (aulaLoad(AULA_KEYS.users, [])).find(function(u) {
        return aulaNormalizarEmail(u.email) === se;
    });
    var chat = {
        id: aulaChatId(),
        materia: materia,
        grupo: g,
        studentEmail: se,
        studentName: user ? (user.nombre || se) : se,
        teacherEmail: tEmail,
        teacherName: tName || 'Docente',
        messages: [],
        updatedAt: Date.now()
    };
    list.push(chat);
    aulaChatSaveOne(chat);
    return chat;
}
function aulaChatUnread(chat, forEmail) {
    if (!chat || !chat.messages) return 0;
    var n = 0;
    chat.messages.forEach(function(m) {
        if (m.from !== forEmail && !m.readBy) n++;
        else if (m.from !== forEmail && m.readBy && m.readBy.indexOf(forEmail) < 0) n++;
    });
    return n;
}
function aulaChatMarkRead(chatId, readerEmail) {
    var list = aulaChatLoad();
    var c = list.find(function(x) { return x.id === chatId; });
    if (!c || !c.messages) return;
    readerEmail = aulaNormalizarEmail(readerEmail);
    var changed = false;
    c.messages.forEach(function(m) {
        if (!m) return;
        if (aulaNormalizarEmail(m.from) === readerEmail) return;
        if (!m.readBy) { m.readBy = [readerEmail]; changed = true; }
        else {
            var has = m.readBy.some(function (e) { return aulaNormalizarEmail(e) === readerEmail; });
            if (!has) { m.readBy.push(readerEmail); changed = true; }
        }
    });
    // No tocar updatedAt: evita que la lista de chats "salte" al abrir una conversación
    if (changed) aulaChatSave(list);
}
function aulaChatSend(chatId, fromEmail, text) {
    text = (text || '').trim();
    if (!text || !chatId) return false;
    var list = aulaChatLoad();
    var c = list.find(function(x) { return x.id === chatId; });
    if (!c) return false;
    if (!c.messages) c.messages = [];
    c.messages.push({
        id: 'm_' + Date.now().toString(36),
        from: aulaNormalizarEmail(fromEmail),
        text: text,
        ts: Date.now(),
        readBy: [aulaNormalizarEmail(fromEmail)]
    });
    c.updatedAt = Date.now();
    // re-asignar docente si faltaba
    if (!c.teacherEmail) {
        var doc = typeof aulaBuscarDocenteMateria === 'function' ? aulaBuscarDocenteMateria(c.materia, c.grupo) : null;
        if (doc) {
            c.teacherEmail = aulaNormalizarEmail(doc.email);
            c.teacherName = doc.nombre || doc.email;
        }
    }
    aulaChatSaveOne(c);
    return true;
}
function aulaChatUserPhoto(email) {
    try {
        var users = typeof aulaLoad === 'function' ? aulaLoad(AULA_KEYS.users, []) : [];
        var u = (users || []).find(function (x) {
            return aulaNormalizarEmail(x.email) === aulaNormalizarEmail(email);
        });
        if (u && u.foto) return u.foto;
    } catch (e) {}
    return '';
}
function aulaChatUserNombre(email) {
    try {
        var users = typeof aulaLoad === 'function' ? aulaLoad(AULA_KEYS.users, []) : [];
        var u = (users || []).find(function (x) {
            return aulaNormalizarEmail(x.email) === aulaNormalizarEmail(email);
        });
        if (u) return u.nombre || (u.nombres || '') || email.split('@')[0];
    } catch (e) {}
    return (email || '').split('@')[0];
}
function aulaChatInitials(name) {
    var p = String(name || '?').trim().split(/\s+/);
    if (p.length >= 2) return (p[0][0] + p[1][0]).toUpperCase();
    return String(name || '?').slice(0, 2).toUpperCase();
}
function aulaChatRenderMsgs(containerId, chat, meEmail) {
    var box = document.getElementById(containerId);
    if (!box) return;
    meEmail = aulaNormalizarEmail(meEmail || '');
    if (!chat || !chat.messages || !chat.messages.length) {
        box.innerHTML = '<div class="chat-empty-state"><div class="chat-empty-ico">💬</div><p>Sin mensajes. ¡Escribe el primero!</p></div>';
        return;
    }
    box.innerHTML = chat.messages.map(function(m) {
        var from = aulaNormalizarEmail(m.from);
        var propia = from === meEmail;
        var nombre = aulaChatUserNombre(from);
        var foto = aulaChatUserPhoto(from);
        var av = foto
            ? ('<img class="chat-msg-av" src="' + foto + '" alt="">')
            : ('<span class="chat-msg-av chat-msg-av-fallback">' + escHtml(aulaChatInitials(nombre)) + '</span>');
        return '<div class="chat-msg-row ' + (propia ? 'propia' : 'ajena') + '">' +
            (propia ? '' : av) +
            '<div class="chat-burbuja ' + (propia ? 'propia' : 'ajena') + '">' +
            (propia ? '' : ('<div class="chat-msg-name">' + escHtml(nombre) + '</div>')) +
            '<div class="chat-msg-text">' + escHtml(m.text) + '</div>' +
            '<time>' + aulaChatFmtHora(m.ts) + (propia ? ' ✓' : '') + '</time></div>' +
            (propia ? av : '') +
            '</div>';
    }).join('');
    box.scrollTop = box.scrollHeight;
}
function escHtml(s) {
    return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function aulaChatRenderListaDocente() {
    var user = typeof aulaGetSession === 'function' ? aulaGetSession() : null;
    if (!user) return;
    var mat = (document.getElementById('docChatMateria') || {}).value || '';
    var grp = ((document.getElementById('docChatGrupo') || {}).value || '').trim();
    var myEmail = aulaNormalizarEmail(user.email);
    var list = aulaChatLoad().filter(function(c) {
        if (!c || typeof c !== 'object' || !c.id) return false;
        if (mat && c.materia !== mat) return false;
        if (grp && String(c.grupo || '').trim().toUpperCase() !== grp.toUpperCase()) return false;
        // Peer solo si el docente participa (mensaje directo al docente)
        if (c.type === 'peer') {
            var mem = c.members || [];
            var soy = mem.some(function(m) { return aulaNormalizarEmail(m) === myEmail; }) ||
                aulaNormalizarEmail(c.peerEmail) === myEmail ||
                aulaNormalizarEmail(c.teacherEmail) === myEmail;
            return soy;
        }
        if (c.teacherEmail && aulaNormalizarEmail(c.teacherEmail) === myEmail) return true;
        if (typeof aulaDocenteDicta === 'function' && aulaDocenteDicta(user, c.materia, c.grupo)) {
            if (!c.teacherEmail || aulaNormalizarEmail(c.teacherEmail) !== myEmail) {
                c.teacherEmail = myEmail;
                c.teacherName = user.nombre || myEmail;
                aulaChatSaveOne(c);
            }
            return true;
        }
        return false;
    }).sort(function(a, b) { return (b.updatedAt || 0) - (a.updatedAt || 0); });

    var el = document.getElementById('docChatLista');
    if (!el) return;
    if (!list.length) {
        el.innerHTML = '<p class="login-hint">No hay conversaciones con este filtro. Los chats aparecen cuando un estudiante escribe.</p>';
        return;
    }
    el.innerHTML = list.map(function(c) {
        var last = c.messages && c.messages.length ? c.messages[c.messages.length - 1].text : 'Sin mensajes';
        var un = aulaChatUnread(c, user.email);
        var act = window.__chatActivoId === c.id ? ' active' : '';
        var nm = c.studentName || c.studentEmail || 'Estudiante';
        var foto = typeof aulaChatUserPhoto === 'function' ? aulaChatUserPhoto(c.studentEmail) : '';
        var av = foto
            ? ('<img class="chat-list-av" src="' + foto + '" alt="">')
            : ('<span class="chat-list-av chat-list-av-fb">' + escHtml(aulaChatInitials(nm)) + '</span>');
        var hora = c.updatedAt ? aulaChatFmtHora(c.updatedAt) : '';
        return '<button type="button" class="chat-aula-item' + act + '" data-chat-id="' + c.id + '">' +
            av +
            '<span class="chat-item-body"><strong>' + escHtml(nm) + '</strong>' +
            '<span class="chat-preview">' + escHtml(last) + '</span>' +
            '<span class="chat-item-meta">' + escHtml(c.materia) + (c.grupo ? ' · G.' + escHtml(c.grupo) : '') + '</span></span>' +
            '<span class="chat-item-right">' + (hora ? '<span class="chat-item-time">' + hora + '</span>' : '') +
            (un ? '<span class="chat-unread">' + un + '</span>' : '') + '</span></button>';
    }).join('');
    el.querySelectorAll('[data-chat-id]').forEach(function(btn) {
        btn.addEventListener('click', function() {
            aulaChatAbrirDocente(btn.getAttribute('data-chat-id'));
        });
    });
    aulaChatUpdateBadges();
}

function aulaChatAbrirDocente(chatId) {
    var user = typeof aulaGetSession === 'function' ? aulaGetSession() : null;
    if (!user) return;
    var list = aulaChatLoad();
    var c = list.find(function(x) { return x.id === chatId; });
    if (!c) return;
    window.__chatActivoId = chatId;
    // Alinear filtro con la conversación abierta
    var sm = document.getElementById('docChatMateria');
    if (sm) sm.value = '';
    var sg = document.getElementById('docChatGrupo');
    if (sg) sg.value = '';
    aulaChatMarkRead(chatId, user.email);
    var hdr = document.getElementById('docChatHeader');
    if (hdr) hdr.textContent = (c.studentName || c.studentEmail) + ' · ' + c.materia + (c.grupo ? ' · Grupo ' + c.grupo : '');
    var inp = document.getElementById('docChatInput');
    var btn = document.getElementById('btnDocChatEnviar');
    if (inp) { inp.disabled = false; inp.focus(); }
    if (btn) btn.disabled = false;
    aulaChatRenderMsgs('docChatMsgs', c, user.email);
    aulaChatRenderListaDocente();
}

function aulaChatRenderListaEstudiante() {
    var session = typeof aulaGetSession === 'function' ? aulaGetSession() : null;
    if (!session) return;
    // Usuario completo desde storage (todas las materias del registro)
    var user = typeof aulaUsuarioCompleto === 'function' ? aulaUsuarioCompleto(session) : session;
    var mats = typeof aulaMateriasUsuario === 'function' ? aulaMateriasUsuario(user) : [];
    // Si por alguna razón no hay materias en el objeto, intentar desde users storage
    if (!mats.length) {
        var all = aulaLoad(AULA_KEYS.users, []);
        var u2 = all.find(function(x) { return aulaNormalizarEmail(x.email) === aulaNormalizarEmail(user.email); });
        if (u2) {
            user = u2;
            mats = aulaMateriasUsuario(u2);
        }
    }
    var myE = aulaNormalizarEmail(user.email);
    var list = aulaChatLoad().filter(function(c) {
        if (!c) return false;
        if (c.type === 'peer') {
            var mem = c.members || [];
            if (mem.some(function(m) { return aulaNormalizarEmail(m) === myE; })) return true;
            return aulaNormalizarEmail(c.studentEmail) === myE || aulaNormalizarEmail(c.peerEmail) === myE;
        }
        return aulaNormalizarEmail(c.studentEmail) === myE;
    }).sort(function(a, b) { return (b.updatedAt || 0) - (a.updatedAt || 0); });
    var el = document.getElementById('estChatLista');
    if (!el) return;
    var byMat = {};
    list.forEach(function(c) {
        byMat[c.materia + '||' + (c.grupo || '')] = c;
    });
    var items = mats.map(function(m) {
        var key = m.nombre + '||' + (m.grupo || '');
        return { materia: m.nombre, grupo: m.grupo || '', chat: byMat[key] || null, peer: false };
    });
    // Chats con compañeros (ambos lados de la conversación)
    list.forEach(function(c) {
        if (c.type !== 'peer') return;
        var mem = c.members || [];
        var soy = mem.some(function(m) { return aulaNormalizarEmail(m) === myE; }) ||
            aulaNormalizarEmail(c.studentEmail) === myE ||
            aulaNormalizarEmail(c.peerEmail) === myE;
        if (!soy) return;
        // Nombre del otro
        var otroEmail = aulaNormalizarEmail(c.peerEmail) === myE ? c.studentEmail : c.peerEmail;
        var otroNombre = aulaNormalizarEmail(c.peerEmail) === myE
            ? (c.studentName || c.studentEmail)
            : (c.peerName || c.peerEmail);
        items.push({
            materia: otroNombre || 'Compañero',
            grupo: c.grupo || '',
            chat: c,
            peer: true,
            peerEmail: otroEmail,
            chatMateria: c.materia || ''
        });
    });
    // Siempre rellenar el select con TODAS las materias
    var sel = document.getElementById('estChatMateria');
    if (sel) {
        var prev = sel.value;
        var prevGrp = '';
        try {
            if (sel.selectedIndex >= 0 && sel.options[sel.selectedIndex]) {
                prevGrp = sel.options[sel.selectedIndex].getAttribute('data-grupo') || '';
            }
        } catch (e) {}
        sel.innerHTML = mats.map(function(m) {
            return '<option value="' + escHtml(m.nombre) + '" data-grupo="' + escHtml(m.grupo || '') + '">' +
                escHtml(m.nombre) + (m.grupo ? ' · Grupo ' + escHtml(m.grupo) : '') + '</option>';
        }).join('') || '<option value="">Sin materias</option>';
        // restaurar selección si sigue existiendo
        for (var oi = 0; oi < sel.options.length; oi++) {
            if (sel.options[oi].value === prev && (sel.options[oi].getAttribute('data-grupo') || '') === prevGrp) {
                sel.selectedIndex = oi;
                break;
            }
        }
        sel.dataset.filled = '1';
    }
    if (!items.length) {
        el.innerHTML = '<p class="login-hint">No tienes materias registradas. Vuelve a registrarte eligiendo materias y grupos.</p>';
        aulaChatUpdateBadges();
        return;
    }
    el.innerHTML = items.map(function(it) {
        var c = it.chat;
        var tName = typeof aulaNombreDocentePara === 'function'
            ? aulaNombreDocentePara(it.materia, it.grupo, c)
            : ((c && c.teacherName) || 'Docente');
        var last = c && c.messages && c.messages.length ? c.messages[c.messages.length - 1].text : 'Toca para escribir al docente';
        var un = c ? aulaChatUnread(c, user.email) : 0;
        var act = c && window.__chatActivoId === c.id ? ' active' : '';
        var hora = c && c.updatedAt ? aulaChatFmtHora(c.updatedAt) : '';
        if (it.peer) {
            var lastP = c && c.messages && c.messages.length ? c.messages[c.messages.length - 1].text : 'Toca para chatear';
            var unP = c ? aulaChatUnread(c, user.email) : 0;
            var actP = c && window.__chatActivoId === c.id ? ' active' : '';
            var fotoP = typeof aulaChatUserPhoto === 'function' ? aulaChatUserPhoto(it.peerEmail) : '';
            var avP = fotoP
                ? ('<img class="chat-list-av" src="' + fotoP + '" alt="">')
                : ('<span class="chat-list-av chat-list-av-fb">' + escHtml(aulaChatInitials(it.materia)) + '</span>');
            var peerBtn = '<button type="button" class="chat-aula-item' + actP + '" data-peer="1" data-peer-email="' +
                escHtml(it.peerEmail || '') + '" data-chat-mat="' + escHtml((c && c.materia) || it.chatMateria || '') +
                '" data-chat-grp="' + escHtml(it.grupo) + '"' + (c ? ' data-chat-id="' + c.id + '"' : '') + '>' +
                avP +
                '<span class="chat-item-body"><strong>' + escHtml(it.materia) + '</strong>' +
                '<span class="chat-preview">' + escHtml(lastP) + '</span>' +
                '<span class="chat-item-meta">Compañero · ' + escHtml((c && c.materia) || '') + (it.grupo ? ' · G.' + escHtml(it.grupo) : '') + '</span></span>' +
                '<span class="chat-item-right">' + (hora ? '<span class="chat-item-time">' + hora + '</span>' : '') +
                (unP ? '<span class="chat-unread">' + unP + '</span>' : '') + '</span></button>';
            var peerDel = c ? '<button type="button" class="chat-item-del" data-del-chat="' + escHtml(c.id) + '" title="Eliminar chat">×</button>' : '';
            return '<div class="chat-aula-item-wrap">' + peerBtn + peerDel + '</div>';
        }
        var docEmail = (c && c.teacherEmail) || '';
        var fotoD = docEmail && typeof aulaChatUserPhoto === 'function' ? aulaChatUserPhoto(docEmail) : '';
        var avD = fotoD
            ? ('<img class="chat-list-av" src="' + fotoD + '" alt="">')
            : ('<span class="chat-list-av chat-list-av-fb">' + escHtml(aulaChatInitials(tName || 'D')) + '</span>');
        var docBtn = '<button type="button" class="chat-aula-item' + act + '" data-chat-mat="' + escHtml(it.materia) + '" data-chat-grp="' + escHtml(it.grupo) + '"' +
            (c ? ' data-chat-id="' + c.id + '"' : '') + '>' +
            avD +
            '<span class="chat-item-body"><strong>' + escHtml(it.materia) + '</strong>' +
            '<span class="chat-preview">' + escHtml(last) + '</span>' +
            '<span class="chat-item-meta">' + escHtml(tName) + ' · G.' + escHtml(it.grupo || '—') + '</span></span>' +
            '<span class="chat-item-right">' + (hora ? '<span class="chat-item-time">' + hora + '</span>' : '') +
            (un ? '<span class="chat-unread">' + un + '</span>' : '') + '</span></button>';
        var docDel = c ? '<button type="button" class="chat-item-del" data-del-chat="' + escHtml(c.id) + '" title="Eliminar chat">×</button>' : '';
        return '<div class="chat-aula-item-wrap">' + docBtn + docDel + '</div>';
    }).join('');
    el.querySelectorAll('.chat-aula-item').forEach(function(btn) {
        btn.addEventListener('click', function(ev) {
            ev.preventDefault();
            ev.stopPropagation();
            // Cambiar de chat de forma fiable
            if (btn.getAttribute('data-peer') === '1') {
                aulaChatAbrirCompanero(
                    btn.getAttribute('data-peer-email'),
                    btn.getAttribute('data-chat-mat'),
                    btn.getAttribute('data-chat-grp') || ''
                );
                return;
            }
            aulaChatAbrirEstudiante(btn.getAttribute('data-chat-mat'), btn.getAttribute('data-chat-grp') || '');
        });
    });
    el.querySelectorAll('.chat-item-del').forEach(function(btn) {
        btn.addEventListener('click', function(ev) {
            ev.preventDefault();
            ev.stopPropagation();
            var id = btn.getAttribute('data-del-chat');
            if (!id) return;
            gmConfirm('¿Eliminar esta conversación de forma permanente?', { titulo: 'Eliminar conversación' }).then(function(ok) {
                if (!ok) return;
                aulaChatEliminar(id);
                aulaChatRenderListaEstudiante();
            });
        });
    });
    aulaChatUpdateBadges();
}

function aulaChatAbrirEstudiante(materia, grupo) {
    var session = typeof aulaGetSession === 'function' ? aulaGetSession() : null;
    if (!session || !materia) return;
    var user = typeof aulaUsuarioCompleto === 'function' ? aulaUsuarioCompleto(session) : session;
    var g = (grupo != null && grupo !== '') ? grupo : aulaGrupoDeMateria(user, materia);
    var c = aulaChatFindOrCreate(user.email, materia, g);
    window.__chatActivoId = c.id;
    aulaChatMarkRead(c.id, user.email);
    var hdr = document.getElementById('estChatHeader');
    if (hdr) {
        var tn = 'Sin docente asignado';
        if (c.teacherEmail) {
            tn = aulaNombreDocentePara(materia, c.grupo || g, c);
            if (tn && tn !== 'Docente') {
                c.teacherName = tn;
                aulaChatSaveOne(c);
            }
        } else {
            tn = 'Sin docente para este grupo (aún no se registra)';
        }
        hdr.textContent = materia + (c.grupo ? ' · Grupo ' + c.grupo : '') + ' · ' + tn;
    }
    var inp = document.getElementById('estChatInput');
    var btn = document.getElementById('btnEstChatEnviar');
    if (inp) { inp.disabled = false; try { inp.focus(); } catch (eF) {} }
    if (btn) btn.disabled = false;
    var delBtnE = document.getElementById('btnEstChatEliminar');
    if (delBtnE) { delBtnE.hidden = false; delBtnE.dataset.chatId = c.id; }
    // reload chat after find
    c = aulaChatLoad().find(function(x) { return x.id === c.id; }) || c;
    aulaChatRenderMsgs('estChatMsgs', c, user.email);
    aulaChatRenderListaEstudiante();
}

function aulaChatUpdateBadges() {
    var user = typeof aulaGetSession === 'function' ? aulaGetSession() : null;
    if (!user) return;
    var list = aulaChatLoad();
    var total = 0;
    if (user.rol === 'docente') {
        list.forEach(function(c) { total += aulaChatUnread(c, user.email); });
        var b = document.getElementById('badgeChatDoc');
        if (b) {
            if (total > 0) { b.hidden = false; b.textContent = String(total); }
            else b.hidden = true;
        }
    } else {
        list.filter(function(c) {
            if (!c) return false;
            var me = aulaNormalizarEmail(user.email);
            if (c.type === 'peer') {
                return (c.members || []).some(function(m) { return aulaNormalizarEmail(m) === me; }) ||
                    aulaNormalizarEmail(c.studentEmail) === me || aulaNormalizarEmail(c.peerEmail) === me;
            }
            return aulaNormalizarEmail(c.studentEmail) === me;
        }).forEach(function(c) { total += aulaChatUnread(c, user.email); });
        var b2 = document.getElementById('badgeChatEst');
        if (b2) {
            if (total > 0) { b2.hidden = false; b2.textContent = String(total); }
            else b2.hidden = true;
        }
    }
}


function aulaChatStartCloudListen() {
    if (window.__chatCloudListening) return;
    if (!(window.GeoCloud && GeoCloud.isOn() && typeof GeoCloud.listenChats === 'function')) {
        setTimeout(function () {
            if (!window.__chatCloudListening) aulaChatStartCloudListen();
        }, 2500);
        return;
    }
    window.__chatCloudListening = true;
    GeoCloud.listenChats(function (arr) {
        try {
            if (!Array.isArray(arr)) return;
            var local = [];
            try { local = JSON.parse(localStorage.getItem(CHAT_KEY) || '[]') || []; } catch (e) { local = []; }
            if (!Array.isArray(local)) local = [];
            var byId = {};

            // Primero conserva los chats locales para no perder conversaciones aún no sincronizadas.
            local.forEach(function (c) {
                if (c && c.id) byId[c.id] = c;
            });

            // Combina cada chat de la nube con el local, fusionando mensajes por ID.
            // Esto evita que un reloj desajustado entre dispositivos haga desaparecer mensajes.
            arr.forEach(function (cloudChat) {
                if (!cloudChat || !cloudChat.id) return;
                var localChat = byId[cloudChat.id];
                if (!localChat) {
                    byId[cloudChat.id] = cloudChat;
                    return;
                }
                var msgById = {};
                (localChat.messages || []).forEach(function (m) {
                    if (m && m.id) msgById[m.id] = m;
                });
                (cloudChat.messages || []).forEach(function (m) {
                    if (!m) return;
                    var key = m.id || [m.from || '', m.ts || '', m.text || ''].join('|');
                    var old = msgById[key];
                    if (!old || (m.ts || 0) >= (old.ts || 0)) msgById[key] = m;
                });
                var mergedMessages = Object.keys(msgById).map(function (k) { return msgById[k]; });
                mergedMessages.sort(function (a, b) { return (a.ts || 0) - (b.ts || 0); });

                // La nube aporta los campos compartidos, y se conservan los datos locales que falten.
                var mergedChat = Object.assign({}, localChat, cloudChat);
                ['studentEmail', 'studentName', 'teacherEmail', 'teacherName', 'materia', 'grupo', 'type', 'peerEmail', 'peerName', 'members'].forEach(function (key) {
                    if ((mergedChat[key] === undefined || mergedChat[key] === null || mergedChat[key] === '') &&
                        localChat[key] !== undefined) mergedChat[key] = localChat[key];
                });
                mergedChat.messages = mergedMessages;
                mergedChat.updatedAt = Math.max(localChat.updatedAt || 0, cloudChat.updatedAt || 0);
                byId[cloudChat.id] = mergedChat;
            });

            var merged = Object.keys(byId).map(function (k) { return byId[k]; });
            localStorage.setItem(CHAT_KEY, JSON.stringify(merged));

            // Repintar el chat abierto en cada evento de Firebase, sin salir ni reabrir la conversación.
            var me = typeof aulaGetSession === 'function' ? aulaGetSession() : null;
            if (me) {
                var rol = String(me.rol || '').toLowerCase();
                if (rol === 'docente') {
                    if (typeof aulaChatRenderListaDocente === 'function') aulaChatRenderListaDocente();
                } else {
                    if (typeof aulaChatRenderListaEstudiante === 'function') aulaChatRenderListaEstudiante();
                }
                var activeId = window.__chatActivoId;
                if (activeId && typeof aulaChatRenderMsgs === 'function') {
                    var active = merged.find(function (x) { return x.id === activeId; });
                    if (active) {
                        var containerId = rol === 'docente' ? 'docChatMsgs' : 'estChatMsgs';
                        aulaChatRenderMsgs(containerId, active, me.email);
                        // Mantener el chat al final para mostrar el mensaje recién recibido.
                        var box = document.getElementById(containerId);
                        if (box) box.scrollTop = box.scrollHeight;
                    }
                }
            }
            if (typeof aulaChatUpdateBadges === 'function') aulaChatUpdateBadges();
        } catch (eL) {
            console.warn('[GeoMetrics chat] Error actualizando mensajes en tiempo real:', eL);
        }
    });
}

function aulaChatBindSearchFilters() {
    function bindSearch(inputId, listId) {
        var inp = document.getElementById(inputId);
        var list = document.getElementById(listId);
        if (!inp || !list || inp.__boundSearch) return;
        inp.__boundSearch = true;
        inp.addEventListener('input', function () {
            var q = String(inp.value || '').toLowerCase().trim();
            list.querySelectorAll('.chat-aula-item').forEach(function (el) {
                var txt = (el.textContent || '').toLowerCase();
                el.style.display = (!q || txt.indexOf(q) >= 0) ? '' : 'none';
            });
        });
    }
    bindSearch('estChatSearch', 'estChatLista');
    bindSearch('docChatSearch', 'docChatLista');
    document.querySelectorAll('[data-tab-jump]').forEach(function (btn) {
        if (btn.__boundJump) return;
        btn.__boundJump = true;
        btn.addEventListener('click', function () {
            var tab = btn.getAttribute('data-tab-jump');
            var root = document.getElementById('pantallaDocente');
            if (!root || !tab) return;
            var tbtn = root.querySelector('.tab-btn[data-tab="' + tab + '"]');
            if (tbtn) tbtn.click();
        });
    });
    var gInt = document.getElementById('btnEstChatGotoIntegrantes');
    if (gInt && !gInt.__bound) {
        gInt.__bound = true;
        gInt.addEventListener('click', function () {
            var root = document.getElementById('pantallaEstudiante');
            if (!root) return;
            var tbtn = root.querySelector('.tab-btn[data-tab="est-integrantes"]');
            if (tbtn) tbtn.click();
        });
    }
    var gTar = document.getElementById('btnEstChatGotoTareas');
    if (gTar && !gTar.__bound) {
        gTar.__bound = true;
        gTar.addEventListener('click', function () {
            var root = document.getElementById('pantallaEstudiante');
            if (!root) return;
            var tbtn = root.querySelector('.tab-btn[data-tab="est-tareas"]');
            if (tbtn) tbtn.click();
        });
    }
}

function aulaChatBind() {
    try {
        aulaChatStartCloudListen();
        aulaChatBindSearchFilters();
        if (window.GeoCloud && GeoCloud.isOn() && !window.__chatCloudListening) {
            window.__chatCloudListening = true;
            GeoCloud.listenChats(function (list) {
                try {
                    var incoming = (list || []).filter(function(c) {
                        return c && typeof c === 'object' && c.id;
                    });
                    // Fusionar con local: si hay mismo id, quedar el de más mensajes / updatedAt mayor
                    var local = [];
                    try { local = JSON.parse(localStorage.getItem(CHAT_KEY) || '[]') || []; } catch (e2) { local = []; }
                    if (!Array.isArray(local)) local = [];
                    var byId = {};
                    local.forEach(function(c) {
                        if (c && c.id) byId[c.id] = c;
                    });
                    incoming.forEach(function(c) {
                        var prev = byId[c.id];
                        if (!prev) { byId[c.id] = c; return; }
                        var pm = (prev.messages && prev.messages.length) || 0;
                        var cm = (c.messages && c.messages.length) || 0;
                        if (cm > pm || (c.updatedAt || 0) >= (prev.updatedAt || 0)) byId[c.id] = c;
                    });
                    var merged = Object.keys(byId).map(function(k) { return byId[k]; });
                    localStorage.setItem(CHAT_KEY, JSON.stringify(merged));
                    var user = typeof aulaGetSession === 'function' ? aulaGetSession() : null;
                    if (!user) return;
                    if (user.rol === 'docente') {
                        if (typeof aulaChatRenderListaDocente === 'function') aulaChatRenderListaDocente();
                        if (window.__chatActivoId && typeof aulaChatRenderMsgs === 'function') {
                            var c = merged.find(function (x) { return x.id === window.__chatActivoId; });
                            if (c) aulaChatRenderMsgs('docChatMsgs', c, user.email);
                        }
                    } else {
                        if (typeof aulaChatRenderListaEstudiante === 'function') aulaChatRenderListaEstudiante();
                        if (window.__chatActivoId && typeof aulaChatRenderMsgs === 'function') {
                            var c2 = merged.find(function (x) { return x.id === window.__chatActivoId; });
                            if (c2) aulaChatRenderMsgs('estChatMsgs', c2, user.email);
                        }
                    }
                    if (typeof aulaChatUpdateBadges === 'function') aulaChatUpdateBadges();
                } catch (e) {}
            });
        }
    } catch (e) {}

    if (window.__chatBound) return;
    window.__chatBound = true;

    var btnDoc = document.getElementById('btnDocChatEnviar');
    var inpDoc = document.getElementById('docChatInput');
    function sendDoc() {
        var user = typeof aulaGetSession === 'function' ? aulaGetSession() : null;
        if (!user || !window.__chatActivoId) return;
        if (aulaChatSend(window.__chatActivoId, user.email, (inpDoc || {}).value)) {
            if (inpDoc) inpDoc.value = '';
            var c = aulaChatLoad().find(function(x) { return x.id === window.__chatActivoId; });
            aulaChatRenderMsgs('docChatMsgs', c, user.email);
            aulaChatRenderListaDocente();
        }
    }
    if (btnDoc) btnDoc.addEventListener('click', sendDoc);
    if (inpDoc) inpDoc.addEventListener('keydown', function(e) {
        if (e.key === 'Enter') { e.preventDefault(); sendDoc(); }
    });
    var fDoc = document.getElementById('btnDocChatFiltro');
    if (fDoc) fDoc.addEventListener('click', aulaChatRenderListaDocente);

    var btnEstDel = document.getElementById('btnEstChatEliminar');
    if (btnEstDel && !btnEstDel._boundDel) {
        btnEstDel._boundDel = true;
        btnEstDel.addEventListener('click', function() {
            var id = btnEstDel.dataset.chatId || window.__chatActivoId;
            if (!id) return;
            gmConfirm('¿Eliminar esta conversación de forma permanente?', { titulo: 'Eliminar conversación' }).then(function(ok) {
                if (!ok) return;
                aulaChatEliminar(id);
                if (typeof aulaChatRenderListaEstudiante === 'function') aulaChatRenderListaEstudiante();
            });
        });
    }
    var btnEst = document.getElementById('btnEstChatEnviar');
    var inpEst = document.getElementById('estChatInput');
    function sendEst() {
        var user = typeof aulaGetSession === 'function' ? aulaGetSession() : null;
        if (!user || !window.__chatActivoId) return;
        if (aulaChatSend(window.__chatActivoId, user.email, (inpEst || {}).value)) {
            if (inpEst) inpEst.value = '';
            var c = aulaChatLoad().find(function(x) { return x.id === window.__chatActivoId; });
            aulaChatRenderMsgs('estChatMsgs', c, user.email);
            aulaChatRenderListaEstudiante();
        }
    }
    if (btnEst) btnEst.addEventListener('click', sendEst);
    if (inpEst) inpEst.addEventListener('keydown', function(e) {
        if (e.key === 'Enter') { e.preventDefault(); sendEst(); }
    });
    var abrir = document.getElementById('btnEstChatAbrir');
    if (abrir) abrir.addEventListener('click', function() {
        var sel = document.getElementById('estChatMateria');
        if (!sel || !sel.value) return;
        var opt = sel.options[sel.selectedIndex];
        var grp = opt ? (opt.getAttribute('data-grupo') || '') : '';
        aulaChatAbrirEstudiante(sel.value, grp);
    });

    // When switching to chat tab, refresh
    document.querySelectorAll('#pantallaDocente .tab-btn, #pantallaEstudiante .tab-btn').forEach(function(btn) {
        btn.addEventListener('click', function() {
            var tab = btn.getAttribute('data-tab');
            setTimeout(function() {
                if (tab === 'doc-integrantes') {
                    if (typeof aulaRenderIntegrantesDocente === 'function') aulaRenderIntegrantesDocente();
                }
                if (tab === 'doc-integrantes') {
                    document.querySelectorAll('main').forEach(function(m) {
                        if (m.id !== 'pantallaDocente') m.style.display = 'none';
                    });
                    var pdi = document.getElementById('pantallaDocente');
                    if (pdi) pdi.style.display = 'block';
                    if (typeof aulaRenderIntegrantesDocente === 'function') aulaRenderIntegrantesDocente();
                }
                if (tab === 'doc-chat') {
                    document.querySelectorAll('main').forEach(function(m) {
                        if (m.id !== 'pantallaDocente') m.style.display = 'none';
                    });
                    var pd = document.getElementById('pantallaDocente');
                    if (pd) pd.style.display = 'block';
                    aulaChatRenderListaDocente();
                }
                if (tab === 'est-chat') {
                    document.querySelectorAll('main').forEach(function(m) {
                        if (m.id !== 'pantallaEstudiante') m.style.display = 'none';
                    });
                    var pe = document.getElementById('pantallaEstudiante');
                    if (pe) pe.style.display = 'block';
                    var sel = document.getElementById('estChatMateria');
                    if (sel) sel.dataset.filled = '';
                    aulaChatRenderListaEstudiante();
                }
                if (tab === 'doc-quices') {
                    if (typeof aulaRenderQuicesDocente === 'function') aulaRenderQuicesDocente();
                    if (typeof aulaQuizCivixBind === 'function') aulaQuizCivixBind();
                    if (typeof aulaQuizBuilderBind === 'function') aulaQuizBuilderBind();
                    if (typeof aulaRenderCorreccionQuices === 'function') aulaRenderCorreccionQuices();
                }
                if (tab === 'est-quices') {
                    if (typeof aulaRenderQuicesEstudiante === 'function') aulaRenderQuicesEstudiante();
                }
                if (tab === 'est-integrantes') {
                    document.querySelectorAll('main').forEach(function(m) {
                        if (m.id !== 'pantallaEstudiante') m.style.display = 'none';
                    });
                    var pei = document.getElementById('pantallaEstudiante');
                    if (pei) pei.style.display = 'block';
                    if (typeof aulaRenderIntegrantes === 'function') aulaRenderIntegrantes(true);
                }
            }, 50);
        });
    });
}

// Hook into existing renders
(function hookChatRenders() {
    var _doc = window.aulaRenderDocente;
    if (typeof _doc === 'function') {
        window.aulaRenderDocente = function() {
            _doc.apply(this, arguments);
            try { aulaChatBind(); aulaChatUpdateBadges(); } catch (e) {}
        };
    }
    var _est = window.aulaRenderEstudiante;
    if (typeof _est === 'function') {
        window.aulaRenderEstudiante = function() {
            _est.apply(this, arguments);
            try {
                var sel = document.getElementById('estChatMateria');
                if (sel) sel.dataset.filled = '';
                aulaChatBind();
                aulaChatUpdateBadges();
            } catch (e) {}
        };
    }
})();


// =========================================
// PANEL ADMINISTRADOR
// =========================================
function aulaAbrirAdmin() {
    var user = aulaGetSession();
    if (!user || !aulaEsAdminEmail(user.email)) {
        alert('No tienes permisos de administrador.');
        return;
    }
    /* El aula del estudiante y el panel docente se superponen a pantalla completa
       (clases con display !important); hay que cerrarlos o taparían el panel admin. */
    try {
        if (window.GeoMetricsAulaVirtual && typeof GeoMetricsAulaVirtual.hide === 'function') GeoMetricsAulaVirtual.hide();
    } catch (eH) {}
    try {
        var pe = document.getElementById('pantallaEstudiante');
        if (pe) { pe.classList.remove('av-visible', 'av-root'); pe.style.cssText = ''; pe.setAttribute('hidden', ''); }
        var pd = document.getElementById('pantallaDocente');
        if (pd) { pd.classList.remove('av-doc-visible', 'av-docente', 'av-doc-pro'); pd.style.cssText = ''; pd.setAttribute('hidden', ''); }
    } catch (eO) {}
    document.querySelectorAll('main').forEach(function(m) { m.style.display = 'none'; });
    var el = document.getElementById('pantallaAdmin');
    if (el) el.style.display = 'block';
    // cerrar dropdown
    var dd = document.getElementById('menuUserDropdown');
    if (dd) dd.hidden = true;
    aulaRenderAdmin();
    try { aulaAdminSeguridadRender(); } catch (eSec) {}
    try { aulaAdminCivixAvatarInit(); } catch (eAv) {}
    try { aulaAdminEquipoVisibility(); } catch (eEq) {}
}

function aulaRenderAdmin() {
    var base = aulaDocentesBase();
    var extra = aulaDocentesExtraLoad();
    var lista = document.getElementById('adminListaDocentes');
    if (lista) {
        var rows = [];
        var seen = {};
        function addRow(r) {
            var em = aulaNormalizarEmail(r.email);
            if (!em || seen[em]) {
                if (seen[em]) {
                    var prev = rows.find(function(x) { return x.email === em; });
                    if (prev) {
                        if (r.registrado) {
                            prev.registrado = true;
                            // Nombre del registro tiene prioridad
                            if (r.nombre) prev.nombre = r.nombre;
                        } else if (r.nombre && !prev.nombre) {
                            prev.nombre = r.nombre;
                        }
                        if (r.fijo) prev.fijo = true;
                        if (r.autorizado) prev.autorizado = true;
                    }
                }
                return;
            }
            seen[em] = true;
            r.email = em;
            rows.push(r);
        }
        base.forEach(function(e) {
            addRow({ email: e, nombre: '', fijo: true, autorizado: true, registrado: false });
        });
        extra.forEach(function(item) {
            var em = typeof item === 'string' ? item : item.email;
            var nom = typeof item === 'string' ? '' : (item.nombre || '');
            if (!em) return;
            addRow({ email: em, nombre: nom, fijo: false, autorizado: true, registrado: false });
        });
        // Cuentas registradas como docente
        aulaLoad(AULA_KEYS.users, []).forEach(function(u) {
            if (!u || !u.email) return;
            if (u.rol !== 'docente') return;
            // Nombre tal cual se registró el docente
            addRow({
                email: u.email,
                nombre: u.nombre || ((u.nombres || '') + ' ' + (u.apellidos || '')).trim(),
                fijo: false,
                autorizado: aulaEsDocenteEmail(u.email),
                registrado: true
            });
        });
        if (!rows.length) {
            lista.innerHTML = '<p class="login-hint">No hay docentes cargados ni registrados.</p>';
        } else {
            lista.innerHTML = '<p class="login-hint" style="margin-bottom:10px;">Puedes quitar el cargo de docente a quien no deba tenerlo (excepto lista base y superadmin).</p>' +
            rows.map(function(r) {
                var badges = '';
                if (r.fijo) badges += ' <span class="admin-badge">lista base</span>';
                if (r.autorizado && !r.fijo) badges += ' <span class="admin-badge">autorizado</span>';
                if (r.registrado) badges += ' <span class="admin-badge">cuenta activa</span>';
                if (aulaEsAdminEmail(r.email)) badges += ' <span class="admin-badge">admin</span>';
                var canRemove = !r.fijo && r.email !== aulaNormalizarEmail(typeof AULA_SUPER_ADMIN !== 'undefined' ? AULA_SUPER_ADMIN : '');
                return '<div class="admin-row" data-email="' + escHtml(r.email) + '">' +
                    '<div><strong class="admin-row-name">' + escHtml(r.nombre || r.email.split('@')[0]) + '</strong>' +
                    '<br><span class="admin-row-email">' + escHtml(r.email) + '</span>' + badges + '</div>' +
                    (canRemove
                        ? '<button type="button" class="btn-admin-del" data-del-doc="' + escHtml(r.email) + '">Quitar docente</button>'
                        : '<span class="login-hint">Protegido</span>') +
                    '</div>';
            }).join('');
            lista.querySelectorAll('[data-del-doc]').forEach(function(btn) {
                btn.addEventListener('click', function() {
                    var em = btn.getAttribute('data-del-doc');
                    gmConfirm('¿Quitar el rol de docente a ' + em + '?', { titulo: 'Quitar docente', okTexto: 'Quitar' }).then(function(ok) {
                        if (ok) aulaAdminQuitarDocente(em);
                    });
                });
            });
        }
    }
    var adminsEl = document.getElementById('adminListaAdmins');
    if (adminsEl) {
        var ads = aulaAdminsLoad();
        adminsEl.innerHTML = '<h4 style="margin:0 0 8px;color:#c4b5a0;">Administradores actuales</h4>' +
            ads.map(function(e) {
                var fijo = e === aulaNormalizarEmail(AULA_SUPER_ADMIN);
                return '<div class="admin-row"><div><strong class="admin-row-name">' + escHtml(e) + '</strong>' +
                    (fijo ? ' <span class="admin-badge">superadmin</span>' : '') + '</div>' +
                    (fijo ? '' : '<button type="button" class="btn-admin-del" data-del-adm="' + escHtml(e) + '">Quitar admin</button>') +
                    '</div>';
            }).join('');
        adminsEl.querySelectorAll('[data-del-adm]').forEach(function(btn) {
            btn.addEventListener('click', function() {
                aulaAdminQuitarAdmin(btn.getAttribute('data-del-adm'));
            });
        });
    }
}

function aulaAdminAddDocente() {
    var err = document.getElementById('adminDocError');
    var ok = document.getElementById('adminDocOk');
    if (err) err.textContent = '';
    if (ok) ok.hidden = true;
    var email = aulaNormalizarEmail((document.getElementById('adminDocEmail') || {}).value);
    var nombreNota = ((document.getElementById('adminDocNombre') || {}).value || '').trim();
    if (!email || !email.endsWith('@' + aulaDominio())) {
        if (err) err.textContent = 'Usa un correo @' + aulaDominio();
        return;
    }
    if (aulaEsDocenteEmail(email)) {
        if (err) err.textContent = 'Ese correo ya está autorizado como docente.';
        return;
    }
    // Solo autorizar el correo (whitelist). El docente debe registrarse y crear su contraseña.
    var extra = aulaDocentesExtraLoad();
    extra.push({ email: email, nombre: nombreNota, autorizadoEn: Date.now() });
    aulaDocentesExtraSave(extra);
    // Si ya tenía cuenta de estudiante, no la convertimos aún: al registrarse como docente se actualizará
    if (ok) {
        ok.hidden = false;
        ok.textContent = 'Autorizado: ' + email + '. La persona debe ir a la pestaña «Docente», completar nombres y crear su contraseña.';
    }
    if (window.GeoSecure) GeoSecure.setDocente(email, true).then(function (s) {
        if (!s && ok) ok.textContent += ' (Aviso: no se pudo registrar en el nodo de seguridad; para quices debe hacerlo un administrador.)';
    });
    var inp = document.getElementById('adminDocEmail'); if (inp) inp.value = '';
    var inpN = document.getElementById('adminDocNombre'); if (inpN) inpN.value = '';
    aulaRenderAdmin();
}

function aulaAdminQuitarDocente(email) {
    email = aulaNormalizarEmail(email);
    var superE = aulaNormalizarEmail(typeof AULA_SUPER_ADMIN !== 'undefined' ? AULA_SUPER_ADMIN : 'andres.enriquezval@unipamplona.edu.co');
    if (!email || email === superE) return;
    if (aulaDocentesBase().indexOf(email) >= 0) {
        alert('No se puede quitar un docente de la lista base del sistema.');
        return;
    }
    var extra = aulaDocentesExtraLoad().filter(function(item) {
        var e = typeof item === 'string' ? item : (item && item.email);
        return aulaNormalizarEmail(e) !== email;
    });
    aulaDocentesExtraSave(extra);
    if (window.GeoSecure) { GeoSecure.setDocente(email, false); GeoSecure.setAdmin(email, false); }
    // Quitar cargo: pasa a estudiante (conserva la cuenta)
    var users = aulaLoad(AULA_KEYS.users, []);
    var found = false;
    users.forEach(function(u) {
        if (aulaNormalizarEmail(u.email) === email && u.rol === 'docente') {
            u.rol = 'estudiante';
            found = true;
        }
    });
    aulaSave(AULA_KEYS.users, users);
    // también quitar admin si lo tenía
    var ads = aulaAdminsLoad().filter(function(e) { return e !== email; });
    aulaAdminsSave(ads);
    aulaRenderAdmin();
    alert(found
        ? 'Se quitó el rol de docente. La cuenta sigue existiendo como estudiante.'
        : 'Se eliminó la autorización de docente para ese correo.');
}

function aulaAdminPromoverAdmin() {
    var err = document.getElementById('adminPromoError');
    var okEl = document.getElementById('adminPromoOk');
    if (err) err.textContent = '';
    if (okEl) okEl.textContent = '';
    var email = aulaNormalizarEmail((document.getElementById('adminPromoEmail') || {}).value);
    if (!email || !email.endsWith('@' + aulaDominio())) {
        if (err) err.textContent = 'Correo institucional inválido. Usa un correo @' + aulaDominio() + '.';
        return;
    }
    var ads = aulaAdminsLoad();
    if (ads.indexOf(email) < 0) ads.push(email);
    aulaAdminsSave(ads);
    if (window.GeoSecure) GeoSecure.setAdmin(email, true).then(function (s) {
        if (!s && err) err.textContent = 'Agregado a la lista, pero solo el superadministrador puede darle permisos de seguridad (quices).';
    });
    var inp = document.getElementById('adminPromoEmail'); if (inp) inp.value = '';
    aulaRenderAdmin();
    if (okEl) {
        okEl.textContent = (window.GeoCloud && GeoCloud.isOn && GeoCloud.isOn())
            ? 'Administrador agregado y sincronizado en la base de datos.'
            : 'Administrador agregado en este dispositivo (Firebase no activo).';
    } else if (err) {
        // reutilizar error como info breve si no hay ok
    }
    try {
        if (window.GeoCloud && GeoCloud.isOn && GeoCloud.isOn() && GeoCloud.pushAdmins) {
            GeoCloud.pushAdmins(aulaAdminsLoad());
        }
    } catch (e2) {}
}

function aulaAdminQuitarAdmin(email) {
    email = aulaNormalizarEmail(email);
    if (email === aulaNormalizarEmail(AULA_SUPER_ADMIN)) return;
    var ads = aulaAdminsLoad().filter(function(e) { return e !== email; });
    aulaAdminsSave(ads);
    if (window.GeoSecure) GeoSecure.setAdmin(email, false);
    aulaRenderAdmin();
}

/**
 * Recuadro «Seguridad» del panel Administrador: confirma en el nodo de confianza los docentes
 * de la lista anterior. Es una acción consciente del administrador, porque esa lista vieja podía
 * modificarla cualquier usuario.
 */
function aulaAdminSeguridadRender() {
    var lista = document.getElementById('adminListaDocentes');
    if (!lista || !window.GeoSecure || !aulaAuthDisponible()) return;
    var card = lista.closest('.aula-card') || lista.parentNode;
    var box = document.getElementById('adminSeguridadBox');
    if (!box) {
        box = document.createElement('div');
        box.id = 'adminSeguridadBox';
        box.className = 'aula-card';
        card.parentNode.insertBefore(box, card.nextSibling);
    }
    if (!box.querySelector('.gm-sec-lista')) box.innerHTML = '<h3>🔐 Seguridad: docentes con acceso a quices</h3><p class="login-hint">Cargando…</p>';
    GeoSecure.docentes().then(function (conf) {
        if (conf === null) { box.innerHTML = '<h3>🔐 Seguridad</h3><p class="login-hint">Tu cuenta no tiene permisos de administrador en las reglas de Firebase.</p>'; return; }
        /* docentes: autorizados (lista base + agregados), registrados con rol docente y ya confirmados */
        var users = aulaLoad(AULA_KEYS.users, []) || [];
        var lst = aulaDocentesBase()
            .concat(aulaDocentesExtraLoad().map(function (i) { return typeof i === 'string' ? i : (i && i.email); }))
            .concat(users.filter(function (u) { return u && u.rol === 'docente'; }).map(function (u) { return u.email; }))
            .concat(conf)
            .map(aulaNormalizarEmail).filter(function (e, i, a) { return e && a.indexOf(e) === i; });
        var filas = lst.map(function (e) {
            var nombre = aulaNombreRegistro({ email: e });
            var reg = users.some(function (u) { return u && aulaNormalizarEmail(u.email) === e; });
            return { email: e, nombre: reg ? nombre : '', foto: aulaFotoUsuario({ email: e }), on: conf.indexOf(e) >= 0, reg: reg };
        }).sort(function (a, b) { return (b.on - a.on) || (a.nombre || a.email).localeCompare(b.nombre || b.email, 'es'); });
        var ini = function (f) { var p = String(f.nombre || f.email).split(/[\s.@]+/).filter(Boolean); return ((p[0] || '?')[0] + ((p[1] || '')[0] || '')).toUpperCase(); };
        box.innerHTML = '<h3>🔐 Seguridad: docentes con acceso a quices</h3>' +
            '<p class="login-hint">Con acceso: <b>' + conf.length + '</b> de ' + filas.length + '. Solo los docentes con acceso pueden crear y calificar quices.</p>' +
            '<p class="login-hint" id="adminSecMsg"></p>' +
            (filas.length ? '<div class="gm-sec-lista">' + filas.map(function (f) {
                var av = f.foto
                    ? '<div class="gm-usr-av gm-usr-av-docente con-foto"><img src="' + aulaEsc(f.foto) + '" alt="" loading="lazy"></div>'
                    : '<div class="gm-usr-av gm-usr-av-docente">' + aulaEsc(ini(f)) + '</div>';
                return '<div class="gm-sec-row">' + av +
                    '<div class="gm-usr-info"><strong>' + aulaEsc(f.nombre || 'Sin registrarse aún') + (window.GMV ? GMV.slot(f.email, 'xs') : '') + '</strong><span class="gm-usr-mail">' + aulaEsc(f.email) + '</span></div>' +
                    '<span class="gm-sec-estado ' + (f.on ? 'on' : 'off') + '">' + (f.on ? 'Con acceso' : 'Sin acceso') + '</span>' +
                    '<button type="button" class="gm-sec-btn' + (f.on ? ' quitar' : '') + '" data-sec-toggle="' + aulaEsc(f.email) + '" data-sec-on="' + (f.on ? '1' : '0') + '">' + (f.on ? 'Quitar acceso' : 'Otorgar acceso') + '</button>' +
                    '</div>';
            }).join('') + '</div>' : '<p class="login-hint">No hay docentes autorizados todavía. Agrégalos en «Agregar correo de docente».</p>');
        if (!box.__secBound) {
            box.__secBound = true;
            box.addEventListener('click', function (ev) {
                var b = ev.target.closest('[data-sec-toggle]'); if (!b) return;
                var email = b.getAttribute('data-sec-toggle'), dar = b.getAttribute('data-sec-on') !== '1';
                if (!dar && !confirm('¿Quitar el acceso a quices de ' + email + '?\nNo podrá crear ni calificar quices hasta que se lo vuelvas a otorgar.')) return;
                b.disabled = true; b.textContent = dar ? 'Otorgando…' : 'Quitando…';
                GeoSecure.setDocente(email, dar).then(function (ok) {
                    aulaAdminSeguridadRender();
                    setTimeout(function () {
                        var m = document.getElementById('adminSecMsg');
                        if (m) m.textContent = ok ? (dar ? 'Acceso otorgado a ' : 'Acceso retirado a ') + email + '.' : 'No se pudo actualizar el acceso (revisa tus permisos).';
                    }, 400);
                });
            });
        }
    });
}

function aulaAdminBind() {
    if (window.__adminBound) return;
    window.__adminBound = true;
    var btn = document.getElementById('btnAdminPanel');
    if (btn) btn.addEventListener('click', aulaAbrirAdmin);
    var back = document.getElementById('btnVolverAdmin');
    if (back) back.addEventListener('click', function() {
        document.querySelectorAll('main').forEach(function(m) { m.style.display = 'none'; });
        var menu = document.getElementById('pantallaMenu');
        if (menu) menu.style.display = 'block';
    });
    var add = document.getElementById('btnAdminAddDocente');
    if (add) add.addEventListener('click', aulaAdminAddDocente);
    var promo = document.getElementById('btnAdminPromo');
    if (promo) promo.addEventListener('click', aulaAdminPromoverAdmin);
}

// auto-bind when session updates
(function() {
    var _orig = window.aulaActualizarUISesion;
    // try common names
})();

document.addEventListener('DOMContentLoaded', function() {
    try { aulaAdminBind(); } catch (e) {}
    try { aulaAdminCivixAvatarInit(); } catch (eAv0) {}
    try { if (typeof aulaQuizCivixBind === 'function') aulaQuizCivixBind(); } catch (e2) {}
    try { if (typeof aulaQuizBuilderBind === 'function') aulaQuizBuilderBind(); } catch (e3) {}
    try { if (typeof aulaRenderCorreccionQuices === 'function') aulaRenderCorreccionQuices(); } catch (e4) {}
});
// also bind immediately if DOM ready
if (document.readyState !== 'loading') {
    try { aulaAdminBind(); } catch (e) {}
}


// =========================================
// QUICES (panel docente + estudiante)
// =========================================

function aulaLoadQuices() {
    return aulaLoad(AULA_KEYS.quices || 'geometrics_quices', []) || [];
}
function aulaSaveQuices(list) {
    aulaSave(AULA_KEYS.quices || 'geometrics_quices', list || []);
    try {
        if (window.GeoCloud && GeoCloud.isOn() && GeoCloud.cloudSet) {
            GeoCloud.cloudSet('quices', list || []);
        } else if (window.GeoCloud && GeoCloud.isOn() && GeoCloud.pushQuices) {
            GeoCloud.pushQuices(list || []);
        } else if (window.GeoCloud && GeoCloud.isOn() && typeof firebase !== 'undefined') {
            try { firebase.database().ref('quices').set(list || []); } catch (e) {}
        }
    } catch (e) {}
}

// =========================================
// QUIZ AVANZADO (tipos, temporizador, aleatorio, corrección)
// =========================================

var __quizPreguntasDraft = [];
var __quizTimers = {};

function aulaQuizEsc(s) {
    return (typeof aulaEsc === 'function') ? aulaEsc(s) : String(s || '')
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function aulaQuizLoadEntregas() {
    return aulaLoad('geometrics_quiz_entregas', []) || [];
}
function aulaQuizSaveEntregas(list) {
    try { localStorage.setItem('geometrics_quiz_entregas', JSON.stringify(list || [])); } catch (e) {}
    try {
        if (window.GeoCloud && GeoCloud.isOn() && typeof firebase !== 'undefined') {
            try { firebase.database().ref('quiz_entregas').set(list || []); } catch (e2) {}
        }
    } catch (e3) {}
}

function aulaQuizHashSeed(str) {
    var h = 2166136261;
    str = String(str || '');
    for (var i = 0; i < str.length; i++) {
        h ^= str.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return h >>> 0;
}
function aulaQuizRng(seed) {
    var s = seed >>> 0;
    return function () {
        s = (s + 0x6D2B79F5) >>> 0;
        var t = Math.imul(s ^ (s >>> 15), 1 | s);
        t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
function aulaQuizShuffle(arr, rng) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
        var j = Math.floor(rng() * (i + 1));
        var tmp = a[i]; a[i] = a[j]; a[j] = tmp;
    }
    return a;
}

/** Mitad de cada tipo (mín. 1 si hay), aleatorio y estable por estudiante+quiz */
function aulaQuizSeleccionarParaEstudiante(preguntas, estudianteId, quizId) {
    var byType = { multiple: [], vf: [], abierta: [] };
    (preguntas || []).forEach(function (p) {
        var t = p.tipo || 'abierta';
        if (!byType[t]) byType[t] = [];
        byType[t].push(p);
    });
    var rng = aulaQuizRng(aulaQuizHashSeed(String(estudianteId) + '|' + String(quizId)));
    var out = [];
    Object.keys(byType).forEach(function (t) {
        var list = byType[t];
        if (!list.length) return;
        var n = Math.max(1, Math.floor(list.length / 2));
        if (n > list.length) n = list.length;
        var shuffled = aulaQuizShuffle(list, rng);
        out = out.concat(shuffled.slice(0, n));
    });
    return aulaQuizShuffle(out, rng);
}

function aulaQuizSetTipo(tipo) {
    var hid = document.getElementById('quizTipoActual');
    if (hid) hid.value = tipo;
    var tabs = document.querySelectorAll('#quizTipoTabs .login-tab');
    tabs.forEach(function (b) {
        b.classList.toggle('active', b.getAttribute('data-qtipo') === tipo);
    });
    var pm = document.getElementById('quizPanelMultiple');
    var pv = document.getElementById('quizPanelVF');
    var pa = document.getElementById('quizPanelAbierta');
    if (pm) pm.hidden = tipo !== 'multiple';
    if (pv) pv.hidden = tipo !== 'vf';
    if (pa) pa.hidden = tipo !== 'abierta';
}

function aulaQuizRenderDraft() {
    var box = document.getElementById('quizListaPreguntas');
    var cnt = document.getElementById('quizContadorPreg');
    if (cnt) cnt.textContent = '(' + __quizPreguntasDraft.length + ')';
    if (!box) return;
    if (!__quizPreguntasDraft.length) {
        box.innerHTML = '<p class="aula-vacio">Aún no has agregado preguntas.</p>';
        return;
    }
    box.innerHTML = __quizPreguntasDraft.map(function (p, idx) {
        var tipoLabel = p.tipo === 'multiple' ? 'Opción múltiple' : (p.tipo === 'vf' ? 'V/F' : 'Abierta');
        var extra = '';
        if (p.tipo === 'multiple') {
            extra = '<p class="login-hint">A) ' + aulaQuizEsc(p.opciones && p.opciones.A) +
                ' · B) ' + aulaQuizEsc(p.opciones && p.opciones.B) +
                ' · C) ' + aulaQuizEsc(p.opciones && p.opciones.C) +
                ' · <strong>Correcta: ' + aulaQuizEsc(p.correcta) + '</strong></p>';
        } else if (p.tipo === 'vf') {
            extra = '<p class="login-hint">Correcta: <strong>' + (p.correcta === 'V' ? 'Verdadero' : 'Falso') + '</strong></p>';
        } else {
            extra = '<p class="login-hint">Respuesta abierta' + (p.guia ? ' · Guía: ' + aulaQuizEsc(p.guia) : '') + '</p>';
        }
        return '<div class="aula-item" data-idx="' + idx + '">' +
            '<strong>' + (idx + 1) + '. [' + tipoLabel + '] ' + aulaQuizEsc(p.texto) + '</strong>' +
            extra +
            '<button type="button" class="btn-limpiar btn-quiz-draft-del" data-idx="' + idx + '">Quitar</button></div>';
    }).join('');
    box.querySelectorAll('.btn-quiz-draft-del').forEach(function (btn) {
        btn.addEventListener('click', function () {
            var i = parseInt(btn.getAttribute('data-idx'), 10);
            __quizPreguntasDraft.splice(i, 1);
            aulaQuizRenderDraft();
        });
    });
}

function aulaQuizAgregarPregunta() {
    var err = document.getElementById('quizError');
    if (err) err.textContent = '';
    var tipo = ((document.getElementById('quizTipoActual') || {}).value || 'multiple');
    var texto = ((document.getElementById('quizEnunciado') || {}).value || '').trim();
    if (!texto) {
        if (err) err.textContent = 'Escribe el enunciado de la pregunta.';
        return;
    }
    var p = { id: 'p_' + Date.now() + '_' + Math.floor(Math.random() * 9999), tipo: tipo, texto: texto };
    if (tipo === 'multiple') {
        var A = ((document.getElementById('quizOptA') || {}).value || '').trim();
        var B = ((document.getElementById('quizOptB') || {}).value || '').trim();
        var C = ((document.getElementById('quizOptC') || {}).value || '').trim();
        if (!A || !B || !C) {
            if (err) err.textContent = 'Completa las opciones A, B y C.';
            return;
        }
        p.opciones = { A: A, B: B, C: C };
        p.correcta = ((document.getElementById('quizCorrectaMultiple') || {}).value || 'A');
    } else if (tipo === 'vf') {
        p.opciones = { V: 'Verdadero', F: 'Falso' };
        p.correcta = ((document.getElementById('quizCorrectaVF') || {}).value || 'V');
    } else {
        p.guia = ((document.getElementById('quizGuiaAbierta') || {}).value || '').trim();
    }
    __quizPreguntasDraft.push(p);
    // limpiar campos
    var en = document.getElementById('quizEnunciado'); if (en) en.value = '';
    ['quizOptA','quizOptB','quizOptC','quizGuiaAbierta'].forEach(function (id) {
        var el = document.getElementById(id); if (el) el.value = '';
    });
    aulaQuizRenderDraft();
}

function aulaQuizBuilderBind() {
    if (window.__quizBuilderBound) return;
    window.__quizBuilderBound = true;
    var tabs = document.getElementById('quizTipoTabs');
    if (tabs) {
        tabs.addEventListener('click', function (ev) {
            var btn = ev.target.closest('[data-qtipo]');
            if (!btn) return;
            aulaQuizSetTipo(btn.getAttribute('data-qtipo'));
        });
    }
    var add = document.getElementById('btnQuizAgregarPregunta');
    if (add) add.addEventListener('click', function () { aulaQuizAgregarPregunta(); });
    aulaQuizSetTipo('multiple');
    aulaQuizRenderDraft();
}

function aulaCrearQuiz() {
    var user = aulaRequireSession();
    if (!user || user.rol !== 'docente') return;
    var err = document.getElementById('quizError');
    if (err) err.textContent = '';
    var titulo = ((document.getElementById('quizTitulo') || {}).value || '').trim();
    var materia = (document.getElementById('quizMateria') || {}).value || '';
    var grupo = ((document.getElementById('quizGrupo') || {}).value || '').trim();
    var tiempoMin = parseInt(((document.getElementById('quizTiempoMin') || {}).value || '15'), 10);
    if (!tiempoMin || tiempoMin < 1) tiempoMin = 15;
    if (!titulo) { if (err) err.textContent = 'Escribe un título del quiz.'; return; }
    if (!__quizPreguntasDraft.length) { if (err) err.textContent = 'Agrega al menos una pregunta con el botón «Agregar pregunta».'; return; }
    var list = aulaLoadQuices();
    list.push({
        id: typeof aulaUid === 'function' ? aulaUid() : ('q_' + Date.now()),
        titulo: titulo,
        materia: materia,
        grupo: grupo,
        tiempoMin: tiempoMin,
        preguntas: __quizPreguntasDraft.slice(),
        docenteId: user.id,
        docenteNombre: user.nombre,
        creada: new Date().toISOString()
    });
    aulaSaveQuices(list);
    var t = document.getElementById('quizTitulo'); if (t) t.value = '';
    var g = document.getElementById('quizGrupo'); if (g) g.value = '';
    __quizPreguntasDraft = [];
    aulaQuizRenderDraft();
    aulaRenderQuicesDocente();
    if (typeof aulaRenderCorreccionQuices === 'function') aulaRenderCorreccionQuices();
    alert('Quiz publicado. Cada estudiante verá la mitad de las preguntas de cada tipo, al azar, con temporizador.');
}

function aulaRenderQuicesDocente() {
    var box = document.getElementById('listaQuicesDocente');
    if (!box) return;
    var user = aulaGetSession();
    if (!user) return;
    var list = aulaLoadQuices().filter(function (q) { return q.docenteId === user.id; });
    if (!list.length) {
        box.innerHTML = '<p class="aula-vacio">Aún no has publicado quices.</p>';
        return;
    }
    var entregas = aulaQuizLoadEntregas();
    box.innerHTML = list.slice().reverse().map(function (q) {
        var nEnt = entregas.filter(function (e) { return e.quizId === q.id; }).length;
        var tipos = { multiple: 0, vf: 0, abierta: 0 };
        (q.preguntas || []).forEach(function (p) { tipos[p.tipo || 'abierta'] = (tipos[p.tipo || 'abierta'] || 0) + 1; });
        return '<div class="aula-item">' +
            '<strong>' + aulaQuizEsc(q.titulo) + '</strong>' +
            '<p>' + aulaQuizEsc(q.materia || '') + ' · Grupo ' + aulaQuizEsc(q.grupo || 'Todos') +
            ' · ' + (q.preguntas || []).length + ' pregunta(s) (OM:' + tipos.multiple + ' V/F:' + tipos.vf + ' Ab:' + tipos.abierta + ')' +
            ' · ' + (q.tiempoMin || 15) + ' min · ' + nEnt + ' entrega(s)</p>' +
            '<button type="button" class="btn-limpiar btn-quiz-del" data-id="' + q.id + '">Eliminar</button></div>';
    }).join('');
    box.querySelectorAll('.btn-quiz-del').forEach(function (btn) {
        btn.addEventListener('click', function () {
            var id = btn.getAttribute('data-id');
            gmConfirm('¿Eliminar este quiz y sus entregas asociadas?', { titulo: 'Eliminar quiz' }).then(function(ok) {
                if (!ok) return;
                aulaSaveQuices(aulaLoadQuices().filter(function (q) { return q.id !== id; }));
                aulaQuizSaveEntregas(aulaQuizLoadEntregas().filter(function (e) { return e.quizId !== id; }));
                aulaRenderQuicesDocente();
                if (typeof aulaRenderCorreccionQuices === 'function') aulaRenderCorreccionQuices();
            });
        });
    });
}

function aulaQuizYaEntrego(quizId, estudianteId) {
    return aulaQuizLoadEntregas().some(function (e) {
        return e.quizId === quizId && e.estudianteId === estudianteId;
    });
}

function aulaQuizIniciarTimer(quizId, minutos, card) {
    if (__quizTimers[quizId]) {
        clearInterval(__quizTimers[quizId].iv);
    }
    var total = Math.max(1, minutos | 0) * 60;
    var ends = Date.now() + total * 1000;
    var el = card.querySelector('.quiz-timer');
    function tick() {
        var left = Math.max(0, Math.floor((ends - Date.now()) / 1000));
        var m = Math.floor(left / 60);
        var s = left % 60;
        if (el) {
            el.textContent = '⏱ Tiempo restante: ' + m + ':' + (s < 10 ? '0' : '') + s;
            if (left <= 60) el.style.color = '#F87171';
        }
        if (left <= 0) {
            clearInterval(__quizTimers[quizId].iv);
            var btn = card.querySelector('.btn-quiz-enviar');
            if (btn && !btn.disabled) {
                btn.click();
            }
        }
    }
    __quizTimers[quizId] = { iv: setInterval(tick, 500), ends: ends };
    tick();
}

function aulaRenderQuicesEstudiante() {
    var box = document.getElementById('listaQuicesEstudiante');
    if (!box) return;
    var user = aulaGetSession();
    if (!user) return;
    var full = typeof aulaUsuarioCompleto === 'function' ? (aulaUsuarioCompleto(user) || user) : user;
    var mats = typeof aulaMateriasUsuario === 'function' ? aulaMateriasUsuario(full) : [];
    var list = aulaLoadQuices().filter(function (q) {
        return mats.some(function (m) {
            var okM = !q.materia || q.materia === m.nombre;
            var gQ = String(q.grupo || '').trim().toUpperCase();
            var gU = String(m.grupo || '').trim().toUpperCase();
            var okG = !gQ || !gU || gQ === gU;
            return okM && okG;
        });
    });
    if (!list.length) {
        box.innerHTML = '<p class="aula-vacio">No hay quices publicados para tus materias.</p>';
        return;
    }
    box.innerHTML = list.slice().reverse().map(function (q) {
        var ya = aulaQuizYaEntrego(q.id, user.id);
        if (ya) {
            return '<div class="aula-item quiz-card" data-quiz="' + q.id + '">' +
                '<strong>' + aulaQuizEsc(q.titulo || '') + '</strong>' +
                '<p>' + aulaQuizEsc(q.materia || '') + ' · ' + aulaQuizEsc(q.docenteNombre || '') + '</p>' +
                '<p class="login-hint">Ya enviaste este quiz.</p></div>';
        }
        var seleccion = aulaQuizSeleccionarParaEstudiante(q.preguntas || [], user.id, q.id);
        var qs = seleccion.map(function (p, i) {
            var html = '<div class="quiz-preg" data-pid="' + p.id + '" data-tipo="' + (p.tipo || 'abierta') + '">' +
                '<p><strong>' + (i + 1) + '.</strong> ' + aulaQuizEsc(p.texto || '') + '</p>';
            if (p.tipo === 'multiple') {
                ['A','B','C'].forEach(function (k) {
                    html += '<label style="display:block;margin:4px 0;"><input type="radio" name="qr_' + q.id + '_' + p.id + '" value="' + k + '"> ' +
                        k + ') ' + aulaQuizEsc(p.opciones && p.opciones[k]) + '</label>';
                });
            } else if (p.tipo === 'vf') {
                html += '<label style="display:block;margin:4px 0;"><input type="radio" name="qr_' + q.id + '_' + p.id + '" value="V"> Verdadero</label>';
                html += '<label style="display:block;margin:4px 0;"><input type="radio" name="qr_' + q.id + '_' + p.id + '" value="F"> Falso</label>';
            } else {
                html += '<textarea class="quiz-resp-abierta" data-pid="' + p.id + '" rows="3" placeholder="Escribe tu respuesta…"></textarea>';
            }
            html += '</div>';
            return html;
        }).join('');
        return '<div class="aula-item quiz-card" data-quiz="' + q.id + '" data-tiempo="' + (q.tiempoMin || 15) + '">' +
            '<strong>' + aulaQuizEsc(q.titulo || '') + '</strong>' +
            '<p>' + aulaQuizEsc(q.materia || '') + ' · ' + aulaQuizEsc(q.docenteNombre || '') +
            ' · ' + seleccion.length + ' pregunta(s) asignadas</p>' +
            '<p class="quiz-timer" style="font-weight:700;color:var(--acento,#2DD4BF);">⏱ Temporizador al iniciar</p>' +
            '<div class="quiz-preguntas-box" hidden>' + qs + '</div>' +
            '<button type="button" class="btn-limpiar btn-quiz-iniciar" data-id="' + q.id + '">Iniciar quiz</button> ' +
            '<button type="button" class="btn-calcular btn-quiz-enviar" data-id="' + q.id + '" hidden>Enviar respuestas</button></div>';
    }).join('');

    box.querySelectorAll('.btn-quiz-iniciar').forEach(function (btn) {
        btn.addEventListener('click', function () {
            var id = btn.getAttribute('data-id');
            var card = box.querySelector('[data-quiz="' + id + '"]');
            if (!card) return;
            var boxP = card.querySelector('.quiz-preguntas-box');
            if (boxP) boxP.hidden = false;
            btn.hidden = true;
            var send = card.querySelector('.btn-quiz-enviar');
            if (send) send.hidden = false;
            var min = parseInt(card.getAttribute('data-tiempo') || '15', 10);
            aulaQuizIniciarTimer(id, min, card);
        });
    });

    box.querySelectorAll('.btn-quiz-enviar').forEach(function (btn) {
        btn.addEventListener('click', function () {
            var id = btn.getAttribute('data-id');
            var card = box.querySelector('[data-quiz="' + id + '"]');
            if (!card) return;
            if (__quizTimers[id]) { clearInterval(__quizTimers[id].iv); delete __quizTimers[id]; }
            var quiz = (aulaLoadQuices() || []).find(function (q) { return q.id === id; });
            var seleccion = aulaQuizSeleccionarParaEstudiante((quiz && quiz.preguntas) || [], user.id, id);
            var respuestas = [];
            var autoScore = 0;
            var autoMax = 0;
            seleccion.forEach(function (p) {
                var val = '';
                if (p.tipo === 'multiple' || p.tipo === 'vf') {
                    var checked = card.querySelector('input[name="qr_' + id + '_' + p.id + '"]:checked');
                    val = checked ? checked.value : '';
                    autoMax += 1;
                    if (val && val === p.correcta) autoScore += 1;
                } else {
                    var ta = card.querySelector('textarea.quiz-resp-abierta[data-pid="' + p.id + '"]');
                    val = ta ? (ta.value || '') : '';
                }
                respuestas.push({
                    preguntaId: p.id,
                    tipo: p.tipo || 'abierta',
                    texto: val,
                    correcta: (p.tipo === 'multiple' || p.tipo === 'vf') ? (val === p.correcta) : null
                });
            });
            var entregas = aulaQuizLoadEntregas();
            // evitar duplicados
            entregas = entregas.filter(function (e) { return !(e.quizId === id && e.estudianteId === user.id); });
            entregas.push({
                id: 'qe_' + Date.now(),
                quizId: id,
                estudianteId: user.id,
                estudianteEmail: user.email,
                estudianteNombre: user.nombre,
                respuestas: respuestas,
                autoScore: autoScore,
                autoMax: autoMax,
                abiertasPendientes: respuestas.filter(function (r) { return r.tipo === 'abierta'; }).length,
                fecha: new Date().toISOString()
            });
            aulaQuizSaveEntregas(entregas);
            btn.textContent = 'Enviado ✓';
            btn.disabled = true;
            card.querySelectorAll('input, textarea').forEach(function (el) { el.disabled = true; });
            alert('Respuestas enviadas. Automáticas: ' + autoScore + '/' + autoMax + '. Las abiertas las revisará tu docente.');
        });
    });
}

function aulaRenderCorreccionQuices() {
    var box = document.getElementById('listaCorreccionQuices');
    if (!box) return;
    var user = aulaGetSession();
    if (!user || user.rol !== 'docente') return;
    var misQuices = aulaLoadQuices().filter(function (q) { return q.docenteId === user.id; });
    var qMap = {};
    misQuices.forEach(function (q) { qMap[q.id] = q; });
    var entregas = aulaQuizLoadEntregas().filter(function (e) { return qMap[e.quizId]; });
    if (!entregas.length) {
        box.innerHTML = '<p class="aula-vacio">Aún no hay entregas de tus quices.</p>';
        return;
    }
    box.innerHTML = entregas.slice().reverse().map(function (e) {
        var q = qMap[e.quizId];
        var pMap = {};
        (q.preguntas || []).forEach(function (p) { pMap[p.id] = p; });
        var rows = (e.respuestas || []).map(function (r) {
            var p = pMap[r.preguntaId] || {};
            if (r.tipo === 'abierta') {
                var nota = (r.notaAbierta != null) ? r.notaAbierta : '';
                return '<div class="aula-item" style="margin:8px 0;">' +
                    '<p><strong>Abierta:</strong> ' + aulaQuizEsc(p.texto || r.preguntaId) + '</p>' +
                    (p.guia ? '<p class="login-hint">Guía: ' + aulaQuizEsc(p.guia) + '</p>' : '') +
                    '<p>Respuesta del estudiante: <em>' + aulaQuizEsc(r.texto || '(vacío)') + '</em></p>' +
                    '<label>Nota (0–1) <input type="number" min="0" max="1" step="0.5" class="quiz-nota-abierta" data-eid="' + e.id + '" data-pid="' + r.preguntaId + '" value="' + nota + '" style="width:70px"></label>' +
                    '<label style="margin-left:8px;">Comentario <input type="text" class="quiz-comentario-abierta" data-eid="' + e.id + '" data-pid="' + r.preguntaId + '" value="' + aulaQuizEsc(r.comentarioDocente || '') + '" style="min-width:180px"></label>' +
                    '</div>';
            }
            var ok = r.correcta === true;
            return '<p>' + (ok ? '✅' : '❌') + ' [' + (r.tipo || '') + '] ' + aulaQuizEsc(p.texto || '') +
                ' → ' + aulaQuizEsc(r.texto || '—') +
                (p.correcta ? ' (correcta: ' + aulaQuizEsc(p.correcta) + ')' : '') + '</p>';
        }).join('');
        return '<div class="aula-item" data-entrega="' + e.id + '">' +
            '<strong>' + aulaQuizEsc(e.estudianteNombre || e.estudianteEmail) + '</strong> — ' +
            aulaQuizEsc(q.titulo || '') +
            '<p class="login-hint">Automático: ' + (e.autoScore || 0) + '/' + (e.autoMax || 0) +
            ' · Enviado: ' + aulaQuizEsc((e.fecha || '').slice(0, 16).replace('T', ' ')) + '</p>' +
            rows +
            '<button type="button" class="btn-calcular btn-quiz-guardar-notas" data-eid="' + e.id + '" style="margin-top:8px">Guardar corrección</button></div>';
    }).join('');

    box.querySelectorAll('.btn-quiz-guardar-notas').forEach(function (btn) {
        btn.addEventListener('click', function () {
            var eid = btn.getAttribute('data-eid');
            var list = aulaQuizLoadEntregas();
            var ent = list.find(function (x) { return x.id === eid; });
            if (!ent) return;
            (ent.respuestas || []).forEach(function (r) {
                if (r.tipo !== 'abierta') return;
                var inp = box.querySelector('.quiz-nota-abierta[data-eid="' + eid + '"][data-pid="' + r.preguntaId + '"]');
                var com = box.querySelector('.quiz-comentario-abierta[data-eid="' + eid + '"][data-pid="' + r.preguntaId + '"]');
                if (inp) {
                    var v = parseFloat(inp.value);
                    r.notaAbierta = isNaN(v) ? null : Math.max(0, Math.min(1, v));
                    r.correcta = r.notaAbierta != null ? (r.notaAbierta >= 0.5) : null;
                }
                if (com) r.comentarioDocente = com.value || '';
            });
            aulaQuizSaveEntregas(list);
            btn.textContent = 'Guardado ✓';
            setTimeout(function () { btn.textContent = 'Guardar corrección'; }, 1500);
        });
    });
}

// =========================================
// QUIZ CON CIVIX (panel docente)
// =========================================

window.__quizCivixPreguntas = [];

function aulaQuizCivixBind() {
    if (window.__quizCivixBound) return;
    window.__quizCivixBound = true;
    var g = document.getElementById('btnQuizCivixGenerar');
    if (g) g.addEventListener('click', function() { aulaQuizCivixGenerar(); });
    var t = document.getElementById('btnQuizCivixTodas');
    if (t) t.addEventListener('click', function() { aulaQuizCivixToggleAll(true); });
    var n = document.getElementById('btnQuizCivixNinguna');
    if (n) n.addEventListener('click', function() { aulaQuizCivixToggleAll(false); });
    var f = document.getElementById('btnQuizCivixAlFormulario');
    if (f) f.addEventListener('click', function() { aulaQuizCivixCargarFormulario(); });
    var p = document.getElementById('btnQuizCivixPDF');
    if (p) p.addEventListener('click', function() { aulaQuizCivixDescargarPDF(); });
    var add = document.getElementById('btnQuizCivixAdd');
    if (add) add.addEventListener('click', function() { aulaQuizCivixAddManual(); });
    var inpAdd = document.getElementById('quizCivixNueva');
    if (inpAdd) inpAdd.addEventListener('keydown', function(e) {
        if (e.key === 'Enter') { e.preventDefault(); aulaQuizCivixAddManual(); }
    });
}

function aulaQuizCivixParsear(texto) {
    var lines = String(texto || '').split(/\r?\n/);
    var out = [];
    var buf = '';
    function flush() {
        var t = buf.replace(/\s+/g, ' ').trim();
        t = t.replace(/^\*+\s*/, '').replace(/^[-•]\s*/, '');
        t = t.replace(/^\d+[\).:\-]\s*/, '');
        t = t.replace(/^P(regunta)?\s*\d+\s*[:.)\-]\s*/i, '');
        t = t.replace(/^\*\*(.+?)\*\*\s*/, '$1 ');
        if (t.length > 8) out.push(t);
        buf = '';
    }
    lines.forEach(function(line) {
        var L = line.trim();
        if (!L) { flush(); return; }
        if (/^(\d+[\).:\-]|P(regunta)?\s*\d+|[-•*])\s+/i.test(L) && buf) flush();
        buf = buf ? (buf + ' ' + L) : L;
    });
    flush();
    // dedupe
    var seen = {};
    return out.filter(function(q) {
        var k = q.toLowerCase();
        if (seen[k]) return false;
        seen[k] = true;
        return true;
    });
}

async function aulaQuizCivixGenerar() {
    var err = document.getElementById('quizCivixError');
    var st = document.getElementById('quizCivixStatus');
    var box = document.getElementById('quizCivixResultados');
    var lista = document.getElementById('quizCivixLista');
    if (err) err.textContent = '';
    var materia = (document.getElementById('quizCivixMateria') || {}).value || 'Mecánica de Suelos I';
    var temas = ((document.getElementById('quizCivixTemas') || {}).value || '').trim();
    var n = parseInt((document.getElementById('quizCivixN') || {}).value, 10) || 8;
    var nivel = (document.getElementById('quizCivixNivel') || {}).value || 'intermedio';
    if (!temas) {
        if (err) err.textContent = 'Escribe al menos un tema a evaluar.';
        return;
    }
    n = Math.max(3, Math.min(20, n));

    var user = typeof aulaGetSession === 'function' ? aulaGetSession() : null;
    if (!user || user.rol !== 'docente') {
        if (err) err.textContent = 'Solo el docente puede generar quices con Civix.';
        return;
    }
    var primerNombre = String(user.nombre || 'Docente').trim().split(/\s+/)[0];

    var backend = '';
    try {
        backend = (typeof AI_CONFIG !== 'undefined' && AI_CONFIG.backendUrl) ? String(AI_CONFIG.backendUrl).trim() : '';
    } catch (e) {}
    if (!backend) {
        if (err) err.textContent = 'Falta configurar backendUrl de Civix en js/config.js.';
        return;
    }

    if (st) { st.hidden = false; st.textContent = 'Civix está generando las preguntas…'; }
    if (box) box.hidden = true;
    window.__quizCivixPreguntas = [];

    var prompt =
        'Eres Civix, asistente del docente ' + primerNombre + ' en GeoMetrics (Universidad de Pamplona, Ingeniería Civil).\n' +
        'Genera exactamente ' + n + ' preguntas de evaluación para un QUIZ académico.\n' +
        'Materia: ' + materia + '\n' +
        'Nivel: ' + nivel + '\n' +
        'Temas a evaluar: ' + temas + '\n\n' +
        'Reglas:\n' +
        '1) Responde SOLO con la lista numerada de preguntas (1. 2. 3. …), sin introducción ni conclusión.\n' +
        '2) Mezcla preguntas teóricas y de aplicación numérica cuando el tema lo permita.\n' +
        '3) Cada pregunta debe poder responderse en 2–8 líneas.\n' +
        '4) Usa unidades SI y símbolos claros en texto plano (sigma, tau, phi, no LaTeX).\n' +
        '5) No incluyas las respuestas ni el solucionario.\n' +
        '6) Adecúa el lenguaje a estudiantes de Ingeniería Civil de pregrado.';

    try {
        var response = await fetch(backend, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                mode: 'chat',
                model: (typeof AI_CONFIG !== 'undefined' && AI_CONFIG.model) ? AI_CONFIG.model : undefined,
                userName: primerNombre,
                messages: [
                    { role: 'user', content: prompt }
                ],
                temperature: 0.5,
                max_tokens: 4096
            })
        });
        var data = {};
        try { data = await response.json(); } catch (eJ) {}
        if (!response.ok) {
            throw new Error((data && data.error) ? data.error : ('Error HTTP ' + response.status));
        }
        var texto = (data && data.content) ? String(data.content) : '';
        var preguntas = aulaQuizCivixParsear(texto);
        if (!preguntas.length) {
            throw new Error('Civix no devolvió preguntas en formato usable. Intenta de nuevo.');
        }
        window.__quizCivixPreguntas = preguntas;
        aulaQuizCivixPintarLista();
        if (st) st.textContent = 'Se generaron ' + preguntas.length + ' preguntas. Selecciona las que deseas usar.';
        // Prefill título
        var tit = document.getElementById('quizTitulo');
        if (tit && !tit.value) {
            tit.value = 'Quiz — ' + temas.split(/[,;]/)[0].trim().slice(0, 40);
        }
        var mat = document.getElementById('quizMateria');
        if (mat) mat.value = materia;
    } catch (e) {
        console.warn(e);
        if (err) err.textContent = e.message || 'No se pudo generar el quiz.';
        if (st) st.hidden = true;
    }
}

function aulaQuizCivixPintarLista() {
    var lista = document.getElementById('quizCivixLista');
    var box = document.getElementById('quizCivixResultados');
    var preguntas = window.__quizCivixPreguntas || [];
    if (!lista) return;
    lista.innerHTML = preguntas.map(function(q, i) {
        var txt = typeof aulaEsc === 'function' ? aulaEsc(q) : String(q).replace(/</g,'&lt;');
        return '<label class="quiz-civix-item">' +
            '<input type="checkbox" class="quiz-civix-chk" data-i="' + i + '" checked>' +
            '<span class="quiz-civix-texto"><strong>' + (i + 1) + '.</strong> ' + txt + '</span>' +
            '</label>';
    }).join('');
    if (box) box.hidden = !preguntas.length;
}

function aulaQuizCivixAddManual() {
    var inp = document.getElementById('quizCivixNueva');
    var err = document.getElementById('quizCivixError');
    var t = inp ? String(inp.value || '').trim() : '';
    if (!t) {
        if (err) err.textContent = 'Escribe la pregunta a añadir.';
        return;
    }
    if (!window.__quizCivixPreguntas) window.__quizCivixPreguntas = [];
    window.__quizCivixPreguntas.push(t);
    if (inp) inp.value = '';
    if (err) err.textContent = '';
    aulaQuizCivixPintarLista();
    var st = document.getElementById('quizCivixStatus');
    if (st) { st.hidden = false; st.textContent = 'Pregunta añadida (' + window.__quizCivixPreguntas.length + ' en total).'; }
}

function aulaQuizCivixSeleccionadas() {
    var checks = document.querySelectorAll('.quiz-civix-chk:checked');
    var all = window.__quizCivixPreguntas || [];
    var out = [];
    checks.forEach(function(ch) {
        var i = parseInt(ch.getAttribute('data-i'), 10);
        if (!isNaN(i) && all[i]) out.push(all[i]);
    });
    return out;
}

function aulaQuizCivixToggleAll(on) {
    document.querySelectorAll('.quiz-civix-chk').forEach(function(ch) { ch.checked = !!on; });
}

function aulaQuizCivixCargarFormulario() {
    var sel = aulaQuizCivixSeleccionadas();
    var err = document.getElementById('quizCivixError');
    if (!sel.length) {
        if (err) err.textContent = 'Marca al menos una pregunta.';
        return;
    }
    // Cargar como preguntas abiertas en el constructor nuevo
    sel.forEach(function (texto) {
        __quizPreguntasDraft.push({
            id: 'p_civix_' + Date.now() + '_' + Math.floor(Math.random() * 9999),
            tipo: 'abierta',
            texto: String(texto || '').trim(),
            guia: ''
        });
    });
    if (typeof aulaQuizRenderDraft === 'function') aulaQuizRenderDraft();
    var matC = document.getElementById('quizCivixMateria');
    var mat = document.getElementById('quizMateria');
    if (mat && matC) mat.value = matC.value;
    if (err) err.textContent = '';
    var st = document.getElementById('quizCivixStatus');
    if (st) { st.hidden = false; st.textContent = sel.length + ' preguntas (abiertas) cargadas en el constructor. Puedes editar el tipo o publicar.'; }
    var form = document.getElementById('quizTitulo');
    if (form) form.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function aulaQuizCivixLoadScript(src) {
    return new Promise(function(resolve, reject) {
        if (document.querySelector('script[src="' + src + '"]')) {
            resolve();
            return;
        }
        var s = document.createElement('script');
        s.src = src;
        s.onload = function() { resolve(); };
        s.onerror = function() { reject(new Error('No se pudo cargar ' + src)); };
        document.head.appendChild(s);
    });
}

async function aulaQuizCivixDescargarPDF() {
    var sel = aulaQuizCivixSeleccionadas();
    var err = document.getElementById('quizCivixError');
    if (!sel.length) {
        if (err) err.textContent = 'Marca al menos una pregunta para el PDF.';
        return;
    }
    var materia = (document.getElementById('quizCivixMateria') || {}).value || '';
    var temas = ((document.getElementById('quizCivixTemas') || {}).value || '').trim();
    var titulo = ((document.getElementById('quizTitulo') || {}).value || '').trim() || ('Quiz — ' + (temas || materia));
    var user = typeof aulaGetSession === 'function' ? aulaGetSession() : null;
    var docente = user && user.nombre ? user.nombre : 'Docente';

    try {
        await aulaQuizCivixLoadScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js');
        var JsPDF = (window.jspdf && window.jspdf.jsPDF) ? window.jspdf.jsPDF : window.jsPDF;
        if (!JsPDF) throw new Error('jsPDF no disponible');
        var doc = new JsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
        var mL = 18, mR = 18, mT = 18, pageW = doc.internal.pageSize.getWidth();
        var pageH = doc.internal.pageSize.getHeight();
        var maxW = pageW - mL - mR;
        var y = mT;

        // Header bar UniPamplona
        doc.setFillColor(74, 50, 36);
        doc.rect(0, 0, pageW, 22, 'F');
        doc.setFillColor(74, 50, 36);
        doc.rect(0, 22, pageW, 2, 'F');
        doc.setTextColor(255, 255, 255);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(14);
        doc.text('GeoMetrics — Universidad de Pamplona', mL, 12);
        doc.setFontSize(10);
        doc.setFont('helvetica', 'normal');
        doc.text('Ingeniería Civil · Quiz generado con Civix', mL, 18);
        y = 32;

        doc.setTextColor(74, 50, 36);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(16);
        var titleLines = doc.splitTextToSize(titulo, maxW);
        doc.text(titleLines, mL, y);
        y += titleLines.length * 7 + 4;

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(11);
        doc.setTextColor(40, 40, 40);
        doc.text('Materia: ' + materia, mL, y); y += 6;
        doc.text('Docente: ' + docente, mL, y); y += 6;
        if (temas) {
            var tLines = doc.splitTextToSize('Temas: ' + temas, maxW);
            doc.text(tLines, mL, y);
            y += tLines.length * 5.5 + 2;
        }
        doc.text('Fecha: ' + new Date().toLocaleDateString('es-CO'), mL, y); y += 10;

        doc.setDrawColor(74, 50, 36);
        doc.setLineWidth(0.3);
        doc.line(mL, y, pageW - mR, y);
        y += 8;

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(12);
        doc.setTextColor(74, 50, 36);
        doc.text('Preguntas', mL, y); y += 8;

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(11);
        doc.setTextColor(20, 20, 20);

        sel.forEach(function(q, i) {
            var block = (i + 1) + '. ' + q;
            var lines = doc.splitTextToSize(block, maxW);
            if (y + lines.length * 5.5 + 8 > pageH - 18) {
                doc.addPage();
                y = mT;
            }
            doc.text(lines, mL, y);
            y += lines.length * 5.5 + 6;
            // space for answer
            doc.setDrawColor(180, 180, 180);
            doc.setLineWidth(0.2);
            for (var k = 0; k < 2; k++) {
                if (y > pageH - 18) { doc.addPage(); y = mT; }
                doc.line(mL, y, pageW - mR, y);
                y += 7;
            }
            y += 3;
        });

        // footer
        var pages = doc.internal.getNumberOfPages();
        for (var p = 1; p <= pages; p++) {
            doc.setPage(p);
            doc.setFontSize(9);
            doc.setTextColor(120, 120, 120);
            doc.text('GeoMetrics · Quiz académico', mL, pageH - 8);
            doc.text(String(p), pageW - mR - 5, pageH - 8);
        }

        var safe = titulo.replace(/[^\w\-]+/g, '_').slice(0, 40);
        doc.save('Quiz_' + safe + '_GeoMetrics.pdf');
        if (err) err.textContent = '';
        var st = document.getElementById('quizCivixStatus');
        if (st) { st.hidden = false; st.textContent = 'PDF descargado. También puedes cargar las preguntas en «Publicar quiz».'; }
    } catch (e) {
        console.warn(e);
        if (err) err.textContent = e.message || 'No se pudo generar el PDF.';
    }
}




/** Comprime foto de perfil para Firebase (max 320px JPEG) */

/**
 * Recorte interactivo de foto (arrastrar + zoom) en viewport circular.
 * openGeoPhotoCrop(fileOrDataUrl, { size, quality }).then(dataUrl | null)
 */
function openGeoPhotoCrop(source, opts) {
    opts = opts || {};
    var SIZE = opts.size || 320;
    var QUALITY = opts.quality || 0.84;
    var modal = document.getElementById('gmCropModal');
    var imgEl = document.getElementById('gmCropImg');
    var viewport = document.getElementById('gmCropViewport');
    var zoomEl = document.getElementById('gmCropZoom');
    var btnOk = document.getElementById('gmCropConfirm');
    if (!modal || !imgEl || !viewport || !zoomEl || !btnOk) {
        return Promise.resolve(null);
    }

    function loadAsDataUrl(src) {
        return new Promise(function (resolve, reject) {
            if (typeof src === 'string') {
                resolve(src);
                return;
            }
            if (src && src instanceof Blob) {
                var fr = new FileReader();
                fr.onload = function () { resolve(fr.result); };
                fr.onerror = function () { reject(new Error('read')); };
                fr.readAsDataURL(src);
                return;
            }
            reject(new Error('source'));
        });
    }

    return loadAsDataUrl(source).then(function (dataUrl) {
        return new Promise(function (resolve) {
            var state = {
                naturalW: 0,
                naturalH: 0,
                scale: 1,
                minScale: 1,
                x: 0,
                y: 0,
                dragging: false,
                lastX: 0,
                lastY: 0,
                settled: false
            };

            function vpSize() {
                return viewport.clientWidth || 260;
            }

            function applyTransform() {
                var s = state.scale;
                imgEl.style.transform =
                    'translate(-50%, -50%) translate(' + state.x + 'px,' + state.y + 'px) scale(' + s + ')';
            }

            function clampPos() {
                var vp = vpSize();
                var dispW = state.naturalW * state.scale;
                var dispH = state.naturalH * state.scale;
                var maxX = Math.max(0, (dispW - vp) / 2);
                var maxY = Math.max(0, (dispH - vp) / 2);
                state.x = Math.max(-maxX, Math.min(maxX, state.x));
                state.y = Math.max(-maxY, Math.min(maxY, state.y));
            }

            function fitImage() {
                var vp = vpSize();
                // Escala mínima: cubrir el círculo
                state.minScale = Math.max(vp / state.naturalW, vp / state.naturalH);
                state.scale = state.minScale;
                state.x = 0;
                state.y = 0;
                zoomEl.min = '1';
                zoomEl.max = '3';
                zoomEl.step = '0.01';
                zoomEl.value = '1';
                imgEl.style.width = state.naturalW + 'px';
                imgEl.style.height = state.naturalH + 'px';
                applyTransform();
            }

            function zoomFactor() {
                // 1..3 en el slider → minScale .. minScale*3
                var z = parseFloat(zoomEl.value) || 1;
                return state.minScale * z;
            }

            function onZoom() {
                var prev = state.scale;
                state.scale = zoomFactor();
                // Mantener centro visual al hacer zoom
                if (prev > 0) {
                    var r = state.scale / prev;
                    state.x *= r;
                    state.y *= r;
                }
                clampPos();
                applyTransform();
            }

            function pointerDown(e) {
                state.dragging = true;
                viewport.classList.add('is-dragging');
                var pt = e.touches ? e.touches[0] : e;
                state.lastX = pt.clientX;
                state.lastY = pt.clientY;
                e.preventDefault();
            }
            function pointerMove(e) {
                if (!state.dragging) return;
                var pt = e.touches ? e.touches[0] : e;
                var dx = pt.clientX - state.lastX;
                var dy = pt.clientY - state.lastY;
                state.lastX = pt.clientX;
                state.lastY = pt.clientY;
                state.x += dx;
                state.y += dy;
                clampPos();
                applyTransform();
                e.preventDefault();
            }
            function pointerUp() {
                state.dragging = false;
                viewport.classList.remove('is-dragging');
            }

            function cleanup() {
                if (state.settled) return;
                state.settled = true;
                modal.hidden = true;
                document.body.classList.remove('gm-crop-open');
                zoomEl.removeEventListener('input', onZoom);
                viewport.removeEventListener('mousedown', pointerDown);
                window.removeEventListener('mousemove', pointerMove);
                window.removeEventListener('mouseup', pointerUp);
                viewport.removeEventListener('touchstart', pointerDown);
                window.removeEventListener('touchmove', pointerMove);
                window.removeEventListener('touchend', pointerUp);
                btnOk.onclick = null;
                modal.querySelectorAll('[data-gm-crop-cancel]').forEach(function (el) {
                    el.onclick = null;
                });
            }

            function cancel() {
                cleanup();
                resolve(null);
            }

            function confirm() {
                try {
                    var vp = vpSize();
                    var canvas = document.createElement('canvas');
                    canvas.width = SIZE;
                    canvas.height = SIZE;
                    var ctx = canvas.getContext('2d');
                    // Fondo transparente no ayuda en JPEG; usamos negro suave
                    ctx.fillStyle = '#0a1520';
                    ctx.fillRect(0, 0, SIZE, SIZE);
                    ctx.beginPath();
                    ctx.arc(SIZE / 2, SIZE / 2, SIZE / 2, 0, Math.PI * 2);
                    ctx.closePath();
                    ctx.clip();

                    // En el viewport: la imagen se centra en (vp/2,vp/2) + offset, escalada
                    // drawImage en coordenadas del canvas mapeando el viewport → SIZE
                    var scaleToCanvas = SIZE / vp;
                    var dispW = state.naturalW * state.scale;
                    var dispH = state.naturalH * state.scale;
                    var left = (vp / 2) + state.x - dispW / 2;
                    var top = (vp / 2) + state.y - dispH / 2;
                    ctx.drawImage(
                        imgEl,
                        left * scaleToCanvas,
                        top * scaleToCanvas,
                        dispW * scaleToCanvas,
                        dispH * scaleToCanvas
                    );
                    var out = canvas.toDataURL('image/jpeg', QUALITY);
                    if (out.length > 700000) out = canvas.toDataURL('image/jpeg', 0.65);
                    cleanup();
                    resolve(out);
                } catch (err) {
                    cleanup();
                    resolve(null);
                }
            }

            imgEl.onload = function () {
                state.naturalW = imgEl.naturalWidth || imgEl.width;
                state.naturalH = imgEl.naturalHeight || imgEl.height;
                fitImage();
                modal.hidden = false;
                document.body.classList.add('gm-crop-open');
                zoomEl.addEventListener('input', onZoom);
                viewport.addEventListener('mousedown', pointerDown);
                window.addEventListener('mousemove', pointerMove);
                window.addEventListener('mouseup', pointerUp);
                viewport.addEventListener('touchstart', pointerDown, { passive: false });
                window.addEventListener('touchmove', pointerMove, { passive: false });
                window.addEventListener('touchend', pointerUp);
                btnOk.onclick = function (e) { e.preventDefault(); confirm(); };
                modal.querySelectorAll('[data-gm-crop-cancel]').forEach(function (el) {
                    el.onclick = function (e) { e.preventDefault(); cancel(); };
                });
            };
            imgEl.onerror = function () {
                cleanup();
                resolve(null);
            };
            imgEl.src = dataUrl;
        });
    }).catch(function () {
        return null;
    });
}
window.openGeoPhotoCrop = openGeoPhotoCrop;

function aulaComprimirFotoPerfil(dataUrl, cb) {
    try {
        if (!dataUrl || String(dataUrl).indexOf('data:image') !== 0) { cb(dataUrl); return; }
        var img = new Image();
        img.onload = function () {
            try {
                var max = 320;
                var w = img.width, h = img.height;
                if (w > max || h > max) {
                    var r = Math.min(max / w, max / h);
                    w = Math.round(w * r); h = Math.round(h * r);
                }
                var c = document.createElement('canvas');
                c.width = w; c.height = h;
                c.getContext('2d').drawImage(img, 0, 0, w, h);
                var out = c.toDataURL('image/jpeg', 0.8);
                if (out.length > 500000) out = c.toDataURL('image/jpeg', 0.6);
                cb(out);
            } catch (e) { cb(dataUrl); }
        };
        img.onerror = function () { cb(dataUrl); };
        img.src = dataUrl;
    } catch (e2) { cb(dataUrl); }
}

/** Avatar global de Civix (admin) — sincronizado en Firebase entre dispositivos */
var __civixAvatarCloudBound = false;
var __civixAvatarApplyingRemote = false;

function aulaCivixAvatarDefault() { return 'docs/civix-robot.svg'; }

function aulaCivixAvatarGet() {
    try {
        var c = localStorage.getItem('geometrics_civix_avatar');
        if (c && c.length > 20) return c;
    } catch (e) {}
    return aulaCivixAvatarDefault();
}

function aulaCivixAvatarApplyLocal(src) {
    src = src || aulaCivixAvatarGet();
    try {
        if (typeof civixAplicarAvatar === 'function') civixAplicarAvatar();
    } catch (e0) {}
    try {
        ['civixAvatarImg', 'adminCivixAvatarPreview', 'civixPromoAvatar'].forEach(function (id) {
            var el = document.getElementById(id);
            if (el) el.src = src;
        });
        document.querySelectorAll('img.civix-avatar-sync, img.civix-avatar-img').forEach(function (el) {
            el.src = src;
        });
    } catch (e1) {}
}

/** Reduce la imagen para no saturar Realtime Database (~max 256px, JPEG) */
function aulaCivixAvatarCompress(dataUrl, cb) {
    try {
        if (!dataUrl || dataUrl.indexOf('data:image') !== 0) {
            cb(dataUrl);
            return;
        }
        var img = new Image();
        img.onload = function () {
            try {
                var max = 256;
                var w = img.width;
                var h = img.height;
                if (w > max || h > max) {
                    var r = Math.min(max / w, max / h);
                    w = Math.round(w * r);
                    h = Math.round(h * r);
                }
                var c = document.createElement('canvas');
                c.width = w;
                c.height = h;
                var ctx = c.getContext('2d');
                ctx.drawImage(img, 0, 0, w, h);
                var out = c.toDataURL('image/jpeg', 0.82);
                // Firebase RTDB: evitar payloads enormes
                if (out.length > 900000) {
                    out = c.toDataURL('image/jpeg', 0.65);
                }
                cb(out);
            } catch (e) {
                cb(dataUrl);
            }
        };
        img.onerror = function () { cb(dataUrl); };
        img.src = dataUrl;
    } catch (e2) {
        cb(dataUrl);
    }
}

function aulaCivixAvatarCloudRef() {
    try {
        if (window.GeoCloud && GeoCloud.isOn() && typeof firebase !== 'undefined' && firebase.database) {
            return firebase.database().ref('config/civixAvatar');
        }
    } catch (e) {}
    return null;
}

function aulaCivixAvatarPushCloud(dataUrl) {
    var ref = aulaCivixAvatarCloudRef();
    if (!ref) return;
    try {
        if (dataUrl) {
            ref.set({
                dataUrl: dataUrl,
                updatedAt: Date.now(),
                updatedBy: (typeof aulaGetSession === 'function' && aulaGetSession())
                    ? String((aulaGetSession().email || '')).toLowerCase()
                    : ''
            });
        } else {
            ref.remove();
        }
    } catch (e) {
        console.warn('Civix avatar cloud push', e);
    }
}

/** Escucha cambios de otros admins / otros dispositivos */
function aulaCivixAvatarStartCloudSync() {
    if (__civixAvatarCloudBound) return;
    var ref = aulaCivixAvatarCloudRef();
    if (!ref) {
        // Reintentar cuando Firebase esté listo
        setTimeout(function () {
            if (!__civixAvatarCloudBound) aulaCivixAvatarStartCloudSync();
        }, 2000);
        return;
    }
    __civixAvatarCloudBound = true;
    ref.on('value', function (snap) {
        try {
            var v = snap.val();
            var remote = (v && v.dataUrl) ? String(v.dataUrl) : '';
            var local = '';
            try { local = localStorage.getItem('geometrics_civix_avatar') || ''; } catch (eL) {}
            if (remote && remote.length > 20) {
                if (remote === local) {
                    aulaCivixAvatarApplyLocal(remote);
                    return;
                }
                __civixAvatarApplyingRemote = true;
                try { localStorage.setItem('geometrics_civix_avatar', remote); } catch (eS) {}
                aulaCivixAvatarApplyLocal(remote);
                __civixAvatarApplyingRemote = false;
            } else if (!remote) {
                // Solo limpiar si en la nube está vacío (admin restableció)
                if (local) {
                    try { localStorage.removeItem('geometrics_civix_avatar'); } catch (eR) {}
                }
                aulaCivixAvatarApplyLocal(aulaCivixAvatarDefault());
            }
        } catch (eV) {
            __civixAvatarApplyingRemote = false;
        }
    });
}

function aulaCivixAvatarSet(dataUrl) {
    if (dataUrl) {
        aulaCivixAvatarCompress(dataUrl, function (compressed) {
            try { localStorage.setItem('geometrics_civix_avatar', compressed); } catch (e) {}
            aulaCivixAvatarApplyLocal(compressed);
            if (!__civixAvatarApplyingRemote) {
                aulaCivixAvatarPushCloud(compressed);
            }
        });
    } else {
        try { localStorage.removeItem('geometrics_civix_avatar'); } catch (e) {}
        aulaCivixAvatarApplyLocal(aulaCivixAvatarDefault());
        if (!__civixAvatarApplyingRemote) {
            aulaCivixAvatarPushCloud(null);
        }
    }
}


/** Muestra bloque «Administrar equipo creador» solo al Superadministrador */
function aulaAdminEquipoVisibility() {
    try {
        var card = document.getElementById('adminEquipoCard');
        var gallery = document.getElementById('adminEquipoGalleryCard');
        if (!card && !gallery) return;
        var email = '';
        try {
            var s = typeof aulaGetSession === 'function' ? aulaGetSession() : null;
            email = s && s.email ? String(s.email).toLowerCase() : '';
        } catch (e0) {}
        /* superadministrador y administradores designados tienen las mismas funciones */
        var show = !!email && aulaEsAdminEmail(email);
        if (card) card.hidden = !show;
        if (gallery) gallery.hidden = !show;
        if (!card.hidden && window.GeoMetricsEquipo) {
            if (typeof GeoMetricsEquipo.sync === 'function') GeoMetricsEquipo.sync();
            if (typeof GeoMetricsEquipo.refreshAdmin === 'function') GeoMetricsEquipo.refreshAdmin();
        }
    } catch (e) {}
}

function aulaAdminCivixAvatarInit() {
    var prev = document.getElementById('adminCivixAvatarPreview');
    if (prev) prev.src = aulaCivixAvatarGet();
    aulaCivixAvatarApplyLocal(aulaCivixAvatarGet());
    aulaCivixAvatarStartCloudSync();

    var btn = document.getElementById('btnAdminCivixAvatar');
    var input = document.getElementById('adminCivixAvatarInput');
    var reset = document.getElementById('btnAdminCivixAvatarReset');
    var err = document.getElementById('adminCivixAvatarError');
    var ok = document.getElementById('adminCivixAvatarOk');
    if (btn && input && !btn.__bound) {
        btn.__bound = true;
        btn.addEventListener('click', function () { input.click(); });
        input.addEventListener('change', function () {
            if (err) err.textContent = '';
            if (ok) ok.hidden = true;
            if (!input.files || !input.files[0]) return;
            var f = input.files[0];
            if (f.size > 10 * 1024 * 1024) {
                if (err) err.textContent = 'La imagen debe pesar menos de 10 MB.';
                return;
            }
            var reader = new FileReader();
            reader.onload = function () {
                aulaCivixAvatarSet(reader.result);
                if (ok) {
                    ok.hidden = false;
                    ok.textContent = '✓ Avatar actualizado (se sincroniza en todos los dispositivos)';
                    setTimeout(function () {
                        ok.hidden = true;
                        ok.textContent = '✓ Avatar actualizado';
                    }, 3200);
                }
            };
            reader.onerror = function () {
                if (err) err.textContent = 'No se pudo leer la imagen.';
            };
            reader.readAsDataURL(f);
        });
    }
    if (reset && !reset.__bound) {
        reset.__bound = true;
        reset.addEventListener('click', function () {
            aulaCivixAvatarSet(null);
            if (input) input.value = '';
            if (ok) {
                ok.hidden = false;
                ok.textContent = '✓ Avatar restablecido en todos los dispositivos';
                setTimeout(function () {
                    ok.hidden = true;
                    ok.textContent = '✓ Avatar actualizado';
                }, 2800);
            }
        });
    }
}


try {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      try { if (typeof aulaBindNotifUI === 'function') aulaBindNotifUI(); } catch (e) {}
      try {
        var be = document.getElementById('btnEntregar');
        if (be && !be._aulaBound) { be._aulaBound = true; be.addEventListener('click', aulaEntregar); }
      } catch (e2) {}
    });
  } else {
    try { if (typeof aulaBindNotifUI === 'function') aulaBindNotifUI(); } catch (e) {}
  }
} catch (eInit) {}
