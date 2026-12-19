// Merch "ufficiale": la maglietta di quest'anno, ovviamente esaurita.
import { h, photoDialog } from '../lib/dom.js';

export async function render(ctx) {
  const { S } = ctx;
  const [front, back, panna] = await Promise.all([ctx.siteUrl('merch_front'), ctx.siteUrl('merch_back'), ctx.siteUrl('merch_panna')]);
  const n = S.edition.edition_number;

  const shot = (src, label) => h('figure', null,
    src ? h('img', { src, alt: `Maglietta, ${label}` }) : h('div', { style: { aspectRatio: '1', display: 'grid', placeItems: 'center', color: '#5b6676' } }, ctx.isAdmin() ? 'Carica la foto dal pannello Admin' : ''),
    h('figcaption', null, label));

  // "Avvisami": si apre, grande, la foto con la panna.
  const notify = () => { if (panna) photoDialog(panna, 'Ti avviseremo'); };

  return h('div', { class: 'wrap' },
    h('div', { class: 'page-head' }, h('h1', null, 'Merch'),
      h('p', null, 'La collezione ufficiale. Spedizione gratuita in baita, resi mai.')),
    h('div', { class: 'shop' },
      h('div', { class: 'shots' }, shot(front, 'Fronte'), shot(back, 'Retro'), h('span', { class: 'stamp', 'aria-hidden': 'true' }, 'SOLD OUT')),
      h('div', { class: 'product' },
        h('h2', null, n ? `Maglietta Capodanno\u00a0${toRoman(n)}` : 'Maglietta di Capodanno'),
        h('p', { class: 'sr' }, 'Esaurita.'),
        h('p', { class: 'muted small', style: { margin: '18px 0 0' } }, 'Taglie'),
        h('div', { class: 'sizes' }, ['S', 'M', 'L', 'XL', 'XXL'].map((t) => h('span', { title: 'Esaurita' }, t))),
        h('button', { class: 'btn', type: 'button', onclick: notify }, 'Avvisami quando torna disponibile'),
        h('p', { class: 'fine' }, 'Edizione limitata, una per partecipante. Chi l\'ha persa ci riprova tra dieci anni.'))));
}

function toRoman(n) {
  const map = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
  let out = '';
  for (const [v, s] of map) while (n >= v) { out += s; n -= v; }
  return out;
}
