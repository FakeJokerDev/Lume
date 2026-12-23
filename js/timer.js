// Motore del timer: ragiona solo per istanti (timestamp), mai contando i secondi.
import { S, commit, emit, on, credit, addPom, activeSubject, dayKey, syncFromDisk } from './store.js';

const LEN = { studio: 'studio', pausa: 'pausa', lunga: 'lunga' };
const lenOf = (mode, phase) => (mode === 'libero' ? S.settings.libero : S.settings[LEN[phase]]) * 6e4;

export const elapsedMs = (now = Date.now()) => {
  const T = S.timer;
  return T.mode === 'cronometro' ? T.elapsed + (T.status === 'running' ? now - T.segStart : 0) : T.total - leftMs(now);
};
export const leftMs = (now = Date.now()) => {
  const T = S.timer;
  return T.status === 'running' ? Math.max(0, T.endAt - now) : T.left;
};

function arm(phase) { // prepara una fase, ferma
  const T = S.timer;
  T.phase = phase; T.status = 'idle'; T.total = T.left = lenOf(T.mode, phase);
  T.endAt = T.segStart = T.elapsed = 0; T.sid = '';
}
const touch = () => { S.timer.u = Date.now(); };
// Registra il tratto studiato fino a `to`.
function closeSegment(to) {
  const T = S.timer;
  if (T.status === 'running' && T.phase === 'studio' && T.segStart) credit(T.segStart, to, activeSubject());
}

export function start(at = Date.now()) {
  const T = S.timer;
  if (T.status === 'running') return;
  if (T.status === 'idle') { T.sid = Math.round(at).toString(36); if (T.day !== dayKey(at)) T.cycle = 0; }
  T.day = dayKey(at);
  T.status = 'running'; T.segStart = at;
  if (T.mode !== 'cronometro') T.endAt = at + T.left;
  touch();
  commit('timer', 'log');
}
export function pause() {
  const T = S.timer, now = Date.now();
  if (T.status !== 'running') return;
  const left = leftMs(now), el = elapsedMs(now);
  closeSegment(now);
  T.status = 'paused'; T.left = left; T.elapsed = T.mode === 'cronometro' ? el : 0; T.segStart = 0; touch();
  commit('timer', 'log');
}
export const toggle = () => (S.timer.status === 'running' ? pause() : start());
export function reset() {
  closeSegment(Date.now()); arm(S.timer.phase); touch(); commit('timer', 'log');
}
export function setMode(mode) {
  closeSegment(Date.now()); S.timer.mode = mode; arm('studio'); touch(); commit('timer', 'log');
}
export function skip() {
  const T = S.timer;
  if (T.mode !== 'pomodoro') return false;
  closeSegment(Date.now());
  if (T.phase === 'lunga') T.cycle = 0;
  arm(T.phase === 'studio' ? 'pausa' : 'studio');
  touch();
  if (S.settings.auto) start(); else commit('timer', 'log');
  return true;
}
// Le durate cambiano subito solo se la fase non è ancora partita.
export function refreshLength() { if (S.timer.status === 'idle') { arm(S.timer.phase); touch(); } commit('timer', 'settings'); }

// Cambio di materia o attività a sessione aperta: chiude il tratto e ne apre un altro.
export function changeSubject(fn) {
  const T = S.timer, now = Date.now();
  if (T.status === 'running' && T.phase === 'studio') { closeSegment(now); T.segStart = now; touch(); }
  fn(); commit('timer', 'log', 'study');
}

function complete() {
  const T = S.timer, at = T.endAt, was = T.phase, mode = T.mode;
  closeSegment(at);
  const sid = T.sid;
  if (mode === 'pomodoro') {
    let next = 'studio';
    if (was === 'studio') {
      addPom(sid, at, S.current.task, activeSubject()); T.cycle++;
      next = T.cycle >= S.settings.ogni ? 'lunga' : 'pausa';
    } else if (was === 'lunga') T.cycle = 0;
    arm(next);
    if (S.settings.auto) { T.status = 'running'; T.segStart = at; T.endAt = at + T.total; T.sid = Math.round(at).toString(36); }
  } else arm('studio');
  T.u = at; // stessa data su ogni dispositivo che chiude questa fase
  return { was, mode, at };
}

// Se sono passate intere sessioni di studio "non viste", non le conto da sole: chiedo.
function simulateAway(now) {
  const T = S.timer, sett = S.settings, L = p => sett[p] * 6e4;
  let { phase, cycle, endAt } = T, segStart = T.segStart; const segs = [];
  while (endAt <= now && segs.length < 8) {
    if (phase === 'studio') { segs.push([segStart, endAt]); cycle++; phase = cycle >= sett.ogni ? 'lunga' : 'pausa'; }
    else { if (phase === 'lunga') cycle = 0; phase = 'studio'; }
    segStart = endAt; endAt += L(phase);
  }
  const still = endAt > now;
  return { segs, subject: activeSubject(), final: { phase, cycle, total: L(phase), still, segStart, endAt } };
}
export function acceptAway({ segs, subject, final }) {
  for (const [a, b] of segs) { credit(a, b, subject); addPom(Math.round(a).toString(36), b, S.current.task, subject); }
  arm(final.phase); S.timer.cycle = final.cycle;
  if (final.still) Object.assign(S.timer, { status: 'running', segStart: final.segStart, endAt: final.endAt, sid: Math.round(final.segStart).toString(36) });
  touch();
  commit('timer', 'log', 'study');
}

// Con più schede aperte solo la "guida" chiude le fasi, altrimenti la stessa sessione verrebbe contata due volte.
// Se la guida è congelata dal browser, dopo 3 secondi un'altra scheda la sostituisce.
let gate = null, waiting = false, passed = 0;
export const setGate = fn => { gate = fn; };
let leader = !navigator.locks, dueSince = 0;
navigator.locks?.request('lume-guida', () => { leader = true; pulse(); return new Promise(() => {}); }).catch(() => { leader = true; });

export function check(now = Date.now()) {
  const due = () => S.timer.status === 'running' && S.timer.mode !== 'cronometro' && now >= S.timer.endAt;
  if (!due()) { dueSince = 0; return; }
  if (!leader) { dueSince ||= now; if (now - dueSince < 3000) return; }
  dueSince = 0;
  // Dopo una lunga assenza prima sento gli altri dispositivi: forse la fase è già stata gestita là.
  if (gate && now - S.timer.endAt > 5000 && passed !== S.timer.endAt) {
    if (!waiting) { waiting = true; const e = S.timer.endAt; gate().finally(() => { waiting = false; passed = e; check(); }); }
    return;
  }
  if (syncFromDisk() && !due()) return; // un'altra scheda ha già chiuso la fase
  let last = complete(), away = null;
  while (due()) {
    if (S.timer.phase === 'studio') { away = simulateAway(now); arm('studio'); break; }
    last = complete();
  }
  commit('timer', 'log', 'study');
  emit('phaseEnd', { ...last, late: now - last.at, away });
}

// Il battito viene da un Worker: i browser rallentano meno i Worker rispetto alle schede in background.
let beat;
const pulse = () => { check(); emit('tick'); };
try {
  const url = URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),500)'], { type: 'text/javascript' }));
  beat = new Worker(url); beat.onmessage = pulse;
  beat.onerror = () => setInterval(pulse, 500);
} catch { setInterval(pulse, 500); }
addEventListener('visibilitychange', () => { if (!document.hidden) pulse(); });
addEventListener('pageshow', pulse);
on('all', () => emit('tick'));
