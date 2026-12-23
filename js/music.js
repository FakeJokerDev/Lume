// Riconoscimento dei link YouTube e Spotify, player incorporato ufficiale, preferiti.
import { S, commit, esc, uid, emit, on } from './store.js';
import * as sp from './spotify.js';
import { ask } from './ui.js';

const APP = { youtube: 'YouTube', spotify: 'Spotify' };
const KINDS = { playlist: 'Playlist', album: 'Album', track: 'Brano', artist: 'Artista', episode: 'Episodio', show: 'Podcast', video: 'Video' };
class LinkError extends Error { constructor(m, open, app) { super(m); this.open = open; this.app = app; } }

export function parseLink(input) {
  const text = String(input || '').trim();
  if (!text) throw new LinkError('Incolla prima un link di YouTube o Spotify.');
  const uri = text.match(/^spotify:(playlist|album|track|artist|episode|show):([A-Za-z0-9]{22})$/);
  if (uri) return spotify(uri[1], uri[2]);
  // Accetta anche un testo di condivisione o un codice <iframe> che contiene il link.
  const found = text.match(/https?:\/\/[^\s"'<>]+/i)?.[0] || (/^[\w.-]+\.[a-z]{2,}\/\S+$/i.test(text) ? 'https://' + text : null);
  let u; try { u = new URL(found.replace(/&amp;/g, '&')); } catch { throw new LinkError('Questo non sembra un link. Copialo dal pulsante Condividi di YouTube o Spotify.'); }
  const host = u.hostname.toLowerCase().replace(/^(www|m)\./, ''), seg = u.pathname.split('/').filter(Boolean);

  if (['youtube.com', 'music.youtube.com', 'youtu.be', 'youtube-nocookie.com'].includes(host)) {
    let id = host === 'youtu.be' ? seg[0] : u.searchParams.get('v');
    if (!id && ['embed', 'shorts', 'live', 'v'].includes(seg[0]) && seg[1] !== 'videoseries') id = seg[1];
    let list = u.searchParams.get('list');
    if (id && !/^[\w-]{11}$/.test(id)) throw new LinkError('Il link YouTube è incompleto: il codice del video non è valido.', u.href, 'youtube');
    if (list && !/^[\w-]{2,64}$/.test(list)) list = null;
    const priv = list && /^(WL|LL|LM)$/.test(list), mix = list && /^RD/.test(list);
    if (!id && priv) throw new LinkError('Questa è una lista personale (Guarda più tardi o Mi piace): YouTube non permette di incorporarla.', u.href, 'youtube');
    if (!id && mix) throw new LinkError('I mix automatici di YouTube non si possono incorporare. Usa una playlist o un video.', u.href, 'youtube');
    if (priv || mix) list = null;
    if (!id && !list) throw new LinkError('È un link YouTube, ma non porta a un video o a una playlist.', u.href, 'youtube');
    const q = new URLSearchParams({ playsinline: 1, rel: 0, enablejsapi: 1, ...(list ? { list } : {}) });
    if (location.origin.startsWith('http')) q.set('origin', location.origin);
    return {
      app: 'youtube', kind: list ? 'playlist' : 'video',
      embed: `https://www.youtube.com/embed/${id || 'videoseries'}?${q}`,
      open: id ? `https://www.youtube.com/watch?v=${id}${list ? '&list=' + list : ''}` : `https://www.youtube.com/playlist?list=${list}`,
    };
  }
  if (host === 'open.spotify.com' || host === 'play.spotify.com') {
    const s = seg.filter(x => !/^intl-/.test(x) && x !== 'embed');
    if (s[0] === 'user' && s[2] === 'playlist') s.splice(0, 2);
    if (s[0] === 'collection') throw new LinkError('I "Brani che ti piacciono" sono privati e non si possono incorporare. Crea una playlist e usa il suo link.', u.href, 'spotify');
    if (!(s[0] in KINDS) || s[0] === 'video') throw new LinkError('È un link Spotify, ma non porta a una playlist, un album o un brano.', u.href, 'spotify');
    if (!/^[A-Za-z0-9]{22}$/.test(s[1] || '')) throw new LinkError('Il link Spotify è incompleto: il codice non è valido.', u.href, 'spotify');
    return spotify(s[0], s[1]);
  }
  if (/(^|\.)spotify\.(link|com)$|^spoti\.fi$|\.app\.link$/.test(host))
    throw new LinkError('È un link Spotify abbreviato, che da qui non si può leggere. Aprilo, poi copia il link completo che inizia con open.spotify.com.', u.href, 'spotify');
  throw new LinkError('Riconosco solo link di YouTube e Spotify.', u.href, u.hostname);
}
const spotify = (kind, id) => ({ app: 'spotify', kind, uri: `spotify:${kind}:${id}`, embed: `https://open.spotify.com/embed/${kind}/${id}?utm_source=lume`, open: `https://open.spotify.com/${kind}/${id}` });

/* ---------- player ---------- */
const dock = document.getElementById('player');
const $ = s => dock.querySelector(s);
let now = null, timer = 0;

const YTERR = {
  2: 'YouTube non riconosce questo video.', 5: 'YouTube non riesce a riprodurlo in questo browser.',
  100: 'Il video è stato rimosso oppure è privato.', 101: 'Chi ha pubblicato il video non permette di riprodurlo fuori da YouTube.',
  150: 'Chi ha pubblicato il video non permette di riprodurlo fuori da YouTube.', 153: 'YouTube rifiuta il player perché la pagina non è pubblicata su un indirizzo HTTPS.',
};
function fault(msg) { $('.use-embed')?.remove(); const e = $('.player-err'); e.hidden = !msg; e.querySelector('p').textContent = msg || ''; }

let ytApi;
function loadYT() { // API ufficiale: serve solo a sapere se il video dà errore
  return (ytApi ||= new Promise((ok, no) => {
    if (window.YT?.Player) return ok();
    window.onYouTubeIframeAPIReady = ok;
    const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = () => { ytApi = null; s.remove(); no(); }; document.head.append(s);
  }));
}
export function play(url, name = '', { save = true, embed = false, go = save } = {}) {
  const l = parseLink(url); // può lanciare LinkError
  clearTimeout(statT); if (now?.account && playing && l.app !== 'spotify') sp.pause().catch(() => {});
  now = { url, name, ...l };
  clearTimeout(timer); fault('');
  if (l.app === 'spotify' && sp.connected() && !embed) return playAccount(l, name, save, go);
  const f = document.createElement('iframe');
  f.id = 'yt-' + uid(); f.title = `Player ${APP[l.app]}`;
  f.allow = 'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture';
  f.allowFullscreen = true; f.referrerPolicy = 'strict-origin-when-cross-origin';
  f.src = l.embed;
  f.addEventListener('load', () => clearTimeout(timer));
  $('.player-frame').replaceChildren(f);
  $('.player-name').textContent = name || `${KINDS[l.kind]} ${APP[l.app]}`;
  $('.player-open').href = $('.player-err a').href = l.open;
  $('.player-open').textContent = `Apri in ${APP[l.app]}`; $('.player-err a').textContent = `Apri in ${APP[l.app]}`;
  dock.dataset.app = l.app; dock.dataset.kind = l.kind; dock.hidden = false; document.body.classList.add('has-player');
  if (!navigator.onLine) fault('Sei offline: la musica in streaming torna quando c\'è rete.');
  else timer = setTimeout(() => fault(`${APP[l.app]} non risponde. Controlla la rete o eventuali blocchi della pubblicità.`), 15000);
  if (l.app === 'youtube' && navigator.onLine) loadYT().then(() => {
    if (!f.isConnected) return;
    new YT.Player(f, { events: { onError: e => { if (f.isConnected) fault(YTERR[e.data] || 'YouTube segnala un errore con questo contenuto.'); } } });
  }).catch(() => {});
  if (save) { S.music.last = { url, name }; commit('music'); } else emit('music');
}
export function stop() {
  clearTimeout(timer); clearTimeout(statT); if (now?.account && playing) sp.pause().catch(() => {}); playing = false; $('.player-frame').replaceChildren(); dock.hidden = true; now = null;
  document.body.classList.remove('has-player'); S.music.last = null; commit('music');
}

/* ---------- riproduzione con l'account Spotify ---------- */
let playing = false, statT = 0, seq = 0, device = localStorage.getItem('lume.spotify.dispositivo') || '';
const svg = n => `<svg class="i"><use href="#i-${n}"/></svg>`;
function playAccount(l, name, save, go) {
  now.account = true; playing = false;
  dock.dataset.app = 'account'; dock.dataset.kind = l.kind; dock.hidden = false; document.body.classList.add('has-player');
  $('.player-open').href = $('.player-err a').href = l.open; $('.player-open').textContent = $('.player-err a').textContent = 'Apri in Spotify';
  $('.player-name').textContent = name || `${KINDS[l.kind]} Spotify`;
  $('.player-frame').innerHTML = `<div class="sp"><img alt="" hidden><div class="sp-t"><b>${esc(name || KINDS[l.kind])}</b><span>Spotify</span></div>
    <div class="sp-c"><button class="icon" data-c="prev" aria-label="Brano precedente"><span class="flip">${svg('skip')}</span></button><button class="icon main" data-c="toggle" aria-label="Riproduci">${svg('play')}</button><button class="icon" data-c="next" aria-label="Brano successivo">${svg('skip')}</button></div>
    <button class="btn small sp-dev" data-c="device">Dove ascoltare</button></div>`;
  if (save) { S.music.last = { url: now.url, name }; commit('music'); } else emit('music');
  if (go) control('play'); else status();
}
async function status() { // interroga Spotify solo mentre l'app è visibile
  clearTimeout(statT); if (!now?.account) return; const me = ++seq;
  if (!document.hidden) try { const st = await sp.now(); if (me !== seq || !now?.account) return; paint(st); } catch (e) { if (me === seq && e.reason === 'auth') fault(e.message); }
  if (me === seq) statT = setTimeout(status, playing ? 5000 : 15000);
}
function paint(st) {
  const t = st?.item, box = $('.sp'); if (!box) return; playing = !!st?.is_playing;
  const b = box.querySelector('[data-c=toggle]'); b.innerHTML = svg(playing ? 'pause' : 'play'); b.setAttribute('aria-label', playing ? 'Metti in pausa' : 'Riproduci');
  if (t) {
    box.querySelector('b').textContent = t.name; box.querySelector('.sp-t span').textContent = (t.artists || []).map(a => a.name).join(', ') || t.show?.name || '';
    const src = (t.album?.images || t.images || [])[0]?.url, img = box.querySelector('img'); if (src && /^https:/.test(src)) { if (img.src !== src) img.src = src; img.hidden = false; }
  }
  if (st?.device) { box.querySelector('.sp-dev').textContent = `Su ${st.device.id === sp.localId() ? 'questo browser' : st.device.name}`; if (st.device.id && st.device.id !== sp.localId()) remember(st.device.id); }
}
const remember = d => { device = d; localStorage.setItem('lume.spotify.dispositivo', d); };
async function control(c) {
  const l = now; if (!l?.account) return; fault('');
  try {
    if (c === 'next' || c === 'prev') await sp[c]();
    else if (c === 'device') return pickDevice(false);
    else if (c === 'toggle' && playing) await sp.pause();
    else {
      if (sp.localId()) sp.localDevice(); // sblocca l'audio su iOS dentro il tocco
      const st = await sp.now().catch(e => { if (e.reason === 'device') return null; throw e; }), same = st?.item && (st.context?.uri === l.uri || st.item.uri === l.uri);
      const target = st?.device?.id || sp.localId() || (await sp.devices()).find(d => d.is_active || d.id === device)?.id;
      if (!target) return pickDevice(true);
      await sp.start(c === 'toggle' && same ? null : l, target);
    }
    if (now === l) setTimeout(status, 600);
  } catch (e) {
    if (now !== l) return; if (e.reason === 'device') return pickDevice(true);
    fault(e.message); if (e.reason === 'premium' || e.reason === 'auth') offerEmbed();
  }
}
function offerEmbed() {
  if ($('.use-embed')) return; const b = document.createElement('button'); b.className = 'btn small use-embed'; b.textContent = 'Usa il player incorporato';
  b.onclick = () => { b.remove(); play(now.url, now.name, { embed: true }); }; $('.player-err').append(b);
}
async function pickDevice(fresh) {
  const l = now; let list; try { list = await sp.devices(); } catch (e) { return fault(e.message); }
  const r = await ask({
    title: 'Dove vuoi ascoltare?', html: `<div class="devs">${list.filter(d => d.id !== sp.localId()).map(d => `<button type="button" class="btn" data-d="${esc(d.id)}">${esc(d.name)}${d.is_active ? ' (in uso)' : ''}</button>`).join('')}<button type="button" class="btn" data-d="qui">In questo browser</button></div>
      <p class="muted">Non vedi il tuo dispositivo? Apri lì l'app Spotify, fai partire un brano per un attimo e riprova. Su iPhone scegli l'iPhone, non il browser: la musica continua anche a schermo bloccato.</p>`,
    actions: [{ label: 'Annulla', value: null }],
    setup: (m, close) => { m.querySelector('.devs').onclick = e => { const b = e.target.closest('[data-d]'); if (b) close(b.dataset.d === 'qui' ? sp.localDevice() : b.dataset.d); }; },
  });
  if (!r || now !== l) return;
  try { const d = await r; if (d !== sp.localId()) remember(d); fresh ? await sp.start(l, d) : await sp.transfer(d); setTimeout(status, 800); }
  catch (e) { fault(e.message); if (e.reason === 'premium') offerEmbed(); }
}
dock.addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (b) control(b.dataset.c); });
on('spotify', () => { if (now?.account) status(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) status(); });
const spBox = document.getElementById('spotify-box');
spBox.onclick = e => {
  const a = e.target.closest('[data-sp]')?.dataset.sp;
  if (a === 'on') sp.openConnect();
  if (a === 'list') sp.openPlaylists((u, n) => attempt(() => play(u, n)));
  if (a === 'off') { const l = now; if (l?.account) stop(); sp.disconnect(); emit('toast', { text: 'Spotify scollegato da questo dispositivo.' }); }
};

export const isPlaying = () => !!now;
export function setMini(v) {
  dock.classList.toggle('mini', v);
  const b = $('.player-size'); b.textContent = v ? 'Ingrandisci' : 'Riduci'; b.setAttribute('aria-expanded', !v);
}
$('.player-size').onclick = () => setMini(!dock.classList.contains('mini'));
$('.player-stop').onclick = stop;
addEventListener('online', () => { if (now && S.music.last && !$('.player-err').hidden) play(S.music.last.url, S.music.last.name, { save: false }); });

/* ---------- pannello ---------- */
const form = document.getElementById('music-form'), msg = document.getElementById('music-msg'), list = document.getElementById('favs');
export function showError(e) {
  msg.hidden = false;
  msg.innerHTML = `<p>${esc(e.message)}</p>` + (e.open ? `<a class="btn small" target="_blank" rel="noopener" href="${esc(e.open)}">Apri in ${esc(APP[e.app] || e.app)}</a>` : '');
}
const attempt = fn => { msg.hidden = true; try { fn(); return true; } catch (e) { if (!(e instanceof LinkError)) throw e; showError(e); return false; } };
form.onsubmit = e => {
  e.preventDefault();
  if (attempt(() => play(form.url.value, form.name.value.trim()))) setMini(false);
};
form.querySelector('[data-save]').onclick = () => attempt(() => {
  const l = parseLink(form.url.value), cat = form.cat.value;
  S.music.favs.push({ id: uid(), name: form.name.value.trim() || `${KINDS[l.kind]} ${APP[l.app]}`, url: form.url.value.trim(), cat });
  S.music.cat = cat; form.reset(); commit('music');
  emit('toast', { text: 'Playlist salvata.' });
});
const LABEL = { studio: 'Studio', pausa: 'Pausa', natale: 'Natale' };
document.getElementById('cat-tabs').onclick = e => { const b = e.target.closest('[data-cat]'); if (b) { S.music.cat = b.dataset.cat; commit('music'); } };
list.onclick = e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const i = S.music.favs.findIndex(f => f.id === b.closest('li').dataset.id), f = S.music.favs[i]; if (!f) return;
  if (b.dataset.act === 'play') attempt(() => play(f.url, f.name));
  else {
    S.music.favs.splice(i, 1); commit('music');
    emit('toast', { text: `"${f.name}" eliminata.`, action: 'Annulla', fn: () => { S.music.favs.splice(i, 0, f); commit('music'); } });
  }
};
export function render() {
  if (spBox.dataset.on !== String(sp.connected())) { spBox.dataset.on = sp.connected(); spBox.innerHTML = sp.panel(); }
  const cat = S.music.cat, favs = S.music.favs.filter(f => f.cat === cat);
  document.querySelectorAll('#cat-tabs [data-cat]').forEach(b => b.setAttribute('aria-pressed', b.dataset.cat === cat));
  if (document.activeElement !== form.cat) form.cat.value = cat;
  list.innerHTML = favs.length ? favs.map(f => `<li data-id="${f.id}" ${now?.url === f.url ? 'class="on"' : ''}>
    <button class="fav" data-act="play"><svg class="i"><use href="#i-play"/></svg><span>${esc(f.name)}</span></button>
    <button class="icon" data-act="del" aria-label="Elimina ${esc(f.name)}"><svg class="i"><use href="#i-x"/></svg></button></li>`).join('')
    : `<li class="empty">Nessuna playlist in "${LABEL[cat]}". Incolla un link qui sopra e premi Salva.</li>`;
}
// Tema Natale: sceglie la prima playlist natalizia salvata, senza interrompere ciò che già suona.
export function pickXmas() {
  S.music.cat = 'natale';
  const f = S.music.favs.find(f => f.cat === 'natale');
  if (f && !now) try { play(f.url, f.name, { go: false }); setMini(true); } catch (e) { showError(e); }
}
on('music all', render);
export function init() {
  render();
  if (S.music.last) { try { play(S.music.last.url, S.music.last.name, { save: false }); setMini(true); } catch { S.music.last = null; } }
  else if (S.settings.theme === 'natale') pickXmas();
}
