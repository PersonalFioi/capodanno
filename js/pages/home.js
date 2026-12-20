// Benvenuto: foto, frase, conto alla rovescia e tutti i Capodanni.
// La casa e le regole solo per chi è entrato con il suo account.
import { h, fill } from '../lib/dom.js';
import { addDays, longDate } from '../lib/dates.js';

// Conto alla rovescia fino al brindisi: mezzanotte del 31 dicembre, ora italiana.
function countdown(e) {
  const year = Number(e.first_night.slice(0, 4)) + (e.first_night.slice(5, 7) === '12' ? 1 : 0);
  const target = Date.parse(`${year}-01-01T00:00:00+01:00`);
  const end = Date.parse(`${addDays(e.last_night, 1)}T12:00:00+01:00`);
  const box = h('div', { class: 'countdown', role: 'timer' });
  const labels = ['giorni', 'ore', 'minuti', 'secondi'];
  const cells = labels.map((l) => { const b = h('b'); return { b, el: h('div', { class: 'cd-cell' }, b, h('span', null, l)) }; });
  let timer = null;
  let mounted = false;
  let idle = 0;
  const tick = () => {
    if (box.isConnected) mounted = true;
    else if (mounted || ++idle > 10) { clearInterval(timer); return; }
    const now = Date.now();
    if (now >= target) {
      clearInterval(timer);
      fill(box, h('p', { class: 'cd-big' }, now < end ? 'Buon anno!' : 'Alla prossima'));
      return;
    }
    const s = Math.floor((target - now) / 1000);
    [Math.floor(s / 86400), Math.floor((s % 86400) / 3600), Math.floor((s % 3600) / 60), s % 60]
      .forEach((v, i) => { cells[i].b.textContent = i === 0 ? String(v) : String(v).padStart(2, '0'); });
  };
  fill(box, h('p', { class: 'cd-title' }, 'Al brindisi mancano'), h('div', { class: 'cd-cells' }, cells.map((c) => c.el)));
  tick();
  if (Date.now() < target) timer = setInterval(tick, 1000);
  return box;
}

// Una regola può iniziare con un'emoji ("🌀 Portare UN BEYBLADE"): la mettiamo in colonna, come un'icona.
const EMOJI = /^((?:\p{Extended_Pictographic}|\p{Regional_Indicator})(?:\uFE0F|\u20E3|\u200D(?:\p{Extended_Pictographic})|\p{Emoji_Modifier})*)\s*/u;
function rule(text) {
  const m = String(text).match(EMOJI);
  return m
    ? h('li', { class: 'has-emo' }, h('span', { class: 'emo', 'aria-hidden': 'true' }, m[1]), h('span', null, text.slice(m[0].length)))
    : h('li', null, text);
}

const paragraphs = (text) => String(text || '').split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);

export async function render(ctx, { public: isPublic = false } = {}) {
  const { S } = ctx;
  const e = S.edition;
  const [photo, house, house2] = await Promise.all([ctx.siteUrl('welcome'),
    isPublic ? null : ctx.siteUrl('casa'), isPublic ? null : ctx.siteUrl('casa2')]);

  const hero = h('section', { class: 'hero' },
    h('div', { class: 'wrap hero-text' },
      h('h1', null, e.welcome_title || e.title),
      e.welcome_text ? h('p', null, e.welcome_text) : null,
      countdown(e)),
    h('figure', null, photo
      ? h('img', { src: photo, alt: 'Foto di gruppo', fetchpriority: 'high' })
      : h('div', { class: 'placeholder' }, ctx.isAdmin() ? 'Carica la foto di copertina dal pannello Admin' : '')));

  const houseBlock = isPublic ? null : h('section', { class: 'block house' },
    h('div', { class: 'house-text' },
      h('p', { class: 'dates' }, `${longDate(e.first_night)} → ${longDate(addDays(e.last_night, 1))}`),
      h('h2', null, e.house_name ? `Casa ${e.house_name}` : 'La casa'),
      paragraphs(e.house_text).map((p) => h('p', null, p))),
    house || house2 ? h('div', { class: 'house-photos' },
      house ? h('figure', { class: 'house-photo' }, h('img', { src: house, alt: e.house_name ? `Casa ${e.house_name}` : 'La casa', loading: 'lazy' })) : null,
      house2 ? h('figure', { class: 'house-photo' }, h('img', { src: house2, alt: e.house_name ? `Un'altra foto di Casa ${e.house_name}` : 'Un\'altra foto della casa', loading: 'lazy' })) : null) : null);

  const info = e.info_text ? h('section', { class: 'block' }, h('h2', null, 'Informazioni'),
    paragraphs(e.info_text).map((p) => h('p', { style: { whiteSpace: 'pre-line', maxWidth: '68ch' } }, p))) : null;

  const rules = e.rules || {};
  const rulesBlock = !isPublic && (rules.obblighi?.length || rules.divieti?.length) ? h('section', { class: 'block' },
    h('h2', null, 'Regole'),
    h('div', { class: 'rules' },
      rules.obblighi?.length ? h('div', null, h('h3', null, 'Obblighi'), h('ul', null, rules.obblighi.map(rule))) : null,
      rules.divieti?.length ? h('div', { class: 'no' }, h('h3', null, 'Divieti'), h('ul', null, rules.divieti.map(rule))) : null)) : null;

  const year = Number(addDays(e.last_night, 1).slice(0, 4));
  const history = e.history?.length ? h('section', { class: 'block' },
    h('h2', null, 'Tutti i Capodanni'),
    h('ol', { class: 'history' }, e.history.map((x) => h('li', { class: Number(x.year) === year ? 'now' : null },
      h('b', null, String(x.year)), h('span', null, x.place))))) : null;

  return h('div', null, hero, h('div', { class: 'wrap' }, houseBlock, info, rulesBlock, history));
}
