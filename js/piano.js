// Piano di studio: agenda settimanale e distribuzione automatica delle ore fino agli esami.
import { S, commit, on, emit, esc, uid, dayKey, parseDay, addDays, dayBySubject, isRest, minLabel } from './store.js';
import { changeSubject, start, skip } from './timer.js';
import { ask, toast } from './ui.js';
import { subj, subjectOptions } from './studio.js';
import { eventsOf, active, info } from './calendario.js';

const box = document.getElementById('piano'), icon = n => `<svg class="i"><use href="#i-${n}"/></svg>`;
const DN = ['lun', 'mar', 'mer', 'gio', 'ven', 'sab', 'dom'], wd = d => (d.getDay() + 6) % 7;
const toMin = t => +t.slice(0, 2) * 60 + +t.slice(3), toTime = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
let sel = dayKey(), today = sel;

const blocksOf = k => S.plan.blocks.filter(b => b.date === k).sort((a, b) => (a.start || '99').localeCompare(b.start || '99') || (a.id < b.id ? -1 : 1));
// Quanto di ogni blocco è già stato fatto: i minuti studiati quel giorno riempiono i blocchi della stessa materia in ordine.
export function progress(k) {
  const left = { ...dayBySubject(k) };
  return blocksOf(k).map(b => {
    const id = b.subject || '_', ms = Math.min(left[id] || 0, b.mins * 6e4); left[id] = (left[id] || 0) - ms;
    const did = Math.floor(ms / 6e4); return { b, did, ok: b.done || did >= b.mins };
  });
}
export const todo = () => progress(dayKey()).filter(p => !p.ok).map(p => p.b);
// Impegni del calendario che coprono l'orario del blocco.
const busyOf = k => eventsOf(k).filter(e => e.from !== null);
const clash = b => (b.start && !b.done && b.date >= dayKey() ? busyOf(b.date).find(e => toMin(b.start) < e.to && toMin(b.start) + b.mins > e.from) : null);
function resolve() {
  const k = dayKey(), c = S.plan.cfg, n = new Date(), now = n.getHours() * 60 + n.getMinutes(); let moved = 0, stuck = 0;
  for (const b of S.plan.blocks.filter(clash)) {
    const busy = [...busyOf(b.date).map(e => [e.from, e.to]), ...S.plan.blocks.filter(x => x !== b && x.date === b.date && x.start).map(x => [toMin(x.start), toMin(x.start) + x.mins])];
    let t = b.date === k ? Math.max(toMin(c.inizio), Math.ceil(now / 5) * 5) : toMin(c.inizio), hit;
    while ((hit = busy.find(([a, z]) => t < z && t + b.mins > a))) t = Math.ceil(hit[1] / 5) * 5;
    if (t + b.mins <= Math.max(toMin(c.fine), toMin(c.inizio))) { b.start = toTime(t); moved++; } else stuck++;
  }
  commit('plan'); toast({ text: stuck ? `${moved ? `Spostati: ${moved}. ` : ''}Senza posto nella giornata: ${stuck}. Cambia giorno o rifai il piano.` : 'Orari sistemati.', ms: 7000 });
}
const name = b => b.title || S.tasks.find(t => t.id === b.task)?.title || subj(b.subject)?.name || 'Studio';

/* ---------- distribuzione automatica ---------- */
// Funzione pura: per ogni giorno assegna a ciascun esame la sua quota, dando la precedenza a chi ha meno margine.
export function planify({ exams, disp, inizio, fine = '24:00', unit, pausa, fixed = {}, today, nowMin = 0, rest = () => false }) {
  const list = exams.filter(e => e.need > 0 && e.date > today).map(e => ({ ...e, left: e.need }));
  if (!list.length) return { blocks: [], short: [] };
  const last = list.reduce((m, e) => (e.date > m ? e.date : m), ''), end = toMin(fine) > toMin(inizio) ? toMin(fine) : 1440, days = [];
  for (let d = parseDay(today); dayKey(d) < last; d = addDays(d, 1)) {
    const k = dayKey(d), f = fixed[k] || { mins: 0, busy: [] }, slots = [];
    const max = rest(k) ? 0 : Math.floor((disp[wd(d)] - f.mins) / unit);
    // Posti liberi della giornata, uno per sessione, saltando gli impegni.
    for (let t = k === today ? Math.max(toMin(inizio), Math.ceil(nowMin / 15) * 15) : toMin(inizio); slots.length < max;) {
      const hit = f.busy.find(([a, z]) => t < z && t + unit > a);
      if (hit) { t = Math.ceil(hit[1] / 5) * 5; continue; }
      if (t + unit > end) break;
      slots.push(t); t += unit + pausa;
    }
    days.push({ k, slots, cap: slots.length * unit });
  }
  const blocks = [];
  days.forEach((day, i) => {
    let at = 0;
    const room = e => days.slice(i).reduce((a, x) => a + (x.k < e.date ? x.cap : 0), 0);
    const queue = list.filter(e => e.left > 0 && day.k < e.date).map(e => { const r = room(e); return { e, press: r ? e.left / r : Infinity, want: r ? e.left * day.cap / r : 0 }; }).sort((a, b) => b.press - a.press || (a.e.date < b.e.date ? -1 : 1));
    for (const { e, want } of queue) {
      let n = Math.min(Math.ceil(want / unit - 1e-9), day.slots.length - at, Math.ceil(e.left / unit)), prev = null;
      for (; n > 0; n--) {
        const t = day.slots[at++]; e.left -= unit;
        if (prev && t === prev.to + pausa) { prev.b.mins += unit; prev.to = t + unit; } // sessioni di fila: un blocco solo
        else { prev = { b: { date: day.k, start: toTime(t), mins: unit, exam: e.id }, to: t + unit }; blocks.push(prev.b); }
      }
    }
  });
  return { blocks, short: list.filter(e => e.left > 0).map(e => ({ id: e.id, mins: e.left })) };
}
const studiedSince = (id, from) => { let ms = 0; for (let d = parseDay(from), e = dayKey(); dayKey(d) <= e; d = addDays(d, 1)) ms += dayBySubject(dayKey(d))[id] || 0; return ms / 6e4; };

async function generate() {
  const k = dayKey(), ex = S.exams.filter(e => e.date > k).sort((a, b) => (a.date < b.date ? -1 : 1)), c = S.plan.cfg;
  if (!ex.length) return toast({ text: 'Prima aggiungi un esame con la sua data nella sezione Studio.' });
  const r = await ask({
    title: 'Prepara il piano', cls: 'wide', html: `<h3>Ore di studio per esame</h3><p class="muted">Quelle che ti servono in tutto. Il tempo già studiato per la materia, da quando hai aggiunto l'esame, viene scalato.</p>
      ${ex.map(e => `<label class="inline"><span>${esc(e.name)}<small>${parseDay(e.date).toLocaleDateString('it-IT', { day: 'numeric', month: 'long' })}${e.subject ? ', ' + esc(subj(e.subject)?.name) : ', senza materia'}</small></span><input type="number" inputmode="decimal" step="0.5" min="0" max="999" name="h-${e.id}" value="${e.ore || ''}" placeholder="0"></label>`).join('')}
      <h3>Minuti disponibili al giorno</h3><div class="week-in">${DN.map((n, i) => `<label>${n}<input type="number" inputmode="numeric" min="0" max="960" name="d${i}" value="${c.disp[i]}"></label>`).join('')}</div>
      <label class="inline">Non prima delle<input type="time" name="t" value="${c.inizio}" required></label><label class="inline">Non oltre le<input type="time" name="f" value="${c.fine}" required></label>${active() ? '<p class="muted">Gli impegni del tuo calendario vengono evitati.</p>' : ''}`,
    actions: [{ label: 'Annulla', value: null }, { label: 'Calcola', submit: true, primary: true }],
  });
  if (!r) return;
  for (const e of ex) e.ore = Math.min(999, Math.max(0, +r['h-' + e.id] || 0));
  c.disp = DN.map((_, i) => Math.min(960, Math.max(0, Math.round(+r['d' + i] || 0)))); if (r.t) c.inizio = r.t.slice(0, 5); if (r.f) c.fine = r.f.slice(0, 5);
  if (c.fine <= c.inizio) return toast({ text: 'L\'ora di fine deve venire dopo quella di inizio.' });
  commit('study');
  const keepB = S.plan.blocks.filter(b => !(b.auto && !b.done && b.date >= k)), fixed = {}, manual = {}, unit = Math.min(60, Math.max(15, S.settings.studio)), pausa = Math.min(20, S.settings.pausa), now = new Date();
  for (const b of keepB) if (b.date >= k) { const f = (fixed[b.date] ||= { mins: 0, busy: [] }); f.mins += b.mins; if (b.start) f.busy.push([toMin(b.start), toMin(b.start) + b.mins]); if (b.subject && !b.done) manual[b.subject] = (manual[b.subject] || 0) + b.mins; }
  for (const [d] of info()?.impegni || []) if (d >= k) { const f = (fixed[d] ||= { mins: 0, busy: [] }); if (!f.cal) { f.cal = true; f.busy.push(...busyOf(d).map(e => [e.from, e.to])); } }
  const done = dayBySubject(k), f = (fixed[k] ||= { mins: 0, busy: [] }); f.mins = Math.max(f.mins, Object.values(done).reduce((a, b) => a + b, 0) / 6e4);
  const used = {}; // due esami della stessa materia non scalano le stesse ore
  const res = planify({ exams: ex.map(e => { let have = 0; if (e.subject) { const tot = studiedSince(e.subject, e.dal) + (manual[e.subject] || 0) - (used[e.subject] || 0); have = Math.max(0, Math.min(e.ore * 60, tot)); used[e.subject] = (used[e.subject] || 0) + have; } return { id: e.id, date: e.date, need: e.ore * 60 - have }; }), disp: c.disp, inizio: c.inizio, fine: c.fine, unit, pausa, fixed, today: k, nowMin: now.getHours() * 60 + now.getMinutes(), rest: isRest });
  if (!res.blocks.length && !res.short.length) return toast({ text: ex.some(e => e.ore) ? 'Hai già studiato le ore previste: niente da aggiungere.' : 'Scrivi almeno un numero di ore.' });
  const tot = res.blocks.reduce((a, b) => a + b.mins, 0), byEx = id => ex.find(e => e.id === id);
  const ok = await ask({
    title: res.short.length ? 'Il tempo non basta' : 'Il piano è pronto', html: `<p>${res.blocks.length} blocchi, ${minLabel(tot)} in tutto, da ${unit} minuti con pause.</p>${res.short.map(s => `<p class="bad">${esc(byEx(s.id).name)}: restano fuori ${minLabel(s.mins)}. Aumenta i minuti, allarga l'orario o riduci le ore.</p>`).join('')}<p class="muted">I blocchi generati in precedenza e non ancora fatti vengono sostituiti. Quelli aggiunti da te restano.</p>`,
    actions: [{ label: 'Annulla', value: false }, { label: 'Applica', value: true, primary: true }],
  });
  if (!ok) return;
  S.plan.blocks = [...keepB, ...res.blocks.map(b => { const e = byEx(b.exam); return { id: uid(), date: b.date, start: b.start, mins: b.mins, title: dayKey(addDays(parseDay(b.date), 1)) === e.date ? `Ripasso: ${e.name}` : e.name, subject: e.subject, task: null, done: false, auto: true }; })];
  sel = k; commit('plan'); toast({ text: 'Piano aggiornato.' });
}

/* ---------- blocchi ---------- */
async function edit(b) {
  const open = S.tasks.filter(t => !t.closed || t.id === b?.task);
  const r = await ask({
    title: b ? 'Modifica blocco' : 'Nuovo blocco', html: `<label>Attività<select name="task"><option value="">Nessuna, solo materia</option>${open.map(t => `<option value="${t.id}" ${b?.task === t.id ? 'selected' : ''}>${esc(t.title)}</option>`).join('')}</select></label>
      <label>Materia<select name="subject">${subjectOptions(b?.subject)}</select></label><label>Titolo<input name="title" maxlength="140" placeholder="Facoltativo" value="${esc(b?.title || '')}"></label>
      <div class="grid2"><label>Giorno<input type="date" name="date" required value="${b?.date || sel}"></label><label>Ora<input type="time" name="start" value="${b?.start || ''}"></label><label>Minuti<input type="number" inputmode="numeric" name="mins" min="5" max="720" required value="${b?.mins || S.settings.studio}"></label></div>`,
    actions: [...(b ? [{ label: 'Elimina', value: 'del', danger: true }] : []), { label: 'Annulla', value: null }, { label: 'Salva', submit: true, primary: true }],
    setup: m => { m.querySelector('[name=task]').onchange = e => { const t = S.tasks.find(t => t.id === e.target.value); if (t) m.querySelector('[name=subject]').value = t.subject || ''; }; },
  });
  if (!r) return;
  if (r === 'del') { S.plan.blocks = S.plan.blocks.filter(x => x.id !== b.id); commit('plan'); return toast({ text: 'Blocco eliminato.', action: 'Annulla', fn: () => { S.plan.blocks.push(b); commit('plan'); } }); }
  const t = S.tasks.find(t => t.id === r.task), v = { task: t?.id || null, subject: (t ? t.subject : r.subject) || null, title: r.title.trim(), date: r.date, start: r.start.slice(0, 5), mins: Math.min(720, Math.max(5, Math.round(+r.mins) || 25)), auto: false };
  // Dopo una sincronizzazione l'oggetto può essere stato ricreato: lo ricerco per id.
  const cur = b && S.plan.blocks.find(x => x.id === b.id);
  cur ? Object.assign(cur, v) : S.plan.blocks.push({ id: uid(), done: false, ...v });
  sel = v.date; commit('plan');
}
export function useBlock(b) { changeSubject(() => { S.current = b.task && S.tasks.some(t => t.id === b.task && !t.closed) ? { task: b.task, subject: null } : { task: null, subject: b.subject }; }); }

/* ---------- esportazione nel calendario ---------- */
export function ics(blocks) {
  const t = s => s.replace(/\\/g, '\\\\').replace(/([;,])/g, '\\$1').replace(/\r?\n/g, '\\n'), d = k => k.replace(/-/g, ''), stampT = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
  const fold = l => { let o = '', n = 0; for (const c of l) { const w = new TextEncoder().encode(c).length; if (n + w > 73) { o += '\r\n '; n = 1; } o += c; n += w; } return o; };
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Lume//Piano//IT', ...blocks.flatMap(b => ['BEGIN:VEVENT', `UID:${b.id}@lume`, `DTSTAMP:${stampT}`,
    ...(b.start ? [`DTSTART:${d(b.date)}T${b.start.replace(':', '')}00`, `DURATION:PT${b.mins}M`, 'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:-PT5M', `DESCRIPTION:${t(name(b))}`, 'END:VALARM'] : [`DTSTART;VALUE=DATE:${d(b.date)}`]),
    `SUMMARY:${t(name(b))}`, 'END:VEVENT']), 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n';
}

/* ---------- pagina ---------- */
export function render() {
  const k = dayKey(); if (k !== today) { if (sel === today) sel = k; today = k; }
  const mon = addDays(parseDay(sel), -wd(parseDay(sel))), days = Array.from({ length: 7 }, (_, i) => addDays(mon, i)), sums = days.map(d => blocksOf(dayKey(d)).reduce((a, b) => a + b.mins, 0)), top = Math.max(60, ...sums), P = progress(sel);
  const late = S.plan.blocks.length ? [...new Set(S.plan.blocks.filter(b => b.date < k && !b.done).map(b => b.date))].flatMap(d => progress(d).filter(p => !p.ok).map(p => p.b)) : [], ex = S.exams.filter(e => e.date === sel), sd = parseDay(sel);
  const plan = P.reduce((a, p) => a + p.b.mins, 0), did = P.reduce((a, p) => a + (p.b.done ? p.b.mins : p.did), 0);
  const cal = eventsOf(sel), hits = S.plan.blocks.filter(clash).length;
  const evs = cal.map(e => ({ at: e.from === null ? '' : toTime(Math.min(e.from, 1439)), h: `<li class="event"><span class="t">${esc(e.title)}</span><span class="muted">${e.from === null ? 'tutto il giorno' : `${toTime(e.from)}–${e.to === 1440 ? '24:00' : toTime(e.to)}`}, dal calendario</span></li>` }));
  box.innerHTML = `<div class="block"><div class="head"><h2>Piano</h2><div class="pager"><button class="icon" data-w="-7" aria-label="Settimana precedente">${icon('left')}</button><button class="btn small" data-today ${sel === k ? 'disabled' : ''}>Oggi</button><button class="icon" data-w="7" aria-label="Settimana successiva">${icon('right')}</button></div></div>
      <div class="week" role="group" aria-label="Giorni">${days.map((d, i) => { const x = dayKey(d), e = S.exams.some(e => e.date === x); return `<button data-day="${x}" aria-pressed="${x === sel}" class="${x === k ? 'now' : ''}" aria-label="${d.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })}, ${sums[i] ? minLabel(sums[i]) + ' previsti' : 'niente in programma'}${e ? ', esame' : ''}"><small>${DN[i]}</small><b>${d.getDate()}</b><i class="load"><u style="height:${sums[i] / top * 100}%"></u></i><span class="ex">${e ? 'esame' : ''}</span></button>`; }).join('')}</div></div>
    ${late.length ? `<div class="block late"><p>${late.length === 1 ? 'Un blocco dei giorni scorsi è' : `${late.length} blocchi dei giorni scorsi sono`} rimasti indietro.</p><div class="row"><button class="btn small" data-late="move">Sposta a oggi</button><button class="btn small" data-late="drop">Lascia perdere</button></div></div>`.replace('è rimasti', 'è rimasto') : ''}
    ${hits ? `<div class="block late"><p>${hits === 1 ? 'Un blocco si sovrappone' : `${hits} blocchi si sovrappongono`} a un impegno del calendario.</p><div class="row"><button class="btn small" data-fix>Trova un altro orario</button></div></div>` : ''}
    <div class="block"><div class="head"><h2>${sel === k ? 'Oggi' : sd.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' }).replace(/^./, c => c.toUpperCase())}</h2><button class="btn small" data-add>${icon('plus')}Blocco</button></div>
      ${ex.map(e => `<p class="exam-day">Esame: ${esc(e.name)}</p>`).join('')}${P.length ? `<p class="muted">${minLabel(did)} fatti di ${minLabel(plan)} previsti</p>` : ''}
      <ul class="list agenda">${P.length || evs.length ? [...evs, ...P.map(({ b, did, ok }) => ({ at: b.start || '99', h: `<li data-id="${b.id}" class="${ok ? 'closed' : ''}"><button class="tick" data-act="done" aria-pressed="${ok}" aria-label="${ok ? 'Segna da fare' : 'Segna come fatto'}: ${esc(name(b))}">${icon('check')}</button>
        <button class="body" data-act="edit"><span class="t">${esc(name(b))}</span><span class="muted"><i class="dot" style="background:${subj(b.subject)?.color || 'var(--line2)'}"></i>${b.start ? b.start + ', ' : ''}${minLabel(b.mins)}${did && !ok ? `, fatti ${did}` : ''}</span>${clash(b) ? `<span class="bad">Coincide con: ${esc(clash(b).title)}</span>` : ''}</button>
        ${sel === k && !ok ? `<button class="icon go-b" data-act="go" aria-label="Studia ora: ${esc(name(b))}">${icon('play')}</button>` : ''}</li>` }))].sort((a, b) => a.at.localeCompare(b.at)).map(x => x.h).join('') : `<li class="empty">${isRest(sel) ? 'Giorno di riposo.' : 'Niente in programma. Aggiungi un blocco, oppure lascia che il piano si faccia da solo partendo dagli esami.'}</li>`}</ul></div>
    <div class="block"><button class="btn primary full" data-gen>Crea il piano dagli esami</button>${!active() && S.plan.blocks.some(b => b.date >= k) ? '<button class="btn full" data-ics>Porta nel calendario</button><p class="muted">Crea un file per l\'app Calendario, che ti avvisa 5 minuti prima di ogni blocco anche a schermo bloccato. È una copia: se cambi il piano, esportala di nuovo. Per l\'aggiornamento automatico apri Impostazioni, Calendario.</p>' : ''}</div>`;
}
box.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset, focus = q => box.querySelector(q)?.focus();
  if (d.day) { sel = d.day; render(); focus(`[data-day="${sel}"]`); }
  else if (d.w) { sel = dayKey(addDays(parseDay(sel), +d.w)); render(); focus(`[data-w="${d.w}"]`); }
  else if ('today' in d) { sel = dayKey(); render(); }
  else if ('add' in d) edit(); else if ('gen' in d) generate();
  else if ('fix' in d) resolve();
  else if ('ics' in d) emit('file', { name: 'piano-lume.ics', text: ics(S.plan.blocks.filter(x => x.date >= dayKey() && !x.done)), type: 'text/calendar' });
  else if (d.late) {
    const k = dayKey(), ids = new Set([...new Set(S.plan.blocks.filter(x => x.date < k).map(x => x.date))].flatMap(x => progress(x).filter(p => !p.ok).map(p => p.b.id)));
    if (d.late === 'move') for (const x of S.plan.blocks) { if (ids.has(x.id)) { x.date = k; x.start = ''; x.auto = false; } }
    else S.plan.blocks = S.plan.blocks.filter(x => !ids.has(x.id));
    sel = k; commit('plan');
  } else if (d.act) {
    const x = S.plan.blocks.find(x => x.id === b.closest('li').dataset.id); if (!x) return;
    if (d.act === 'edit') edit(x);
    if (d.act === 'done') { if (!x.done && b.getAttribute('aria-pressed') === 'true') return toast({ text: 'È già completo grazie ai minuti studiati.' }); x.done = !x.done; commit('plan'); }
    if (d.act === 'go') { useBlock(x); emit('go', 'timer'); if (S.timer.status !== 'running') { if (S.timer.phase !== 'studio') skip(); if (S.timer.status !== 'running') start(); } }
  }
});
on('plan study log all xmas calendar', render);
