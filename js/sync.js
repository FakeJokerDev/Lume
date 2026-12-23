// Sincronizzazione tra dispositivi: un solo file in un repository GitHub privato dell'utente.
import { S, shared, absorb, canon, on, emit, esc, hhmm } from './store.js';
import { setGate } from './timer.js';
import { ask, toast } from './ui.js';

const CFG = 'lume.sync', FILE = 'lume.json', API = 'https://api.github.com/repos/';
let cfg = null, sha = null, etag = null, remote = '', busy = null, again = false, pushT = 0, pollT = 0, failed = false;
export const state = { status: 'off', at: 0, msg: '' };
try { cfg = JSON.parse(localStorage.getItem(CFG)); } catch { /* assente */ }
export const connected = () => !!cfg;
export const account = () => cfg;

class SyncError extends Error { constructor(m, fatal) { super(m); this.fatal = fatal; } }
function set(status, msg = '') { Object.assign(state, { status, msg }); if (status === 'ok') state.at = Date.now(); emit('sync'); }

const enc = t => { const b = new TextEncoder().encode(t); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); };
const dec = t => new TextDecoder().decode(Uint8Array.from(atob(t.replace(/\s/g, '')), c => c.charCodeAt(0)));

export async function call(path, opt = {}, c = cfg) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 15000);
  try {
    // Solo intestazioni ammesse dal CORS di GitHub.
    return await fetch(`${API}${c.owner}/${c.repo}${path}`, { cache: 'no-store', signal: ctl.signal, ...opt, headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${c.token}`, ...opt.headers } });
  } catch { throw new SyncError('Rete assente o GitHub non raggiungibile. Riprovo da sola.'); }
  finally { clearTimeout(t); }
}
function explain(r) {
  if (r.status === 401) return new SyncError('Il token GitHub non è valido oppure è scaduto. Creane uno nuovo e ricollega.', true);
  if (r.headers.get('x-ratelimit-remaining') === '0' || r.status === 429) return new SyncError('Troppe richieste a GitHub: riprovo più tardi.');
  if (r.status === 403) return new SyncError('Il token non ha il permesso di scrivere: serve "Contents: Read and write" su questo repository.', true);
  if (r.status === 404) return new SyncError('Repository non trovato: controlla i nomi e che il token lo includa.', true);
  return new SyncError(`GitHub ha risposto con un errore (${r.status}). Riprovo da sola.`);
}
async function pull() {
  const r = await call(`/contents/${FILE}`, { headers: etag ? { 'If-None-Match': etag } : {} });
  if (r.status === 304) return;
  if (r.status === 404) { // file non ancora creato, oppure repository sparito
    const x = await call(''); if (!x.ok) throw explain(x);
    sha = null; remote = ''; return;
  }
  if (!r.ok) throw explain(r);
  const j = await r.json(); let text = j.content && j.encoding === 'base64' ? dec(j.content) : '';
  if (!text) { // oltre 1 MB GitHub manda il contenuto solo in formato grezzo
    const raw = await call(`/contents/${FILE}`, { headers: { Accept: 'application/vnd.github.raw+json' } }); if (!raw.ok) throw explain(raw);
    text = await raw.text();
  }
  let data; try { data = JSON.parse(text); absorb(data); } catch { throw new SyncError('Il file lume.json nel repository è danneggiato: non lo tocco. Ripristina una versione precedente da GitHub.', true); }
  sha = j.sha; etag = r.headers.get('etag'); remote = canon(data);
}
// GitHub accetta la scrittura solo se conosco l'ultima versione: se un altro dispositivo è arrivato prima, rileggo e unisco.
async function push(keepalive = false) {
  const data = shared(), c = canon(data); if (c === remote) return true;
  const body = JSON.stringify({ message: 'Lume', content: enc(JSON.stringify(data)), ...(sha ? { sha } : {}) });
  const r = await call(`/contents/${FILE}`, { method: 'PUT', body, keepalive: keepalive && body.length < 6e4, headers: { 'Content-Type': 'application/json' } });
  if (r.status === 409 || r.status === 422) { etag = null; return false; }
  if (!r.ok) throw explain(r);
  sha = (await r.json()).content.sha; etag = null; remote = c; return true;
}
let touching = false; // non cambio la pagina sotto il dito di chi la sta usando
addEventListener('pointerdown', () => { touching = true; }, true);
for (const e of ['pointerup', 'pointercancel']) addEventListener(e, () => { touching = false; }, true);

export function sync() {
  if (!cfg) return Promise.resolve(false);
  if (busy) { again = true; return busy; }
  if (!navigator.onLine) { set('wait', 'Sei offline: sincronizzo appena torna la rete.'); return Promise.resolve(false); }
  const mine = cfg;
  busy = (async () => {
    if (state.status !== 'ok') set('busy');
    try {
      for (let i = 0; touching && i < 30; i++) await new Promise(r => setTimeout(r, 100));
      for (let i = 0; ; i++) {
        await pull(); if (cfg !== mine) return false;
        if (await push()) break;
        if (i >= 5) throw new SyncError('Un altro dispositivo sta scrivendo: riprovo tra poco.');
        await new Promise(r => setTimeout(r, 400 * 2 ** i * (.5 + Math.random())));
      }
      failed = false; set('ok'); emit('synced'); return true;
    } catch (e) {
      if (cfg !== mine) return false;
      set('error', e instanceof SyncError ? e.message : 'Sincronizzazione non riuscita. Riprovo da sola.');
      if (e.fatal && !failed) { failed = true; toast({ text: e.message, ms: 12000 }); }
      return false;
    }
  })().finally(() => { busy = null; if (again) { again = false; later(1500); } });
  return busy;
}
const later = ms => { clearTimeout(pushT); pushT = setTimeout(sync, ms); };
let edited = 0;
on('saved', () => { if (cfg) { edited = Date.now(); later(2000); } });
function poll() {
  clearTimeout(pollT); if (!cfg) return;
  const lively = S.timer.status !== 'idle' || Date.now() - edited < 3e5;
  pollT = setTimeout(async () => { if (!document.hidden && !failed) await sync(); poll(); }, lively ? 15000 : 45000);
}
addEventListener('online', () => sync());
document.addEventListener('visibilitychange', () => {
  if (!cfg) return;
  if (!document.hidden) { sync(); poll(); }
  else if (!busy && canon(shared()) !== remote && navigator.onLine) { clearTimeout(pushT); push(true).catch(() => {}); } // ultima occasione prima che iOS metta in pausa l'app
});
// Al ritorno da una lunga pausa il timer aspetta al massimo 4 secondi la versione degli altri dispositivi.
const armGate = () => setGate(cfg ? () => Promise.race([sync(), new Promise(r => setTimeout(r, 4000))]) : null);

/* ---------- collegamento ---------- */
export const code = () => 'lume1.' + enc(JSON.stringify([cfg.owner, cfg.repo, cfg.token]));
function fromCode(t) { try { const [owner, repo, token] = JSON.parse(dec(t.trim().slice(6))); return { owner, repo, token }; } catch { throw new SyncError('Il codice di collegamento è incompleto. Copialo di nuovo per intero.'); } }
export async function connect(c) {
  c = { owner: String(c.owner || '').trim().replace(/^@/, ''), repo: String(c.repo || '').trim(), token: String(c.token || '').trim() };
  if (!/^[\w-]{1,39}$/.test(c.owner)) throw new SyncError('Controlla il nome utente GitHub.');
  if (!/^[\w.-]{1,100}$/.test(c.repo)) throw new SyncError('Controlla il nome del repository.');
  if (!/^[\w-]{20,300}$/.test(c.token)) throw new SyncError('Il token non sembra completo. Di solito inizia con github_pat_.');
  const r = await call('', {}, c); if (!r.ok) throw explain(r);
  const j = await r.json();
  if (!j.private) throw new SyncError('Questo repository è pubblico: chiunque vedrebbe i tuoi dati. Usane uno privato, diverso da quello dell\'app.');
  cfg = c; sha = etag = null; remote = ''; failed = false;
  localStorage.setItem(CFG, JSON.stringify(c)); armGate();
  if (!await sync()) { const m = state.msg; if (failed) disconnect(); throw new SyncError(m || 'Non riesco a sincronizzare.'); }
  poll();
}
export function disconnect() {
  cfg = null; clearTimeout(pushT); clearTimeout(pollT); localStorage.removeItem(CFG); armGate(); emit('unlinked'); set('off');
}
export async function openSetup() {
  const link = (h, t) => `<a href="${h}" target="_blank" rel="noopener">${t}</a>`;
  await ask({
    title: 'Collega i tuoi dispositivi', cls: 'wide', html: `
    <section><h3>Hai già collegato un altro dispositivo?</h3><p class="muted">Lì apri Impostazioni e copia il codice di collegamento, poi incollalo qui.</p>
      <label>Codice di collegamento<input name="code" autocapitalize="off" autocomplete="off" spellcheck="false" placeholder="lume1."></label></section>
    <section><h3>È il primo?</h3><ol class="steps">
      <li>${link('https://github.com/new?name=lume-dati&visibility=private', 'Crea un repository privato')} chiamato <b>lume-dati</b>.</li>
      <li>${link('https://github.com/settings/personal-access-tokens/new?name=Lume&description=Sincronizzazione+di+Lume&expires_in=366&contents=write', 'Crea un token')}. In "Repository access" scegli <b>Only select repositories</b> e solo <b>lume-dati</b>. Il permesso deve essere <b>Contents: Read and write</b>.</li>
      <li>Copia i dati qui sotto.</li></ol>
      <div class="grid2"><label>Nome utente GitHub<input name="owner" autocapitalize="off" autocomplete="off" spellcheck="false"></label><label>Repository<input name="repo" value="lume-dati" autocapitalize="off" autocomplete="off" spellcheck="false"></label></div>
      <label>Token<input name="token" type="password" autocomplete="off" placeholder="github_pat_"></label></section>
    <div class="error" role="alert" hidden></div>`,
    actions: [{ label: 'Annulla', value: null }, { label: 'Collega', submit: true, primary: true }],
    setup(m, close) {
      const f = m.querySelector('form'), err = m.querySelector('.error'), b = m.querySelector('.primary');
      f.onsubmit = async e => {
        e.preventDefault(); if (b.disabled) return; err.hidden = true; b.disabled = true; b.textContent = 'Collego…';
        const v = Object.fromEntries(new FormData(f));
        try { await connect(v.code.trim() ? fromCode(v.code) : v); close('ok'); toast({ text: 'Dispositivo collegato. I dati sono sincronizzati.' }); }
        catch (x) { err.hidden = false; err.textContent = x.message; err.scrollIntoView({ block: 'nearest' }); }
        b.disabled = false; b.textContent = 'Collega';
      };
    },
  });
}
export const html = () => (!cfg ? `<p class="muted">Materie, attività, piano, statistiche, playlist e timer uguali su iPhone, iPad e PC. I dati passano da un tuo repository GitHub privato, senza altri server.</p><button class="btn primary" data-a="sync-setup">Collega i dispositivi</button>`
  : `<p id="sync-line" class="${state.status === 'error' ? 'bad' : ''}">${line()}</p><p class="muted">Repository ${esc(cfg.owner)}/${esc(cfg.repo)}. Tema, volumi e notifiche restano diversi su ogni dispositivo.</p>
    <div class="row"><button class="btn grow" data-a="sync-now">Sincronizza ora</button><button class="btn grow" data-a="sync-code">Copia codice di collegamento</button></div>
    <p class="muted">Il codice contiene il token: trattalo come una password e incollalo solo nei tuoi dispositivi.</p><button class="btn danger" data-a="sync-off">Scollega questo dispositivo</button>`);
const line = () => (state.status === 'ok' ? `Sincronizzato alle ${hhmm(state.at)}.` : state.status === 'busy' ? 'Sincronizzo…' : esc(state.msg || 'In attesa.'));
export function init() { armGate(); if (cfg) { sync(); poll(); } }
