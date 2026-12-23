// Modalità Natale: scena, neve, albero, Avvento, Speciale feste, calza, ritmo feste.
import { S, commit, emit, on, esc, dayKey, parseDay, daysBetween, season, inSeason, festeDays, goalFor, poms, dayMs, minLabel, totals } from './store.js';
import { ask, toast } from './ui.js';
import { sceneHTML, tree, stocking, art } from './scena.js';
import { AVVENTO, FESTE } from './natale-testi.js';

const scene = document.getElementById('scene'), box = document.getElementById('natale');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
export const isXmas = () => S.settings.theme === 'natale';
export const NAMES = { studio: 'Sessione davanti al camino', pausa: 'Pausa cioccolata calda', lunga: 'Pausa lunga sotto la coperta' };

/* ---------- neve, scintille e fuochi su canvas ---------- */
let cv, g, W = 0, H = 0, dpr = 1, flakes = [], sparks = [], raf = 0, lastT = 0, gust = 0, ro;
const speed = () => { const T = S.timer; return T.status === 'running' && T.phase === 'studio' ? 0.4 : T.status === 'running' ? 1 : 0.7; };
function size() {
  dpr = Math.min(devicePixelRatio || 1, 1.5); W = cv.clientWidth; H = cv.clientHeight;
  cv.width = W * dpr; cv.height = H * dpr; seed();
  if (calm.matches) paint(0);
}
const flake = (y = Math.random() * H) => { const z = Math.random(); return { x: Math.random() * W, y, r: 0.7 + z * z * 2.6, v: 14 + z * 34, p: Math.random() * 6.3, a: 0.35 + z * 0.55 }; };
function seed() {
  const n = Math.round(Math.min(260, W * H / 2600) * S.xmas.snow);
  while (flakes.length < n) flakes.push(flake());
  flakes.length = n;
}
function paint(dt) {
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); g.fillStyle = '#f7f1e2';
  const v = speed() * (1 + gust * 1.8);
  for (const f of flakes) {
    f.y += f.v * v * dt; f.p += dt * 0.8; f.x += (Math.sin(f.p) * 7 + gust * 46) * dt * v;
    if (f.y > H + 4) Object.assign(f, flake(-4)); if (f.x > W + 4) f.x = -4;
    g.globalAlpha = f.a; g.beginPath(); g.arc(f.x, f.y, f.r, 0, 6.3); g.fill();
  }
  gust = Math.max(0, gust - dt / 6);
  sparks = sparks.filter(s => (s.life -= dt) > 0);
  for (const s of sparks) {
    s.vy += s.gr * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= 1 - dt * .9; s.vy *= 1 - dt * .9;
    g.globalAlpha = Math.min(1, s.life / s.max * 1.6); g.fillStyle = s.c; g.beginPath(); g.arc(s.x, s.y, s.r, 0, 6.3); g.fill();
  }
  g.globalAlpha = 1;
}
function frame(t) {
  raf = requestAnimationFrame(frame);
  if (t - lastT < (sparks.length ? 15 : 32)) return; // 30 fotogrammi al secondo bastano, e la batteria ringrazia
  const dt = Math.min(0.06, (t - lastT) / 1000); lastT = t; paint(dt);
}
function run() {
  cancelAnimationFrame(raf); raf = 0;
  if (!cv || document.hidden || !isXmas()) return;
  if (calm.matches) return paint(0);
  if (S.xmas.snow > 0 || sparks.length) raf = requestAnimationFrame(frame); else paint(0);
}
function burst(x, y, n, colors, pow) {
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, p = pow * (.35 + Math.random() * .65), life = 1 + Math.random() * 1.1; sparks.push({ x, y, vx: Math.cos(a) * p, vy: Math.sin(a) * p, gr: 60, r: 1 + Math.random() * 1.4, life, max: life, c: colors[i % colors.length] }); }
}
export function celebrate() {
  if (!isXmas() || calm.matches || document.hidden) return;
  const d = new Date(), ny = (d.getMonth() === 11 && d.getDate() === 31) || (d.getMonth() === 0 && d.getDate() === 1), sets = [['#ffd27a', '#fff0c9'], ['#e2574c', '#ffb09a'], ['#f3ead6', '#d9b25f']];
  gust = 1;
  for (let i = 0; i < (ny ? 9 : 3); i++) setTimeout(() => { if (cv) { burst(W * (.12 + Math.random() * .76), H * (ny ? .08 + Math.random() * .3 : .15 + Math.random() * .4), ny ? 80 : 34, sets[i % 3], ny ? 190 : 110); if (!raf) run(); } }, i * (ny ? 520 : 380));
  scene.classList.add('fest'); setTimeout(() => scene.classList.remove('fest'), 7000);
}
document.addEventListener('visibilitychange', run); calm.addEventListener('change', run);

export function mount() {
  document.getElementById('nav-natale').hidden = !isXmas();
  if (isXmas() && !cv) {
    scene.innerHTML = sceneHTML(); cv = document.getElementById('snow'); g = cv.getContext('2d');
    ro = new ResizeObserver(size); ro.observe(cv); size();
  } else if (!isXmas() && cv) { ro.disconnect(); cv = null; flakes = []; sparks = []; scene.innerHTML = ''; }
  run(); render();
}

/* ---------- date ---------- */
export function nextFeast(d = new Date()) {
  const y = d.getFullYear();
  return [['Epifania', new Date(y, 0, 6)], ['Natale', new Date(y, 11, 25)], ['Capodanno', new Date(y + 1, 0, 1)], ['Epifania', new Date(y + 1, 0, 6)], ['Natale', new Date(y + 1, 11, 25)], ['Capodanno', new Date(y + 2, 0, 1)]]
    .concat(d.getMonth() === 0 && d.getDate() === 1 ? [['Capodanno', new Date(y, 0, 1)]] : [])
    .map(([n, t]) => ({ n, t, days: daysBetween(d, t) })).filter(x => x.days >= 0).sort((a, b) => a.days - b.days);
}
const inDays = n => (n === 0 ? 'oggi' : n === 1 ? 'domani' : `tra ${n} giorni`);

/* ---------- Avvento ---------- */
// La casella di oggi chiede un pomodoro; ogni pomodoro in più oggi apre una casella arretrata.
export function advent() {
  const d = new Date(), y = season(d), k = dayKey(d), dec = d.getMonth() === 11, late = d.getMonth() === 0 && inSeason(d);
  const active = dec || late, open = S.xmas.opened[y] || {}, today = dec && d.getDate() <= 24 ? d.getDate() : 0, last = !active ? 0 : late ? 24 : Math.min(24, d.getDate());
  const used = Object.entries(open).filter(([n, on]) => on === k && +n !== today).length;
  const extra = active ? Math.max(0, poms(k) - (today ? 1 : 0) - used) : 0;
  const state = n => (open[n] ? 'open' : !active || n > last ? 'future' : n === today ? (poms(k) >= 1 ? 'ready' : 'today') : extra > 0 ? 'spare' : 'missed');
  return { y, k, active, today, extra, open, state };
}
function openBox(n) {
  const a = advent(), st = a.state(n);
  if (st === 'future') return toast({ text: a.active ? `La casella ${n} si apre il ${n} dicembre.` : 'Il calendario si apre l\'1 dicembre.' });
  if (st === 'today') return toast({ text: 'Completa un pomodoro oggi per aprire questa casella.' });
  if (st === 'missed') return toast({ text: `Casella arretrata: ${a.today ? 'dopo la casella di oggi, ' : ''}ogni pomodoro completato oggi ne apre una.` });
  const [kind, text] = AVVENTO[n - 1];
  if (st === 'ready' || st === 'spare') { (S.xmas.opened[a.y] ||= {})[n] = a.k; commit('xmas'); celebrate(); }
  ask({ title: `${n} dicembre`, cls: 'reveal', html: `${art(kind)}<p class="eyebrow">${kind === 'frase' ? 'Un pensiero' : 'Una piccola sfida'}</p><p class="big">${esc(text)}</p>` });
}

/* ---------- Speciale feste ---------- */
const festeList = y => Array.from({ length: 13 }, (_, i) => new Date(y, 11, 25 + i));
export const calzaCount = y => festeList(y).reduce((n, d) => n + poms(dayKey(d)), 0);
async function openFesta(key) {
  const d = parseDay(key), y = season(d), f = FESTE[d.getDate()], n = d.getDate();
  if (key > dayKey()) return toast({ text: `Questa sorpresa si apre il ${d.toLocaleDateString('it-IT', { day: 'numeric', month: 'long' })}.` });
  if (!S.xmas.feste[y]?.[n]) { (S.xmas.feste[y] ||= {})[n] = dayKey(); commit('xmas'); if (n === 31 || n === 1 || n === 25) celebrate(); }
  let extra = '', actions = [{ label: 'Chiudi', value: null, primary: true }], pic = art(f.art);
  if (n === 31) {
    const days = Object.keys(totals()).filter(k => k.startsWith(String(d.getFullYear()))), ms = days.reduce((a, k) => a + dayMs(k), 0), p = days.reduce((a, k) => a + poms(k), 0);
    extra = `<div class="recap"><p><b>${minLabel(ms / 6e4)}</b>di studio nel ${d.getFullYear()}</p><p><b>${p}</b>pomodori</p><p><b>${days.filter(k => dayMs(k) >= 6e4).length}</b>giorni di studio</p></div>`;
  }
  if (n === 1) { extra = `<label>Il tuo proposito<textarea name="p" maxlength="300" rows="3" placeholder="Quest'anno, un pomodoro ogni mattina…">${esc(S.xmas.proposito)}</textarea></label>`; actions = [{ label: 'Chiudi', value: null }, { label: 'Salva il proposito', submit: true, primary: true }]; }
  if (n === 6) { const c = calzaCount(y); pic = stocking(c); extra = `<p>${c ? `Dentro ci sono <b>${c}</b> dolcetti, uno per ogni pomodoro completato dal 25 dicembre.` : 'Per ora c\'è solo un pezzo di carbone dolce. Un pomodoro oggi e compare il primo mandarino.'}${S.xmas.proposito ? `</p><p class="muted">Il tuo proposito: ${esc(S.xmas.proposito)}` : ''}</p>`; }
  const r = await ask({ title: f.nome, cls: 'reveal ' + f.art, html: `${pic}<p class="big">${esc(f.testo)}</p>${extra}`, actions });
  if (r) { S.xmas.proposito = String(r.p).slice(0, 300); commit('xmas'); toast({ text: 'Proposito salvato.' }); }
}

/* ---------- pagina Natale ---------- */
let lastPom = poms(dayKey());
export function treeHTML() {
  const k = dayKey(), n = poms(k), star = dayMs(k) >= goalFor(k) * 6e4, fresh = n > lastPom;
  return { html: tree(n, star, fresh), n, star, left: Math.ceil(goalFor(k) - dayMs(k) / 6e4) };
}
export function render() {
  if (!isXmas()) { box.innerHTML = ''; return; }
  const now = new Date(), [f, ...rest] = nextFeast(now), t = treeHTML(), a = advent(), feste = (now.getMonth() === 11 && now.getDate() >= 25) || (now.getMonth() === 0 && now.getDate() <= 6), y = season(now), R = S.xmas.ritmo, calza = calzaCount(y);
  const room = document.getElementById('room-tree'); if (room) room.innerHTML = tree(t.n, t.star);
  lastPom = t.n;
  const doors = Array.from({ length: 24 }, (_, i) => i + 1).map(n => { const s = a.state(n); return `<button class="door ${s}" data-door="${n}" aria-label="Casella ${n}, ${{ open: 'aperta', ready: 'pronta da aprire', spare: 'arretrata, puoi aprirla', today: 'di oggi, serve un pomodoro', missed: 'arretrata', future: 'non ancora disponibile' }[s]}"><span class="in">${s === 'open' ? art(AVVENTO[n - 1][0]) : ''}</span><span class="leaf"><b>${n}</b></span></button>`; }).join('');
  const adventHTML = `<div class="block"><h2>Avvento dello studio</h2><p class="muted">${!a.active ? 'Dall\'1 al 24 dicembre: una casella al giorno, da aprire con un pomodoro.' : a.today && a.state(a.today) === 'ready' ? `La casella di oggi è pronta: toccala.${a.extra ? ` Poi puoi aprirne ${a.extra === 1 ? 'una arretrata' : a.extra + ' arretrate'}.` : ''}` : a.extra ? `Puoi aprire ancora ${a.extra} ${a.extra === 1 ? 'casella arretrata' : 'caselle arretrate'}.` : a.today && a.state(a.today) === 'today' ? 'Un pomodoro apre la casella di oggi. I successivi recuperano quelle arretrate.' : 'Ogni altro pomodoro di oggi apre una casella arretrata.'}</p><div class="doors">${doors}</div></div>`;
  const festeHTML = `<div class="block"><h2>Speciale feste</h2><p class="muted">Una sorpresa al giorno fino all'Epifania. Queste si aprono anche senza studiare.</p><div class="gifts">${festeList(y).map(d => { const n = d.getDate(), k = dayKey(d), st = S.xmas.feste[y]?.[n] ? 'open' : k > dayKey() ? 'future' : 'ready'; return `<button class="gift ${st} ${[25, 1, 6].includes(n) ? 'big-day' : ''}" data-festa="${k}" aria-label="${n} ${n > 6 ? 'dicembre' : 'gennaio'}, ${{ open: 'aperta', ready: 'pronta', future: 'non ancora disponibile' }[st]}">${st === 'open' ? art(FESTE[n].art) : ''}<b>${n}</b><span>${{ 25: 'Natale', 1: 'Capodanno', 6: 'Epifania' }[n] || (n > 6 ? 'dic' : 'gen')}</span></button>`; }).join('')}</div></div>
    <div class="block calza-row">${stocking(calza)}<div><h2>La calza</h2><p>${calza ? `${calza} ${calza === 1 ? 'pomodoro' : 'pomodori'} dal 25 dicembre: ${calza >= 12 ? 'è piena fino all\'orlo.' : `ne mancano ${12 - calza} per riempirla.`}` : 'È ancora vuota. Ogni pomodoro completato fino all\'Epifania ci mette dentro un dolcetto.'}</p></div></div>`;
  box.innerHTML = `<div class="feast"><p class="eyebrow">Prossima festa</p><p class="feast-n">${f.days === 0 ? `Oggi è ${esc(f.n)}` : `${esc(f.n)} ${inDays(f.days)}`}</p><p class="muted">${rest.slice(0, 2).map(r => `${r.n} ${inDays(r.days)}`).join(', ')}</p></div>
    <div class="block tree-row">${t.html}<div><h2>Albero di oggi</h2><p>${t.n ? `${t.n} ${t.n === 1 ? 'decorazione appesa' : 'decorazioni appese'}.` : 'Ancora spoglio: ogni pomodoro completato appende una decorazione.'} ${t.star ? 'La stella è accesa, obiettivo raggiunto.' : `La stella si accende tra ${minLabel(Math.max(1, t.left))} di studio.`}</p></div></div>
    ${feste ? festeHTML + adventHTML : adventHTML}
    <div class="block"><h2>Ritmo feste</h2><label class="switch"><span>Obiettivo ridotto e giorni di riposo<small>Dal 24 dicembre al 6 gennaio</small></span><input type="checkbox" id="rf-on" ${R.on ? 'checked' : ''}></label>
      ${R.on ? `<label class="inline">Obiettivo al giorno, in minuti<input type="number" id="rf-goal" inputmode="numeric" min="5" max="960" value="${R.goal}"></label><p class="muted" id="rf-l">Giorni di riposo: non interrompono la serie.</p><div class="chips days" role="group" aria-labelledby="rf-l">${festeDays(y).map(k => `<button data-rest="${k}" aria-pressed="${S.xmas.rest.includes(k)}">${parseDay(k).getDate()} ${k.slice(5, 7) === '12' ? 'dic' : 'gen'}</button>`).join('')}</div>` : ''}</div>
    <div class="block"><label class="slider"><span>Neve alla finestra</span><input type="range" id="snow-r" min="0" max="100" value="${S.xmas.snow * 100}"></label>${calm.matches ? '<p class="muted">Il dispositivo chiede meno animazioni: la neve resta ferma.</p>' : ''}
      <button class="btn" id="x-off">Esci dalla modalità Natale</button></div>`;
}
box.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.door) openBox(+b.dataset.door);
  else if (b.dataset.festa) openFesta(b.dataset.festa);
  else if (b.dataset.rest) { const r = S.xmas.rest, i = r.indexOf(b.dataset.rest); i < 0 ? r.push(b.dataset.rest) : r.splice(i, 1); commit('xmas', 'log'); box.querySelector(`[data-rest="${b.dataset.rest}"]`)?.focus(); }
  else if (b.id === 'x-off') emit('theme', S.settings.prevTheme);
});
box.addEventListener('change', e => {
  if (e.target.id === 'rf-on') {
    const on = S.xmas.ritmo.on = e.target.checked, y = season(), today = dayKey(), days = festeDays(y);
    if (on && !S.xmas.rest.some(k => days.includes(k))) S.xmas.rest.push(...days.filter(k => ['12-25', '12-26', '01-01', '01-06'].includes(k.slice(5))));
    if (!on) S.xmas.rest = S.xmas.rest.filter(k => k < today);
    commit('xmas', 'log'); document.getElementById('rf-on').focus();
  }
  if (e.target.id === 'rf-goal') { S.xmas.ritmo.goal = Math.min(960, Math.max(5, Math.round(+e.target.value) || 50)); commit('xmas', 'log'); }
  if (e.target.id === 'snow-r') commit();
});
box.addEventListener('input', e => { if (e.target.id === 'snow-r') { S.xmas.snow = e.target.value / 100; if (cv) { seed(); run(); } } });
on('xmas log', () => { if (isXmas()) render(); });

// Proposta al primo avvio della stagione.
export async function propose() {
  const y = String(season());
  if (!inSeason() || isXmas() || S.xmas.asked === y) return;
  S.xmas.asked = y; commit();
  const ok = await ask({
    title: 'Accendiamo il camino?', cls: 'reveal offer', html: `${tree(9, true)}<p class="big">La modalità Natale porta la neve alla finestra, una ghirlanda al posto del timer e una casella da aprire ogni giorno.</p><p class="muted">Puoi cambiarla quando vuoi dal pulsante del tema.</p>`,
    actions: [{ label: 'Non ora', value: false }, { label: 'Attiva il Natale', value: true, primary: true }],
  });
  if (ok) emit('theme', 'natale');
}
