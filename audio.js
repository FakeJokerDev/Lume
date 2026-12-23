// Suoni di fine fase e ambienti, tutti generati con Web Audio (nessun file).
import { S, SOUNDS, emit } from './store.js';

let ctx, sfxBus, ambBus;
const layers = {};      // suoni ambientali attivi
export let ambientOn = false;
export const running = () => ctx?.state === 'running';

export function applySession() {
  // "ambient" convive con altre app audio ma tace con l'interruttore silenzioso; "playback" fa il contrario.
  try { if (navigator.audioSession) navigator.audioSession.type = S.settings.silenzioso ? 'playback' : 'ambient'; } catch { /* non supportato */ }
}
function ensure() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    applySession();
    ctx = new AC();
    const lim = ctx.createDynamicsCompressor(); lim.connect(ctx.destination);
    sfxBus = ctx.createGain(); sfxBus.connect(lim);
    ambBus = ctx.createGain(); ambBus.gain.value = 0; ambBus.connect(lim);
  }
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
  return ctx;
}
// I browser sbloccano l'audio solo dopo un gesto: lo faccio al primo tocco utile.
for (const ev of ['pointerup', 'keydown', 'touchend']) addEventListener(ev, () => { if (ctx || S.settings.sfx) ensure(); }, { passive: true });
addEventListener('visibilitychange', () => { if (!document.hidden && ctx && ctx.state !== 'running') ctx.resume().catch(() => {}); });

/* ---------- campane ---------- */
function partial(t, f, peak, dur, type = 'sine') {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.value = f;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(sfxBus); o.start(t); o.stop(t + dur + 0.05);
}
const bell = (t, f, v = 0.3, d = 2.6) => [[1, 1, 1], [2.01, .5, .7], [2.98, .3, .5], [5.4, .12, .25]].forEach(([r, a, k]) => partial(t, f * r, v * a, d * k));
function sleigh(t, v) { // una scrollata di sonagli
  for (let i = 0; i < 7; i++) partial(t + Math.random() * 0.03, 2600 + Math.random() * 3800, v * (0.35 + Math.random() * 0.4), 0.09 + Math.random() * 0.16);
}
export function chime(kind = 'studio') { // kind: la fase appena finita
  if (!S.settings.sfx || !ensure()) return;
  const play = () => {
    const t = ctx.currentTime + 0.05;
    sfxBus.gain.setValueAtTime(S.settings.sfxVol, t - 0.04);
    if (S.settings.theme === 'natale') {
      for (let i = 0; i < 12; i++) sleigh(t + i * 0.17, i % 2 ? 0.05 : 0.09);
      const notes = kind === 'studio' ? [1046.5, 1318.5, 1568, 2093, 1568, 2093] : [1568, 1318.5, 1046.5, 1318.5];
      notes.forEach((f, i) => bell(t + 0.12 + i * 0.3, f, 0.17, 2));
    } else {
      (kind === 'studio' ? [523.25, 659.25, 783.99] : [659.25, 523.25]).forEach((f, i) => bell(t + i * 0.42, f, 0.32));
    }
  };
  ctx.state === 'running' ? play() : ctx.resume().then(play).catch(() => {});
}

/* ---------- rumori ---------- */
const bufs = {};
function buffer(name, sec, fill) {
  if (bufs[name]) return bufs[name];
  const n = Math.floor(sec * ctx.sampleRate), b = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c); fill(d, ctx.sampleRate);
    // Sfuma i bordi: in riproduzione due letture sfasate si coprono a vicenda, quindi il ciclo non scatta.
    const x = Math.floor(ctx.sampleRate * 0.25);
    for (let i = 0; i < x; i++) { const k = Math.sqrt(i / x); d[i] *= k; d[n - 1 - i] *= k; }
  }
  return (bufs[name] = b);
}
const rnd = () => Math.random() * 2 - 1;
const white = d => { for (let i = 0; i < d.length; i++) d[i] = rnd() * 0.5; };
const brown = d => { let l = 0; for (let i = 0; i < d.length; i++) { l = (l + 0.02 * rnd()) / 1.02; d[i] = l * 3.2; } };
const drops = (d, sr) => {
  for (let k = 0; k < d.length / sr * 38; k++) {
    let i = Math.floor(Math.random() * (d.length - 2000)); const f = 1400 + Math.random() * 3600, a = 0.05 + Math.random() ** 3 * 0.3;
    for (let j = 0; j < 900 && i < d.length; j++, i++) d[i] += Math.sin(j / sr * f * 6.283) * a * Math.exp(-j / 130);
  }
};
const crackle = (d, sr) => {
  for (let k = 0; k < d.length / sr * 9; k++) {
    const i = Math.floor(Math.random() * (d.length - 5000)), burst = Math.random() < 0.18 ? 6 : 1;
    for (let b = 0; b < burst; b++) {
      const s = i + Math.floor(Math.random() * 3000 * (b ? 1 : 0)), a = 0.12 + Math.random() ** 4 * 0.8, dec = 14 + Math.random() * 90;
      for (let j = 0; j < dec * 6 && s + j < d.length; j++) d[s + j] += rnd() * a * Math.exp(-j / dec);
    }
  }
};
function loop(buf, out, rate = 1) {
  // Due letture sfasate di mezzo ciclo: la sutura di una è coperta dall'altra.
  return [0, buf.duration / 2].map(off => {
    const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = rate;
    s.connect(out); s.start(0, off); return s;
  });
}
const filt = (type, f, q = 0.7) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; return n; };
const gain = v => { const g = ctx.createGain(); g.gain.value = v; return g; };
function lfo(param, hz, depth) { const o = ctx.createOscillator(), g = gain(depth); o.frequency.value = hz; o.connect(g).connect(param); o.start(); return o; }

const RECIPES = {
  pioggia(out) {
    const lp = filt('lowpass', 7000), hp = filt('highpass', 500), g = gain(0.28), d = gain(0.55);
    hp.connect(lp).connect(g).connect(out); d.connect(out);
    return [...loop(buffer('white', 5, white), hp), ...loop(buffer('drops', 9, drops), d)];
  },
  vento(out) {
    const bp = filt('bandpass', 420, 0.8), g = gain(0.75);
    bp.connect(g).connect(out);
    return [...loop(buffer('white', 5, white), bp), lfo(bp.frequency, 0.07, 190), lfo(bp.frequency, 0.19, 80), lfo(g.gain, 0.11, 0.35)];
  },
  marrone(out) { const g = gain(0.8); g.connect(out); return loop(buffer('brown', 7, brown), g); },
  camino(out) {
    const lp = filt('lowpass', 220), g = gain(0.7), c = filt('highpass', 900), cg = gain(0.8);
    lp.connect(g).connect(out); c.connect(cg).connect(out);
    return [...loop(buffer('brown', 7, brown), lp), ...loop(buffer('crackle', 13, crackle), c), lfo(g.gain, 0.4, 0.12)];
  },
  inverno(out) { // vento che fischia tra le fessure della baita
    const a = filt('bandpass', 620, 9), b = filt('bandpass', 1180, 14), low = filt('lowpass', 260), ga = gain(1.1), gb = gain(0.5), gl = gain(0.55);
    a.connect(ga).connect(out); b.connect(gb).connect(out); low.connect(gl).connect(out);
    const src = loop(buffer('white', 5, white), a);
    src.forEach(s => { s.connect(b); s.connect(low); });
    return [...src, lfo(a.frequency, 0.06, 170), lfo(b.frequency, 0.045, 260), lfo(ga.gain, 0.09, 0.8), lfo(gb.gain, 0.13, 0.42), lfo(gl.gain, 0.05, 0.25)];
  },
};

export function syncAmbient() {
  if (!ctx) return;
  const t = ctx.currentTime;
  ambBus.gain.setTargetAtTime(ambientOn ? S.ambient.vol : 0, t, 0.25);
  for (const k of SOUNDS) {
    const v = ambientOn ? S.ambient.mix[k] : 0;
    if (v > 0 && !layers[k]) { const g = gain(0); g.connect(ambBus); layers[k] = { g, nodes: RECIPES[k](g) }; }
    const l = layers[k]; if (!l) continue;
    l.g.gain.setTargetAtTime(v * v, t, 0.15);
    clearTimeout(l.off);
    if (!v) l.off = setTimeout(() => { l.nodes.forEach(n => n.stop()); l.g.disconnect(); delete layers[k]; }, 1200); // non consuma batteria se spento
  }
}
export function setAmbient(on) {
  if (on && !ensure()) { emit('toast', { text: 'Questo browser non supporta Web Audio.' }); return; }
  ambientOn = on; syncAmbient(); emit('ambient');
}
