// Piccoli aiuti per costruire il DOM in modo sicuro: il testo passa sempre da textContent.

// "a Marco", ma "ad Alberto".
export const aNome = (n) => (/^[aA]/.test(n) ? 'ad ' : 'a ') + n;

export function h(tag, attrs, ...children) {
  const el = tag === 'frag' ? document.createDocumentFragment() : document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (k === 'value' && 'value' in el) el.value = v;
      else if (k === 'checked' || k === 'selected' || k === 'disabled') el[k] = !!v;
      else el.setAttribute(k, v === true ? '' : v);
    }
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const c of children) {
    if (c == null || c === false || c === true) continue;
    if (Array.isArray(c)) append(el, c);
    else if (c instanceof Node) el.appendChild(c);
    else el.appendChild(document.createTextNode(String(c)));
  }
}

// Sostituisce i figli di un elemento saltando i valori vuoti (replaceChildren scriverebbe "null").
export function fill(el, ...children) {
  el.replaceChildren(...children.flat(Infinity).filter((c) => c != null && c !== false && c !== true));
  return el;
}

// Icone: solo stringhe statiche scritte qui, mai contenuti degli utenti.
const P = {
  home: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
  menu: '<path d="M7 3v8a3 3 0 0 0 3 3v7"/><path d="M4 3v5a3 3 0 0 0 3 3"/><path d="M10 3v5"/><path d="M17 21V3c-2.2 1.3-3 4-3 7v3h3"/>',
  photo: '<rect x="3" y="6" width="18" height="14" rx="2"/><circle cx="12" cy="13" r="3.5"/><path d="M8 6l1.5-2h5L16 6"/>',
  shirt: '<path d="M8 3l-5 3 2 5 2-1v11h10V10l2 1 2-5-5-3a4 4 0 0 1-8 0z"/>',
  coins: '<ellipse cx="9" cy="7" rx="6" ry="3"/><path d="M3 7v5c0 1.7 2.7 3 6 3s6-1.3 6-3V7"/><path d="M9 15v2c0 1.7 2.7 3 6 3s6-1.3 6-3v-5c0-1.6-2.4-2.9-5.5-3"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9"/><path d="M16 7l3 3"/>',
  up: '<path d="M7 10v11H4V10z"/><path d="M7 10l4-7c1.5 0 2.5 1 2.5 2.5V9h5.2a2 2 0 0 1 2 2.4l-1.3 7.2A3 3 0 0 1 16.4 21H7"/>',
  down: '<path d="M7 14V3H4v11z"/><path d="M7 14l4 7c1.5 0 2.5-1 2.5-2.5V15h5.2a2 2 0 0 0 2-2.4l-1.3-7.2A3 3 0 0 0 16.4 3H7"/>',
  chat: '<path d="M4 5h16v11H9l-5 4z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  trash: '<path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a1 1 0 0 1 1-1h9"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  left: '<path d="M15 5l-7 7 7 7"/>',
  right: '<path d="M9 5l7 7-7 7"/>',
  upload: '<path d="M12 16V4"/><path d="M7 9l5-5 5 5"/><path d="M4 16v4h16v-4"/>',
  download: '<path d="M12 4v12"/><path d="M7 11l5 5 5-5"/><path d="M4 16v4h16v-4"/>',
  out: '<path d="M10 4H5v16h5"/><path d="M15 8l4 4-4 4"/><path d="M9 12h10"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13 7l4 4"/>',
  people: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c.8-3.6 3.2-5.5 6-5.5s5.2 1.9 6 5.5"/><path d="M16 5.2a3 3 0 0 1 0 5.6"/><path d="M17.5 14.8c1.8.7 3 2.4 3.5 5.2"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  trophy: '<path d="M8 21h8M12 17v4"/><path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 6h3v1a3 3 0 0 1-3 3M7 6H4v1a3 3 0 0 0 3 3"/>',
  bag: '<path d="M8 7V5a4 4 0 0 1 8 0v2"/><rect x="4" y="7" width="16" height="14" rx="3"/><path d="M9 13h6"/><path d="M4 12h16"/>',
  car: '<path d="M5 16V11l2-5h10l2 5v5"/><path d="M3 16h18v3H3z"/><circle cx="7.5" cy="13" r="1"/><circle cx="16.5" cy="13" r="1"/>',
};

export function icon(name, cls) {
  const span = document.createElement('span');
  span.className = 'ic' + (cls ? ' ' + cls : '');
  span.style.display = 'inline-flex';
  span.setAttribute('aria-hidden', 'true');
  span.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${P[name] || ''}</svg>`;
  return span;
}

// Il marchio: un fiore semplice, arancione, come quello della maglietta ma stilizzato.
export function flowerMark(cls = '') {
  const span = document.createElement('span');
  span.style.display = 'inline-flex';
  span.setAttribute('aria-hidden', 'true');
  let petals = '';
  for (let i = 0; i < 8; i++) petals += `<ellipse cx="32" cy="15" rx="8" ry="12" transform="rotate(${i * 45} 32 32)"/>`;
  span.innerHTML = `<svg class="${cls}" viewBox="0 0 64 64"><g fill="#f08a3c" stroke="#7a2e12" stroke-width="2">${petals}</g><circle cx="32" cy="32" r="11" fill="#f6d36b" stroke="#7a2e12" stroke-width="2"/></svg>`;
  return span;
}

// ---------- Avvisi ----------
let toastTimer;
export function toast(msg) {
  let t = document.querySelector('.toast');
  if (!t) {
    t = h('div', { class: 'toast', role: 'status', 'aria-live': 'polite' });
    document.body.appendChild(t);
  }
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 3200);
}

// ---------- Finestre (al posto di alert/confirm, che in alcuni contesti sono bloccati) ----------
export function openDialog(build, { cls = '', onClose } = {}) {
  const dlg = h('dialog', { class: cls });
  const close = () => { dlg.close(); };
  dlg.addEventListener('close', () => { dlg.remove(); onClose?.(); });
  dlg.addEventListener('click', (e) => { if (e.target === dlg) close(); });
  dlg.appendChild(build(close));
  document.body.appendChild(dlg);
  dlg.showModal();
  return { dlg, close };
}

// Una foto grande al centro dello schermo (merch "Avvisami", faccine del menù).
export function photoDialog(src, alt = '') {
  return openDialog((close) => h('div', { class: 'reveal' },
    h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Chiudi', onclick: close }, icon('close')),
    h('img', { src, alt })), { cls: 'reveal-dlg' });
}

export function confirmDialog(title, text, okLabel = 'Conferma') {
  return new Promise((resolve) => {
    let answered = false;
    openDialog((close) => h('div', { class: 'dlg' },
      h('h2', null, title),
      text ? h('p', null, text) : null,
      h('div', { class: 'actions' },
        h('button', { class: 'btn ghost', type: 'button', onclick: () => close() }, 'Annulla'),
        h('button', { class: 'btn', type: 'button', onclick: () => { answered = true; close(); } }, okLabel)),
    ), { onClose: () => resolve(answered) });
  });
}

export function closeButton(close) {
  return h('button', { class: 'icon-btn close', type: 'button', 'aria-label': 'Chiudi', onclick: close }, icon('close'));
}

// ---------- Copia negli appunti ----------
export async function copyText(text, label = 'Copiato') {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = h('textarea', { style: { position: 'fixed', opacity: '0' } });
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch { /* niente */ }
    ta.remove();
  }
  toast(label);
}

export function copyBtn(text, label) {
  return h('button', { class: 'icon-btn', type: 'button', 'aria-label': `Copia ${label}`, onclick: () => copyText(text, `${label[0].toUpperCase() + label.slice(1)} copiato`) }, icon('copy'));
}

// ---------- Campi di form ----------
export function field(label, input, hint) {
  return h('label', { class: 'field' }, h('span', null, label), input, hint ? h('small', null, hint) : null);
}

export function loadScript(src) {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[data-src="${src}"]`)) return resolve();
    const s = h('script', { src, 'data-src': src });
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Impossibile caricare ' + src));
    document.head.appendChild(s);
  });
}

export function busy(btn, on, text) {
  if (!btn) return;
  if (on) { btn.dataset.label = btn.textContent; btn.disabled = true; if (text) btn.textContent = text; }
  else { btn.disabled = false; if (btn.dataset.label) btn.textContent = btn.dataset.label; }
}

export function errorMessage(e) {
  const m = (e && (e.message || e.error_description || e.msg)) || String(e);
  if (/Invalid login credentials/i.test(m)) return 'Email o password sbagliate.';
  if (/already registered|already exists/i.test(m)) return 'Esiste già un account con questa email: prova ad accedere.';
  if (/Password should be at least/i.test(m)) return 'La password deve avere almeno 8 caratteri.';
  if (/rate limit/i.test(m)) return 'Troppi tentativi ravvicinati: riprova tra qualche minuto.';
  if (/Failed to fetch|NetworkError/i.test(m)) return 'Connessione assente: controlla internet e riprova.';
  if (/row-level security|permission denied/i.test(m)) return 'Non hai il permesso per questa operazione.';
  if (/Database error saving new user|link d'invito/i.test(m)) return 'Il link d\'invito non è valido o è stato cambiato: chiedi quello nuovo a chi organizza.';
  return m;
}
