/* BOXIBY — Appels : choix « via BOXIBY (internet, gratuit) » ou « via ma SIM », WebRTC + journalisation. */
(() => {
const B = window.BXC || {};
const { api, toast, esc } = B;
if (!api) return;

const moi = {
    role: document.body.dataset.appelRole || '',
    uid: document.body.dataset.appelUid || '',
    token: document.body.dataset.appelToken || '',
};
if (!moi.role) return;

const RTC_CFG = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }] };
let pc = null, appelId = null, cote = null, stream = null, audioDistant = null;
let timerInt = null, t0 = 0, nbCand = 0, pollEtat = null, pollSonner = null, occupe = false;

/* ---------- petites briques UI ---------- */
const overlay = (html) => {
    const m = document.createElement('div');
    m.className = 'modal-appel';
    m.innerHTML = `<div class="modal-appel-content">${html}</div>`;
    document.body.appendChild(m);
    requestAnimationFrame(() => m.classList.add('active'));
    return m;
};
const fermer = (m) => { if (!m) return; m.classList.remove('active'); setTimeout(() => m.remove(), 300); };
const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

function demanderPosition() {
    return new Promise((res) => {
        if (!navigator.geolocation) return res({});
        navigator.geolocation.getCurrentPosition(
            (p) => res({ lat: +p.coords.latitude.toFixed(6), lng: +p.coords.longitude.toFixed(6) }),
            () => res({}), { timeout: 4000, maximumAge: 30000 });
    });
}

/* ---------- choix : BOXIBY ou SIM ---------- */
function choisir(cible) {
    // cible = {vers_role, vers_user_id, commande_id, telephone, nom}
    const m = overlay(`
        <div class="appel-info"><div class="appel-avatar">${esc((cible.nom || '?').slice(0, 2).toUpperCase())}</div>
        <div class="appel-nom">${esc(cible.nom || 'Contact')}</div>
        <div class="appel-statut">Comment voulez-vous appeler ?</div></div>
        <div class="appel-actions appel-choix">
            <button class="btn primary" data-choix="boxiby">📞 Via BOXIBY <small>(gratuit, internet)</small></button>
            <button class="btn ghost" data-choix="sim">💳 Via ma SIM <small>${esc(cible.telephone || '')}</small></button>
            <button class="btn ghost small" data-choix="annuler">Annuler</button>
        </div>`);
    m.querySelectorAll('[data-choix]').forEach((b) => b.addEventListener('click', async () => {
        const c = b.dataset.choix;
        fermer(m);
        if (c === 'sim') appelSIM(cible);
        else if (c === 'boxiby') appelBoxiby(cible);
    }));
}

async function appelSIM(cible) {
    const pos = await demanderPosition();
    api('appel', 'journaler', { method: 'POST', data: { t: moi.token, vers_role: cible.vers_role, vers_user_id: cible.vers_user_id || '', commande_id: cible.commande_id || '', ...pos } }).catch(() => {});
    const a = document.createElement('a');
    a.href = `tel:${(cible.telephone || '').replace(/\s+/g, '')}`;
    document.body.appendChild(a); a.click(); a.remove();
    toast('Appel SIM lancé (enregistré dans le journal BOXIBY).');
}

/* ---------- appel via application (WebRTC) ---------- */
function netoyerTout() {
    clearInterval(pollEtat); clearInterval(timerInt);
    if (stream) stream.getTracks().forEach((t) => t.stop());
    if (pc) { try { pc.close(); } catch (_) {} }
    pc = null; stream = null; appelId = null; cote = null; nbCand = 0; pollEtat = null; occupe = false;
}

async function nouveauPC() {
    pc = new RTCPeerConnection(RTC_CFG);
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((t) => pc.addTrack(t, stream));
    pc.onicecandidate = (e) => {
        if (e.candidate && appelId) {
            api('appel', 'candidat', { method: 'POST', data: { id: appelId, donnee: JSON.stringify(e.candidate) } }).catch(() => {});
        }
    };
    pc.ontrack = (e) => {
        if (!audioDistant) { audioDistant = new Audio(); audioDistant.autoplay = true; }
        audioDistant.srcObject = e.streams[0];
    };
    return pc;
}

async function appelBoxiby(cible) {
    if (occupe) { toast('Un appel est déjà en cours.'); return; }
    occupe = true;
    const m = overlay(`
        <div class="appel-info"><div class="appel-avatar">${esc((cible.nom || '?').slice(0, 2).toUpperCase())}</div>
        <div class="appel-nom">${esc(cible.nom || 'Contact')}</div>
        <div class="appel-statut" id="ap-st">Connexion via BOXIBY…</div>
        <div class="appel-timer" id="ap-t" style="display:none">00:00</div></div>
        <div class="appel-actions">
            <button class="appel-btn appel-mute" id="ap-mute" title="Muet">🔇</button>
            <button class="appel-btn appel-raccrocher" id="ap-end" title="Raccrocher">✖</button>
        </div>`);
    const st = m.querySelector('#ap-st');
    try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('Ce navigateur ne supporte pas les appels internet.');
        const pos = await demanderPosition();
        await nouveauPC();
        const offre = await pc.createOffer();
        await pc.setLocalDescription(offre);
        const r = await api('appel', 'offrir', {
            method: 'POST',
            data: { t: moi.token, vers_role: cible.vers_role, vers_user_id: cible.vers_user_id || '', commande_id: cible.commande_id || '', offre: JSON.stringify(pc.localDescription), ...pos },
        });
        appelId = r.id; cote = 'de';
        st.textContent = 'Sonnerie… (l\'appel passe par BOXIBY)';
        // boucle d'état : réponse + candidats + durée
        pollEtat = setInterval(async () => {
            try {
                const e = await api('appel', 'etat', { params: `&id=${appelId}` });
                for (; nbCand < e.candidats.length; nbCand++) {
                    try { await pc.addIceCandidate(e.candidats[nbCand]); } catch (_) {}
                }
                if (e.reponse && pc.signalingState !== 'stable') {
                    await pc.setRemoteDescription(JSON.parse(e.reponse));
                }
                if (['terminee', 'manque', 'refusee'].includes(e.statut)) {
                    if (e.statut !== 'terminee') toast(e.statut === 'refusee' ? 'Appel refusé.' : 'Appel sans réponse.');
                    raccrocher(m, true);
                }
            } catch (_) {}
        }, 1500);
        demarrerTimerSurConnexion(m, st);
    } catch (err) {
        fermer(m); netoyerTout();
        toast((err.message || 'Appel impossible.') + ' Le micro demande HTTPS ou autorisation — appelez via votre SIM.');
        if (/micro|Media|support/i.test(err.message || '')) appelSIM(cible);
    }
    m.querySelector('#ap-end').addEventListener('click', () => raccrocher(m, true));
    m.querySelector('#ap-mute').addEventListener('click', (e) => {
        if (stream) { const on = stream.getAudioTracks()[0]?.enabled; stream.getAudioTracks().forEach((t) => (t.enabled = !on)); e.currentTarget.textContent = on ? '🔊' : '🔇'; }
    });
}

function demarrerTimerSurConnexion(m, st) {
    const attendu = setInterval(() => {
        if (pc && pc.connectionState === 'connected') {
            clearInterval(attendu);
            st.textContent = 'Appel en cours (via BOXIBY — gratuit)';
            m.querySelector('#ap-t').style.display = '';
            t0 = Date.now();
            timerInt = setInterval(() => { m.querySelector('#ap-t').textContent = fmt(Math.floor((Date.now() - t0) / 1000)); }, 1000);
        } else if (pc && ['failed', 'closed'].includes(pc.connectionState)) {
            clearInterval(attendu); raccrocher(m, true);
        }
    }, 500);
}

async function raccrocher(m, signaler) {
    clearInterval(pollEtat); clearInterval(timerInt);
    try { if (appelId && signaler) await api('appel', 'finir', { method: 'POST', data: { id: appelId, duree: t0 ? Math.floor((Date.now() - t0) / 1000) : 0 } }); } catch (_) {}
    fermer(m); netoyerTout();
}

/* ---------- appels entrants ---------- */
let mEntrant = null;
async function verifierSonnerie() {
    if (occupe || mEntrant || document.hidden) return;
    try {
        const r = await api('appel', 'sonner', { params: `&t=${encodeURIComponent(moi.token)}` });
        if (!r.appel) return;
        const a = r.appel;
        occupe = true;
        const qui = { client: 'Client', livreur: 'Livreur', admin: 'BOXIBY' }[a.de_role] || a.de_role;
        mEntrant = overlay(`
            <div class="appel-info"><div class="appel-avatar">${esc((a.de_nom || qui).slice(0, 2).toUpperCase())}</div>
            <div class="appel-nom">${esc(a.de_nom || qui)}</div>
            <div class="appel-statut">Appel ${esc(qui)} via BOXIBY…</div></div>
            <div class="appel-actions">
                <button class="appel-btn appel-decrocher" id="ap-ok" title="Décrocher">✆</button>
                <button class="appel-btn appel-raccrocher" id="ap-no" title="Refuser">✖</button>
            </div>`);
        mEntrant.querySelector('#ap-no').addEventListener('click', async () => {
            api('appel', 'refuser', { method: 'POST', data: { id: a.id } }).catch(() => {});
            fermer(mEntrant); mEntrant = null; occupe = false;
        });
        mEntrant.querySelector('#ap-ok').addEventListener('click', () => decrocher(a, mEntrant));
    } catch (_) {}
}

async function decrocher(a, m) {
    const st = m.querySelector('.appel-statut');
    try {
        await nouveauPC();
        await pc.setRemoteDescription(JSON.parse(a.offre));
        const rep = await pc.createAnswer();
        await pc.setLocalDescription(rep);
        const r = await api('appel', 'repondre', { method: 'POST', data: { id: a.id, reponse: JSON.stringify(pc.localDescription) } });
        if (!r.ok) throw new Error('Appel déjà terminé.');
        appelId = a.id; cote = 'vers';
        st.textContent = 'Appel en cours (via BOXIBY — gratuit)';
        m.querySelector('.appel-timer').style.display = '';
        t0 = Date.now();
        timerInt = setInterval(() => { const el = m.querySelector('.appel-timer'); if (el) el.textContent = fmt(Math.floor((Date.now() - t0) / 1000)); }, 1000);
        pollEtat = setInterval(async () => {
            try {
                const e = await api('appel', 'etat', { params: `&id=${appelId}` });
                for (; nbCand < e.candidats.length; nbCand++) {
                    try { await pc.addIceCandidate(e.candidats[nbCand]); } catch (_) {}
                }
                if (['terminee', 'manque', 'refusee'].includes(e.statut)) raccrocher(m, false);
            } catch (_) {}
        }, 1500);
        m.querySelector('.appel-raccrocher').addEventListener('click', () => raccrocher(m, true));
        m.querySelector('.appel-mute').addEventListener('click', (e) => {
            if (stream) { const on = stream.getAudioTracks()[0]?.enabled; stream.getAudioTracks().forEach((t) => (t.enabled = !on)); e.currentTarget.textContent = on ? '🔊' : '🔇'; }
        });
    } catch (err) {
        api('appel', 'refuser', { method: 'POST', data: { id: a.id } }).catch(() => {});
        fermer(m); mEntrant = null; netoyerTout();
        toast('Impossible de décrocher : ' + (err.message || 'micro indisponible.'));
    }
}

/* ---------- démarrage ---------- */
verifierSonnerie();
pollSonner = setInterval(verifierSonnerie, 3000);

window.boxibyAppel = { choisir, appelSIM, appelBoxiby };
})();
