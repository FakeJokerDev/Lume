// Attività, materie, esami e statistiche.
import { S, commit, on, esc, uid, dayKey, parseDay, addDays, daysBetween, dayMs, dayBySubject, goalFor, streak, poms, minLabel, isRest, PALETTE, doneOf } from './store.js';
import { changeSubject } from './timer.js';
import { ask, toast } from './ui.js';
import { todo, useBlock } from './piano.js';

const $ = id => document.getElementById(id);
export const subj = id => S.subjects.find(s => s.id === id);
const dot = id => `<i class="dot" style="background:${subj(id)?.color || 'var(--line2)'}"></i>`;
const icon = n => `<svg class="i"><use href="#i-${n}"/></svg>`;
export const subjectOptions = sel => `<option value="">Senza materia</option>` + S.subjects.map(s => `<option value="${s.id}" ${s.id === sel ? 'selected' : ''}>${esc(s.name)}</option>`).join('');

/* ---------- attività ---------- */
const form = $('task-form');
form.onsubmit = e => {
  e.preventDefault(); const title = form.elements.title.value.trim(); if (!title) return;
  const t = { id: uid(), title, subject: form.subject.value || null, est: Math.min(99, Math.max(1, Math.round(+form.est.value) || 1)), base: 0, closed: false };
  S.tasks.push(t);
  if (!S.current.task && S.timer.status !== 'running') S.current.task = t.id;
  form.elements.title.value = ''; form.est.value = 1; commit('study');
};

$('tasks').onclick = async e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const i = S.tasks.findIndex(t => t.id === b.closest('li').dataset.id); let t = S.tasks[i]; if (!t) return;
  const cur = S.current.task === t.id;
  if (b.dataset.act === 'pick') changeSubject(() => { S.current.task = cur ? null : t.closed ? S.current.task : t.id; });
  if (b.dataset.act === 'done') changeSubject(() => { if (cur) { S.current.subject = t.subject; S.current.task = null; } t.closed = !t.closed; });
  if (b.dataset.act === 'edit') {
    const r = await ask({
      title: 'Modifica attività', html: `<label>Titolo<input name="title" maxlength="140" required value="${esc(t.title)}"></label><label>Materia<select name="subject">${subjectOptions(t.subject)}</select></label>
        <div class="row"><label class="grow">Pomodori stimati<input type="number" inputmode="numeric" name="est" min="1" max="99" value="${t.est}"></label><label class="grow">Completati<input type="number" inputmode="numeric" name="done" min="0" max="999" value="${doneOf(t)}"></label></div>`,
      actions: [{ label: 'Elimina', value: 'del', danger: true }, { label: 'Annulla', value: null }, { label: 'Salva', submit: true, primary: true }],
    });
    t = S.tasks.find(x => x.id === t.id); if (!r || !t) return;
    if (r === 'del') {
      changeSubject(() => { S.tasks = S.tasks.filter(x => x.id !== t.id); if (S.current.task === t.id) S.current.task = null; });
      return toast({ text: `"${t.title}" eliminata.`, action: 'Annulla', fn: () => { S.tasks.splice(i, 0, t); commit('study'); } });
    }
    changeSubject(() => Object.assign(t, { title: r.title.trim() || t.title, subject: r.subject || null, est: Math.min(99, Math.max(1, Math.round(+r.est) || 1)), base: Math.min(999, Math.max(0, Math.round(+r.done) || 0)) - (doneOf(t) - t.base) }));
  }
};
function renderTasks() {
  const sel = form.subject.value; form.subject.innerHTML = subjectOptions(sel);
  const l = [...S.tasks].sort((a, b) => a.closed - b.closed);
  $('tasks').innerHTML = l.length ? l.map(t => `<li data-id="${t.id}" class="task ${t.closed ? 'closed' : ''} ${S.current.task === t.id ? 'on' : ''}">
    <button class="tick" data-act="done" aria-pressed="${t.closed}" aria-label="${t.closed ? 'Riapri' : 'Segna come fatta'}: ${esc(t.title)}">${icon('check')}</button>
    <button class="body" data-act="pick" aria-pressed="${S.current.task === t.id}"><span class="t">${esc(t.title)}</span><span class="muted">${dot(t.subject)}${esc(subj(t.subject)?.name || 'Senza materia')}, ${doneOf(t)} di ${t.est}${S.current.task === t.id ? ', in corso' : ''}</span></button>
    <button class="icon" data-act="edit" aria-label="Modifica ${esc(t.title)}">${icon('edit')}</button></li>`).join('') : '<li class="empty">Aggiungi la prima attività, poi toccala per lavorarci con il timer.</li>';
}

/* ---------- materie ---------- */
async function editSubject(s) {
  const c = s?.color || PALETTE.find(p => !S.subjects.some(x => x.color === p)) || PALETTE[S.subjects.length % PALETTE.length];
  const r = await ask({
    title: s ? 'Modifica materia' : 'Nuova materia', html: `<label>Nome<input name="name" maxlength="60" required value="${esc(s?.name || '')}" placeholder="Analisi 2"></label>
      <fieldset class="colors"><legend>Colore</legend>${PALETTE.map((p, i) => `<label style="--c:${p}"><input type="radio" name="color" value="${p}" ${p === c ? 'checked' : ''} aria-label="Colore ${i + 1}"></label>`).join('')}<label class="own" style="--c:${c}"><input type="radio" name="color" value="mio" ${PALETTE.includes(c) ? '' : 'checked'} aria-label="Colore personalizzato"><input type="color" name="own" value="${c}" aria-label="Scegli un altro colore"></label></fieldset>`,
    actions: [...(s ? [{ label: 'Elimina', value: 'del', danger: true }] : []), { label: 'Annulla', value: null }, { label: 'Salva', submit: true, primary: true }],
    setup: m => { m.querySelector('[name=own]').oninput = e => { e.target.parentNode.style.setProperty('--c', e.target.value); m.querySelector('[value=mio]').checked = true; }; },
  });
  if (!r || (s && !(s = subj(s.id)))) return;
  if (r === 'del') {
    // Il tempo già registrato resta nelle statistiche, sotto "Senza materia".
    const snap = JSON.stringify([S.subjects, S.tasks, S.exams, S.plan.blocks, S.current]);
    changeSubject(() => {
      S.subjects = S.subjects.filter(x => x.id !== s.id);
      for (const x of [...S.tasks, ...S.exams, ...S.plan.blocks]) if (x.subject === s.id) x.subject = null;
      if (S.current.subject === s.id) S.current.subject = null;
    });
    return toast({ text: `"${s.name}" eliminata. Il tempo studiato resta nelle statistiche.`, action: 'Annulla', fn: () => { [S.subjects, S.tasks, S.exams, S.plan.blocks, S.current] = JSON.parse(snap); commit('study', 'log'); } });
  }
  const color = r.color === 'mio' ? r.own : r.color, name = r.name.trim(); if (!name) return;
  if (s) Object.assign(s, { name, color }); else S.subjects.push({ id: uid(), name, color });
  commit('study', 'log');
}
$('add-subject').onclick = () => editSubject();
$('subjects').onclick = e => { const b = e.target.closest('[data-id]'); if (b) editSubject(subj(b.dataset.id)); };

/* ---------- esami ---------- */
async function editExam(x) {
  const r = await ask({
    title: x ? 'Modifica esame' : 'Nuovo esame', html: `<label>Nome<input name="name" maxlength="80" required value="${esc(x?.name || '')}" placeholder="Scritto di Fisica 1"></label><label>Data<input type="date" name="date" required value="${x?.date || ''}"></label><label>Materia<select name="subject">${subjectOptions(x?.subject)}</select></label>`,
    actions: [...(x ? [{ label: 'Elimina', value: 'del', danger: true }] : []), { label: 'Annulla', value: null }, { label: 'Salva', submit: true, primary: true }],
  });
  if (!r || (x && !(x = S.exams.find(y => y.id === x.id)))) return;
  if (r === 'del') { S.exams = S.exams.filter(y => y !== x); commit('study'); return toast({ text: `"${x.name}" eliminato.`, action: 'Annulla', fn: () => { S.exams.push(x); commit('study'); } }); }
  const v = { name: r.name.trim(), date: r.date, subject: r.subject || null }; if (!v.name || !v.date) return;
  x ? Object.assign(x, v) : S.exams.push({ id: uid(), ...v, ore: 0, dal: dayKey() }); commit('study');
}
$('add-exam').onclick = () => editExam();
$('exams').onclick = e => { const b = e.target.closest('[data-id]'); if (b) editExam(S.exams.find(x => x.id === b.dataset.id)); };
function renderExams() {
  const l = S.exams.map(x => ({ ...x, n: daysBetween(new Date(), parseDay(x.date)) })).sort((a, b) => (a.n < 0) - (b.n < 0) || a.n - b.n);
  $('exams').innerHTML = l.length ? l.map(x => `<li><button class="exam ${x.n < 0 ? 'past' : ''}" data-id="${x.id}"><span class="n"><b>${Math.abs(x.n)}</b>${Math.abs(x.n) === 1 ? 'giorno' : 'giorni'}${x.n < 0 ? ' fa' : ''}</span>
    <span class="body"><span class="t">${esc(x.name)}</span><span class="muted">${x.subject ? dot(x.subject) : ''}${x.n === 0 ? 'Oggi. In bocca al lupo!' : parseDay(x.date).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })}</span></span></button></li>`).join('')
    : '<li class="empty">Aggiungi una data per vedere quanti giorni mancano.</li>';
  $('subjects').innerHTML = S.subjects.length ? S.subjects.map(s => `<li><button data-id="${s.id}" class="tag">${dot(s.id)}${esc(s.name)}</button></li>`).join('') : '<li class="empty">Crea le tue materie per dividere il tempo nelle statistiche.</li>';
}

/* ---------- scelta dell'attività corrente ---------- */
export async function pickCurrent() {
  const open = S.tasks.filter(t => !t.closed), cs = S.current, plan = todo();
  const r = await ask({
    title: 'Su cosa lavori?', html: `<div class="pick">${plan.length ? `<p class="muted">Dal piano di oggi</p>${plan.map(b => `<label><input type="radio" name="w" value="b:${b.id}"><span>${dot(b.subject)}${esc(b.title || S.tasks.find(t => t.id === b.task)?.title || subj(b.subject)?.name || 'Studio')}<small>${b.start}</small></span></label>`).join('')}<p class="muted">Attività</p>` : ''}${open.map(t => `<label><input type="radio" name="w" value="t:${t.id}" ${cs.task === t.id ? 'checked' : ''}><span>${dot(t.subject)}${esc(t.title)}<small>${doneOf(t)} di ${t.est}</small></span></label>`).join('')}
      ${open.length && S.subjects.length ? '<p class="muted">Oppure solo una materia</p>' : ''}${S.subjects.map(s => `<label><input type="radio" name="w" value="s:${s.id}" ${!cs.task && cs.subject === s.id ? 'checked' : ''}><span>${dot(s.id)}${esc(s.name)}</span></label>`).join('')}
      <label><input type="radio" name="w" value="" ${!cs.task && !cs.subject ? 'checked' : ''}><span>Studio libero</span></label></div>${open.length || S.subjects.length ? '' : '<p class="muted">Aggiungi attività e materie dalla sezione Studio.</p>'}`,
    actions: [{ label: 'Annulla', value: null }, { label: 'Scegli', submit: true, primary: true }],
  });
  if (!r) return; const [k, id] = (r.w || '').split(':');
  if (k === 'b') { const b = S.plan.blocks.find(b => b.id === id); return b && useBlock(b); }
  changeSubject(() => { S.current = { task: k === 't' ? id : null, subject: k === 's' ? id : null }; });
}

/* ---------- statistiche ---------- */
let week = 0;
const DN = ['lun', 'mar', 'mer', 'gio', 'ven', 'sab', 'dom'];
export function renderStats() {
  const now = new Date(), today = dayKey(), mon = addDays(now, -((now.getDay() + 6) % 7) + week * 7), days = Array.from({ length: 7 }, (_, i) => addDays(mon, i)), keys = days.map(d => dayKey(d));
  const mins = keys.map(k => dayMs(k) / 6e4), goal = goalFor(week ? keys[6] : today), raw = Math.max(goal * 1.1, ...mins, 30), step = [15, 30, 60, 120, 180, 240, 360].find(s => raw / s <= 4) || 480, top = Math.ceil(raw / step) * step;
  const X0 = 34, PW = 306, PH = 130, Y = v => 12 + PH - v / top * PH, bw = 24, best = Math.max(...mins); let grid = '';
  for (let v = 0; v <= top; v += step) grid += `<path d="M${X0} ${Y(v)}h${PW}" class="${v ? 'gl' : 'gb'}"/><text x="${X0 - 6}" y="${Y(v) + 4}" text-anchor="end">${v ? (step >= 60 ? v / 60 + ' h' : v) : 0}</text>`;
  const bars = mins.map((m, i) => { const cx = X0 + PW / 7 * (i + .5), h = m / top * PH, y = Y(m), r = Math.min(4, h), rest = isRest(keys[i]) && m < 1;
    return `<g class="bar ${keys[i] === today ? 'today' : ''}" data-tip="${days[i].toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })}: ${rest ? 'riposo' : minLabel(m)}, ${poms(keys[i])} pomodori"><rect class="hit" x="${cx - PW / 14}" y="0" width="${PW / 7}" height="166"/>
      ${h > .5 ? `<path d="M${cx - bw / 2} ${Y(0)}V${y + r}q0-${r} ${r}-${r}h${bw - 2 * r}q${r} 0 ${r} ${r}V${Y(0)}z"/>` : ''}${m >= 1 && (m === best || keys[i] === today) ? `<text class="v" x="${cx}" y="${y - 5}" text-anchor="middle">${m >= 60 ? (Math.floor(m / 60) + 'h' + (Math.floor(m % 60) ? String(Math.floor(m % 60)).padStart(2, '0') : '')) : Math.floor(m)}</text>` : ''}
      <text x="${cx}" y="160" text-anchor="middle">${DN[i]}</text></g>`; }).join('');
  const by = {}; keys.forEach(k => Object.entries(dayBySubject(k)).forEach(([id, v]) => { const x = subj(id) ? id : '_'; by[x] = (by[x] || 0) + v; }));
  const rows = Object.entries(by).filter(([, v]) => v >= 6e4).sort((a, b) => b[1] - a[1]), mx = rows[0]?.[1] || 1, tot = mins.reduce((a, b) => a + b, 0), st = streak();
  const range = `${days[0].toLocaleDateString('it-IT', { day: 'numeric', month: 'short' })} – ${days[6].toLocaleDateString('it-IT', { day: 'numeric', month: 'short' })}`;
  $('stats').innerHTML = `<div class="block"><h2>Statistiche</h2><dl class="figures"><div><dt>Oggi</dt><dd>${minLabel(dayMs(today) / 6e4)}</dd></div><div><dt>Pomodori di oggi</dt><dd>${poms(today)}</dd></div><div><dt>Giorni consecutivi</dt><dd>${st}</dd></div></dl>
      <p class="muted">Un giorno conta per la serie da 10 minuti di studio in su${isRest(today) ? '. Oggi è riposo: la serie è al sicuro' : ''}.</p></div>
    <div class="block"><div class="head"><h2>Settimana</h2><div class="pager"><button class="icon" data-w="-1" aria-label="Settimana precedente">${icon('left')}</button><button class="icon" data-w="1" aria-label="Settimana successiva" ${week >= 0 ? 'disabled' : ''}>${icon('right')}</button></div></div>
      <p class="muted">${range}, ${minLabel(tot)} in tutto</p><p class="tip" id="tip" aria-live="polite">Tocca una barra per i dettagli.</p>
      <svg class="chart" viewBox="0 0 344 168" role="img" aria-label="Minuti al giorno: ${mins.map((m, i) => DN[i] + ' ' + Math.floor(m)).join(', ')}. Obiettivo ${goal} minuti.">${grid}${bars}<path class="goal-l" d="M${X0} ${Y(goal)}h${PW}"/></svg><p class="muted key"><i></i>Obiettivo: ${minLabel(goal)} al giorno</p></div>
    <div class="block"><h2>Per materia</h2>${rows.length ? `<ul class="by">${rows.map(([id, v]) => `<li><span>${id === '_' ? 'Senza materia' : esc(subj(id).name)}</span><b>${minLabel(v / 6e4)}</b><i><u style="width:${v / mx * 100}%;background:${subj(id)?.color || 'var(--muted)'}"></u></i></li>`).join('')}</ul>` : '<p class="empty">Nessun minuto registrato in questa settimana.</p>'}</div>`;
}
$('stats').addEventListener('click', e => { const b = e.target.closest('[data-w]'); if (b) { week = Math.min(0, week + +b.dataset.w); renderStats(); $('stats').querySelector(`[data-w="${b.dataset.w}"]`)?.focus(); } });
for (const ev of ['pointerover', 'click']) $('stats').addEventListener(ev, e => { const b = e.target.closest('.bar'); if (b) $('tip').textContent = b.dataset.tip; });

export function renderStudy() { renderTasks(); renderExams(); }
on('study all', () => { renderStudy(); renderStats(); });
on('log xmas settings', renderStats);
