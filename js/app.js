import { S, commit, save, on, emit, esc, dayKey, dayMs, goalFor, hhmm, minLabel, PRESETS, SOUNDS, THEMES, exportJSON, parseImport, replaceAll, restoreBackup, wipe, inSeason, isRest, doneOf, totals } from './store.js';
import * as timer from './timer.js';
import * as audio from './audio.js';
import * as music from './music.js';
import * as natale from './natale.js';
import { ask, toast } from './ui.js';
import * as dial from './dial.js';
import * as sync from './sync.js';
import * as cal from './calendario.js';
import * as spotify from './spotify.js';
import * as piano from './piano.js';
import { subj, pickCurrent, renderStudy, renderStats } from './studio.js';

const $ = id => document.getElementById(id), root = document.documentElement, body = document.body;
const icon = n => `<svg class="i"><use href="#i-${n}"/></svg>`;
const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const setText = (el, t) => { if (el.textContent !== t) el.textContent = t; };

/* ---------- temi ---------- */
const THEME_NAMES = { nero: 'Nero OLED', chiaro: 'Chiaro', notte: 'Notte blu', foresta: 'Foresta', natale: 'Natale' };
function setTheme(t, first) {
  const was = S.settings.theme;
  if (t !== 'natale') S.settings.prevTheme = t; else if (was !== 'natale') S.settings.prevTheme = was;
  S.settings.theme = t;
  if (!first) save();
  paintTheme();
  if (!first && t === 'natale' && was !== 'natale') { music.pickXmas(); music.render(); }
}
function paintTheme() {
  const t = S.settings.theme; root.dataset.theme = t;
  document.querySelector('meta[name=theme-color]').content = getComputedStyle(root).getPropertyValue('--bar').trim() || '#000000';
  if (t !== 'natale' && body.dataset.side === 'natale') go('studio', true);
  if (t !== 'natale' && body.dataset.view === 'natale') go('timer');
  natale.mount(); dial.draw(); renderTimer(); renderAmbient(); syncNav();
}
on('theme', t => setTheme(t));
const themeCards = () => `<div class="themes" role="group" aria-label="Tema">${THEMES.map(t => `<button type="button" class="theme-card" data-set-theme="${t}" aria-pressed="${S.settings.theme === t}"><i class="sw sw-${t}"><b></b></i>${THEME_NAMES[t]}</button>`).join('')}</div>`;
document.addEventListener('click', e => {
  const b = e.target.closest('[data-set-theme]'); if (!b) return;
  setTheme(b.dataset.setTheme);
  document.querySelectorAll('[data-set-theme]').forEach(x => x.setAttribute('aria-pressed', x.dataset.setTheme === S.settings.theme));
});
$('b-theme').onclick = () => ask({ title: 'Tema', html: themeCards(), cls: 'm-theme' });

/* ---------- navigazione ---------- */
function go(v, keep) {
  if (!keep) body.dataset.view = v;
  if (v !== 'timer') body.dataset.side = v;
  if (v !== 'timer' && v !== 'musica') body.dataset.left = v;
  if (v === 'stats') renderStats(); if (v === 'piano') piano.render();
  syncNav();
}
const wide = matchMedia('(min-width: 700px)'), desk = matchMedia('(min-width: 1200px)');
function syncNav() {
  const cur = desk.matches ? body.dataset.left : wide.matches ? body.dataset.side : body.dataset.view;
  document.querySelectorAll('.nav [data-go]').forEach(b => (b.dataset.go === cur ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
  body.classList.toggle('no-panel', !S.settings.panel);
  $('b-panel').setAttribute('aria-pressed', S.settings.panel);
}
body.dataset.left = 'studio';
document.querySelector('.nav').onclick = e => { const b = e.target.closest('[data-go]'); if (b) go(b.dataset.go); };
wide.addEventListener('change', syncNav); desk.addEventListener('change', syncNav);
on('go', v => go(v));
$('b-panel').onclick = () => { S.settings.panel = !S.settings.panel; save(); syncNav(); };

/* ---------- vista timer ---------- */
const clock = ms => { const s = Math.max(0, S.timer.mode === 'cronometro' ? Math.floor(ms / 1000) : Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, p = n => String(n).padStart(2, '0'); return h && (S.timer.mode === 'cronometro' || s >= 6000) ? `${h}:${p(m)}:${p(s % 60)}` : `${p(Math.floor(s / 60))}:${p(s % 60)}`; };
const SHORT = { studio: 'Studio', pausa: 'Pausa', lunga: 'Pausa lunga' }, SHORT_X = { studio: 'Davanti al camino', pausa: 'Cioccolata calda', lunga: 'Sotto la coperta' };
const phaseName = p => (natale.isXmas() ? natale.NAMES : SHORT)[p];
let shown = '';
function tick() {
  const T = S.timer, sw = T.mode === 'cronometro', el = timer.elapsedMs(), txt = clock(sw ? el : timer.leftMs());
  if (txt !== shown) {
    shown = txt;
    $('digits').innerHTML = [...txt].map(c => `<span class="${c === ':' ? 'c' : 'd'}">${c}</span>`).join('');
    $('digits').setAttribute('aria-label', txt); $('digits').classList.toggle('long', txt.length > 5);
    document.title = T.status === 'idle' ? 'Lume · timer di studio' : `${txt} · ${SHORT[T.phase]}`;
  }
  dial.update(sw ? (el % 36e5) / 36e5 : el / T.total);
  if (dayKey() !== today) { today = dayKey(); emit('all'); }
  else if (T.status === 'running' && ++beats % 20 === 0) { renderGoal(); if (!desk.matches || body.dataset.left === 'stats') renderStats(); }
}
let today = dayKey(), beats = 0;
function renderGoal() {
  const k = dayKey(), g = goalFor(k), m = dayMs(k) / 6e4, done = m >= g;
  $('goal').innerHTML = `<div class="goal-row"><span>${isRest(k) ? 'Oggi è giorno di riposo' : done ? 'Obiettivo raggiunto' : 'Obiettivo di oggi'}</span><span class="num">${Math.floor(m)} / ${g} min</span></div>
    <div class="track" role="progressbar" aria-label="Obiettivo di oggi" aria-valuemin="0" aria-valuemax="${g}" aria-valuenow="${Math.min(g, Math.floor(m))}"><i style="width:${Math.min(100, m / g * 100)}%"></i></div>`;
}
function renderTimer() {
  const T = S.timer, sett = S.settings, idle = T.status === 'idle', pomo = T.mode === 'pomodoro', setup = idle && T.phase === 'studio';
  root.dataset.run = T.status; root.dataset.phase = T.phase;
  $('setup').hidden = !setup; $('status').hidden = setup;
  document.querySelectorAll('#modes [data-mode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === T.mode));
  $('presets').innerHTML = pomo ? PRESETS.map(p => `<button data-preset="${p.id}" aria-pressed="${sett.preset === p.id}">${p.label}</button>`).join('') + `<button data-preset="mio" aria-pressed="${sett.preset === 'mio'}">${sett.preset === 'mio' ? `${sett.studio}/${sett.pausa}` : 'Su misura'}</button>`
    : T.mode === 'libero' ? [15, 30, 60].map(m => `<button data-free="${m}" aria-pressed="${sett.libero === m}">${m} min</button>`).join('') + `<button data-free="mio" aria-pressed="${![15, 30, 60].includes(sett.libero)}">${[15, 30, 60].includes(sett.libero) ? 'Su misura' : sett.libero + ' min'}</button>`
      : '<p class="muted">Un giro completo vale un\'ora.</p>';
  setText($('phase'), phaseName(T.phase));
  const inCycle = T.phase === 'studio' ? T.cycle % sett.ogni + 1 : Math.max(1, T.cycle);
  setText($('phase-sub'), pomo ? `Sessione ${Math.min(inCycle, sett.ogni)} di ${sett.ogni}` : T.mode === 'libero' ? 'Timer libero' : 'Cronometro');
  setText($('dial-top'), setup || T.status === 'paused' ? (T.status === 'paused' ? 'In sospeso' : (natale.isXmas() ? SHORT_X : SHORT)[T.phase]) : idle ? 'Pronta' : '');
  setText($('dial-sub'), T.mode === 'cronometro' ? '' : T.status === 'running' ? `fine alle ${hhmm(T.endAt)}` : '');
  const run = T.status === 'running', b = $('b-start');
  b.innerHTML = icon(run ? 'pause' : 'play') + `<span>${run ? 'Pausa' : T.status === 'paused' ? 'Riprendi' : 'Avvia'}</span>`;
  $('b-reset').disabled = idle; $('b-skip').disabled = !pomo;
  $('b-reset').setAttribute('aria-label', T.mode === 'cronometro' ? 'Azzera il cronometro' : 'Azzera la fase');
  const t = S.tasks.find(x => x.id === S.current.task), s = subj(t ? t.subject : S.current.subject);
  $('current').innerHTML = `<i class="dot" style="background:${s?.color || 'var(--line2)'}"></i><span class="body"><span class="t">${esc(t?.title || s?.name || 'Studio libero')}</span><span class="muted">${t ? `${s ? esc(s.name) + ', ' : ''}${doneOf(t)} di ${t.est} pomodori` : s ? 'Nessuna attività scelta' : 'Tocca per scegliere un\'attività'}</span></span><span class="muted go">Cambia</span>`;
  dial.draw(); renderGoal(); shown = ''; tick();
}
on('timer study all settings xmas', renderTimer);
on('tick', tick);
on('log', renderGoal);

$('modes').onclick = e => { const b = e.target.closest('[data-mode]'); if (b && b.dataset.mode !== S.timer.mode) timer.setMode(b.dataset.mode); };
$('presets').onclick = async e => {
  const b = e.target.closest('button'); if (!b) return; const s = S.settings;
  if (b.dataset.preset === 'mio') return customLengths();
  if (b.dataset.preset) { const p = PRESETS.find(p => p.id === b.dataset.preset); Object.assign(s, { preset: p.id, studio: p.studio, pausa: p.pausa, lunga: p.lunga }); }
  else if (b.dataset.free === 'mio') {
    const r = await ask({ title: 'Durata del timer', html: `<label>Minuti<input type="number" inputmode="numeric" name="m" min="1" max="480" required value="${s.libero}"></label>`, actions: [{ label: 'Annulla', value: null }, { label: 'Salva', submit: true, primary: true }] });
    if (!r) return; s.libero = Math.min(480, Math.max(1, Math.round(+r.m)));
  } else s.libero = +b.dataset.free;
  timer.refreshLength();
};
async function customLengths() {
  const s = S.settings, f = (n, l, max, min = 1) => `<label>${l}<input type="number" inputmode="numeric" name="${n}" min="${min}" max="${max}" required value="${s[n]}"></label>`;
  const r = await ask({ title: 'Durate su misura', html: `<div class="grid2">${f('studio', 'Studio, minuti', 240)}${f('pausa', 'Pausa, minuti', 120)}${f('lunga', 'Pausa lunga, minuti', 180)}${f('ogni', 'Pausa lunga ogni (sessioni)', 12, 2)}</div>`, actions: [{ label: 'Annulla', value: null }, { label: 'Salva', submit: true, primary: true }] });
  if (!r) return;
  for (const k of ['studio', 'pausa', 'lunga', 'ogni']) s[k] = Math.round(+r[k]);
  s.preset = PRESETS.find(p => p.studio === s.studio && p.pausa === s.pausa && p.lunga === s.lunga)?.id || 'mio';
  timer.refreshLength();
}
function toggle() {
  timer.toggle();
  if (isIOS && !S.seen.ios && S.timer.status === 'running') {
    S.seen.ios = true; save();
    ask({ title: 'Prima di posare il dispositivo', html: `<p>${IOS_NOTE}</p>`, actions: [{ label: 'Ho capito', value: null, primary: true }] });
  }
}
const skip = () => timer.skip() || toast({ text: 'La fase successiva esiste solo nel Pomodoro.' });
$('b-start').onclick = toggle; $('b-reset').onclick = timer.reset; $('b-skip').onclick = skip; $('current').onclick = pickCurrent;

/* ---------- fine fase ---------- */
const DONE = {
  studio: ['Sessione completata', 'È il momento della pausa.'], pausa: ['Pausa finita', 'Si torna a studiare.'], lunga: ['Pausa lunga finita', 'Si riparte con un nuovo ciclo.'],
};
const DONE_X = {
  studio: ['Un altro ciocco nel camino', 'La cioccolata calda è pronta: pausa.'], pausa: ['La tazza è vuota', 'Si torna davanti al camino.'], lunga: ['Via la coperta', 'Si riparte con un nuovo ciclo.'],
};
on('phaseEnd', async ({ was, mode, at, late, away }) => {
  let [t, d] = (natale.isXmas() ? DONE_X : DONE)[was];
  if (mode === 'libero') { t = 'Tempo scaduto'; d = 'Il timer libero è finito.'; }
  if (late < 9e4) { audio.chime(was); notify(t, d); navigator.vibrate?.([200, 100, 200]); }
  else d = `È finita alle ${hhmm(at)}. ${d}`;
  toast({ text: `${t}. ${d}`, ms: 9000 });
  if (was === 'studio') natale.celebrate();
  if (away) {
    const n = away.segs.length, min = away.segs.reduce((a, [x, y]) => a + y - x, 0) / 6e4;
    const ok = await ask({ title: 'Hai continuato a studiare?', html: `<p>Mentre l'app era chiusa ${n === 1 ? 'è passata un\'altra sessione' : `sono passate altre ${n} sessioni`} (${minLabel(min)}). Se hai studiato davvero, le aggiungo alle statistiche.</p>`, actions: [{ label: 'No, riparto da qui', value: false }, { label: n === 1 ? 'Sì, contala' : 'Sì, contale', value: true, primary: true }] });
    if (ok && S.timer.status === 'idle') timer.acceptAway(away);
  }
});
async function notify(title, text) {
  if (!S.settings.notifiche || !('Notification' in window) || Notification.permission !== 'granted' || (!document.hidden && document.hasFocus())) return;
  const o = { body: text, icon: 'icons/icon-192.png', tag: 'lume-fase', renotify: true };
  try { const r = await navigator.serviceWorker?.getRegistration(); if (r) await r.showNotification(title, o); else new Notification(title, o); } catch { /* il browser può rifiutarla */ }
}

/* ---------- schermo acceso ---------- */
let lock = null, asking = false;
async function wake() {
  const want = S.settings.wake && S.timer.status === 'running' && !document.hidden;
  if (!('wakeLock' in navigator) || asking) return;
  if (!want) { lock?.release().catch(() => {}); lock = null; return; }
  if (lock) return;
  asking = true;
  try { const l = await navigator.wakeLock.request('screen'); lock = l; l.addEventListener('release', () => { if (lock === l) lock = null; }); } catch { /* es. risparmio energetico */ }
  asking = false;
  if (lock && S.timer.status !== 'running') wake();
}
on('timer settings all', wake); document.addEventListener('visibilitychange', wake);

/* ---------- schermo intero e focus ---------- */
const canFull = (document.fullscreenEnabled || document.webkitFullscreenEnabled) && !(isIOS && standalone());
const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement;
$('b-full').hidden = !canFull;
async function full() {
  if (!canFull) return toast({ text: standalone() ? 'L\'app è già a schermo intero.' : isIOS ? 'Qui lo schermo intero si ottiene con Condividi, poi "Aggiungi alla schermata Home".' : 'Questo browser non permette lo schermo intero.' });
  try { if (fsEl()) await (document.exitFullscreen || document.webkitExitFullscreen).call(document); else await (root.requestFullscreen || root.webkitRequestFullscreen).call(root); }
  catch { toast({ text: 'Il browser ha rifiutato lo schermo intero.' }); }
}
$('b-full').onclick = full;
const syncFull = () => $('b-full').setAttribute('aria-label', fsEl() ? 'Esci da schermo intero' : 'Schermo intero');
document.addEventListener('fullscreenchange', syncFull); document.addEventListener('webkitfullscreenchange', syncFull);
function focusMode(v) { body.classList.toggle('focus', v); if (v) { go('timer'); music.setMini(true); $('b-start').focus({ preventScroll: true }); } else $('b-focus').focus({ preventScroll: true }); }
$('b-focus').onclick = () => focusMode(true); $('exit-focus').onclick = () => focusMode(false);

/* ---------- scorciatoie ---------- */
// Dopo un clic (o una finestra chiusa con il mouse) il pulsante perde il fuoco, così Spazio resta al timer.
let byPointer = false;
addEventListener('pointerdown', () => { byPointer = true; }, true); addEventListener('keydown', () => { byPointer = false; }, true);
addEventListener('click', e => { if (e.detail > 0) e.target.closest?.('button')?.blur(); });
for (const d of [$('modal'), $('settings')]) d.addEventListener('close', () => { if (byPointer) document.activeElement?.blur(); });
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || document.querySelector('dialog[open]')) return;
  if (e.target.closest?.('input,select,textarea,[contenteditable]')) return;
  const k = e.key.toLowerCase();
  if (k === ' ') { if (e.target.closest?.('button,a,summary') && e.target.id !== 'b-start') return; e.preventDefault(); if (e.target.id === 'b-start') e.target.blur(); toggle(); }
  else if (k === 'r') { if (S.timer.status !== 'idle') timer.reset(); }
  else if (k === 'f') full(); else if (k === 'n') skip(); else if (k === 'c') focusMode(!body.classList.contains('focus'));
  else if (k === 'escape' && body.classList.contains('focus')) focusMode(false);
});

/* ---------- suoni ambientali ---------- */
const SN = { pioggia: 'Pioggia', vento: 'Vento', marrone: 'Rumore marrone', camino: 'Camino', inverno: 'Vento invernale' };
function renderAmbient() {
  const x = natale.isXmas(), order = x ? ['camino', 'inverno', 'pioggia', 'vento', 'marrone'] : SOUNDS, a = S.ambient, on = audio.ambientOn;
  $('ambient').innerHTML = `<div class="head"><h2>Suoni d'ambiente</h2><button class="btn small" id="amb-on" aria-pressed="${on}">${icon(on ? 'pause' : 'play')}${on ? 'Ferma' : 'Ascolta'}</button></div>
    ${order.map(k => `<label class="slider"><span>${x && k === 'camino' ? 'Crepitio del camino' : SN[k]}</span><input type="range" min="0" max="100" data-snd="${k}" value="${a.mix[k] * 100}" style="--v:${a.mix[k] * 100}%"></label>`).join('')}
    <label class="slider all"><span>Volume generale</span><input type="range" min="0" max="100" data-snd="vol" value="${a.vol * 100}" style="--v:${a.vol * 100}%"></label>
    ${isIOS ? '<p class="muted">Su iPhone e iPad si fermano quando blocchi lo schermo o cambi app.</p>' : ''}`;
}
$('ambient').addEventListener('input', e => {
  const k = e.target.dataset.snd; if (!k) return; const v = e.target.value / 100; e.target.style.setProperty('--v', v * 100 + '%');
  if (k === 'vol') S.ambient.vol = v; else { S.ambient.mix[k] = v; if (v > 0 && !audio.ambientOn) { audio.setAmbient(true); return; } }
  audio.syncAmbient();
});
$('ambient').addEventListener('change', save);
$('ambient').addEventListener('click', e => {
  if (!e.target.closest('#amb-on')) return;
  if (!audio.ambientOn && !SOUNDS.some(k => S.ambient.mix[k] > 0)) { S.ambient.mix[natale.isXmas() ? 'camino' : 'pioggia'] = 0.6; if (natale.isXmas()) S.ambient.mix.inverno = 0.35; save(); renderAmbient(); }
  audio.setAmbient(!audio.ambientOn);
});
on('ambient', () => { // aggiorna solo il pulsante, per non interrompere lo slider che si sta muovendo
  const b = $('amb-on'), o = audio.ambientOn; if (b) { b.innerHTML = icon(o ? 'pause' : 'play') + (o ? 'Ferma' : 'Ascolta'); b.setAttribute('aria-pressed', o); }
});

/* ---------- impostazioni ---------- */
const IOS_NOTE = 'Su iPhone e iPad il sistema mette in pausa le app web quando blocchi lo schermo o passi a un\'altra app. Il tempo resta giusto, ma <b>il suono di fine fase e la notifica non arrivano</b> finché non riapri Lume. Per sentirli, lascia l\'app aperta con lo schermo acceso. Se devi bloccare, imposta anche un timer nell\'app Orologio.';
const sheet = $('settings'); let installEvt = null;
function notifState() {
  if (!('Notification' in window)) return isIOS && !standalone() ? 'Prima aggiungi Lume alla schermata Home: su iPhone e iPad le notifiche esistono solo nell\'app installata (iOS 16.4 o successivo).' : 'Questo browser non supporta le notifiche.';
  if (Notification.permission === 'denied') return 'Le hai bloccate. Puoi riattivarle dalle impostazioni del browser o del dispositivo.';
  return isIOS ? 'Funzionano solo mentre Lume è ancora attiva, non a schermo bloccato.' : 'Arrivano quando Lume è in secondo piano, finché la scheda resta aperta.';
}
function renderSettings() {
  const s = S.settings, sw = (k, l, sub = '', dis = false) => `<label class="switch"><span>${l}${sub ? `<small>${sub}</small>` : ''}</span><input type="checkbox" data-k="${k}" ${s[k] && !dis ? 'checked' : ''} ${dis ? 'disabled' : ''}></label>`;
  const n = (k, l, min, max) => `<label class="inline">${l}<input type="number" inputmode="numeric" data-n="${k}" min="${min}" max="${max}" value="${s[k]}"></label>`;
  const nOff = !('Notification' in window) || Notification.permission === 'denied';
  sheet.innerHTML = `<div class="sheet-head"><h2>Impostazioni</h2><button class="icon" data-close aria-label="Chiudi">${icon('x')}</button></div><div class="sheet-body">
    <section><h3>Tema</h3>${themeCards()}</section>
    <section><h3>Timer</h3>${n('studio', 'Studio, minuti', 1, 240)}${n('pausa', 'Pausa, minuti', 1, 120)}${n('lunga', 'Pausa lunga, minuti', 1, 180)}${n('ogni', 'Pausa lunga ogni (sessioni)', 2, 12)}${n('libero', 'Timer libero, minuti', 1, 480)}
      ${sw('auto', 'Avvia da sola la fase successiva')}${sw('wake', 'Tieni acceso lo schermo', 'wakeLock' in navigator ? 'Mentre il timer è in corso' : 'Questo browser non lo permette', !('wakeLock' in navigator))}</section>
    <section><h3>Studio</h3>${n('goal', 'Obiettivo al giorno, in minuti', 5, 960)}${S.xmas.ritmo.on && inSeason() ? '<p class="muted">Dal 24 dicembre al 6 gennaio vale l\'obiettivo del Ritmo feste.</p>' : ''}</section>
    <section><h3>Avvisi di fine fase</h3>${sw('sfx', 'Suono')}<label class="slider"><span>Volume</span><input type="range" min="0" max="100" data-vol value="${s.sfxVol * 100}"></label><button class="btn" data-a="test">Prova il suono</button>
      ${navigator.audioSession ? sw('silenzioso', 'Suona anche in modalità silenziosa', 'Può mettere in pausa la musica di altre app') : ''}${sw('notifiche', 'Notifica', notifState(), nOff)}
      <div class="note ${isIOS ? 'strong' : ''}"><p>${IOS_NOTE}</p></div></section>
    <section><h3>Sincronizzazione</h3><div id="sync-box">${sync.html()}</div></section>
    <section><h3>Calendario</h3><div id="cal-box">${cal.html()}</div></section>
    <section><h3>Dati</h3><p class="muted">Una copia di sicurezza da conservare dove vuoi. Token e accessi non vengono esportati.</p><div class="row"><button class="btn grow" data-a="export">Esporta JSON</button><button class="btn grow" data-a="import">Importa JSON</button></div><input type="file" id="imp" accept=".json,application/json" hidden><button class="btn danger" data-a="wipe">Cancella tutti i dati</button></section>
    ${standalone() ? '' : `<section><h3>Installazione</h3>${installEvt ? '<button class="btn primary" data-a="install">Installa Lume</button>' : `<p>${isIOS ? 'Apri questa pagina in Safari, tocca Condividi e poi "Aggiungi alla schermata Home". L\'app installata si apre a schermo intero e ha dati separati da Safari: collega la sincronizzazione o esportali prima, se ne hai già.' : 'Con Chrome o Edge usa l\'icona di installazione nella barra degli indirizzi.'}</p>`}</section>`}
    <section class="keys"><h3>Scorciatoie da tastiera</h3><dl><div><dt>Spazio</dt><dd>avvia o metti in pausa</dd></div><div><dt>R</dt><dd>azzera la fase</dd></div><div><dt>N</dt><dd>fase successiva</dd></div><div><dt>F</dt><dd>schermo intero</dd></div><div><dt>C</dt><dd>modalità focus</dd></div></dl><p class="muted">Se hai appena usato il player musicale, fai clic fuori: finché è attivo riceve lui i tasti.</p></section></div>`;
}
$('b-settings').onclick = () => { renderSettings(); sheet.showModal(); };
sheet.addEventListener('click', async e => {
  if (e.target === sheet || e.target.closest('[data-close]')) return sheet.close();
  const a = e.target.closest('[data-a]')?.dataset.a;
  if (a === 'test') { if (!S.settings.sfx) toast({ text: 'Il suono è disattivato.' }); audio.chime('studio'); }
  if (a === 'export') shareFile(`lume-${dayKey()}.json`, exportJSON(), 'application/json');
  if (a === 'sync-setup') { sheet.close(); await sync.openSetup(); if (sync.connected()) { renderSettings(); sheet.showModal(); } }
  if (a === 'cal-setup') { sheet.close(); await cal.openSetup(); }
  if (a === 'cal-now') { const b = e.target.closest('button'); b.disabled = true; try { await cal.refresh(t => toast({ text: t })); toast({ text: 'Calendario aggiornato.' }); } catch (x) { toast({ text: x.message, ms: 9000 }); } b.disabled = false; }
  if (a === 'sync-now') sync.sync();
  if (a === 'sync-code') { try { await navigator.clipboard.writeText(sync.code()); toast({ text: 'Codice copiato. Incollalo in Lume sull\'altro dispositivo.' }); } catch { sheet.close(); ask({ title: 'Codice di collegamento', html: `<textarea readonly rows="5">${esc(sync.code())}</textarea>` }); } }
  if (a === 'sync-off') { sync.disconnect(); toast({ text: 'Dispositivo scollegato. I dati restano qui e su GitHub.' }); }
  if (a === 'import') $('imp').click();
  if (a === 'install' && installEvt) { installEvt.prompt(); await installEvt.userChoice; installEvt = null; renderSettings(); }
  if (a === 'wipe') { sheet.close(); if (await ask({ title: 'Cancellare tutti i dati?', html: '<p>Spariscono materie, attività, esami, statistiche, playlist, piano e calendario su questo dispositivo.' + (sync.connected() ? ' La sincronizzazione viene scollegata: gli altri dispositivi e la copia su GitHub non cambiano.' : '') + '</p>', actions: [{ label: 'Annulla', value: false }, { label: 'Cancella tutto', value: true, danger: true }] })) { sync.disconnect(); wipe(); toast({ text: 'Dati cancellati.', action: 'Annulla', fn: restoreBackup, ms: 12000 }); } }
});
sheet.addEventListener('change', async e => {
  const t = e.target, s = S.settings;
  if (t.dataset.n) {
    t.value = s[t.dataset.n] = Math.min(+t.max, Math.max(+t.min, Math.round(+t.value) || s[t.dataset.n]));
    s.preset = PRESETS.find(p => p.studio === s.studio && p.pausa === s.pausa && p.lunga === s.lunga)?.id || 'mio'; timer.refreshLength();
  } else if (t.dataset.k === 'notifiche' && t.checked) {
    let p = 'denied'; try { p = await Notification.requestPermission(); } catch { /* rifiutata */ }
    s.notifiche = p === 'granted'; commit('settings'); renderSettings();
    if (s.notifiche) toast({ text: 'Notifiche attive.' });
  } else if (t.dataset.k) { s[t.dataset.k] = t.checked; if (t.dataset.k === 'silenzioso') audio.applySession(); commit('settings'); }
  else if ('vol' in t.dataset) { s.sfxVol = t.value / 100; save(); audio.chime('pausa'); }
  else if (t.id === 'imp' && t.files[0]) {
    const f = t.files[0]; t.value = '';
    try {
      const next = parseImport(await f.text()); sheet.close();
      if (await ask({ title: 'Sostituire i dati di questo dispositivo?', html: `<p>Il file contiene ${next.subjects.length} materie, ${next.tasks.length} attività e ${Object.keys(totals(next)).length} giorni di studio. Prende il posto di quello che c'è ora.${sync.connected() ? ' La modifica arriva anche agli altri dispositivi collegati, dove il tempo già studiato resta.' : ''}</p>`, actions: [{ label: 'Annulla', value: false }, { label: 'Importa', value: true, primary: true }] })) { replaceAll(next); toast({ text: 'Dati importati.', action: 'Annulla', fn: restoreBackup, ms: 12000 }); }
    } catch (err) { sheet.close(); ask({ title: 'Importazione non riuscita', html: `<p>${esc(err.message)}</p>` }); }
  }
});
on('sync', () => { const b = $('sync-box'); if (b && sheet.open) { b.innerHTML = sync.html(); $('cal-box').innerHTML = cal.html(); } $('b-settings').classList.toggle('alert', sync.state.status === 'error' || !!(cal.active() && cal.info().errore)); });
on('synced', cal.tick); on('unlinked', cal.forget);
on('file', f => shareFile(f.name, f.text, f.type));
async function shareFile(name, text, type) {
  const blob = new Blob([text], { type }), file = new File([blob], name, { type });
  if (isIOS && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 3e4);
}
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; });

/* ---------- avvio ---------- */
on('all', () => { paintTheme(); audio.syncAmbient(); });
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  const had = !!navigator.serviceWorker.controller; let reloading = false;
  navigator.serviceWorker.register('sw.js').then(r => {
    const offer = w => toast({ text: 'È pronta una nuova versione di Lume.', action: 'Aggiorna', fn: () => w.postMessage('aggiorna'), ms: 20000 });
    if (r.waiting && had) offer(r.waiting);
    r.addEventListener('updatefound', () => { const w = r.installing; w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w); }); });
  }).catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !reloading) { reloading = true; location.reload(); } });
}
navigator.storage?.persist?.().catch(() => {});
timer.check();
setTheme(S.settings.theme, true);
renderStudy(); renderStats(); piano.render(); music.init(); wake(); sync.init();
spotify.handleReturn().finally(natale.propose);
