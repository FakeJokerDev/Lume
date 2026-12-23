// Quadrante del timer: goniometro nei temi normali, ghirlanda di lucine a Natale.
import { S } from './store.js';
const box = document.getElementById('dial-art');
const C = 200, pt = (r, a) => [(C + r * Math.sin(a)).toFixed(1), (C - r * Math.cos(a)).toFixed(1)];
export const seeded = s => () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9 | 0, ((s ^ (s >>> 13)) >>> 0) / 4294967296));
let key = '', bulbs = [], arc, hand, last = -1;
const R = 158, LEN = 2 * Math.PI * R, NB = 40;

function gauge(min) {
  // Una tacca lunga per ogni minuto reale della fase, come su uno strumento graduato.
  const step = min <= 6 ? 1 : min <= 12 ? 2 : min <= 30 ? 5 : min <= 60 ? 10 : min <= 120 ? 15 : 60;
  const minor = min <= 30 ? 4 : min <= 60 ? 2 : 1, every = min > 180 ? 5 : 1;
  let small = '', big = '', text = '';
  for (let m = 0; m < min; m += every) for (let k = 0; k < minor; k++) {
    const a = (m + (k / minor) * every) / min * 2 * Math.PI, main = !k, lab = main && m % step === 0;
    const [x1, y1] = pt(lab ? 144 : main ? 152 : 160, a), [x2, y2] = pt(170, a);
    main ? big += `M${x1} ${y1}L${x2} ${y2}` : small += `M${x1} ${y1}L${x2} ${y2}`;
    if (lab && min - m >= step * 0.6) { const [x, y] = pt(186, a); text += `<text x="${x}" y="${y}">${m}</text>`; }
  }
  const ticks = `<path class="t-s" d="${small}"/><path class="t-b" d="${big}"/>`;
  return `<svg viewBox="0 0 400 400"><defs><mask id="m-arc" maskUnits="userSpaceOnUse" x="0" y="0" width="400" height="400">
    <circle class="arc" cx="200" cy="200" r="${R}" fill="none" stroke="#fff" stroke-width="40" transform="rotate(-90 200 200)" stroke-dasharray="${LEN}" stroke-dashoffset="${LEN}"/></mask></defs>
    <g class="ticks">${ticks}</g><g class="ticks lit" mask="url(#m-arc)">${ticks}</g><g class="nums">${text}</g>
    <g class="hand"><path d="M200 60l-6 -11h12z"/></g></svg>`;
}

function garland() {
  const r = seeded(7), greens = ['', '', '', ''], RR = 160;
  for (let i = 0; i < 1500; i++) {
    const a = r() * 2 * Math.PI, base = RR + (r() - 0.5) * 26, dir = a + (r() < 0.5 ? 1 : -1) * (0.05 + r() * 0.07), out = base + (r() - 0.45) * 36;
    const [x1, y1] = pt(base, a), [x2, y2] = pt(out, dir);
    greens[i % 4] += `M${x1} ${y1}L${x2} ${y2}`;
  }
  let berries = '', wire = '', lamps = '';
  for (let i = 0; i < 9; i++) {
    const a = 0.35 + i * 0.7 + r() * 0.15;
    for (let k = 0; k < 3; k++) { const [x, y] = pt(RR + 14 * (k - 1) * (i % 2 ? .5 : -.5) + 3, a + (k - 1) * 0.035); berries += `<circle cx="${x}" cy="${y}" r="4.2" fill="url(#g-berry)"/>`; }
  }
  for (let i = 0; i <= 240; i++) { const a = i / 240 * 2 * Math.PI, [x, y] = pt(RR + Math.sin(a * 20) * 10, a); wire += (i ? 'L' : 'M') + x + ' ' + y; }
  const tint = ['oro', 'rosso', 'oro', 'crema'];
  for (let i = 0; i < NB; i++) {
    const a = (i + 0.5) / NB * 2 * Math.PI, [x, y] = pt(RR + Math.sin(a * 20) * 10, a);
    lamps += `<g class="bulb ${tint[i % 4]}" style="--n:${i % 5}"><circle class="halo" cx="${x}" cy="${y}" r="17" fill="url(#h-${tint[i % 4]})"/><circle class="glass" cx="${x}" cy="${y}" r="4.6"/></g>`;
  }
  const h = (n, c) => `<radialGradient id="h-${n}"><stop offset="0" stop-color="${c}" stop-opacity=".85"/><stop offset=".35" stop-color="${c}" stop-opacity=".32"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`;
  return `<svg viewBox="0 0 400 400"><defs>${h('oro', '#ffbf57')}${h('rosso', '#f0584a')}${h('crema', '#ffe9c2')}
    <radialGradient id="g-berry" cx=".35" cy=".3"><stop offset="0" stop-color="#d9493d"/><stop offset="1" stop-color="#6d1218"/></radialGradient>
    <radialGradient id="g-pane"><stop offset="0" stop-color="#0a1612" stop-opacity=".93"/><stop offset=".86" stop-color="#0a1612" stop-opacity=".88"/><stop offset="1" stop-color="#0a1612" stop-opacity=".5"/></radialGradient>
    <linearGradient id="g-rib" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#a8262a"/><stop offset="1" stop-color="#611016"/></linearGradient></defs>
    <circle cx="200" cy="200" r="152" fill="url(#g-pane)"/>
    <circle cx="200" cy="200" r="${RR}" fill="none" stroke="#0d2118" stroke-width="24"/>
    ${greens.map((d, i) => `<path d="${d}" stroke="${['#163a28', '#1f4c33', '#2c6242', '#3f7850'][i]}" stroke-width="${2.2 - i * .3}" stroke-linecap="round" fill="none"/>`).join('')}
    ${berries}<path d="${wire}Z" fill="none" stroke="#081510" stroke-width="1.4"/>${lamps}
    <g class="bow" transform="translate(200 361)"><path d="M-3 4C-10 18-20 26-30 34l10 0 4 8C-6 32 0 18 2 6zM3 4C10 18 18 28 28 35l-10 0-5 7C5 32 0 18-2 6z" fill="#741319"/>
      <path d="M0 0C-14-20-38-20-42-8-44 6-20 12 0 3zM0 0C14-20 38-20 42-8 44 6 20 12 0 3z" fill="url(#g-rib)"/><path d="M-6 0C-18-8-28-10-34-7M6 0C18-8 28-10 34-7" stroke="#d0605a" stroke-opacity=".5" fill="none" stroke-width="1.5"/>
      <rect x="-7" y="-7" width="14" height="14" rx="5" fill="#8f1c22"/></g></svg>`;
}

export function draw() {
  const T = S.timer, x = S.settings.theme === 'natale', min = T.mode === 'cronometro' ? 60 : Math.round(T.total / 6e4), k = x ? 'n' : 'g' + min;
  if (k === key) return;
  key = k; last = -1;
  box.innerHTML = x ? garland() : gauge(min);
  bulbs = [...box.querySelectorAll('.bulb')]; arc = box.querySelector('.arc'); hand = box.querySelector('.hand');
}
export function update(frac) {
  frac = Math.min(1, Math.max(0, frac));
  if (bulbs.length) {
    const n = Math.floor(frac * NB + 1e-6); if (n === last) return; last = n;
    bulbs.forEach((b, i) => b.classList.toggle('on', i < n));
  } else if (arc) {
    arc.style.strokeDashoffset = LEN * (1 - frac); hand.style.transform = `rotate(${frac * 360}deg)`;
  }
}
