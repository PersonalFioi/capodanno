// Avvio, stato condiviso e navigazione.
import { api } from './api/index.js';
import { CONFIG } from './config.js';
import { h, icon, flowerMark, toast, errorMessage, aNome } from './lib/dom.js';
import { computeLedger } from './lib/money.js';
import { missingFields } from './fields.js';
import * as authPage from './pages/auth.js';
import * as onboarding from './pages/onboarding.js';
import * as home from './pages/home.js';
import * as menu from './pages/menu.js';
import * as program from './pages/program.js';
import * as bring from './pages/bring.js';
import * as gallery from './pages/gallery.js';
import * as merch from './pages/merch.js';
import * as conti from './pages/conti.js';
import * as profile from './pages/profile.js';
import * as admin from './pages/admin.js';

const root = document.getElementById('app');

// La home la vede chi ha aperto il link d'invito; le altre sezioni solo chi ha un account approvato.
const ROUTES = {
  home: { label: 'Home', icon: 'home', page: home },
  menu: { label: 'Menù', icon: 'menu', page: menu },
  programma: { label: 'Programma', icon: 'cal', page: program },
  portare: { label: 'Da portare', icon: 'bag', page: bring },
  galleria: { label: 'Galleria', icon: 'photo', page: gallery },
  merch: { label: 'Merch', icon: 'shirt', page: merch },
  trasparenza: { label: 'Trasparenza', icon: 'coins', page: conti },
  profilo: { label: 'Profilo', icon: 'user', page: profile },
  admin: { label: 'Presidente', icon: 'key', page: admin, admin: true },
};
const ALIASES = { foto: 'galleria', conti: 'trasparenza', presidente: 'admin' };
const hashKey = () => { const k = location.hash.slice(1); return ALIASES[k] || k; };

// Il codice del link d'invito (…/#invito=codice): resta salvato nel browser di chi l'ha aperto.
const INVITE_KEY = 'capodanno-invito';
let inviteMem = null;
const invite = {
  get() { if (api?.mode === 'demo') return inviteMem; try { return localStorage.getItem(INVITE_KEY) || inviteMem; } catch { return inviteMem; } },
  set(code) { inviteMem = code; if (api?.mode !== 'demo') { try { localStorage.setItem(INVITE_KEY, code); } catch { /* resta in memoria */ } } },
  clear() { inviteMem = null; if (api?.mode !== 'demo') { try { localStorage.removeItem(INVITE_KEY); } catch { /* niente */ } } },
};
function takeInviteFromHash() {
  const m = location.hash.match(/^#invito=([A-Za-z0-9_-]{6,64})$/);
  if (!m) return false;
  invite.set(m[1]);
  history.replaceState(null, '', location.pathname + location.search + '#home');
  return true;
}

// Stato condiviso tra le pagine.
export const S = {
  user: null, me: null, edition: null, profiles: [], participations: [], expenses: [],
  payments: [], menu: [], myPrivate: null, ledger: null, bring: { items: [], claims: [] },
};

const ctx = {
  S, api, CONFIG, invite,
  isAdmin: () => S.me?.role === 'admin',
  nick: (id) => S.profiles.find((p) => p.id === id)?.nickname || 'Ex membro',
  // Chi fa da cassa, per le frasi sui soldi: "l'admin", oppure il soprannome se è un altro.
  cassa: () => {
    const p = S.profiles.find((x) => x.id === S.ledger?.treasurerId);
    return !p || p.role === 'admin'
      ? { chi: 'il Presidente', Chi: 'Il Presidente', a: 'al Presidente' }
      : { chi: p.nickname, Chi: p.nickname, a: aNome(p.nickname) };
  },
  myStay: () => S.participations.find((p) => p.user_id === S.me?.id) || null,
  refresh: async () => { await loadCore(); rerender(); },
  reload: () => start(),
  go: (route) => { if (location.hash === '#' + route) rerender(); else location.hash = route; },
  rerender: () => rerender(),
  siteUrl: (key) => api.siteImageUrl(key, S.edition?.images?.[key]),
};

let shell = null;
let lastRoute = null;
let mode = null; // 'public' (senza account) o 'member'

function loading() { return h('div', { class: 'loading' }, 'Carico…'); }

function fatal(e, title = 'Qualcosa non ha funzionato') {
  shell = null;
  root.replaceChildren(h('div', { class: 'wrap narrow' },
    h('div', { class: 'page-head' }, h('h1', null, title), h('p', null, errorMessage(e))),
    h('button', { class: 'btn', onclick: () => location.reload() }, 'Ricarica la pagina')));
}

async function loadCore() {
  S.edition = await api.edition();
  if (!S.edition) return;
  const ed = S.edition.id;
  let items, claims;
  [S.profiles, S.participations, S.expenses, S.payments, S.menu, S.myPrivate, items, claims] = await Promise.all([
    api.profiles(), api.participations(ed), api.expenses(ed), api.payments(ed), api.menu(ed), api.privateOf(S.me.id),
    api.bringItems(ed).catch(missingTable), api.bringClaims(ed).catch(missingTable),
  ]);
  S.bring = { items: items || [], claims: claims || [] };
  S.me = S.profiles.find((p) => p.id === S.me.id) || S.me;
  S.ledger = computeLedger({ edition: S.edition, profiles: S.profiles, participations: S.participations, expenses: S.expenses, payments: S.payments });
}

// Se il database non ha ancora le tabelle nuove (03_aggiornamento.sql non eseguito), il resto del sito funziona lo stesso.
function missingTable(e) { console.warn(e); return []; }

function needsOnboarding() {
  const capo = S.edition?.capogruppo_id === S.me.id;
  return !ctx.myStay() || missingFields(S.myPrivate?.data, { capogruppo: capo }).length > 0;
}

async function start() {
  shell = null;
  mode = null;
  root.replaceChildren(loading());
  try {
    S.user = await api.getUser();
    if (!S.user) return await startPublic();
    S.me = await api.myProfile();
    if (!S.me) return fatal(new Error('Il tuo profilo non esiste ancora. Se hai appena creato il database, controlla di aver eseguito 01_schema.sql prima di registrarti.'), 'Profilo mancante');
    if (S.me.role === 'pending') {
      S.myPrivate = await api.privateOf(S.me.id);
      if (api.mode === 'demo') S.profiles = await api.profiles();
      root.replaceChildren(withDemoBar(await onboarding.render(ctx, { pending: true })));
      return;
    }
    await loadCore();
    if (!S.edition) {
      root.replaceChildren(withDemoBar(ctx.isAdmin() ? await admin.renderNoEdition(ctx) : noEdition()));
      return;
    }
    // Nella demo l'admin (che l'anno scorso non era in lista) entra direttamente.
    if (needsOnboarding() && !(api.mode === 'demo' && ctx.isAdmin())) {
      root.replaceChildren(withDemoBar(await onboarding.render(ctx, { pending: false })));
      return;
    }
    mode = 'member';
    renderShell();
    await route(true);
  } catch (e) {
    console.error(e);
    fatal(e);
  }
}

// ---------- Senza account: con il link d'invito la home, per il resto la pagina di accesso ----------
async function startPublic() {
  S.me = null;
  S.profiles = api.mode === 'demo' ? await api.profiles() : [];
  const code = invite.get();
  const home = await api.publicHome(code);
  S.setup = !!home?.setup;                       // nessun admin ancora: il primo account si registra
  S.edition = home?.id ? home : null;            // home visibile solo con il codice giusto
  if (code && !S.edition && !S.setup) invite.clear(); // link vecchio o sbagliato
  mode = 'public';
  await routePublic();
}

async function routePublic() {
  const key = hashKey();
  if (!S.edition || (key && key !== 'home')) {
    shell = null;
    const what = S.edition && ROUTES[key] && key !== 'home' ? ROUTES[key].label : null;
    root.replaceChildren(withDemoBar(authPage.render(ctx, {
      section: what, canGoHome: !!S.edition, canRegister: !!S.edition || S.setup, setup: S.setup,
    })));
    window.scrollTo(0, 0);
    document.title = CONFIG.SITE_NAME;
    return;
  }
  const top = h('header', { class: 'top' }, h('div', { class: 'wrap' },
    h('a', { class: 'brand', href: '#home' }, flowerMark(), h('span', null, S.edition.group_name ? `Capodanno con ${S.edition.group_name}` : 'Capodanno')),
    h('a', { class: 'btn small login', href: '#entra' }, 'Entra')));
  shell = h('div', { class: 'public' }, api.mode === 'demo' ? demoBar() : null, top, h('main', { id: 'main' }, loading()));
  root.replaceChildren(shell);
  try {
    shell.querySelector('main').replaceChildren(await home.render(ctx, { public: true }));
  } catch (e) {
    console.error(e);
    shell.querySelector('main').replaceChildren(h('div', { class: 'wrap narrow' }, h('p', { class: 'page-head' }, errorMessage(e))));
  }
  document.title = CONFIG.SITE_NAME;
}

function noEdition() {
  return h('div', { class: 'wrap narrow' }, h('div', { class: 'page-head' },
    h('h1', null, 'Quasi pronti'),
    h('p', null, 'Il Presidente sta ancora preparando il sito. Riprova tra poco.')));
}

function withDemoBar(node) {
  if (api.mode !== 'demo') return node;
  return h('frag', null, demoBar(), node);
}

function demoBar() {
  const visitor = !api.current();
  const sel = h('select', {
    'aria-label': 'Guarda il sito come',
    onchange: () => {
      if (sel.value === 'v-invito') { api.as(''); invite.set(api.inviteCode()); }
      else if (sel.value === 'v-senza') { api.as(''); invite.clear(); }
      else api.as(sel.value);
      start();
    },
  }, h('option', { value: 'v-invito', selected: visitor && !!invite.get() }, 'Visitatore con il link d\'invito'),
  h('option', { value: 'v-senza', selected: visitor && !invite.get() }, 'Visitatore senza invito'),
  [...S.profiles].sort((a, b) => (b.role === 'admin') - (a.role === 'admin') || a.nickname.localeCompare(b.nickname, 'it'))
    .map((p) => h('option', { value: p.id, selected: p.id === api.current() }, p.nickname + (p.role === 'admin' ? ' (Presidente)' : p.role === 'pending' ? ' (in attesa)' : ''))));
  return h('div', { class: 'demo-bar' }, h('div', { class: 'wrap' },
    h('span', null, 'Versione di prova: niente viene salvato.'),
    h('label', { class: 'row', style: { gap: '6px' } }, 'Guarda come', sel),
    h('button', { type: 'button', onclick: () => { api.reset(); start(); toast('Demo ricominciata'); } }, 'Ricomincia')));
}

function navItems() {
  return Object.entries(ROUTES).filter(([, r]) => !r.admin || ctx.isAdmin());
}

function renderShell() {
  const items = navItems();
  const top = h('header', { class: 'top' }, h('div', { class: 'wrap' },
    h('a', { class: 'brand', href: '#home' }, flowerMark(), h('span', null, S.edition.group_name ? `Capodanno con ${S.edition.group_name}` : 'Capodanno')),
    h('nav', { class: 'topnav', 'aria-label': 'Sezioni' }, items.map(([k, r]) => h('a', { href: '#' + k, dataset: { r: k } }, r.label)))));
  const mobile = items.filter(([k]) => k !== 'admin');
  const tabs = h('nav', { class: 'tabbar', 'aria-label': 'Sezioni', style: { '--n': mobile.length } },
    mobile.map(([k, r]) => h('a', { href: '#' + k, dataset: { r: k } }, icon(r.icon), h('span', null, r.label))));
  shell = h('div', null, api.mode === 'demo' ? demoBar() : null, top, h('main', { id: 'main' }), tabs);
  root.replaceChildren(shell);
}

function currentKey() {
  const k = hashKey();
  return ROUTES[k] && (!ROUTES[k].admin || ctx.isAdmin()) ? k : 'home';
}

async function route(scrollTop) {
  if (!shell) return;
  const key = currentKey();
  for (const a of shell.querySelectorAll('[data-r]')) {
    if (a.dataset.r === key) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  // Barra in basso scorrevole: tiene in vista la sezione aperta.
  const bar = shell.querySelector('.tabbar');
  const cur = bar?.querySelector('[aria-current=page]');
  if (bar && cur) bar.scrollLeft = Math.max(0, cur.offsetLeft - (bar.clientWidth - cur.offsetWidth) / 2);
  const main = shell.querySelector('main');
  const y = window.scrollY;
  if (scrollTop || key !== lastRoute) main.replaceChildren(loading());
  try {
    const node = await ROUTES[key].page.render(ctx);
    main.replaceChildren(node);
  } catch (e) {
    console.error(e);
    main.replaceChildren(h('div', { class: 'wrap narrow' }, h('div', { class: 'page-head' },
      h('h1', null, 'Errore'), h('p', null, errorMessage(e)))));
  }
  if (scrollTop || key !== lastRoute) window.scrollTo(0, 0); else window.scrollTo(0, y);
  lastRoute = key;
  document.title = `${ROUTES[key].label} · ${S.edition?.group_name ? 'Capodanno con ' + S.edition.group_name : 'Capodanno'}`;
}

function rerender() { return route(false); }

window.addEventListener('hashchange', () => {
  if (takeInviteFromHash()) { if (mode !== 'member') start(); return; }
  return mode === 'public' ? routePublic() : route(true);
});

// ---------- Avvio ----------
if (!api) {
  root.replaceChildren(h('div', { class: 'wrap narrow' }, h('div', { class: 'page-head' },
    h('h1', null, 'Sito da configurare'),
    h('p', null, 'Inserisci l\'indirizzo e la chiave di Supabase nel file js/config.js, poi ricarica la pagina.'))));
} else {
  if (api.mode === 'demo') inviteMem = api.inviteCode();
  takeInviteFromHash();
  api.init().then(() => {
    api.onAuth?.((event) => {
      if (event === 'SIGNED_OUT') start();
      if (event === 'PASSWORD_RECOVERY') root.replaceChildren(authPage.renderNewPassword(ctx));
    });
    const hot = window.claude?.hot;
    if (api.mode === 'demo' && hot) {
      hot.snapshot?.(() => api.dump());
      hot.ready ? hot.ready((d) => { api.restore(d); start(); }) : start();
    } else start();
  }).catch((e) => fatal(e));
}
