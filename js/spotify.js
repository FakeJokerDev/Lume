// Account Spotify: accesso ufficiale OAuth con PKCE (nessuna password né chiave segreta nell'app),
// playlist dell'utente e controllo della riproduzione.
import { S, save, commit, esc, uid, emit } from './store.js';
import { ask, toast } from './ui.js';

const TOK = 'lume.spotify', PK = 'lume.spotify.accesso', AUTH = 'https://accounts.spotify.com/', API = 'https://api.spotify.com/v1';
const SCOPE = 'user-read-private user-read-email playlist-read-private playlist-read-collaborative user-read-playback-state user-modify-playback-state streaming';
const get = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
let tok = get(TOK);
export const connected = () => !!tok;
export const redirectUri = () => location.origin + location.pathname.replace(/index\.html$/, '');
export class SpError extends Error { constructor(m, reason) { super(m); this.reason = reason; } }

const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const rand = n => b64(crypto.getRandomValues(new Uint8Array(n)));
async function login(client) {
  if (!crypto.subtle) throw new SpError('Serve un indirizzo HTTPS per accedere a Spotify.');
  const verifier = rand(48), state = rand(12);
  localStorage.setItem(PK, JSON.stringify({ verifier, state, client, t: Date.now() }));
  const challenge = b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  location.href = AUTH + 'authorize?' + new URLSearchParams({ client_id: client, response_type: 'code', redirect_uri: redirectUri(), scope: SCOPE, state, code_challenge_method: 'S256', code_challenge: challenge });
}
async function exchange(params) {
  let r; try { r = await fetch(AUTH + 'api/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(params) }); }
  catch { throw new SpError('Spotify non è raggiungibile. Controlla la rete.', 'net'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new SpError(j.error === 'invalid_grant' ? 'L\'accesso a Spotify è scaduto: rifallo.' : `Spotify ha rifiutato l'accesso (${j.error_description || j.error || r.status}).`, j.error || r.status);
  return j;
}
const keep = (j, extra = {}) => { tok = { ...tok, ...extra, access: j.access_token, refresh: j.refresh_token || tok?.refresh, exp: Date.now() + (j.expires_in - 60) * 1000 }; localStorage.setItem(TOK, JSON.stringify(tok)); };
// Ritorno dalla pagina di accesso. `text` è l'indirizzo incollato a mano, se l'accesso è finito in un altro browser.
async function finish(text) {
  let u; try { u = new URL(text); } catch { throw new SpError('Incolla l\'indirizzo completo della pagina di ritorno.'); }
  const q = u.searchParams, p = get(PK);
  if (q.get('error')) { localStorage.removeItem(PK); throw new SpError(q.get('error') === 'access_denied' ? 'Accesso a Spotify annullato.' : `Spotify ha risposto: ${q.get('error')}.`); }
  if (!p || p.state !== q.get('state')) throw new SpError('Questo ritorno non corrisponde all\'ultimo accesso avviato qui.', 'state');
  localStorage.removeItem(PK);
  keep(await exchange({ grant_type: 'authorization_code', code: q.get('code'), redirect_uri: redirectUri(), client_id: p.client, code_verifier: p.verifier }), { client: p.client });
  try { const me = await api('GET', '/me'); tok.name = me.display_name || me.id; localStorage.setItem(TOK, JSON.stringify(tok)); } catch (e) { disconnect(); throw e; }
  S.music.spId = p.client; commit('music'); toast({ text: `Spotify collegato come ${tok.name}.` });
}
export async function handleReturn() {
  const q = new URLSearchParams(location.search); if (!q.has('state') || !(q.has('code') || q.has('error'))) return;
  const full = location.href; history.replaceState(null, '', redirectUri());
  try { await finish(full); }
  catch (e) {
    if (e.reason !== 'state') return toast({ text: e.message, ms: 10000 });
    await ask({ title: 'Torna all\'app Lume', html: `<p>L'accesso è finito in questo browser, ma l'hai avviato dall'app sulla schermata Home. Copia l'indirizzo e incollalo nell'app: Musica, Collega Spotify.</p><textarea readonly rows="4">${esc(full)}</textarea>`, actions: [{ label: 'Chiudi', value: null }, { label: 'Copia', value: 'c', primary: true }] })
      .then(v => v && navigator.clipboard?.writeText(full).then(() => toast({ text: 'Copiato.' })));
  }
}
async function renew() {
  const go = async () => {
    const f = get(TOK); if (!f) throw new SpError('Spotify non è collegato.', 'auth');
    if (f.access !== tok?.access && f.exp > Date.now()) { tok = f; return; } // già rinnovato da un'altra scheda
    tok = f; try { keep(await exchange({ grant_type: 'refresh_token', refresh_token: f.refresh, client_id: f.client })); }
    catch (e) { if (e.reason === 'invalid_grant') { disconnect(); e.reason = 'auth'; } throw e; }
  };
  return navigator.locks ? navigator.locks.request('lume-spotify', go) : go();
}
export async function token() { if (!tok) throw new SpError('Spotify non è collegato.', 'auth'); if (tok.exp < Date.now()) await renew(); return tok.access; }

export async function api(method, path, body, retry = true) {
  const t = await token(); let r;
  try { r = await fetch(API + path, { method, headers: { Authorization: `Bearer ${t}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined }); }
  catch { throw new SpError('Spotify non è raggiungibile. Controlla la rete.', 'net'); }
  if (r.status === 401 && retry) { tok.exp = 0; await renew(); return api(method, path, body, false); }
  const j = r.status === 204 ? null : await r.json().catch(() => null);
  if (r.ok) return j;
  const why = j?.error?.reason || '';
  if (why === 'NO_ACTIVE_DEVICE' || (r.status === 404 && path.startsWith('/me/player'))) throw new SpError('Nessun dispositivo Spotify attivo.', 'device');
  if (why === 'PREMIUM_REQUIRED') throw new SpError('Il controllo della musica richiede Spotify Premium.', 'premium');
  if (r.status === 403) throw new SpError('Spotify rifiuta la richiesta. Serve un account Premium, anche per chi ha creato l\'app nel pannello sviluppatori.', 'premium');
  if (r.status === 429) throw new SpError('Troppe richieste a Spotify: riprova tra qualche secondo.', 'rate');
  if (r.status === 404) throw new SpError('Spotify non trova questo contenuto.', 'missing');
  throw new SpError(j?.error?.message ? `Spotify: ${j.error.message}` : `Spotify ha risposto con un errore (${r.status}).`, r.status);
}
export function disconnect() { sdk?.disconnect(); sdk = null; sdkId = null; tok = null; localStorage.removeItem(TOK); emit('music'); }

/* ---------- riproduzione in questo browser ---------- */
let sdk = null, sdkId = null, loading = null;
export const localId = () => sdkId;
export function localDevice() { // da chiamare dentro un tocco: iOS lo pretende
  if (sdkId) { sdk.activateElement?.(); return Promise.resolve(sdkId); }
  return (loading ||= new Promise((ok, no) => {
    const fail = m => { loading = null; sdk?.disconnect(); sdk = null; no(new SpError(m, 'sdk')); };
    const t = setTimeout(() => fail('Il player di Spotify non parte in questo browser. Usa l\'app Spotify come dispositivo.'), 15000);
    const boot = () => {
      sdk = new window.Spotify.Player({ name: 'Lume', volume: .8, getOAuthToken: cb => token().then(cb).catch(() => {}) });
      sdk.addListener('ready', ({ device_id }) => { clearTimeout(t); sdkId = device_id; loading = null; ok(device_id); });
      sdk.addListener('not_ready', () => { sdkId = null; });
      sdk.addListener('player_state_changed', () => emit('spotify'));
      sdk.addListener('autoplay_failed', () => toast({ text: 'Tocca Riproduci per far partire la musica.' }));
      for (const [e, m] of [['initialization_error', 'Questo browser non supporta il player di Spotify. Usa l\'app Spotify come dispositivo.'], ['authentication_error', 'Accesso a Spotify non valido: scollega e ricollega.'], ['account_error', 'Il player di Spotify richiede un account Premium.']]) sdk.addListener(e, () => { clearTimeout(t); fail(m); });
      sdk.activateElement?.(); sdk.connect();
    };
    if (window.Spotify?.Player) return boot();
    window.onSpotifyWebPlaybackSDKReady = boot;
    const s = document.createElement('script'); s.src = 'https://sdk.scdn.co/spotify-player.js'; s.onerror = () => { clearTimeout(t); s.remove(); fail('Il player di Spotify non si scarica: rete assente o contenuto bloccato.'); }; document.head.append(s);
  }));
}
export const devices = async () => ((await api('GET', '/me/player/devices'))?.devices || []).filter(d => d.id && !d.is_restricted);
export const now = () => api('GET', '/me/player');
const dq = d => (d ? '?device_id=' + encodeURIComponent(d) : '');
export const start = (link, d) => api('PUT', '/me/player/play' + dq(d), link ? (link.kind === 'track' || link.kind === 'episode' ? { uris: [link.uri] } : { context_uri: link.uri }) : undefined);
export const pause = () => api('PUT', '/me/player/pause');
export const next = () => api('POST', '/me/player/next');
export const prev = () => api('POST', '/me/player/previous');
export const transfer = d => api('PUT', '/me/player', { device_ids: [d], play: true });

/* ---------- finestre ---------- */
export async function openConnect() {
  await ask({
    title: 'Collega Spotify', cls: 'wide', html: `<p class="muted">Serve Spotify Premium. L'app la crei tu, una volta sola, sul sito di Spotify.</p><ol class="steps">
      <li>Apri il <a href="https://developer.spotify.com/dashboard" target="_blank" rel="noopener">pannello sviluppatori</a>, accedi e scegli <b>Create app</b>. Nome e descrizione sono liberi.</li>
      <li>In <b>Redirect URIs</b> aggiungi esattamente questo indirizzo:<span class="copy"><code>${esc(redirectUri())}</code><button type="button" class="btn small" data-copy>Copia</button></span></li>
      <li>Spunta <b>Web API</b> e <b>Web Playback SDK</b>, poi salva.</li><li>Copia il <b>Client ID</b> qui sotto. Il "Client secret" non serve: non incollarlo.</li></ol>
      <label>Client ID<input name="id" required autocapitalize="off" autocomplete="off" spellcheck="false" value="${esc(S.music.spId)}"></label>
      <details><summary>L'accesso è finito in un altro browser?</summary><label>Incolla qui l'indirizzo di ritorno<input name="back" autocapitalize="off" autocomplete="off" spellcheck="false"></label></details><div class="error" role="alert" hidden></div>`,
    actions: [{ label: 'Annulla', value: null }, { label: 'Accedi con Spotify', submit: true, primary: true }],
    setup(m, close) {
      const f = m.querySelector('form'), err = m.querySelector('.error');
      m.querySelector('[data-copy]').onclick = e => navigator.clipboard?.writeText(redirectUri()).then(() => { e.target.textContent = 'Copiato'; });
      f.onsubmit = async e => {
        e.preventDefault(); const v = Object.fromEntries(new FormData(f)); err.hidden = true;
        try {
          if (v.back.trim()) { await finish(v.back.trim()); return close('ok'); }
          const id = v.id.trim(); if (!/^[0-9a-zA-Z]{32}$/.test(id)) throw new SpError('Il Client ID ha 32 caratteri, lettere e numeri.');
          S.music.spId = id; save(); await login(id);
        } catch (x) { err.hidden = false; err.textContent = x.message; }
      };
    },
  });
}
export async function openPlaylists(play) {
  let all = [], path = '/me/playlists?limit=50';
  try { for (let i = 0; path && i < 6; i++) { const j = await api('GET', path); all.push(...(j.items || []).filter(Boolean)); path = j.next ? j.next.replace(API, '') : null; } }
  catch (e) { return toast({ text: e.message, ms: 9000 }); }
  const cat = { studio: 'Studio', pausa: 'Pausa', natale: 'Natale' }[S.music.cat], url = p => `https://open.spotify.com/playlist/${p.id}`;
  await ask({
    title: 'Le mie playlist', cls: 'wide', html: all.length ? `<p class="muted">Il più salva la playlist nel gruppo ${cat}.</p><ul class="list">${all.map((p, i) => `<li><button type="button" class="fav" data-p="${i}"><svg class="i"><use href="#i-play"/></svg><span>${esc(p.name)}</span></button><button type="button" class="icon" data-s="${i}" aria-label="Salva ${esc(p.name)}"><svg class="i"><use href="#i-plus"/></svg></button></li>`).join('')}</ul>` : '<p>Nel tuo account non ci sono playlist.</p>',
    setup(m, close) {
      m.querySelector('.modal-body').onclick = e => {
        const b = e.target.closest('[data-p],[data-s]'); if (!b) return; const p = all[b.dataset.p ?? b.dataset.s];
        if (b.dataset.p) { play(url(p), p.name); return close(null); }
        if (!S.music.favs.some(f => f.url === url(p) && f.cat === S.music.cat)) { S.music.favs.push({ id: uid(), name: p.name, url: url(p), cat: S.music.cat }); commit('music'); }
        b.innerHTML = '<svg class="i"><use href="#i-check"/></svg>'; b.disabled = true;
      };
    },
  });
}
export const panel = () => (tok ? `<div class="head"><p>Spotify collegato${tok.name ? ` come ${esc(tok.name)}` : ''}</p></div><div class="row"><button class="btn grow" data-sp="list">Le mie playlist</button><button class="btn grow" data-sp="off">Scollega</button></div>`
  : '<p class="muted">Con il tuo account Premium ascolti i brani interi e, su iPhone, la musica continua nell\'app Spotify anche a schermo bloccato.</p><button class="btn" data-sp="on">Collega Spotify</button>');
