import { esc, on } from './store.js';
const modal = document.getElementById('modal'), toasts = document.getElementById('toasts');
let chain = Promise.resolve();

// Finestra di dialogo; restituisce il valore del pulsante scelto (null se chiusa).
export function ask({ title, html = '', actions = [{ label: 'Chiudi', value: null }], cls = '', setup }) {
  const run = () => new Promise(done => {
    modal.className = 'modal ' + cls;
    modal.innerHTML = `<form method="dialog"><h2>${esc(title)}</h2><div class="modal-body">${html}</div>
      <div class="modal-actions">${actions.map((a, i) => `<button type="${a.submit ? 'submit' : 'button'}" class="btn ${a.primary ? 'primary' : ''} ${a.danger ? 'danger' : ''}" data-i="${i}">${esc(a.label)}</button>`).join('')}</div></form>`;
    const form = modal.firstElementChild; let result = null;
    const close = v => { result = v; modal.close(); };
    form.onsubmit = e => { e.preventDefault(); const s = actions.find(a => a.submit); if (s) close(Object.fromEntries(new FormData(form))); };
    form.onclick = e => { const b = e.target.closest('[data-i]'); if (b && b.type === 'button') close(actions[b.dataset.i].value); };
    modal.onclick = e => { if (e.target === modal) close(null); };
    modal.onclose = () => { modal.onclose = null; done(result); };
    modal.showModal(); setup?.(modal, close);
  });
  const p = chain.then(run); chain = p.catch(() => {}); return p;
}
export function toast({ text, action, fn, ms = 6000 }) {
  const t = document.createElement('div'); t.className = 'toast'; t.innerHTML = `<span>${esc(text)}</span>`;
  const kill = () => t.remove();
  if (action) { const b = document.createElement('button'); b.className = 'btn small'; b.textContent = action; b.onclick = () => { fn(); kill(); }; t.append(b); }
  while (toasts.children.length > 2) toasts.firstChild.remove();
  toasts.append(t); setTimeout(kill, ms);
}
on('toast', toast);
