/* BOXIBY — fonctions communes (cartes, API, utilitaires) */
(() => {
'use strict';
const base = window.BASE || '';
const $  = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
const url = (p) => (p ? base + p : '');
const csrf = () => $('meta[name=csrf]')?.content || '';
const ar = (n) => (n == null ? '—' : Number(n).toLocaleString('fr-FR').replace(/\u202f|\u00a0/g, ' ') + ' Ar');
const initiales = (p, n) => (((p || '?')[0] || '') + ((n || '')[0] || '')).toUpperCase();

async function api(file, action, { method = 'GET', data = null, params = '' } = {}) {
    const opt = { method, credentials: 'same-origin', headers: { 'X-CSRF-Token': csrf() } };
    if (data instanceof FormData) opt.body = data;
    else if (data) { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(data); }
    const r = await fetch(`${base}api/${file}.php?action=${action}${params}`, opt);
    const j = await r.json().catch(() => ({}));
    if (r.status === 401 && file !== 'client') { location.href = base + (file === 'livreur' ? '../login.php' : 'login.php'); throw new Error('Non connecté'); }
    if (!r.ok) throw new Error(j.error || 'Erreur réseau');
    return j;
}

function toast(msg) {
    let t = $('#toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; document.body.append(t); }
    t.textContent = msg; t.hidden = false;
    clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), 3800);
}

let actx;
function beep() {
    try {
        actx = actx || new (window.AudioContext || window.webkitAudioContext)();
        [0, 0.25].forEach(d => {
            const o = actx.createOscillator(), g = actx.createGain();
            o.frequency.value = 880; o.connect(g); g.connect(actx.destination);
            g.gain.setValueAtTime(0.2, actx.currentTime + d); g.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + d + 0.2);
            o.start(actx.currentTime + d); o.stop(actx.currentTime + d + 0.22);
        });
        navigator.vibrate?.([200, 100, 200]);
    } catch (_) {}
}

/* ----- Localisation : messages clairs + repli multi-niveaux ----- */
function geoMessage(e) {
    if (!window.isSecureContext) return "La localisation exige HTTPS. Ouvrez le site en https:// (ou http://localhost).";
    if (!navigator.geolocation) return "Ce navigateur ne gère pas la localisation.";
    switch (e && e.code) {
        case 1: return "Localisation refusée. Cliquez sur le cadenas dans la barre d'adresse → Autoriser la position.";
        case 2: return "Position indisponible. Activez le GPS/Wi-Fi de l'appareil.";
        case 3: return "⏱️ Délai dépassé. Réessayez près d'une fenêtre ou en plein air.";
        default: return "Impossible d'obtenir votre position.";
    }
}

/* ===== getPosition() CORRIGÉ : timeout long + fallback multi-niveaux ===== */
function getPosition() {
    return new Promise((resolve, reject) => {
        if (!window.isSecureContext || !navigator.geolocation) return reject({ code: 0 });
        
        // Niveau 1 : GPS haute précision (timeout 20s)
        navigator.geolocation.getCurrentPosition(
            resolve,
            (e1) => {
                // Niveau 2 : basse précision (timeout 25s, accepte cache 5min)
                navigator.geolocation.getCurrentPosition(
                    resolve,
                    (e2) => {
                        // Niveau 3 : position très approximative (timeout 30s, cache 10min)
                        navigator.geolocation.getCurrentPosition(
                            resolve,
                            (e3) => {
                                // Niveau 4 : fallback IP via API externe
                                fetch('https://ipapi.co/json/')
                                    .then(r => r.json())
                                    .then(ip => {
                                        if (ip.latitude && ip.longitude) {
                                            resolve({
                                                coords: {
                                                    latitude: ip.latitude,
                                                    longitude: ip.longitude,
                                                    accuracy: 5000, // ~5km
                                                    approx: true
                                                },
                                                timestamp: Date.now()
                                            });
                                        } else {
                                            reject(e3);
                                        }
                                    })
                                    .catch(() => reject(e3));
                            },
                            { enableHighAccuracy: false, timeout: 30000, maximumAge: 600000 }
                        );
                    },
                    { enableHighAccuracy: false, timeout: 25000, maximumAge: 300000 }
                );
            },
            { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 }
        );
    });
}

const ago = (s) => (s < 90 ? "à l'instant" : s < 3600 ? `il y a ${Math.round(s / 60)} min` : s < 86400 ? `il y a ${Math.round(s / 3600)} h` : `il y a ${Math.round(s / 86400)} j`);

/* ----- Paiement Mobile Money : lance le code USSD depuis le compte du client.
   Dans l'application Android (BOXIBY), c'est le pont natif BoxibyAndroid.dialUSSD() qui compose le code.
   Dans un navigateur, repli sur tel: (le # est encodé %23). ----- */
function lancerUSSD(code) {
    if (window.BoxibyAndroid && typeof window.BoxibyAndroid.dialUSSD === 'function') {
        window.BoxibyAndroid.dialUSSD(code);
        return;
    }
    window.location.href = 'tel:' + encodeURIComponent(code);
}

/* Montant total d'une commande (course + articles + options). */
function totalCommande(c) {
    return (c ? ((+(c.prix_final ?? c.prix_calcule) || 0) + (+c.montant_articles || 0) + (+c.montant_options || 0)) : 0);
}

/* ----- Thème ----- */
function syncLogoTheme() {
    const logo = document.getElementById('site-logo');
    if (!logo) return;
    const isDark = document.documentElement.dataset.theme === 'dark';
    const nextSrc = isDark
        ? logo.getAttribute('data-logo-dark')
        : logo.getAttribute('data-logo-light');
    if (nextSrc && logo.getAttribute('src') !== nextSrc) {
        logo.setAttribute('src', nextSrc);
    }
}

/* ----- Thème ----- */
function initTheme(button, onChange) {
    syncLogoTheme();
    button?.addEventListener('click', () => {
        const dark = document.documentElement.dataset.theme !== 'dark';
        document.documentElement.dataset.theme = dark ? 'dark' : 'light';
        try { localStorage.setItem('bx-theme', dark ? 'dark' : 'light'); } catch (_) {}
        syncLogoTheme();
        onChange?.(dark);
    });
}

/* ----- Carte Analamanga : Plan (OSM) + Satellite (Esri) ----- */
const ANALAMANGA = L.latLngBounds([-19.40, 46.80], [-18.40, 48.20]);

function makeMap(id, { contour = true, bounded = true, locate = true } = {}) {
    const osm = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19, className: 'tiles-osm', attribution: '© contributeurs <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    });
    const esri = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
        maxZoom: 19, attribution: 'Tiles © Esri — Source : Esri, Maxar, Earthstar Geographics'
    });
    const map = L.map(id, { layers: [osm], minZoom: 8, ...(bounded ? { maxBounds: ANALAMANGA.pad(1.2), maxBoundsViscosity: 0.6 } : {}) });
    map.fitBounds(ANALAMANGA);
    L.control.layers({ 'Carte Plan': osm, 'Carte Satellite': esri }, null, { position: 'topright' }).addTo(map);
    L.control.scale({ imperial: false }).addTo(map);
    
    if (locate) {
        const Locate = L.Control.extend({
            options: { position: 'topleft' },
            onAdd() {
                const b = L.DomUtil.create('button', 'locate-btn');
                b.type = 'button'; b.title = 'Me localiser'; b.setAttribute('aria-label', 'Me localiser'); b.textContent = '◎';
                L.DomEvent.disableClickPropagation(b);
                b.onclick = async () => {
                    b.classList.add('busy');
                    b.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" style="animation:spin 1s linear infinite" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M21 12a9 9 0 1 1-6.2-8.56"/></svg>';
                    try {
                        const p = await getPosition();
                        const ll = [p.coords.latitude, p.coords.longitude];
                        const isApprox = p.coords.approx === true;
                        
                        if (map._me) map._me.setLatLng(ll);
                        else map._me = L.circleMarker(ll, {
                            radius: isApprox ? 12 : 8,
                            color: isApprox ? '#BC5719' : '#fff',
                            weight: 3,
                            fillColor: isApprox ? '#BC5719' : '#2a7de1',
                            fillOpacity: 1
                        }).addTo(map);
                        
                        map.flyTo(ll, isApprox ? 12 : 16);
                        
                        if (isApprox) {
                            toast('Position approximative (Wi-Fi/IP). Pour plus de précision, activez le GPS.');
                        } else {
                            toast(`Position trouvée (±${Math.round(p.coords.accuracy)} m)`);
                        }
                    } catch (e) {
                        toast(geoMessage(e));
                    }
                    b.classList.remove('busy');
                    b.textContent = '◎';
                };
                return b;
            }
        });
        new Locate().addTo(map);
    }
    
    if (contour) {
        fetch('https://nominatim.openstreetmap.org/search?q=Analamanga&countrycodes=mg&format=jsonv2&polygon_geojson=1&limit=3')
            .then(r => r.json()).then(list => {
                const hit = list.find(x => x.geojson && /Polygon/.test(x.geojson.type));
                if (hit) L.geoJSON(hit.geojson, { style: { color: '#BC5719', weight: 2.5, dashArray: '8 6', fill: false }, interactive: false }).addTo(map);
            }).catch(() => {});
    }
    return map;
}

function pin(label, cls = '', photo = '') {
    return L.divIcon({
        className: '', iconSize: [38, 38], iconAnchor: [19, 19],
        html: `<div class="pin ${cls}">${photo ? `<img src="${esc(url(photo))}" alt="">` : esc(label)}</div>`
    });
}

/** Itinéraire routier (OSRM). Retourne [[lat,lng],…] ou null. */
async function route(a, b) {
    try {
        const r = await fetch(`https://router.project-osrm.org/route/v1/driving/${a[1]},${a[0]};${b[1]},${b[0]}?overview=full&geometries=geojson`);
        const j = await r.json();
        return j.routes?.[0]?.geometry.coordinates.map(([x, y]) => [y, x]) || null;
    } catch (_) { return null; }
}

/** ===== watchPosition() CORRIGÉ : getCurrentPosition initial + watch ===== */
function watchPosition(cb, onError) {
    if (!navigator.geolocation) { onError?.({ code: 0 }); return () => {}; }
    if (!window.isSecureContext) { onError?.({ code: 0 }); return () => {}; }
    
    // ÉTAPE 1 : obtenir une position initiale immédiatement
    navigator.geolocation.getCurrentPosition(
        (p) => {
            cb({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy });
        },
        (e) => {
            // Si échec, on tente quand même le watchPosition
            console.warn('getCurrentPosition initial échoué, tentative watchPosition', e);
        },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
    
    // ÉTAPE 2 : surveillance continue
    const id = navigator.geolocation.watchPosition(
        p => cb({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy }),
        e => onError?.(e),
        { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 }
    );
    return () => navigator.geolocation.clearWatch(id);
}

/** Déplace un marqueur existant ou le crée. */
function upsert(store, key, latlng, makeIcon, layer, popup, variant = '') {
    let m = store[key];
    if (m) { m.setLatLng(latlng); if (popup) m.setPopupContent(popup); if (m._variant !== variant) { m.setIcon(makeIcon()); m._variant = variant; } }
    else { m = store[key] = L.marker(latlng, { icon: makeIcon() }).addTo(layer); m._variant = variant; if (popup) m.bindPopup(popup); }
    return m;
}

function prune(store, keepKeys) {
    Object.keys(store).forEach(k => { if (!keepKeys.has(k)) { store[k].remove(); delete store[k]; } });
}

window.BXC = { $, $$, esc, url, ar, initiales, api, toast, beep, initTheme, makeMap, pin, route, watchPosition, upsert, prune, ANALAMANGA, geoMessage, getPosition, ago, lancerUSSD, totalCommande };

/* PWA : rend le site installable (icône sur l'écran d'accueil Android + iPhone). */
if ('serviceWorker' in navigator && location.protocol === 'https:') {
    window.addEventListener('load', () => navigator.serviceWorker.register((window.BASE || '') + 'sw.js').catch(() => {}));
}

/* Écran de démarrage (splash) : logo + chargement, comme à l'ouverture d'une application. */
const splash = $('#splash');
if (splash) {
    let ferme = false;
    const fermer = () => { if (ferme) return; ferme = true; splash.classList.add('off'); setTimeout(() => splash.remove(), 500); };
    window.addEventListener('load', () => setTimeout(fermer, 900));
    setTimeout(fermer, 3500);
}
})();
/* =====================================================================
   À PROPOS — bouton « ! » flottant, présent sur toutes les pages.
   Style « carte noire » (comme le portfolio) : avatar à bordure verte
   avec une LUMIÈRE qui court en douceur autour (pas d'effet roue),
   nom, rôle, localisation, contacts et bouton Découvrir.
   >>> MODIFIEZ FACILEMENT VOS INFOS CI-DESSOUS <<<
===================================================================== */
(() => {
const APROPOS = {
    photo           : '',                                     // mettez ici une adresse d'image (ex: 'img/manitra.jpg') pour remplacer les initiales
    initiales       : 'MM',                                   // initiales affichées si pas de photo
    nom             : 'MANITRA MANDRESY',
    role            : 'DEVELOPER & IT',
    lieu            : 'Antananarivo, MG',
    telephone       : '+261385022255',
    telephoneAffiche: '038 50 222 55',
    whatsapp        : 'https://wa.me/261385022255',
    email           : 'mandresy513@gmail.com',
    lien            : 'https://mandresy513-cyber.github.io/Portfolio_manitra.com/',
};
if (document.getElementById('bx-ap-btn')) return;

const st = document.createElement('style');
st.textContent = `
#bx-ap-btn{position:fixed;right:16px;bottom:16px;z-index:99990;width:44px;height:44px;border:2px solid #22c55e;border-radius:50%;cursor:pointer;font-size:24px;font-weight:900;line-height:1;color:#fff;background:#0d1117;box-shadow:0 0 14px rgba(34,197,94,.45);animation:bx-ap-flotte 2.6s ease-in-out infinite,bx-ap-respire 2s ease-in-out infinite;touch-action:none;user-select:none;-webkit-user-select:none;padding:0}
#bx-ap-btn:active{cursor:grabbing}
@keyframes bx-ap-flotte{0%,100%{transform:translateY(0)}50%{transform:translateY(-7px)}}
@keyframes bx-ap-respire{0%,100%{box-shadow:0 0 10px 2px rgba(34,197,94,.35)}50%{box-shadow:0 0 22px 7px rgba(34,197,94,.7)}}
#bx-ap-voile{position:fixed;inset:0;z-index:99991;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;padding:16px;opacity:0;pointer-events:none;transition:opacity .25s}
#bx-ap-voile.ouvert{opacity:1;pointer-events:auto}
.bx-ap-carte{position:relative;background:#0d1117;color:#fff;border:1px solid rgba(255,255,255,.12);border-radius:22px;box-shadow:0 24px 70px rgba(0,0,0,.6);max-width:340px;width:100%;padding:30px 22px 24px;text-align:center;transform:scale(.88) translateY(14px);transition:transform .25s;overflow:hidden}
.bx-ap-carte::before{content:'';position:absolute;top:-60px;left:-60px;width:190px;height:190px;border-radius:50%;background:radial-gradient(circle,rgba(34,197,94,.18),transparent 70%);pointer-events:none}
#bx-ap-voile.ouvert .bx-ap-carte{transform:scale(1) translateY(0)}
.bx-ap-fermer{position:absolute;top:10px;right:10px;z-index:2;width:30px;height:30px;border:1px solid rgba(255,255,255,.18);border-radius:50%;background:rgba(255,255,255,.06);cursor:pointer;color:#cbd5e1;display:flex;align-items:center;justify-content:center;padding:0;transition:background .15s,color .15s}
.bx-ap-fermer:hover{background:rgba(255,255,255,.14);color:#fff}
.bx-ap-x{width:14px;height:14px;display:block}
/* Avatar : cadre arrondi, seule la LUMIÈRE verte court autour du cadre (le cadre ne tourne pas) */
@property --bx-a{syntax:'<angle>';initial-value:0deg;inherits:false}
.bx-ap-anneau{width:112px;height:112px;margin:0 auto 16px;border-radius:30px;padding:3px;background:conic-gradient(from var(--bx-a),rgba(34,197,94,0) 0deg,#22c55e 70deg,rgba(34,197,94,0) 150deg,rgba(74,222,128,.9) 230deg,rgba(34,197,94,0) 310deg);animation:bx-ap-tourne 3.4s linear infinite;position:relative}
@keyframes bx-ap-tourne{to{--bx-a:360deg}}
.bx-ap-avatar{width:100%;height:100%;border-radius:27px;background:linear-gradient(160deg,#101c15,#0d1117);border:1px solid rgba(34,197,94,.4);color:#4ade80;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:36px;letter-spacing:2px;overflow:hidden}
.bx-ap-avatar img{width:100%;height:100%;object-fit:cover;border-radius:27px}
.bx-ap-nom{margin:2px 0 4px;font-size:19px;font-weight:800;letter-spacing:1.5px}
.bx-ap-role{margin:0;font-size:15px;font-weight:600;color:#4ade80;letter-spacing:2.5px}
.bx-ap-lieu{margin:4px 0 16px;color:#9ca3af;font-size:13px}
.bx-ap-lieu i{font-style:normal;margin-right:5px}
.bx-ap-ligne{display:flex;align-items:center;gap:11px;margin:8px 0;padding:11px 13px;border-radius:13px;background:rgba(255,255,255,.05);color:#fff;text-decoration:none;font-size:14.5px;border:1px solid rgba(255,255,255,.12);text-align:left;transition:border-color .15s,background .15s}
.bx-ap-ligne:hover{border-color:rgba(34,197,94,.7);background:rgba(34,197,94,.08)}
.bx-ap-ico{width:20px;height:20px;flex:none}
.bx-ap-decouvrir{display:flex;align-items:center;justify-content:center;gap:9px;margin:18px auto 0;padding:12px 32px;border-radius:999px;background:linear-gradient(135deg,#16a34a,#22c55e);color:#fff;font-weight:700;text-decoration:none;font-size:15px;box-shadow:0 6px 18px rgba(34,197,94,.4);transition:transform .15s,box-shadow .15s}
.bx-ap-decouvrir:hover{transform:translateY(-2px) scale(1.03);box-shadow:0 10px 24px rgba(34,197,94,.55)}
`;
document.head.appendChild(st);

/* --- Bouton flottant « ! » --- */
const btn = document.createElement('button');
btn.id = 'bx-ap-btn';
btn.type = 'button';
btn.textContent = '!';
btn.title = 'À propos du développeur';
document.body.appendChild(btn);

/* Retrouve la dernière position où l'utilisateur l'avait laissé.
   Sur téléphone (Chrome Android), la position mémorisée peut sortir de l'écran
   (rotation, changement d'appareil…) : on la replace DANS l'écran, sinon le
   bouton devient invisible. */
const place = (x, y) => {
    const maxX = Math.max(0, window.innerWidth - btn.offsetWidth);
    const maxY = Math.max(0, window.innerHeight - btn.offsetHeight);
    const cx = Math.min(Math.max(0, x), maxX);
    const cy = Math.min(Math.max(0, y), maxY);
    btn.style.left = cx + 'px'; btn.style.top = cy + 'px';
    btn.style.right = 'auto'; btn.style.bottom = 'auto';
};
try {
    const p = JSON.parse(localStorage.getItem('bx-ap-pos') || 'null');
    if (p && p.x != null) place(p.x, p.y);
} catch (_) {}
window.addEventListener('resize', () => {
    if (btn.style.left) place(parseFloat(btn.style.left), parseFloat(btn.style.top));
});

/* Déplacement (souris + tactile). Un simple clic (sans glisser) ouvre la carte. */
let drag = null;
const debut = (e) => {
    const t = e.touches ? e.touches[0] : e;
    const r = btn.getBoundingClientRect();
    drag = { dx: t.clientX - r.left, dy: t.clientY - r.top, sx: t.clientX, sy: t.clientY };
};
const deplace = (e) => {
    if (!drag) return;
    const t = e.touches ? e.touches[0] : e;
    const x = Math.min(Math.max(0, t.clientX - drag.dx), window.innerWidth - btn.offsetWidth);
    const y = Math.min(Math.max(0, t.clientY - drag.dy), window.innerHeight - btn.offsetHeight);
    btn.style.left = x + 'px'; btn.style.top = y + 'px'; btn.style.right = 'auto'; btn.style.bottom = 'auto';
};
const fin = (e) => {
    if (!drag) return;
    const t = e.changedTouches ? e.changedTouches[0] : e;
    const bouge = Math.hypot(t.clientX - drag.sx, t.clientY - drag.sy) > 6;
    drag = null;
    if (bouge) {
        try { localStorage.setItem('bx-ap-pos', JSON.stringify({ x: parseFloat(btn.style.left), y: parseFloat(btn.style.top) })); } catch (_) {}
    } else {
        ouvre();
    }
};
btn.addEventListener('mousedown', debut);
window.addEventListener('mousemove', deplace);
window.addEventListener('mouseup', fin);
btn.addEventListener('touchstart', debut, { passive: true });
window.addEventListener('touchmove', deplace, { passive: true });
window.addEventListener('touchend', fin);
/* Si le navigateur annule le geste (défilement, appel système…) : on relâche sans ouvrir */
window.addEventListener('touchcancel', () => { drag = null; });

/* --- Carte « À propos » (style portfolio : fond noir, accents verts) --- */
const PHOTO = APROPOS.photo
    ? `<img src="${APROPOS.photo}" alt="">`
    : APROPOS.initiales;
const voile = document.createElement('div');
voile.id = 'bx-ap-voile';
voile.innerHTML = `<div class="bx-ap-carte" role="dialog" aria-label="À propos du développeur">
  <button class="bx-ap-fermer" type="button" aria-label="Fermer"><svg class="bx-ap-x" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg></button>
  <div class="bx-ap-anneau"><div class="bx-ap-avatar">${PHOTO}</div></div>
  <div class="bx-ap-nom">${APROPOS.nom}</div>
  <div class="bx-ap-role">${APROPOS.role}</div>
  <div class="bx-ap-lieu"><i><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/></svg></i>${APROPOS.lieu}</div>
  <a class="bx-ap-ligne" href="tel:${APROPOS.telephone}"><svg class="bx-ap-ico" style="color:#4ade80" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg> <span>${APROPOS.telephoneAffiche}</span></a>
  <a class="bx-ap-ligne" href="${APROPOS.whatsapp}" target="_blank" rel="noopener"><svg class="bx-ap-ico" style="color:#25D366" viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.52.149-.174.198-.298.297-.497.1-.198.05-.371-.025-.52-.074-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z"/></svg> <span>WhatsApp : ${APROPOS.telephoneAffiche}</span></a>
  <a class="bx-ap-ligne" href="mailto:${APROPOS.email}"><svg class="bx-ap-ico" style="color:#f59e0b" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 5L2 7"/></svg> <span>${APROPOS.email}</span></a>
  <a class="bx-ap-decouvrir" href="${APROPOS.lien}" target="_blank" rel="noopener"><svg class="bx-ap-ico" style="color:#fff" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg> <span>Découvrir</span></a>
</div>`;
document.body.appendChild(voile);
const ouvre = () => voile.classList.add('ouvert');
const ferme = () => voile.classList.remove('ouvert');
voile.addEventListener('click', (e) => { if (e.target === voile) ferme(); });
voile.querySelector('.bx-ap-fermer').addEventListener('click', ferme);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') ferme(); });
})();

/* ============ GUIDE D'UTILISATION — livre animé (pages qui se tournent) ============ */
(() => {
'use strict';
const CLE = 'bx-guide-v1';
const BASE = window.BASE || '';
/* Icônes SVG (remplacent les émojis — plus fiables sur tous les écrans) */
const ico = (d, c) => `<svg class="bx-gd-ico"${c ? ` style="color:${c}"` : ''} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const I_POINTEUR = ico('<path d="M3 3l7.07 16.97 2.51-7.39 7.39-2.51L3 3z"/>');
const I_PILLE = ico('<rect x="4.6" y="9" width="14.8" height="6" rx="3" transform="rotate(-45 12 12)"/><path d="M8.8 8.8l6.4 6.4"/>');
const I_BOUTIQUE = ico('<path d="M4 10v10h16V10"/><path d="M2.5 10l2-6h15l2 6"/><path d="M9.5 20v-6h5v6"/>');
const I_SIM = (c) => ico('<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18h2"/>', c);
const I_CARTE = ico('<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2z"/><path d="M9 4v14M15 6v14"/>');
const I_SMILE_OK = ico('<circle cx="12" cy="12" r="9"/><path d="M8.5 14a4.5 4.5 0 0 0 7 0"/><path d="M9 9.5h.01M15 9.5h.01"/>');
const I_SMILE_MOYEN = ico('<circle cx="12" cy="12" r="9"/><path d="M8.5 15.5h7"/><path d="M9 9.5h.01M15 9.5h.01"/>');
const I_SMILE_PAS = ico('<circle cx="12" cy="12" r="9"/><path d="M8.5 16a4.5 4.5 0 0 1 7 0"/><path d="M9 9.5h.01M15 9.5h.01"/>');
const I_CHECK = ico('<circle cx="12" cy="12" r="9"/><path d="m8.5 12.5 2.5 2.5 4.5-5.5"/>');
const PAGES = [
  { couverture: true, html: `
    <div class="bx-gd-couv">
      <img src="${BASE}assets/img/logo.png" alt="BOXIBY" onerror="this.style.display='none'">
      <h1>Bienvenue sur<br>BOXIBY !</h1>
      <p>Voici le guide de l'application en 6 petites pages.</p>
      <p class="bx-gd-astuce">${I_POINTEUR} Touchez <b>Suivant</b> ou glissez la page<br>avec le doigt pour la tourner comme un livre.</p>
    </div>` },
  { titre: '1 · Commander en 5 étapes', html: `
    <ul class="bx-gd-liste">
      <li><b>Étape 1 — Le service :</b> Colis, Achat pour compte ou Déplacement.</li>
      <li><b>Étape 2 — La date :</b> souhaitée (achat ou course planifiée).</li>
      <li><b>Étape 3 — La carte :</b> placez A (départ) et B (arrivée) : tapez l'adresse, « Ma position » ou cliquez sur la carte.</li>
      <li><b>Étape 4 — Vos coordonnées :</b> prénom, nom, téléphone.</li>
      <li><b>Étape 5 — Envoyer :</b> notez bien votre <b>référence</b> (ex. BX-1234) pour suivre le colis.</li>
    </ul>` },
  { titre: '2 · Pharmacie et catalogue', html: `
    <p>${I_PILLE} <b>PHARMACIE</b> : la photo de votre <b>ordonnance est obligatoire</b> + écrivez vos médicaments dans le formulaire.</p>
    <p>${I_BOUTIQUE} <b>Autres boutiques</b> (magasin, restaurant, fournisseur) : <b>pas de photo à envoyer</b>. Si BOXIBY a créé un catalogue, les articles avec photos s'affichent : touchez <b>+</b> pour remplir votre panier.</p>` },
  { titre: '3 · Payer avec Mobile Money', html: `
    <p>Choisissez <b>Mobile Money</b> puis votre opérateur : le code part <b>tout seul</b> depuis votre compte.</p>
    <ul class="bx-gd-liste">
      <li>${I_SIM('#e6b800')} <b>MVola</b> — #111*1*2*1*…</li>
      <li>${I_SIM('#ed1c24')} <b>Airtel Money</b> — *436*2*1*1*…</li>
      <li>${I_SIM('#ff7900')} <b>Orange Money</b> — #144*1*1*…</li>
    </ul>
    <p>Validez avec votre code secret. Quand BOXIBY reçoit l'argent, votre suivi affiche <b>« Déjà payé ✔ »</b>. Si le prix n'est pas encore confirmé, réessayez plus tard.</p>` },
  { titre: '4 · Suivi en direct + satisfaction', html: `
    <p>${I_CARTE} Sur la page <b>Suivi</b>, le livreur bouge <b>en direct</b> (GPS, toutes les 3 secondes) et vous voyez son trajet.</p>
    <p>À la fin de la livraison, donnez votre satisfaction : <b>${I_SMILE_OK} satisfait · ${I_SMILE_MOYEN} moyen · ${I_SMILE_PAS} pas satisfait</b>, écrivez votre <b>remarque</b> (pourquoi vous êtes content ou pas) et appuyez sur <b>« Envoyer ma remarque à BOXIBY »</b> — elle arrive directement à l'admin.</p>` },
  { titre: '5 · Fin du guide', html: `
    <p>${I_CHECK} C'est tout ! Ce bouton <b>« ? »</b> reste en haut à côté du mode sombre : touchez-le pour rouvrir ce guide quand vous voulez.</p>
    <p class="bx-gd-astuce">Le guide se rouvre aussi tout seul si vous effacez l'historique du navigateur.</p>` },
];

/* --- CSS --- */
const st = document.createElement('style');
st.textContent = `
.bx-gd-voile{position:fixed;inset:0;z-index:9998;background:rgba(4,12,20,.74);display:grid;place-items:center;opacity:0;pointer-events:none;transition:opacity .45s;padding:12px}
.bx-gd-voile.ouvert{opacity:1;pointer-events:auto}
.bx-gd-cadre{position:relative;width:min(520px,94vw);height:min(600px,88vh);display:flex;flex-direction:column;border-radius:18px;background:var(--card,#fff);color:var(--text,#1f2a35);box-shadow:0 26px 70px rgba(0,0,0,.55);overflow:hidden;perspective:2200px;transform:translateY(26px) scale(.96);transition:transform .45s cubic-bezier(.3,1.4,.5,1)}
.bx-gd-voile.ouvert .bx-gd-cadre{transform:none}
.bx-gd-tete{display:flex;align-items:center;gap:8px;padding:12px 14px;background:var(--head-bg,#0E4169);color:#fff}
.bx-gd-tete b{flex:1;font-size:15px}
.bx-gd-fermer{background:rgba(255,255,255,.14);border:0;color:#fff;width:32px;height:32px;border-radius:50%;font-size:16px;cursor:pointer;display:grid;place-items:center}
.bx-gd-fermer:hover{background:rgba(255,255,255,.28)}
.bx-gd-scene{flex:1;position:relative;overflow:hidden;background:var(--bg,#F7F6F2)}
.bx-gd-page{position:absolute;inset:10px 12px;backface-visibility:hidden;-webkit-backface-visibility:hidden;background:var(--card,#fff);color:var(--text,#1f2a35);border:1px solid var(--line,#e3e1da);border-radius:12px;padding:20px 18px;overflow:auto;transform-origin:left center;transition:transform .9s cubic-bezier(.55,.08,.22,1),box-shadow .9s;box-shadow:0 4px 16px rgba(0,0,0,.10)}
.bx-gd-page::before{content:'';position:absolute;top:0;bottom:0;left:0;width:16px;background:linear-gradient(to right,rgba(0,0,0,.14),transparent);pointer-events:none;border-radius:12px 0 0 12px}
.bx-gd-page::after{content:'';position:absolute;inset:0;pointer-events:none;background:linear-gradient(to left,rgba(0,0,0,.20),transparent 55%);opacity:0;transition:opacity .45s}
.bx-gd-page.bx-gd-bouge{box-shadow:0 14px 34px rgba(0,0,0,.30);z-index:99 !important}
.bx-gd-page.bx-gd-bouge::after{opacity:1}
.bx-gd-page.tournee{transform:rotateY(-180deg);pointer-events:none}
.bx-gd-page h2{margin:0 0 12px;color:var(--accent-text,#0E4169);font-size:18px}
.bx-gd-liste{margin:0;padding-left:18px}
.bx-gd-liste li{margin:9px 0}
.bx-gd-ico{width:17px;height:17px;vertical-align:-3.5px}
.bx-gd-astuce{background:rgba(14,65,105,.07);border-left:3px solid var(--orange,#BC5719);padding:8px 10px;border-radius:6px;font-size:14px}
.bx-gd-couv{height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:6px}
.bx-gd-couv img{width:130px;max-width:55%;border-radius:12px}
.bx-gd-couv h1{margin:6px 0 0;color:var(--head-bg,#0E4169);font-size:24px}
.bx-gd-couv p{margin:4px 0;color:var(--muted,#6b7782)}
.bx-gd-pied{display:flex;align-items:center;gap:8px;padding:10px 14px;border-top:1px solid var(--line,#e3e1da);background:var(--card,#fff)}
.bx-gd-pied .bx-gd-pts{flex:1;display:flex;justify-content:center;gap:6px}
.bx-gd-pt{width:9px;height:9px;border-radius:50%;border:0;background:var(--line,#e3e1da);cursor:pointer;padding:0;transition:transform .3s,background .3s}
.bx-gd-pt.actif{background:var(--orange,#BC5719);transform:scale(1.35)}
.bx-gd-btn{border:0;border-radius:20px;padding:9px 16px;font-weight:bold;cursor:pointer;background:var(--blue,#0E4169);color:#fff;transition:opacity .3s,transform .15s}
.bx-gd-btn:active{transform:scale(.95)}
.bx-gd-btn[disabled]{opacity:.35;cursor:default}
.bx-gd-btn.ghost{background:transparent;color:var(--accent-text,#0E4169);border:1px solid var(--line,#e3e1da)}
@media (max-width:480px){ .bx-gd-page{padding:16px 14px} .bx-gd-page h2{font-size:16px} }`;
document.head.appendChild(st);

/* --- Construction du livre --- */
const voile = document.createElement('div');
voile.className = 'bx-gd-voile';
voile.hidden = true;
const N = PAGES.length;
let cur = 0, tourneEnCours = false;
voile.innerHTML = `
<div class="bx-gd-cadre" role="dialog" aria-label="Guide d'utilisation de BOXIBY">
  <div class="bx-gd-tete"><b>Guide BOXIBY</b><button type="button" class="bx-gd-fermer" aria-label="Fermer le guide">✕</button></div>
  <div class="bx-gd-scene"></div>
  <div class="bx-gd-pied">
    <button type="button" class="bx-gd-btn ghost" data-gd="prec">← Précédent</button>
    <div class="bx-gd-pts"></div>
    <button type="button" class="bx-gd-btn" data-gd="suiv">Suivant →</button>
  </div>
</div>`;
document.body.appendChild(voile);
const scene = voile.querySelector('.bx-gd-scene');
const ptsBox = voile.querySelector('.bx-gd-pts');
const bPrec = voile.querySelector('[data-gd="prec"]');
const bSuiv = voile.querySelector('[data-gd="suiv"]');
const pagesEl = PAGES.map((p, i) => {
  const el = document.createElement('div');
  el.className = 'bx-gd-page';
  el.innerHTML = p.couverture ? p.html : `<h2>${p.titre}</h2>${p.html}`;
  el.style.zIndex = String(N - i);
  el.addEventListener('transitionend', () => { el.classList.remove('bx-gd-bouge'); majZ(); tourneEnCours = false; });
  scene.appendChild(el);
  return el;
});
PAGES.forEach((_, i) => {
  const d = document.createElement('button');
  d.type = 'button'; d.className = 'bx-gd-pt'; d.setAttribute('aria-label', 'Page ' + (i + 1));
  d.addEventListener('click', () => aller(i));
  ptsBox.appendChild(d);
});
function majZ() {
  pagesEl.forEach((el, i) => {
    if (!el.classList.contains('bx-gd-bouge')) el.style.zIndex = String(el.classList.contains('tournee') ? i : N - i);
  });
}
function majBoutons() {
  bPrec.disabled = cur === 0;
  bSuiv.textContent = cur === N - 1 ? 'Commencer ✓' : 'Suivant →';
  [...ptsBox.children].forEach((d, i) => d.classList.toggle('actif', i === cur));
}
function bouge(el) { el.classList.add('bx-gd-bouge'); tourneEnCours = true; }
function aller(cible) {
  cible = Math.max(0, Math.min(N - 1, cible));
  if (tourneEnCours || cible === cur) return;
  if (cible > cur) {
    for (let i = cur; i < cible; i++) { bouge(pagesEl[i]); pagesEl[i].classList.add('tournee'); }
  } else {
    for (let i = cur - 1; i >= cible; i--) { bouge(pagesEl[i]); pagesEl[i].classList.remove('tournee'); }
  }
  cur = cible; majZ(); majBoutons();
}
bPrec.addEventListener('click', () => aller(cur - 1));
bSuiv.addEventListener('click', () => cur === N - 1 ? fermer() : aller(cur + 1));
voile.querySelector('.bx-gd-fermer').addEventListener('click', fermer);
voile.addEventListener('click', (e) => { if (e.target === voile) fermer(); });
document.addEventListener('keydown', (e) => {
  if (voile.hidden) return;
  if (e.key === 'Escape') fermer();
  if (e.key === 'ArrowRight') aller(cur + 1);
  if (e.key === 'ArrowLeft') aller(cur - 1);
});
/* Glissement du doigt / souris : tourner la page comme un humain */
let x0 = null;
scene.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
scene.addEventListener('touchend', (e) => {
  if (x0 === null) return;
  const dx = e.changedTouches[0].clientX - x0; x0 = null;
  if (Math.abs(dx) > 45) aller(cur + (dx < 0 ? 1 : -1));
}, { passive: true });
scene.addEventListener('mousedown', (e) => { x0 = e.clientX; });
scene.addEventListener('mouseup', (e) => {
  if (x0 === null) return;
  const dx = e.clientX - x0; x0 = null;
  if (Math.abs(dx) > 60) aller(cur + (dx < 0 ? 1 : -1));
});
function ouvrir() { if (!voile.hidden) return; voile.hidden = false; requestAnimationFrame(() => voile.classList.add('ouvert')); majBoutons(); }
function fermer() {
  voile.classList.remove('ouvert');
  try { localStorage.setItem(CLE, '1'); } catch (_) {}
  setTimeout(() => { voile.hidden = true; }, 460);
}
/* Bouton « ? » à côté du mode sombre */
const btnTheme = document.getElementById('btn-theme');
if (btnTheme && btnTheme.parentNode) {
  const b = document.createElement('button');
  b.id = 'btn-guide'; b.type = 'button'; b.className = 'icon-btn';
  b.setAttribute('aria-label', "Guide d'utilisation");
  b.title = "Guide d'utilisation";
  b.innerHTML = '<svg viewBox="0 0 24 24"><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 2.4-3 4"/><circle cx="12" cy="17.6" r="0.6" fill="currentColor"/></svg>';
  b.addEventListener('click', ouvrir);
  btnTheme.parentNode.insertBefore(b, btnTheme);
}
/* Ouverture automatique : une seule fois, à la première visite */
let vu = false;
try { vu = !!localStorage.getItem(CLE); } catch (_) {}
if (!vu) setTimeout(ouvrir, 1100);
})();
