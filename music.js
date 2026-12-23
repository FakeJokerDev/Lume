// Riconoscimento dei link YouTube e Spotify, player incorporato ufficiale, preferiti.
import { S, commit, esc, uid, emit, on } from './store.js';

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
const spotify = (kind, id) => ({ app: 'spotify', kind, embed: `https://open.spotify.com/embed/${kind}/${id}?utm_source=lume`, open: `https://open.spotify.com/${kind}/${id}` });

/* ---------- player ---------- */
const dock = document.getElementById('player');
const $ = s => dock.querySelector(s);
let now = null, timer = 0;

const YTERR = {
  2: 'YouTube non riconosce questo video.', 5: 'YouTube non riesce a riprodurlo in questo browser.',
  100: 'Il video è stato rimosso oppure è privato.', 101: 'Chi ha pubblicato il video non permette di riprodurlo fuori da YouTube.',
  150: 'Chi ha pubblicato il video non permette di riprodurlo fuori da YouTube.', 153: 'YouTube rifiuta il player perché la pagina non è pubblicata su un indirizzo HTTPS.',
};
function fault(msg) { const e = $('.player-err'); e.hidden = !msg; e.querySelector('p').textContent = msg || ''; }

let ytApi;
function loadYT() { // API ufficiale: serve solo a sapere se il video dà errore
  return (ytApi ||= new Promise((ok, no) => {
    if (window.YT?.Player) return ok();
    window.onYouTubeIframeAPIReady = ok;
    const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = () => { ytApi = null; s.remove(); no(); }; document.head.append(s);
  }));
}
export function play(url, name = '', { save = true } = {}) {
  const l = parseLink(url); // può lanciare LinkError
  now = { url, ...l };
  clearTimeout(timer); fault('');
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
  clearTimeout(timer); $('.player-frame').replaceChildren(); dock.hidden = true; now = null;
  document.body.classList.remove('has-player'); S.music.last = null; commit('music');
}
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
  if (f && !now) try { play(f.url, f.name); setMini(true); } catch (e) { showError(e); }
}
on('music all', render);
export function init() {
  render();
  if (S.music.last) { try { play(S.music.last.url, S.music.last.name, { save: false }); setMini(true); } catch { S.music.last = null; } }
  else if (S.settings.theme === 'natale') pickXmas();
}
