// Illustrazioni della baita: villaggio, finestra, camino, albero, calza. Tutto SVG generato qui.
import { seeded } from './dial.js';

function fir(x, y, h, dark, snow) {
  const w = h * 0.44; let g = `<path d="M${x - h * .03} ${y}h${h * .06}v-${h * .15}h-${h * .06}z" fill="#120f0c"/>`;
  for (let i = 0; i < 4; i++) {
    const b = y - h * (.1 + i * .2), ww = w * (1 - i * .21), t = b - h * .36;
    g += `<path d="M${x} ${t}L${x + ww} ${b}Q${x + ww * .5} ${b + h * .045} ${x} ${b - h * .01}Q${x - ww * .5} ${b + h * .045} ${x - ww} ${b}Z" fill="${dark}"/>`;
    if (snow) g += `<path d="M${x} ${t}L${x + ww * .62} ${b - h * .13}Q${x + ww * .3} ${b - h * .19} ${x + ww * .08} ${b - h * .12}Q${x - ww * .2} ${b - h * .2} ${x - ww * .5} ${b - h * .16}Z" fill="${snow}" opacity=".8"/>`;
  }
  return g;
}
function house(x, y, w, h, o = {}) {
  const roof = h * .62, wall = o.wall || '#2a1d17'; let win = '';
  const cols = o.cols || 2, rows = o.rows || 1, ww = w / (cols * 2 + 1);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    if (o.off === r * cols + c) { win += `<rect x="${x + ww * (1 + c * 2)}" y="${y - h + h * .2 + r * h * .42}" width="${ww}" height="${ww * 1.25}" fill="#120d0b"/>`; continue; }
    const wx = x + ww * (1 + c * 2), wy = y - h + h * .2 + r * h * .42, wh = ww * 1.25;
    win += `<circle cx="${wx + ww / 2}" cy="${wy + wh / 2}" r="${ww * 1.9}" fill="url(#s-win)"/><rect x="${wx}" y="${wy}" width="${ww}" height="${wh}" rx="1" fill="#ffc766"/><path d="M${wx + ww / 2} ${wy}v${wh}M${wx} ${wy + wh * .45}h${ww}" stroke="${wall}" stroke-width="2"/>`;
  }
  const chim = o.chim ? `<rect x="${x + w * .7}" y="${y - h - roof * .72}" width="${w * .1}" height="${roof * .5}" fill="#1c1512"/><rect x="${x + w * .685}" y="${y - h - roof * .76}" width="${w * .13}" height="6" rx="3" fill="#cfd9d5"/>
    <path class="smoke" d="M${x + w * .75} ${y - h - roof * .8}q-14 -22 2 -44t-2 -48" stroke="#b9c7c4" stroke-opacity=".22" stroke-width="9" stroke-linecap="round" fill="none"/>` : '';
  return `${chim}<rect x="${x}" y="${y - h}" width="${w}" height="${h}" fill="${wall}"/><path d="M${x} ${y - h * .5}h${w}M${x} ${y - h * .25}h${w}" stroke="#000" stroke-opacity=".22" stroke-width="2"/>
    <path d="M${x} ${y - h}L${x + w / 2} ${y - h - roof * .82}L${x + w} ${y - h}Z" fill="${wall}"/>${win}
    <path d="M${x - w * .12} ${y - h + 5}Q${x + w * .2} ${y - h - roof * .55} ${x + w / 2} ${y - h - roof}Q${x + w * .8} ${y - h - roof * .55} ${x + w * 1.12} ${y - h + 5}Q${x + w * 1.08} ${y - h + 11} ${x + w} ${y - h + 4}L${x + w / 2} ${y - h - roof + 24}L${x} ${y - h + 4}Q${x - w * .08} ${y - h + 11} ${x - w * .12} ${y - h + 5}Z" fill="${o.snow || '#c3d0cd'}"/>`;
}
function landscape() {
  const r = seeded(41); let stars = '', back = '', mid = '', front = '';
  for (let i = 0; i < 70; i++) stars += `<circle cx="${(r() * 900).toFixed()}" cy="${(r() * 480).toFixed()}" r="${(.6 + r() * 1.2).toFixed(1)}" opacity="${(.25 + r() * .6).toFixed(2)}"/>`;
  for (let i = 0; i < 34; i++) back += fir(i * 28 + r() * 16, 772 + Math.sin(i / 4) * 14, 46 + r() * 46, i % 2 ? '#16302b' : '#132a26');
  [[40, 890, 170], [118, 905, 120], [820, 888, 185], [742, 902, 112], [880, 900, 130]].forEach(([x, y, h]) => { mid += fir(x, y, h, '#12291f', '#a9bbb7'); });
  [[-10, 1010, 210], [905, 1015, 230], [90, 1020, 120]].forEach(([x, y, h]) => { front += fir(x, y, h, '#0c1f17', '#b7c7c3'); });
  return `<svg class="land" viewBox="0 0 900 1000" preserveAspectRatio="xMidYMax slice"><defs>
    <linearGradient id="s-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0a1720"/><stop offset=".45" stop-color="#143038"/><stop offset=".75" stop-color="#2b4a49"/><stop offset="1" stop-color="#4b5a4c"/></linearGradient>
    <radialGradient id="s-win"><stop offset="0" stop-color="#ffb84d" stop-opacity=".5"/><stop offset="1" stop-color="#ffb84d" stop-opacity="0"/></radialGradient>
    <radialGradient id="s-moon"><stop offset="0" stop-color="#f6ecd2" stop-opacity=".4"/><stop offset="1" stop-color="#f6ecd2" stop-opacity="0"/></radialGradient>
    <linearGradient id="s-snow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a7bab7"/><stop offset="1" stop-color="#5d7675"/></linearGradient></defs>
    <rect width="900" height="1000" fill="url(#s-sky)"/><g fill="#f3ead6">${stars}</g>
    <circle cx="690" cy="215" r="150" fill="url(#s-moon)"/><circle cx="690" cy="215" r="34" fill="#f3e8cc"/><circle cx="680" cy="207" r="6" fill="#dccfae" opacity=".6"/><circle cx="700" cy="224" r="9" fill="#dccfae" opacity=".5"/>
    <path d="M0 640L110 520 170 575 290 420 380 540 450 480 560 610 660 470 760 575 830 520 900 580V1000H0Z" fill="#24434a"/>
    <path d="M290 420L380 540 345 520 322 548 296 500 262 540 235 492ZM660 470L760 575 712 552 690 580 664 535 628 566 610 536ZM110 520L170 575 132 562 108 586 82 551Z" fill="#8fa9aa" opacity=".6"/>
    <path d="M0 740Q220 660 450 735T900 715V1000H0Z" fill="#48625f"/>${back}
    <path d="M0 815Q180 745 420 805T900 780V1000H0Z" fill="#7f9794"/>
    ${house(182, 842, 78, 52, { cols: 2 })}${house(560, 836, 74, 50, { cols: 2, off: 1, wall: '#33201a' })}
    <g><path d="M448 846V668l24-74 24 74V846Z" fill="#2c211b"/><path d="M472 566l30 106q-30 12-60 0z" fill="#c3d0cd"/><path d="M472 548v24M464 556h16" stroke="#d9b25f" stroke-width="3"/><circle cx="472" cy="706" r="30" fill="url(#s-win)"/><circle cx="472" cy="706" r="9" fill="#ffc766"/><path d="M465 760q7-14 14 0v22h-14z" fill="#ffc766"/>${house(490, 848, 92, 62, { cols: 3 })}</g>
    ${mid}${house(276, 880, 112, 82, { cols: 3, rows: 2, chim: 1, wall: '#35201a' })}${house(612, 884, 118, 78, { cols: 3, rows: 2, off: 4, chim: 1 })}
    <path d="M0 900Q200 842 430 890T900 862V1000H0Z" fill="url(#s-snow)"/>
    <path d="M452 1000Q470 940 440 915T470 868" stroke="#8a7a5c" stroke-width="13" stroke-opacity=".35" fill="none" stroke-linecap="round"/>
    ${house(136, 950, 124, 84, { cols: 3, rows: 2, off: 1, wall: '#2f1c17', snow: '#d5dfdc' })}${house(498, 958, 136, 88, { cols: 3, rows: 2, chim: 1, wall: '#3a231a', snow: '#d5dfdc' })}${house(330, 965, 84, 56, { cols: 2, wall: '#33231b', snow: '#d5dfdc' })}
    <path d="M0 970Q230 925 470 965T900 940V1000H0Z" fill="#8ea4a1"/>${front}</svg>`;
}
export function fireplace() {
  const r = seeded(12); let st = '';
  const tones = ['#4a4640', '#3f3c37', '#565048', '#35332f', '#4d4a45'];
  for (let y = 0; y < 8; y++) { let x = -(r() * 22); while (x < 340) { const w = 34 + r() * 34; st += `<rect x="${(40 + x).toFixed()}" y="${104 + y * 31}" width="${(w - 3).toFixed()}" height="28" rx="8" fill="${tones[Math.floor(r() * 5)]}"/>`; x += w; } }
  let boughs = ['', ''], lights = '';
  for (let i = 0; i < 420; i++) { const x = 20 + r() * 380, dip = 84 + 20 * Math.abs(Math.sin((x - 20) / 380 * Math.PI * 3)), a = r() * 6.28, l = 8 + r() * 11; boughs[i % 2] += `M${x.toFixed()} ${dip.toFixed()}l${(Math.cos(a) * l).toFixed()} ${(Math.abs(Math.sin(a)) * l).toFixed()}`; }
  for (let i = 0; i < 13; i++) { const x = 34 + i * 29.5, y = 88 + 20 * Math.abs(Math.sin((x - 20) / 380 * Math.PI * 3)); lights += `<circle cx="${x}" cy="${y}" r="11" fill="url(#f-lamp)"/><circle cx="${x}" cy="${y}" r="2.6" fill="#ffd994"/>`; }
  const candle = (x, h) => `<circle class="flick" cx="${x}" cy="${66 - h}" r="26" fill="url(#f-lamp)"/><rect x="${x - 6}" y="${72 - h}" width="12" height="${h - 8}" rx="2" fill="#e9dcc0"/><path class="flick" d="M${x} ${54 - h}q7 10 0 16q-7 -6 0 -16z" fill="#ffd27a"/>`;
  const sock = (x, c) => `<path d="M${x} 92h26v36q0 8 9 12 9 5 5 13-5 8-19 4-18-5-21-17z" fill="${c}"/><rect x="${x - 3}" y="88" width="32" height="12" rx="5" fill="#e6d8bb"/>`;
  return `<svg class="fire" viewBox="0 0 420 350" preserveAspectRatio="xMidYMax meet"><defs><clipPath id="f-cl"><rect x="40" y="104" width="340" height="246"/></clipPath>
    <radialGradient id="f-glow" cx=".5" cy="1" r=".95"><stop offset="0" stop-color="#ff9a3d"/><stop offset=".4" stop-color="#a63a14"/><stop offset="1" stop-color="#160a07"/></radialGradient>
    <radialGradient id="f-lamp"><stop offset="0" stop-color="#ffc45e" stop-opacity=".65"/><stop offset="1" stop-color="#ffc45e" stop-opacity="0"/></radialGradient>
    <linearGradient id="f-beam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6b4429"/><stop offset="1" stop-color="#3a2315"/></linearGradient></defs>
    <rect x="40" y="100" width="340" height="250" fill="#24221f"/><g clip-path="url(#f-cl)">${st}</g>
    <path d="M108 350V228Q108 158 210 158T312 228V350Z" fill="#1c1a17"/><path d="M120 350V232Q120 170 210 170T300 232V350Z" fill="url(#f-glow)"/>
    <g class="flames"><path class="fl a" d="M150 338C132 296 168 284 160 240 192 262 186 288 196 300 196 268 214 246 208 206 246 236 236 272 244 292 252 280 252 268 250 256 280 284 280 316 266 338Z" fill="#d9531e"/>
      <path class="fl b" d="M168 338C156 308 182 298 178 270 200 286 196 306 204 312 206 288 216 276 214 250 240 274 230 298 238 310 244 304 246 298 246 290 262 308 262 326 252 338Z" fill="#f28c2e"/>
      <path class="fl c" d="M186 338C180 320 194 312 194 296 206 304 206 316 210 320 214 308 216 300 216 288 232 304 228 316 232 322 240 330 238 336 234 338Z" fill="#ffd27a"/></g>
    <g fill="#3b2417"><rect x="138" y="326" width="150" height="17" rx="8"/><rect x="156" y="314" width="112" height="15" rx="7" transform="rotate(-6 210 320)" fill="#4a2d1b"/></g><path d="M146 334h50M214 336h60" stroke="#ff8a3a" stroke-width="2.5" stroke-linecap="round" opacity=".8"/>
    <rect x="10" y="66" width="400" height="26" rx="4" fill="url(#f-beam)"/><path d="M20 74h150M200 82h180" stroke="#2a180d" stroke-opacity=".5" stroke-width="2"/>
    ${sock(76, '#7d1a1f')}${sock(318, '#2a5a3f')}
    <path d="${boughs[0]}" stroke="#1d4a32" stroke-width="3" stroke-linecap="round"/><path d="${boughs[1]}" stroke="#34704a" stroke-width="2" stroke-linecap="round"/>${lights}
    ${candle(52, 44)}${candle(76, 30)}${candle(366, 38)}</svg>`;
}

/* ---------- albero dei progressi ---------- */
const SLOTS = [[108, 214], [156, 210], [130, 172], [60, 268], [200, 270], [130, 222], [96, 176], [166, 172], [130, 126], [106, 268], [154, 272], [72, 222], [188, 220], [112, 140], [148, 142], [86, 200], [176, 194], [130, 92], [120, 194], [142, 244], [116, 108], [130, 262], [84, 250], [176, 252]];
const DECO = [
  (x, y) => `<circle cx="${x}" cy="${y}" r="8" fill="#a5242a"/><circle cx="${x - 2.5}" cy="${y - 3}" r="2" fill="#f0a59b" opacity=".8"/>`,
  (x, y) => `<path d="M${x} ${y - 9}l2.4 6.2 6.6-.6-5 4.4 3 6-6.5-2.8-6 3.6 1.6-6.8-5.6-3.8 6.9-.4z" fill="#ecd9ab"/>`,
  (x, y) => `<circle cx="${x}" cy="${y}" r="7.5" fill="#d39a37"/><path d="M${x - 7} ${y}q7 4 14 0" stroke="#8a5a17" stroke-width="1.5" fill="none"/><circle cx="${x - 2}" cy="${y - 3}" r="1.8" fill="#fff0c9"/>`,
  (x, y) => `<path d="M${x - 7} ${y + 5}q2-1 2-6 0-7 5-7t5 7q0 5 2 6z" fill="#e0b04f"/><circle cx="${x}" cy="${y + 7}" r="2.2" fill="#8a5a17"/>`,
  (x, y) => `<circle cx="${x}" cy="${y}" r="7" fill="#efe3c8"/><path d="M${x - 5} ${y - 2}h10M${x - 5} ${y + 2}h10" stroke="#a5242a" stroke-width="1.6"/>`,
];
let uidN = 0; // id unici: l'albero compare in più punti della pagina
export function tree(n, star, fresh = false) {
  const u = ++uidN;
  const tiers = [[262, 86, 78], [222, 72, 74], [182, 58, 68], [144, 44, 60], [108, 30, 52]], r = seeded(5); let g = '', nd = ['', ''];
  for (const [y, w, h] of tiers) {
    let edge = ''; const k = 6; for (let i = 0; i < k; i++) { const x0 = 130 + w - (2 * w / k) * i, x1 = x0 - 2 * w / k; edge += `Q${(x0 + x1) / 2} ${y + 17} ${x1} ${y + (i % 2 ? 3 : 7)}`; }
    g += `<path d="M130 ${y - h}Q${130 + w * .4} ${y - h * .3} ${130 + w} ${y + 3}${edge}Q${130 - w * .4} ${y - h * .3} 130 ${y - h}Z" fill="url(#t-g${u})"/>`;
    for (let i = 0; i < 70; i++) { const t = r(), yy = y - h * (1 - t) + 4, x = 130 + (r() - .5) * 2 * w * t * .85; nd[i % 2] += `M${x.toFixed(1)} ${yy.toFixed(1)}l${((x - 130) * .06 + (r() - .5) * 4).toFixed(1)} ${(5 + r() * 5).toFixed(1)}`; }
  }
  const deco = SLOTS.slice(0, Math.min(n, SLOTS.length)).map(([x, y], i) => `<g class="deco ${fresh && i === Math.min(n, SLOTS.length) - 1 ? 'fresh' : ''}">${DECO[i % DECO.length](x, y)}</g>`).join('');
  return `<svg class="tree ${star ? 'star-on' : ''}" viewBox="0 0 260 330" role="img" aria-label="Albero con ${n} decorazioni, stella ${star ? 'accesa' : 'spenta'}"><defs>
    <linearGradient id="t-g${u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2f6a48"/><stop offset="1" stop-color="#143524"/></linearGradient>
    <radialGradient id="t-star${u}"><stop offset="0" stop-color="#ffd884" stop-opacity=".75"/><stop offset="1" stop-color="#ffd884" stop-opacity="0"/></radialGradient></defs>
    <rect x="120" y="268" width="20" height="36" fill="#3a2417"/><path d="M98 300h64l-7 26h-50z" fill="#74191d"/><path d="M96 298h68v8h-68z" fill="#8f2329"/>${g}
    <path d="${nd[0]}" stroke="#4a8a60" stroke-opacity=".5" stroke-width="1.3"/><path d="${nd[1]}" stroke="#0d2619" stroke-opacity=".7" stroke-width="1.5"/>${deco}
    <circle class="star-halo" cx="130" cy="46" r="46" fill="url(#t-star${u})"/><path class="star" d="M130 26l5.6 13.3 14.4 1.2-11 9.4 3.4 14-12.4-7.5-12.4 7.5 3.4-14-11-9.4 14.4-1.200z"/></svg>`;
}
/* ---------- calza della Befana ---------- */
export function stocking(n, max = 12) {
  const u = ++uidN, k = Math.min(1, n / max), y = 250 - k * 178, r = seeded(9); let gifts = '';
  const c = ['#d98a2b', '#a5242a', '#e9dcc0', '#7a5230', '#d39a37', '#2f6a48'];
  for (let i = 0; i < 90; i++) { const gy = 246 - i * 2, gx = 52 + r() * 130; if (gy > y + 4) gifts += `<circle cx="${gx.toFixed()}" cy="${gy}" r="${(8 + r() * 5).toFixed(1)}" fill="${c[i % 6]}"/><circle cx="${(gx - 3).toFixed()}" cy="${gy - 3}" r="2" fill="#fff" opacity=".35"/>`; }
  return `<svg class="calza" viewBox="0 0 220 270" role="img" aria-label="Calza piena al ${Math.round(k * 100)}%"><defs><clipPath id="c-cl${u}"><path d="M58 50h72v96q0 22 30 36 34 16 24 46-10 28-52 20-58-11-68-52-6-24-6-60z"/></clipPath></defs>
    <path d="M58 50h72v96q0 22 30 36 34 16 24 46-10 28-52 20-58-11-68-52-6-24-6-60z" fill="#4d1015"/><g clip-path="url(#c-cl${u})">${gifts}</g>
    <path d="M58 50h72v96q0 22 30 36 34 16 24 46-10 28-52 20-58-11-68-52-6-24-6-60z" fill="#a5242a" fill-opacity=".28" stroke="#c4454a" stroke-width="4"/>
    <path d="M94 18q-14 0-14 14" stroke="#d39a37" stroke-width="4" fill="none"/><rect x="48" y="30" width="92" height="30" rx="12" fill="#efe3c8"/><path d="M62 38v14M80 38v14M98 38v14M116 38v14" stroke="#c9b88f" stroke-width="2"/></svg>`;
}
/* ---------- piccole illustrazioni per le sorprese ---------- */
export const ART = {
  natale: '<path d="M22 52h76v44H22z" fill="#8f2329"/><path d="M16 40h88v16H16z" fill="#a8292f"/><path d="M53 40h14v56H53z" fill="#d9b25f"/><path d="M60 40C44 14 22 22 32 34c6 7 20 6 28 6 8 0 22 1 28-6 10-12-12-20-28 6z" fill="none" stroke="#d9b25f" stroke-width="6"/>',
  tazza: '<path d="M28 46h54v28q0 22-27 22T28 74z" fill="#a5242a"/><path d="M82 54q18-2 16 12t-18 12" fill="none" stroke="#a5242a" stroke-width="7"/><ellipse cx="55" cy="47" rx="27" ry="7" fill="#4a2a1a"/><rect x="42" y="40" width="12" height="9" rx="3" fill="#f3ead6"/><rect x="57" y="43" width="11" height="8" rx="3" fill="#e6d8bb"/><path d="M46 30q-7-8 0-15t0-13M63 32q-7-8 0-15t0-13" fill="none" stroke="#f3ead6" stroke-opacity=".5" stroke-width="3" stroke-linecap="round"/>',
  stella: '<path d="M60 12l12 32 34 2-26 21 9 33-29-19-29 19 9-33-26-21 34-2z" fill="#e0b04f"/><path d="M60 12v69M106 46L40 67M89 100L48 44M31 100l41-56M14 46l66 21" stroke="#fff0c9" stroke-opacity=".5" stroke-width="1.5"/>',
  dado: '<rect x="26" y="24" width="68" height="68" rx="13" fill="#efe3c8" transform="rotate(-10 60 58)"/><g fill="#8f2329" transform="rotate(-10 60 58)"><circle cx="42" cy="40" r="6"/><circle cx="78" cy="40" r="6"/><circle cx="60" cy="58" r="6"/><circle cx="42" cy="76" r="6"/><circle cx="78" cy="76" r="6"/></g>',
  busta: '<rect x="16" y="30" width="88" height="58" rx="5" fill="#efe3c8"/><path d="M18 33l42 32 42-32" fill="none" stroke="#bba874" stroke-width="3"/><circle cx="60" cy="64" r="11" fill="#a5242a"/><path d="M55 64l4 4 7-8" stroke="#f3ead6" stroke-width="2.5" fill="none"/>',
  libro: '<path d="M60 34Q38 20 14 28v58q24-7 46 7 22-14 46-7V28q-24-8-46 6z" fill="#efe3c8"/><path d="M60 34v59" stroke="#bba874" stroke-width="3"/><path d="M24 42q14-3 26 3M24 54q14-3 26 3M24 66q14-3 26 3M70 45q12-6 26-3M70 57q12-6 26-3" stroke="#9a8a62" stroke-width="2.5" fill="none"/><path d="M78 26v34l7-6 7 6V25z" fill="#a5242a"/>',
  fuochi: (() => { let s = ''; [[42, 46, 30, '#e0b04f', 14], [84, 34, 20, '#d9493d', 12], [78, 82, 24, '#f3ead6', 12]].forEach(([x, y, r, c, n]) => { for (let i = 0; i < n; i++) { const a = i / n * 6.283; s += `<path d="M${(x + Math.cos(a) * r * .35).toFixed(1)} ${(y + Math.sin(a) * r * .35).toFixed(1)}L${(x + Math.cos(a) * r).toFixed(1)} ${(y + Math.sin(a) * r).toFixed(1)}" stroke="${c}" stroke-width="3" stroke-linecap="round"/>`; } }); return s; })(),
  frase: '<path d="M60 14q16 20 0 34-16-14 0-34z" fill="#ffd27a"/><path d="M60 26q8 12 0 20-8-8 0-20z" fill="#f28c2e"/><rect x="48" y="52" width="24" height="44" rx="4" fill="#efe3c8"/><path d="M48 60q6 10 12 0t12 0" fill="#fbf5e6"/><ellipse cx="60" cy="98" rx="30" ry="6" fill="#d39a37"/>',
  sfida: '<path d="M34 96L78 28l12 8-44 68-14 6z" fill="#d39a37"/><path d="M78 28l6-9 12 8-6 9z" fill="#a5242a"/><path d="M34 96l12 8-14 6z" fill="#efe3c8"/><path d="M58 104h42" stroke="#efe3c8" stroke-width="4" stroke-linecap="round"/>',
};
export const art = k => `<svg class="art" viewBox="0 0 120 120" aria-hidden="true">${ART[k]}</svg>`;

export const sceneHTML = () => `<div class="wall"></div><div class="glow"></div>
  <div class="window">${landscape()}<canvas id="snow"></canvas><i class="mull v"></i><i class="mull h1"></i><i class="mull h2"></i><i class="ribbon"></i></div>
  <div class="hearth">${fireplace()}</div><div class="room-tree" id="room-tree"></div>`;
