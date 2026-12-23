// Stato dell'app: salvataggio in localStorage, date, registro di studio.
export const KEY = 'lume.dati';
const BACKUP = 'lume.backup';

/* ---------- date ---------- */
const p2 = n => String(n).padStart(2, '0');
export const dayKey = (d = new Date()) => {
  d = d instanceof Date ? d : new Date(d);
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
};
export const parseDay = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
export const daysBetween = (a, b) =>
  Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 864e5);
export const hhmm = t => new Date(t).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
export const minLabel = min => {
  min = Math.floor(min);
  if (min < 60) return `${min} min`;
  const m = min % 60;
  return m ? `${Math.floor(min / 60)} h ${m} min` : `${Math.floor(min / 60)} h`;
};
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- valori iniziali ---------- */
export const PRESETS = [
  { id: '25', label: '25/5', studio: 25, pausa: 5, lunga: 15 },
  { id: '50', label: '50/10', studio: 50, pausa: 10, lunga: 20 },
  { id: '90', label: '90/20', studio: 90, pausa: 20, lunga: 30 },
];
export const SOUNDS = ['pioggia', 'vento', 'marrone', 'camino', 'inverno'];
export const THEMES = ['nero', 'chiaro', 'notte', 'foresta', 'natale'];
export const CATS = ['studio', 'pausa', 'natale'];
export const PALETTE = ['#D9634C', '#D99A3D', '#8FA83B', '#3E9E78', '#3C93B8', '#6B7FD7', '#A56CC1', '#C75D8E'];

const defaults = () => ({
  v: 2, rev: 0,
  settings: {
    theme: 'nero', prevTheme: 'nero',
    preset: '25', studio: 25, pausa: 5, lunga: 15, ogni: 4, libero: 45,
    auto: false, sfx: true, sfxVol: 0.7, silenzioso: false, notifiche: false, wake: true,
    goal: 120, panel: true,
  },
  timer: { mode: 'pomodoro', phase: 'studio', status: 'idle', total: 25 * 6e4, left: 25 * 6e4, endAt: 0, segStart: 0, elapsed: 0, cycle: 0, day: dayKey(), sid: '', u: 0 },
  subjects: [], tasks: [], exams: [],
  current: { task: null, subject: null },
  // Registro: ogni tratto e ogni pomodoro ha come chiave l'istante di inizio. Se due dispositivi
  // registrano la stessa sessione scrivono la stessa chiave, quindi non viene mai contata due volte.
  seg: {},            // { inizio(base36): [ms, idMateria] }
  pom: {},            // { idSessione: [istante di fine, idAttività, idMateria] }
  old: {},            // giornate salvate dalla prima versione, già sommate per giorno
  plan: { blocks: [], cfg: { disp: [120, 120, 120, 120, 120, 180, 0], inizio: '15:00', fine: '23:00' } }, // disp: minuti da lunedì a domenica
  del: {}, meta: { set: 0, xm: 0, cur: 0, cfg: 0, sp: 0 }, // cancellazioni e date di modifica, per la sincronizzazione
  music: { favs: [], last: null, cat: 'studio', spId: '' },
  ambient: { vol: 0.8, mix: { pioggia: 0, vento: 0, marrone: 0, camino: 0, inverno: 0 } },
  xmas: { asked: '', snow: 0.5, opened: {}, feste: {}, ritmo: { on: false, goal: 50 }, rest: [], proposito: '' },
  seen: { ios: false },
});

/* ---------- validazione (serve per l'importazione) ---------- */
const num = (v, a, b, d) => (typeof v === 'number' && isFinite(v) ? Math.min(b, Math.max(a, v)) : d);
const str = (v, max = 120, d = '') => (typeof v === 'string' ? v.slice(0, max) : d);
const bool = (v, d) => (typeof v === 'boolean' ? v : d);
const oneOf = (v, l, d) => (l.includes(v) ? v : d);
const arr = v => (Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []);
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
const isDay = v => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && dayKey(parseDay(v)) === v;
const isTime = v => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const isKey = v => /^[0-9a-z]{6,10}$/.test(v);
const U = x => num(x.u, 0, 1e14, 1);
export const hash = t => { let h = 5381; for (let i = 0; i < t.length; i++) h = (h * 33 ^ t.charCodeAt(i)) >>> 0; return h.toString(36); };
const isId = v => typeof v === 'string' && /^[\w-]{1,40}$/.test(v);

export function normalize(raw) {
  const s = defaults();
  if (!isObj(raw)) return s;
  s.rev = num(raw.rev, 0, 1e12, 0);
  const a = isObj(raw.settings) ? raw.settings : {}, b = s.settings;
  b.theme = oneOf(a.theme, THEMES, b.theme);
  b.prevTheme = oneOf(a.prevTheme, THEMES.slice(0, 4), 'nero');
  b.preset = oneOf(a.preset, ['25', '50', '90', 'mio'], b.preset);
  for (const [k, lo, hi] of [['studio', 1, 240], ['pausa', 1, 120], ['lunga', 1, 180], ['ogni', 2, 12], ['libero', 1, 480], ['goal', 5, 960]])
    b[k] = Math.round(num(a[k], lo, hi, b[k]));
  b.sfxVol = num(a.sfxVol, 0, 1, b.sfxVol);
  for (const k of ['auto', 'sfx', 'silenzioso', 'notifiche', 'wake', 'panel']) b[k] = bool(a[k], b[k]);

  s.subjects = arr(raw.subjects).filter(x => isId(x.id)).map(x => ({
    id: x.id, u: U(x), name: str(x.name, 60, 'Materia'), color: /^#[0-9a-f]{6}$/i.test(x.color) ? x.color : PALETTE[0],
  }));
  const subj = v => (s.subjects.some(x => x.id === v) ? v : null);
  s.tasks = arr(raw.tasks).filter(x => isId(x.id)).map(x => ({
    id: x.id, u: U(x), title: str(x.title, 140, 'Attività'), subject: subj(x.subject),
    est: Math.round(num(x.est, 1, 99, 1)), base: Math.round(num(x.base ?? x.done, -9999, 999, 0)), closed: bool(x.closed, false),
  }));
  s.exams = arr(raw.exams).filter(x => isId(x.id) && isDay(x.date)).map(x => ({ id: x.id, u: U(x), name: str(x.name, 80, 'Esame'), date: x.date, subject: subj(x.subject), ore: num(x.ore, 0, 999, 0), dal: isDay(x.dal) ? x.dal : dayKey() }));
  const c = isObj(raw.current) ? raw.current : {};
  s.current.task = s.tasks.some(t => t.id === c.task && !t.closed) ? c.task : null;
  s.current.subject = subj(c.subject);

  const dayMap = l => { const o = {}; for (const [k, e] of Object.entries(l)) {
    if (!isDay(k) || !isObj(e)) continue;
    const ms = {};
    if (isObj(e.ms)) for (const [id, v] of Object.entries(e.ms)) if (isId(id)) ms[id] = num(v, 0, 864e5, 0);
    o[k] = { ms, pom: Math.round(num(e.pom, 0, 500, 0)) };
  } return o; };
  if (isObj(raw.old)) for (const [id, l] of Object.entries(raw.old)) if (isId(id) && isObj(l)) s.old[id] = dayMap(l);
  if (isObj(raw.log)) { const l = dayMap(raw.log); if (Object.keys(l).length) s.old['v1-' + hash(JSON.stringify(l))] = l; }
  if (isObj(raw.seg)) for (const [k, e] of Object.entries(raw.seg)) if (isKey(k) && Array.isArray(e)) s.seg[k] = [Math.round(num(e[0], 0, 864e5 * 4, 0)), isId(e[1]) ? e[1] : '_'];
  if (isObj(raw.pom)) for (const [k, e] of Object.entries(raw.pom)) if (isKey(k) && Array.isArray(e)) s.pom[k] = [num(e[0], 0, 1e14, 0), isId(e[1]) ? e[1] : '_', isId(e[2]) ? e[2] : '_'];
  const pl = isObj(raw.plan) ? raw.plan : {};
  s.plan.blocks = arr(pl.blocks).filter(x => isId(x.id) && isDay(x.date)).map(x => ({
    id: x.id, u: U(x), date: x.date, start: isTime(x.start) ? x.start : '', mins: Math.round(num(x.mins, 5, 720, 25)), title: str(x.title, 140),
    subject: subj(x.subject), task: s.tasks.some(t => t.id === x.task) ? x.task : null, done: bool(x.done, false), auto: bool(x.auto, false),
  }));
  if (isObj(pl.cfg)) {
    if (Array.isArray(pl.cfg.disp) && pl.cfg.disp.length === 7) s.plan.cfg.disp = pl.cfg.disp.map(v => Math.round(num(v, 0, 960, 0)));
    if (isTime(pl.cfg.inizio)) s.plan.cfg.inizio = pl.cfg.inizio;
    if (isTime(pl.cfg.fine)) s.plan.cfg.fine = pl.cfg.fine;
  }
  if (isObj(raw.del)) for (const [k, v] of Object.entries(raw.del)) if (isId(k) && v > Date.now() - 180 * 864e5) s.del[k] = num(v, 0, 1e14, 0);
  const v1 = !(raw.v >= 2) && isObj(raw.settings) ? 1 : 0;
  for (const k in s.meta) s.meta[k] = num(raw.meta?.[k], 0, 1e14, v1);
  const m = isObj(raw.music) ? raw.music : {};
  s.music.favs = arr(m.favs).filter(f => isId(f.id)).map(f => ({ id: f.id, u: U(f), name: str(f.name, 80, 'Playlist'), url: str(f.url, 500), cat: oneOf(f.cat, CATS, 'studio') }));
  s.music.last = isObj(m.last) && typeof m.last.url === 'string' ? { url: str(m.last.url, 500), name: str(m.last.name, 80) } : null;
  s.music.cat = oneOf(m.cat, CATS, 'studio');
  s.music.spId = /^[0-9a-zA-Z]{32}$/.test(m.spId) ? m.spId : '';
  const am = isObj(raw.ambient) ? raw.ambient : {};
  s.ambient.vol = num(am.vol, 0, 1, 0.8);
  for (const k of SOUNDS) s.ambient.mix[k] = num(am.mix?.[k], 0, 1, 0);

  const x = isObj(raw.xmas) ? raw.xmas : {};
  s.xmas.asked = str(x.asked, 8);
  s.xmas.snow = num(x.snow, 0, 1, 0.5);
  s.xmas.proposito = str(x.proposito, 300);
  if (isObj(x.ritmo)) s.xmas.ritmo = { on: bool(x.ritmo.on, false), goal: Math.round(num(x.ritmo.goal, 5, 960, 50)) };
  s.xmas.rest = (Array.isArray(x.rest) ? x.rest : []).filter(isDay);
  for (const f of ['opened', 'feste']) if (isObj(x[f])) for (const [y, o] of Object.entries(x[f])) {
    if (!/^\d{4}$/.test(y) || !isObj(o)) continue;
    s.xmas[f][y] = {};
    for (const [n, d] of Object.entries(o)) if (/^\d{1,2}$/.test(n) && isDay(d)) s.xmas[f][y][n] = d;
  }
  s.seen.ios = bool(raw.seen?.ios, false);

  const t = isObj(raw.timer) ? raw.timer : {}, T = s.timer;
  T.mode = oneOf(t.mode, ['pomodoro', 'libero', 'cronometro'], T.mode);
  T.phase = T.mode === 'pomodoro' ? oneOf(t.phase, ['studio', 'pausa', 'lunga'], 'studio') : 'studio';
  T.status = oneOf(t.status, ['idle', 'running', 'paused'], 'idle');
  T.total = num(t.total, 6e4, 288e5, b.studio * 6e4);
  T.left = num(t.left, 0, T.total, T.total);
  T.endAt = num(t.endAt, 0, 1e14, 0);
  T.segStart = num(t.segStart, 0, 1e14, 0);
  T.elapsed = num(t.elapsed, 0, 1e10, 0);
  T.cycle = Math.round(num(t.cycle, 0, 12, 0));
  T.day = isDay(t.day) ? t.day : dayKey();
  T.sid = isKey(t.sid) ? t.sid : '';
  T.u = num(t.u, 0, 1e14, 0);
  if (T.status !== 'idle' && !T.sid) T.sid = (T.segStart || Date.now()).toString(36);
  if (T.status === 'running' && (!T.segStart || (T.mode !== 'cronometro' && !T.endAt))) T.status = 'idle';
  return s;
}

/* ---------- eventi ---------- */
const subs = {};
export const on = (ev, fn) => { for (const e of ev.split(' ')) (subs[e] ||= []).push(fn); };
export const emit = (ev, data) => { for (const fn of subs[ev] || []) fn(data); };

/* ---------- lettura e scrittura ---------- */
function read() {
  try { const r = localStorage.getItem(KEY); return r ? JSON.parse(r) : null; } catch { return null; }
}
export let S = normalize(read());

/* ---------- date di modifica ---------- */
// A ogni salvataggio confronto con la fotografia precedente: chi è cambiato prende la data di adesso,
// chi è sparito lascia un segno di cancellazione. Così la sincronizzazione unisce voce per voce.
const LISTS = { subjects: () => S.subjects, tasks: () => S.tasks, exams: () => S.exams, favs: () => S.music.favs, blocks: () => S.plan.blocks };
const SHARED = ['preset', 'studio', 'pausa', 'lunga', 'ogni', 'libero', 'auto', 'goal'];
const GROUPS = {
  set: () => Object.fromEntries(SHARED.map(k => [k, S.settings[k]])),
  xm: () => ({ ritmo: S.xmas.ritmo, rest: S.xmas.rest, proposito: S.xmas.proposito }),
  cur: () => S.current, cfg: () => S.plan.cfg, sp: () => ({ spId: S.music.spId }),
};
const bare = x => JSON.stringify({ ...x, u: 0 });
let snap;
function photo() {
  snap = { items: new Map(), groups: {} };
  for (const l of Object.values(LISTS)) for (const x of l()) snap.items.set(x.id, bare(x));
  for (const k in GROUPS) snap.groups[k] = JSON.stringify(GROUPS[k]());
}
function stamp() {
  const now = Date.now(), old = snap, seen = new Set();
  for (const l of Object.values(LISTS)) for (const x of l()) { seen.add(x.id); if (old.items.get(x.id) !== bare(x)) { x.u = now; delete S.del[x.id]; } }
  for (const id of old.items.keys()) if (!seen.has(id)) S.del[id] = now;
  for (const k in GROUPS) if (old.groups[k] !== JSON.stringify(GROUPS[k]())) S.meta[k] = now;
  photo();
}
photo();

let idx = null; // totali per giorno, ricalcolati solo quando cambia qualcosa
function write() {
  idx = null; S.rev++;
  try { localStorage.setItem(KEY, JSON.stringify(S)); }
  catch { emit('toast', { text: 'Non riesco a salvare: memoria del browser piena o bloccata. Esporta i dati dalle impostazioni.' }); }
}
export function save() { stamp(); write(); emit('saved'); }
export function commit(...events) { save(); for (const e of events) emit(e); }

// Se l'app è aperta in due schede, vince sempre l'ultima scrittura e l'altra si allinea.
export function syncFromDisk() {
  const r = read();
  if (r && r.rev > S.rev) { S = normalize(r); idx = null; photo(); emit('all'); return true; }
  return false;
}
addEventListener('storage', e => { if (e.key === KEY) syncFromDisk(); });

export const exportJSON = () => JSON.stringify({ app: 'lume', esportato: new Date().toISOString(), dati: S }, null, 2);
export function parseImport(text) {
  let j; try { j = JSON.parse(text); } catch { throw new Error('Il file non è un JSON valido.'); }
  if (!isObj(j) || j.app !== 'lume' || !isObj(j.dati)) throw new Error('Questo file non è un\'esportazione di Lume.');
  return normalize(j.dati);
}
// Sostituisce i dati ma non il timer in corso, che appartiene a questo dispositivo.
export function replaceAll(next, { keepTimer = true, quiet = false } = {}) {
  try { localStorage.setItem(BACKUP, JSON.stringify(S)); } catch { /* il backup è facoltativo */ }
  const { rev, timer } = S; S = next; S.rev = rev; if (keepTimer) S.timer = timer;
  if (quiet) { photo(); write(); } else save();
  emit('all');
}
export function restoreBackup() {
  const r = localStorage.getItem(BACKUP); if (r) replaceAll(normalize(JSON.parse(r)));
}
export function wipe() { replaceAll(defaults(), { keepTimer: false, quiet: true }); }

/* ---------- fusione tra dispositivi ---------- */
const stable = v => (Array.isArray(v) ? '[' + v.map(stable).join() + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + stable(v[k])).join() + '}' : JSON.stringify(v));
export function shared() {
  const o = { v: 2, del: S.del, seg: S.seg, pom: S.pom, old: S.old, timer: S.timer, meta: S.meta, opened: S.xmas.opened, feste: S.xmas.feste };
  for (const k in LISTS) o[k] = LISTS[k]();
  for (const k in GROUPS) o[k] = GROUPS[k]();
  return JSON.parse(JSON.stringify(o));
}
export const canon = sh => { const o = { ...sh }; for (const k in LISTS) o[k] = [...(o[k] || [])].sort((a, b) => (a.id < b.id ? -1 : 1)); return stable(o); };
// Vince la modifica più recente; a parità di data una regola fissa, uguale su tutti i dispositivi.
const newer = (a, b, ua = a?.u, ub = b?.u) => (!a ? b : !b ? a : ua !== ub ? ((ua || 0) > (ub || 0) ? a : b) : stable(a) >= stable(b) ? a : b);
export function mergeShared(a, b) {
  const o = { v: 2, del: { ...a.del }, seg: { ...a.seg }, pom: { ...a.pom }, old: { ...a.old }, meta: {}, timer: newer(a.timer, b.timer), opened: {}, feste: {} };
  for (const [k, v] of Object.entries(b.del || {})) o.del[k] = Math.max(o.del[k] || 0, v);
  for (const f of ['seg', 'pom']) for (const [k, v] of Object.entries(b[f] || {})) { const m = o[f][k]; o[f][k] = !m || v[0] > m[0] || (v[0] === m[0] && stable(v) > stable(m)) ? v : m; }
  for (const [k, v] of Object.entries(b.old || {})) o.old[k] ||= v;
  for (const f of ['opened', 'feste']) for (const src of [a[f], b[f]]) for (const [y, m] of Object.entries(src || {})) for (const [n, d] of Object.entries(m)) { const t = (o[f][y] ||= {}); if (!t[n] || d < t[n]) t[n] = d; }
  for (const k in LISTS) {
    const m = new Map(); for (const x of [...(a[k] || []), ...(b[k] || [])]) m.set(x.id, newer(m.get(x.id), x));
    o[k] = [...m.values()].filter(x => !((o.del[x.id] || 0) >= x.u));
  }
  for (const l of Object.keys(LISTS)) for (const x of o[l]) delete o.del[x.id];
  for (const k in GROUPS) { const ua = a.meta?.[k] || 0, ub = b.meta?.[k] || 0; o[k] = newer(a[k], b[k], ua, ub); o.meta[k] = Math.max(ua, ub); }
  return o;
}
// Applica i dati ricevuti; restituisce true se il dispositivo remoto va aggiornato.
export function absorb(remote) {
  if (!isObj(remote) || remote.v !== 2) throw new Error('formato');
  const before = canon(shared()), m = mergeShared(shared(), remote);
  if (canon(m) !== before) {
    const next = normalize({
      ...S, subjects: m.subjects, tasks: m.tasks, exams: m.exams, current: m.cur, timer: m.timer, seg: m.seg, pom: m.pom, old: m.old, del: m.del, meta: m.meta,
      plan: { blocks: m.blocks, cfg: m.cfg }, settings: { ...S.settings, ...m.set }, music: { ...S.music, favs: m.favs, spId: m.sp?.spId },
      xmas: { ...S.xmas, ...m.xm, opened: m.opened, feste: m.feste },
    });
    S = next; photo();
    if (canon(shared()) !== before) { write(); emit('all'); }
  }
  return canon(shared()) !== canon(remote);
}

/* ---------- registro ---------- */
export function credit(from, to, subject) {
  if (to - from < 1000) return;
  const k = Math.round(from).toString(36), v = [Math.round(to - from), subject || '_'];
  if (!S.seg[k] || S.seg[k][0] < v[0]) S.seg[k] = v;
}
export function addPom(sid, at, task, subject) { S.pom[sid] ||= [at, task || '_', subject || '_']; }
export function totals(src = S) {
  if (idx && src === S) return idx;
  const out = {}, day = k => (out[k] ||= { ms: {}, pom: 0 });
  for (const l of Object.values(src.old)) for (const [k, e] of Object.entries(l)) { const d = day(k); d.pom += e.pom; for (const id in e.ms) d.ms[id] = (d.ms[id] || 0) + e.ms[id]; }
  let end = 0;
  for (let [from, [ms, id]] of Object.entries(src.seg).map(([k, v]) => [parseInt(k, 36), v]).sort((a, b) => a[0] - b[0])) {
    const to = from + ms; from = Math.max(from, end); end = Math.max(end, to); // tratti sovrapposti: il tempo conta una volta sola
    while (from < to) { const d = new Date(from), stop = Math.min(to, addDays(d, 1).getTime()), e = day(dayKey(d)); e.ms[id] = (e.ms[id] || 0) + stop - from; from = stop; }
  }
  for (const [at] of Object.values(src.pom)) day(dayKey(at)).pom++;
  if (src === S) idx = out;
  return out;
}
export const poms = k => totals()[k]?.pom || 0;
export const doneOf = t => Math.max(0, t.base + Object.values(S.pom).filter(p => p[1] === t.id).length);

const studying = () => S.timer.status === 'running' && S.timer.phase === 'studio';
export const activeSubject = () => {
  const t = S.tasks.find(t => t.id === S.current.task);
  return (t ? t.subject : S.current.subject) || null;
};
// Minuti del giorno per materia, compreso il tratto ancora in corso.
export function dayBySubject(k) {
  const out = { ...(totals()[k]?.ms || {}) };
  if (studying()) {
    const T = S.timer, now = T.mode === 'cronometro' ? Date.now() : Math.min(Date.now(), T.endAt);
    const a = Math.max(T.segStart, parseDay(k).getTime()), z = Math.min(now, addDays(parseDay(k), 1).getTime());
    if (z > a) { const id = activeSubject() || '_'; out[id] = (out[id] || 0) + z - a; }
  }
  return out;
}
export const dayMs = k => Object.values(dayBySubject(k)).reduce((a, b) => a + b, 0);

/* ---------- stagione, obiettivo, serie ---------- */
// La stagione prende il nome dall'anno di dicembre: 2026 = dic 2026 – gen 2027.
export const season = (d = new Date()) => (d.getMonth() === 0 && d.getDate() <= 6 ? d.getFullYear() - 1 : d.getFullYear());
export const inSeason = (d = new Date()) => d.getMonth() === 11 || (d.getMonth() === 0 && d.getDate() <= 6);
export const inFeste = d => (d.getMonth() === 11 && d.getDate() >= 24) || (d.getMonth() === 0 && d.getDate() <= 6);
export const festeDays = y => Array.from({ length: 14 }, (_, i) => dayKey(new Date(y, 11, 24 + i)));

export const goalFor = k => (S.xmas.ritmo.on && inFeste(parseDay(k)) ? S.xmas.ritmo.goal : S.settings.goal);
export const isRest = k => S.xmas.rest.includes(k) && (S.xmas.ritmo.on || k < dayKey());
export const MIN_DAY = 10 * 6e4; // un giorno conta per la serie da 10 minuti in su
export function streak() {
  let n = 0, d = new Date(), k = dayKey(d);
  if (dayMs(k) >= MIN_DAY) n++;
  for (let i = 0; i < 4000; i++) {
    d = addDays(d, -1); k = dayKey(d);
    if (dayMs(k) >= MIN_DAY) n++;
    else if (!isRest(k)) break;
  }
  return n;
}
