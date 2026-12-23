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
  v: 1, rev: 0,
  settings: {
    theme: 'nero', prevTheme: 'nero',
    preset: '25', studio: 25, pausa: 5, lunga: 15, ogni: 4, libero: 45,
    auto: false, sfx: true, sfxVol: 0.7, silenzioso: false, notifiche: false, wake: true,
    goal: 120, panel: true,
  },
  timer: { mode: 'pomodoro', phase: 'studio', status: 'idle', total: 25 * 6e4, left: 25 * 6e4, endAt: 0, segStart: 0, elapsed: 0, cycle: 0, day: dayKey() },
  subjects: [], tasks: [], exams: [],
  current: { task: null, subject: null },
  log: {},            // { 'AAAA-MM-GG': { ms: { idMateria: ms }, pom: n } }
  music: { favs: [], last: null, cat: 'studio' },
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
    id: x.id, name: str(x.name, 60, 'Materia'), color: /^#[0-9a-f]{6}$/i.test(x.color) ? x.color : PALETTE[0],
  }));
  const subj = v => (s.subjects.some(x => x.id === v) ? v : null);
  s.tasks = arr(raw.tasks).filter(x => isId(x.id)).map(x => ({
    id: x.id, title: str(x.title, 140, 'Attività'), subject: subj(x.subject),
    est: Math.round(num(x.est, 1, 99, 1)), done: Math.round(num(x.done, 0, 999, 0)), closed: bool(x.closed, false),
  }));
  s.exams = arr(raw.exams).filter(x => isId(x.id) && isDay(x.date)).map(x => ({ id: x.id, name: str(x.name, 80, 'Esame'), date: x.date, subject: subj(x.subject) }));
  const c = isObj(raw.current) ? raw.current : {};
  s.current.task = s.tasks.some(t => t.id === c.task && !t.closed) ? c.task : null;
  s.current.subject = subj(c.subject);

  if (isObj(raw.log)) for (const [k, e] of Object.entries(raw.log)) {
    if (!isDay(k) || !isObj(e)) continue;
    const ms = {};
    if (isObj(e.ms)) for (const [id, v] of Object.entries(e.ms)) if (isId(id)) ms[id] = num(v, 0, 864e5, 0);
    s.log[k] = { ms, pom: Math.round(num(e.pom, 0, 500, 0)) };
  }
  const m = isObj(raw.music) ? raw.music : {};
  s.music.favs = arr(m.favs).filter(f => isId(f.id)).map(f => ({ id: f.id, name: str(f.name, 80, 'Playlist'), url: str(f.url, 500), cat: oneOf(f.cat, CATS, 'studio') }));
  s.music.last = isObj(m.last) && typeof m.last.url === 'string' ? { url: str(m.last.url, 500), name: str(m.last.name, 80) } : null;
  s.music.cat = oneOf(m.cat, CATS, 'studio');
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
export function save() {
  S.rev++;
  try { localStorage.setItem(KEY, JSON.stringify(S)); }
  catch { emit('toast', { text: 'Non riesco a salvare: memoria del browser piena o bloccata. Esporta i dati dalle impostazioni.' }); }
}
export function commit(...events) { save(); for (const e of events) emit(e); }

// Se l'app è aperta in due schede, vince sempre l'ultima scrittura e l'altra si allinea.
export function syncFromDisk() {
  const r = read();
  if (r && r.rev > S.rev) { S = normalize(r); emit('all'); return true; }
  return false;
}
addEventListener('storage', e => { if (e.key === KEY) syncFromDisk(); });

export const exportJSON = () => JSON.stringify({ app: 'lume', esportato: new Date().toISOString(), dati: S }, null, 2);
export function parseImport(text) {
  let j; try { j = JSON.parse(text); } catch { throw new Error('Il file non è un JSON valido.'); }
  if (!isObj(j) || j.app !== 'lume' || !isObj(j.dati)) throw new Error('Questo file non è un\'esportazione di Lume.');
  const n = normalize(j.dati);
  // Un timer "in corso" su un altro dispositivo non deve ripartire qui.
  n.timer.status = 'idle'; n.timer.left = n.timer.total; n.timer.elapsed = 0; n.timer.segStart = 0;
  return n;
}
export function replaceAll(next) {
  try { localStorage.setItem(BACKUP, JSON.stringify(S)); } catch { /* il backup è facoltativo */ }
  const rev = S.rev; S = next; S.rev = rev; save(); emit('all');
}
export function restoreBackup() {
  const r = localStorage.getItem(BACKUP); if (r) replaceAll(normalize(JSON.parse(r)));
}
export function wipe() { replaceAll(defaults()); }

/* ---------- registro ---------- */
export function credit(from, to, subject) {
  while (from < to) {
    const d = new Date(from), k = dayKey(d), end = Math.min(to, addDays(d, 1).getTime());
    const e = (S.log[k] ||= { ms: {}, pom: 0 }), id = subject || '_';
    e.ms[id] = (e.ms[id] || 0) + (end - from);
    from = end;
  }
}
export const addPom = at => { (S.log[dayKey(at)] ||= { ms: {}, pom: 0 }).pom++; };
export const poms = k => S.log[k]?.pom || 0;

const studying = () => S.timer.status === 'running' && S.timer.phase === 'studio';
export const activeSubject = () => {
  const t = S.tasks.find(t => t.id === S.current.task);
  return (t ? t.subject : S.current.subject) || null;
};
// Minuti del giorno per materia, compreso il tratto ancora in corso.
export function dayBySubject(k) {
  const out = { ...(S.log[k]?.ms || {}) };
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
