// Trasparenza: quanto ha speso, versato e ricevuto ognuno.
// Finché il Presidente non apre i conti, gli altri vedono solo la versione base: chi dorme quando.
import { h, icon, confirmDialog, toast, errorMessage } from '../lib/dom.js';
import { CATEGORIES, euro } from '../lib/money.js';
import { daysRange, shortDate, dayLabel, timeAgo } from '../lib/dates.js';
import { expenseDialog } from './forms.js';

const eur4 = (cents) => new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2, maximumFractionDigits: 4 }).format(cents / 100);

export async function render(ctx) {
  const { S, api } = ctx;
  const L = S.ledger;
  const T = L.treasurerId;
  let filter = 'tutte';

  const balanceCell = (r) => {
    if (r.id === T) return h('span', { class: 'muted' }, 'cassa');
    if (r.balance < 0) return h('span', { class: 'neg' }, `deve ${euro(-r.balance)}`);
    if (r.balance > 0) return h('span', { class: 'pos' }, `riceve ${euro(r.balance)}`);
    return h('span', { class: 'muted' }, 'in pari');
  };

  const figures = h('div', { class: 'figures' },
    h('div', { class: 'figure' }, h('b', { class: 'accent' }, eur4(L.rates.night)),
      h('span', null, `a notte a testa: ${eur4(L.rates.casa)} di casa e ${eur4(L.rates.spesa)} di spesa`)),
    h('div', { class: 'figure' }, h('b', null, eur4(L.rates.auto)),
      h('span', null, `di auto a testa, divisi tra ${L.carCount} persone che viaggiano con il gruppo`)),
    h('div', { class: 'figure' }, h('b', null, euro(L.totals.all)),
      h('span', null, `spese totali: ${euro(L.totals.casa)} casa, ${euro(L.totals.spesa)} spesa, ${euro(L.totals.auto)} auto`)),
    h('div', { class: 'figure' }, h('b', null, String(L.nightsTotal)),
      h('span', null, 'notti in tutto, sommando quelle di ciascuno',
        L.billedTotal > L.nightsTotal ? ` (${L.billedTotal} pagate: chi sta meno di ${L.minNights} notti ne paga comunque ${L.minNights})` : '')));

  const tr = L.treasury;
  const treasury = T ? h('p', { class: 'note' },
    `${ctx.cassa().Chi} fa da cassa. Ha incassato ${euro(tr.collected)} e rimborsato ${euro(tr.refunded)}. `,
    `Mancano ${euro(tr.toCollect)} da incassare e ${euro(tr.toRefund)} da rimborsare`,
    tr.pending ? `; ${euro(tr.pending)} sono stati segnalati e aspettano conferma.` : '.') : null;

  const people = L.rows.filter((r) => r.nights || r.paid || r.sent || r.received || r.pendingSent);
  const sum = (k) => people.reduce((a, r) => a + r[k], 0);
  const table = h('div', { class: 'scroll' }, h('table', { class: 'ledger' },
    h('thead', null, h('tr', null,
      h('th', null, 'Chi'), h('th', { class: 'num' }, 'Saldo'), h('th', { class: 'num' }, 'Notti'), h('th', { class: 'num' }, 'Quota'),
      h('th', { class: 'num' }, 'Ha speso'), h('th', { class: 'num' }, 'Versato'), h('th', { class: 'num' }, 'Ricevuto'))),
    h('tbody', null, people.map((r) => h('tr', { class: r.id === S.me.id ? 'me' : null },
      h('td', null, r.nickname, r.ownTransport ? h('span', { class: 'muted small', title: 'Viene per conto suo' }, ' (per conto suo)') : null),
      h('td', { class: 'num' }, balanceCell(r)),
      h('td', { class: 'num' }, String(r.nights), r.billed > r.nights ? h('div', { class: 'small muted' }, `ne paga ${r.billed}`) : null),
      h('td', { class: 'num' }, euro(r.owed)),
      h('td', { class: 'num' }, r.paid ? euro(r.paid) : '–'),
      h('td', { class: 'num' }, r.sent ? euro(r.sent) : '–', r.pendingSent ? h('div', { class: 'small muted' }, `+${euro(r.pendingSent)} da confermare`) : null),
      h('td', { class: 'num' }, r.received ? euro(r.received) : '–')))),
    h('tfoot', null, h('tr', null,
      h('td', null, 'Totale'), h('td'), h('td', { class: 'num' }, String(sum('nights'))), h('td', { class: 'num' }, euro(sum('owed'))),
      h('td', { class: 'num' }, euro(sum('paid'))), h('td', { class: 'num' }, euro(sum('sent'))), h('td', { class: 'num' }, euro(sum('received')))))));

  const nights = daysRange(S.edition.first_night, S.edition.last_night);
  const stayers = L.rows.filter((r) => r.nights > 0);
  const grid = h('div', { class: 'scroll' }, h('table', { class: 'grid-nights' },
    h('thead', null, h('tr', null, h('th', null, 'Chi'), nights.map((d) => h('th', { class: 'c' }, dayLabel(d))), h('th', { class: 'num' }, 'Notti'))),
    h('tbody', null, stayers.map((r) => h('tr', { class: r.id === S.me.id ? 'me' : null },
      h('td', null, r.nickname, r.note ? h('div', { class: 'small muted' }, r.note) : null),
      nights.map((d) => { const on = r.arrival <= d && d < r.departure; return h('td', { class: 'c' }, h('span', { class: 'dot' + (on ? '' : ' off'), title: on ? 'In casa' : 'Fuori' }), h('span', { class: 'sr' }, on ? 'sì' : 'no')); }),
      h('td', { class: 'num' }, String(r.nights))))),
    h('tfoot', null, h('tr', null, h('td', null, 'Per notte'),
      nights.map((d) => h('td', { class: 'c' }, String(stayers.filter((r) => r.arrival <= d && d < r.departure).length))),
      h('td', { class: 'num' }, String(L.nightsTotal))))));

  const expList = h('ul', { class: 'list' });
  const drawExpenses = () => {
    const items = S.expenses.filter((e) => filter === 'tutte' || e.category === filter);
    expList.replaceChildren(...(items.length ? items.map((e) => h('li', null,
      h('span', { class: 't' }, e.description),
      h('span', { class: 's' }, `${ctx.nick(e.payer_id)}, ${CATEGORIES[e.category].label.toLowerCase()}${e.spent_on ? ', ' + shortDate(e.spent_on) : ''}`),
      h('span', { class: 'a' }, euro(e.amount_cents),
        (e.created_by === S.me.id || ctx.isAdmin()) ? h('button', {
          class: 'link-btn small', type: 'button', onclick: async () => {
            if (!(await confirmDialog('Eliminare la spesa?', `${e.description}, ${euro(e.amount_cents)}`, 'Elimina'))) return;
            try { await api.deleteExpense(e.id); toast('Spesa eliminata'); await ctx.refresh(); } catch (ex) { toast(errorMessage(ex)); }
          },
        }, 'elimina') : null))) : [h('li', { class: 'empty' }, 'Nessuna spesa in questa categoria.')]));
  };
  drawExpenses();
  const filters = h('div', { class: 'tabs', role: 'group', 'aria-label': 'Filtra per categoria' },
    [['tutte', 'Tutte'], ...Object.entries(CATEGORIES).map(([k, c]) => [k, `${c.label} ${euro(L.totals[k])}`])].map(([k, l]) => h('button', {
      type: 'button', 'aria-pressed': String(filter === k),
      onclick: (ev) => { filter = k; for (const b of ev.currentTarget.parentNode.children) b.setAttribute('aria-pressed', String(b === ev.currentTarget)); drawExpenses(); },
    }, l)));

  const payList = S.payments.length ? h('ul', { class: 'list' }, S.payments.map((p) => h('li', null,
    h('span', { class: 't' }, `${ctx.nick(p.from_id)} → ${ctx.nick(p.to_id)}`),
    h('span', { class: 's' }, `${p.method || 'pagamento'}, ${timeAgo(p.created_at)}`),
    h('span', { class: 'a' }, euro(p.amount_cents), p.status === 'confermato' ? h('span', { class: 'chip ok' }, 'confermato') : h('span', { class: 'chip wait' }, 'da confermare')))))
    : h('p', { class: 'muted' }, 'Ancora nessun pagamento.');

  const partnerLogo = await ctx.siteUrl('powered_logo');
  const empty = (text) => h('p', { class: 'muted' }, text);
  const partner = h('p', { class: 'partner' }, h('span', null, 'In partnership with'),
    partnerLogo ? h('img', { src: partnerLogo, alt: 'Patagonia' }) : h('b', null, 'Patagonia'));
  const nightsBlock = h('section', { class: 'block' }, h('h2', null, 'Chi dorme quando'),
    stayers.length ? grid : empty('Ancora nessuna data: le notti si contano da sole quando ognuno inserisce arrivo e partenza.'));
  const open = !!S.edition.payments_open;

  // Versione base, finché i conti sono chiusi
  if (!open && !ctx.isAdmin()) {
    return h('div', { class: 'wrap' },
      h('div', { class: 'page-head' }, h('h1', null, 'Trasparenza'),
        h('p', null, 'Chi dorme quando, notte per notte. Così sai sempre quando Swag non c\'è.'),
        h('p', null, 'Spese, quote e pagamenti compaiono qui quando il Presidente apre i conti, a spese inserite.'),
        partner),
      h('section', { class: 'block' }, h('div', { class: 'figures' },
        h('div', { class: 'figure' }, h('b', null, String(L.nightsTotal)), h('span', null, 'notti in tutto, sommando quelle di ciascuno')),
        h('div', { class: 'figure' }, h('b', null, String(stayers.length)), h('span', null, stayers.length === 1 ? 'persona con le date inserite' : 'persone con le date inserite')))),
      nightsBlock,
      h('p', { class: 'note' }, 'Hai anticipato qualcosa per il gruppo? Aggiungilo dal tuo Profilo, in "Le tue spese": entra nei conti quando si aprono.'));
  }

  return h('div', { class: 'wrap' },
    h('div', { class: 'page-head' }, h('h1', null, 'Trasparenza'),
      h('p', null, 'Tutto quello che entra ed esce, visibile a tutti. Casa e spesa si dividono in base alle notti, l\'auto in parti uguali tra chi viaggia con il gruppo. Le quote sono calcolate al centesimo.'),
      partner),
    !open ? h('p', { class: 'note warn' }, 'I conti sono chiusi: questa versione la vedi solo tu. Gli altri vedono solo chi dorme quando. Li apri dal pannello del Presidente, in "Conti e pagamenti".') : null,
    L.unallocated ? h('p', { class: 'note warn' }, `${euro(L.unallocated)} di spese non sono ancora divisi perché nessuno ha inserito le date.`) : null,
    h('section', { class: 'block' }, L.totals.all ? figures
      : empty(L.nightsTotal ? `Ancora nessuna spesa: le quote compaiono con la prima. Per ora le notti sono ${L.nightsTotal}.`
        : 'Le quote compaiono quando arrivano le prime date e le prime spese.')),
    treasury ? h('section', { class: 'block' }, h('h2', null, 'Cassa'), treasury) : null,
    h('section', { class: 'block' }, h('h2', null, 'Chi deve cosa'), people.length ? table : empty('Ancora nessuno: si riempie man mano che vi registrate.')),
    nightsBlock,
    h('section', { class: 'block' },
      h('div', { class: 'head-row' }, h('h2', null, 'Spese'),
        h('button', { class: 'btn', type: 'button', onclick: () => expenseDialog(ctx) }, icon('plus'), 'Aggiungi spesa')),
      filters, expList),
    h('section', { class: 'block' }, h('h2', null, 'Pagamenti'), payList));
}
