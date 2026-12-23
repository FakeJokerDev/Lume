// Calendario Apple. Il browser non può parlare con iCloud: lo fa un'automazione nel repository privato dell'utente
// (calendario.yml), che lascia gli impegni in calendario.json. La password Apple non passa mai da qui.
import { S, on, emit, esc, hhmm } from './store.js';
import { ask, toast } from './ui.js';
import * as sync from './sync.js';

const KEY = 'lume.calendario', FILE = '/contents/calendario.json';
const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
let data = read(KEY), etag = null, asked = 0, sending = false, warned = '';
let byDay = null;
export const active = () => !!data && sync.connected();
export const info = () => data;
export function eventsOf(k) {
  if (!active()) return [];
  if (!byDay) { byDay = {}; for (const [d, a, z, t] of data.impegni) (byDay[d] ||= []).push({ from: a, to: z, title: t }); }
  return byDay[k] || [];
}
// Firma di ciò che deve finire nel calendario: chiedo un aggiornamento solo se cambia davvero.
const sign = () => JSON.stringify([S.plan.blocks.map(b => [b.id, b.date, b.start, b.mins, b.title, b.task, b.subject, b.done]), S.exams.map(e => [e.id, e.date, e.name])]);
let last = sign(), dirty = localStorage.getItem(KEY + '.da-inviare') === '1';
const mark = v => { dirty = v; v ? localStorage.setItem(KEY + '.da-inviare', '1') : localStorage.removeItem(KEY + '.da-inviare'); };
on('plan study', () => { const s = sign(); if (s !== last) { last = s; if (active()) mark(true); } });
on('all', () => { last = sign(); });

async function pull() {
  const r = await sync.call(FILE, { headers: { Accept: 'application/vnd.github.raw+json', ...(etag ? { 'If-None-Match': etag } : {}) } });
  if (!r.ok) return;
  const j = await r.json(); if (j?.v !== 1 || !Array.isArray(j.impegni)) return;
  etag = r.headers.get('etag');
  j.impegni = j.impegni.filter(x => Array.isArray(x) && /^\d{4}-\d\d-\d\d$/.test(x[0]) && (x[1] === null || (x[1] >= 0 && x[2] <= 1440 && x[1] <= x[2])));
  const fresh = JSON.stringify(j.impegni) !== JSON.stringify(data?.impegni), first = !data;
  data = j; byDay = null; localStorage.setItem(KEY, JSON.stringify(j));
  if (j.errore && j.errore !== warned) { warned = j.errore; if (!first) toast({ text: 'Calendario: ' + j.errore, ms: 9000 }); }
  if (!j.errore) warned = '';
  if (fresh || first) emit('calendar'); emit('sync');
}
async function request(keepalive = false) {
  asked = Date.now(); localStorage.setItem(KEY + '.chiesto', asked);
  const r = await sync.call('/dispatches', { method: 'POST', keepalive, headers: { 'Content-Type': 'application/json' }, body: '{"event_type":"calendario"}' });
  if (!r.ok) throw new Error(r.status); mark(false);
}
// Dopo ogni sincronizzazione riuscita: legge gli impegni e, se serve, chiede un aggiornamento.
// Minimo 5 minuti tra due richieste, per restare nei minuti gratuiti di GitHub.
export async function tick() {
  if (sending || !sync.connected()) return; sending = true;
  try {
    await pull(); asked = +localStorage.getItem(KEY + '.chiesto') || 0; const gap = Date.now() - asked;
    if (data && ((dirty && gap > 3e5) || (Date.now() - data.at > 18e5 && gap > 18e5))) await request();
  } catch { /* riprova al prossimo giro */ } finally { sending = false; }
}
export function forget() { data = null; byDay = null; etag = null; mark(false); localStorage.removeItem(KEY); localStorage.removeItem(KEY + '.chiesto'); emit('calendar'); }

/* ---------- impostazioni ---------- */
export function html() {
  if (!sync.connected()) return '<p class="muted">Lume può leggere i tuoi impegni e scrivere il piano nel calendario di iPhone, iPad e Mac, da solo. Prima collega i dispositivi qui sopra.</p>';
  if (!data) return '<p class="muted">Lume legge i tuoi impegni e scrive il piano nel calendario di iPhone, iPad e Mac, da solo, anche ad app chiusa.</p><button class="btn primary" data-a="cal-setup">Collega Calendario Apple</button>';
  const d = new Date(data.at), when = (d.toDateString() === new Date().toDateString() ? 'alle ' : `il ${d.toLocaleDateString('it-IT', { day: 'numeric', month: 'long' })} alle `) + hhmm(data.at);
  return `<p class="${data.errore ? 'bad' : ''}">${data.errore ? esc(data.errore) : `Aggiornato ${when}.`}</p>${(data.note || []).map(n => `<p class="muted">${esc(n)}</p>`).join('')}
    <p class="muted">Si aggiorna circa ogni ora, e pochi minuti dopo ogni modifica al piano.</p><div class="row"><button class="btn grow" data-a="cal-now">Aggiorna ora</button><button class="btn grow" data-a="cal-setup">Rivedi i passaggi</button></div>`;
}
// Chiede l'aggiornamento e aspetta il risultato, al massimo 3 minuti.
export async function refresh(say = () => {}) {
  const old = data?.at || 0; say('Richiesta inviata. Di solito serve meno di un minuto…');
  try { await request(); } catch (e) { mark(true); throw new Error(e.message === '403' || e.message === '404' ? 'GitHub non accetta la richiesta: il token deve avere "Contents: Read and write".' : 'GitHub non raggiungibile. Riprova.'); }
  for (let i = 0; i < 36; i++) {
    await new Promise(r => setTimeout(r, 5000)); if (!sync.connected()) return;
    await pull().catch(() => {});
    if ((data?.at || 0) > old) { if (data.errore) throw new Error(data.errore); return; }
  }
  throw new Error('Nessuna risposta. Controlla il file del passaggio 4 e la pagina Actions del repository.');
}
export async function openSetup() {
  const { owner, repo } = sync.account(), base = `https://github.com/${owner}/${repo}`, secret = `${base}/settings/secrets/actions/new`;
  let yml = '', branch = 'main';
  try {
    yml = await (await fetch('calendario.yml')).text(); const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (/^[\w+/-]+$/.test(tz)) yml = yml.replace("TZ: 'Europe/Rome'", `TZ: '${tz}'`);
    branch = (await (await sync.call('')).json()).default_branch || 'main';
  } catch { /* offline: restano i valori comuni */ }
  if (!yml.startsWith('# Lume')) return toast({ text: 'File dell\'automazione non disponibile. Controlla la rete e riprova.' });
  const a = (h, t) => `<a href="${esc(h)}" target="_blank" rel="noopener">${t}</a>`, code = t => `<span class="copy"><code>${t}</code><button type="button" class="btn small" data-copy="${t}">Copia</button></span>`;
  await ask({
    title: 'Collega Calendario Apple', cls: 'wide', html: `<p class="muted">Si fa una volta sola, meglio dal computer. La password resta nei segreti del tuo repository: Lume non la vede.</p><ol class="steps">
      <li>Nell'app Calendario crea un calendario <b>iCloud</b> chiamato <b>Lume</b>.</li>
      <li>Su ${a('https://account.apple.com', 'account.apple.com')}, in "Accesso e sicurezza", crea una <b>password specifica per le app</b>.</li>
      <li>${a(secret, 'Aggiungi due segreti')} nel repository, uno alla volta:${code('ICLOUD_UTENTE')}l'email del tuo Account Apple${code('ICLOUD_PASSWORD')}la password appena creata, non quella principale</li>
      <li><button type="button" class="btn small" data-yml>Copia l'automazione</button> poi ${a(`${base}/new/${encodeURIComponent(branch)}?filename=.github/workflows/calendario.yml`, 'apri il nuovo file')}, incolla e premi <b>Commit changes</b>.</li>
      <li>Torna qui e premi Verifica.</li></ol>
      <details><summary>Hai impegni su Google Calendar?</summary><p class="muted">In Google Calendar, dal computer: impostazioni del calendario, "Integra calendario", copia l'<b>indirizzo segreto in formato iCal</b>. Aggiungilo come altro segreto; per più calendari, uno per riga.</p>${code('GOOGLE_ICAL')}</details>
      <div class="error" role="alert" hidden></div>`,
    actions: [{ label: 'Chiudi', value: null }, { label: 'Verifica', submit: true, primary: true }],
    setup(m, close) {
      const err = m.querySelector('.error'), b = m.querySelector('.primary'), show = t => { err.hidden = false; err.textContent = t; err.scrollIntoView({ block: 'nearest' }); };
      m.addEventListener('click', e => { const c = e.target.closest('[data-copy],[data-yml]'); if (c) navigator.clipboard?.writeText(c.dataset.copy || yml).then(() => { c.textContent = 'Copiato'; }, () => show('Il browser non permette di copiare.')); });
      m.querySelector('form').onsubmit = async e => {
        e.preventDefault(); if (b.disabled) return; b.disabled = true; b.textContent = 'Verifico…';
        try { await refresh(show); if (m.open) { close('ok'); toast({ text: 'Calendario collegato.' }); } } catch (x) { show(x.message); }
        b.disabled = false; b.textContent = 'Verifica';
      };
    },
  });
}
