// Moduli usati in più pagine: date di permanenza, dati per la casa, spese, pagamenti.
import { h, field, openDialog, closeButton, busy, errorMessage, toast } from '../lib/dom.js';
import { daysRange, addDays, nightsBetween, dayLabel, todayISO } from '../lib/dates.js';
import { CATEGORIES, parseEuro, euroPlain } from '../lib/money.js';

// ---------- Date di arrivo e partenza ----------
export function datesForm(edition, stay) {
  const days = daysRange(edition.first_night, addDays(edition.last_night, 1));
  const arrival = h('select', { id: 'd-arrival' });
  const departure = h('select', { id: 'd-departure' });
  const own = h('input', { type: 'checkbox', id: 'd-own', checked: !!stay?.own_transport });
  const note = h('input', { type: 'text', id: 'd-note', maxlength: 300, value: stay?.note || '', placeholder: 'Es. salgo il 30 nel tardo pomeriggio' });
  const summary = h('p', { class: 'muted', style: { margin: '0 0 14px' } });

  days.slice(0, -1).forEach((d) => arrival.appendChild(h('option', { value: d, selected: d === (stay?.arrival || edition.first_night) }, dayLabel(d))));
  function fillDeparture() {
    const keep = departure.value || stay?.departure || days[days.length - 1];
    departure.replaceChildren(...days.filter((d) => d > arrival.value).map((d) => h('option', { value: d }, dayLabel(d))));
    departure.value = keep > arrival.value ? keep : days.find((d) => d > arrival.value);
    const n = nightsBetween(arrival.value, departure.value);
    summary.textContent = n === 1 ? '1 notte in casa' : `${n} notti in casa`;
  }
  arrival.addEventListener('change', fillDeparture);
  departure.addEventListener('change', fillDeparture);
  fillDeparture();

  const node = h('div', null,
    h('div', { class: 'grid2' },
      field('Arrivo', arrival, 'Il giorno in cui sali'),
      field('Partenza', departure, 'Il giorno in cui scendi')),
    summary,
    h('label', { class: 'check' }, own, h('span', null, 'Vengo per conto mio (le spese di benzina non verranno divise)')),
    field('Note sulle date', note, 'Facoltativo'));

  return {
    node,
    value: () => ({
      edition_id: edition.id, arrival: arrival.value, departure: departure.value,
      own_transport: own.checked, note: note.value.trim() || null,
    }),
  };
}

// ---------- Campi anagrafici ----------
// Date scritte gg/mm/aaaa, salvate come aaaa-mm-gg.
const isoToDmy = (iso) => (/^\d{4}-\d{2}-\d{2}$/.test(iso || '') ? iso.split('-').reverse().join('/') : iso || '');
function dmyToIso(v) {
  const m = v.replace(/\s/g, '').match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/) || v.match(/^(\d{2})(\d{2})(\d{4})$/);
  if (!m) return null;
  const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const t = new Date(Date.UTC(y, mo - 1, d));
  if (t.getUTCFullYear() !== y || t.getUTCMonth() !== mo - 1 || t.getUTCDate() !== d || y < 1900) return null;
  const iso = t.toISOString().slice(0, 10);
  return iso > todayISO() ? null : iso;
}

export function guestFields(fields, data = {}) {
  const inputs = new Map();
  const nodes = fields.map((f) => {
    let input;
    if (f.type === 'select') {
      input = h('select', { id: 'g-' + f.key, required: !!f.required },
        h('option', { value: '' }, 'Scegli…'),
        f.options.map((o) => h('option', { value: o, selected: data[f.key] === o }, o)));
    } else {
      const dmy = f.type === 'dmy';
      input = h('input', {
        id: 'g-' + f.key, type: dmy ? 'text' : f.type || 'text', value: dmy ? isoToDmy(data[f.key]) : data[f.key] || '', required: !!f.required,
        placeholder: dmy ? 'gg/mm/aaaa' : f.placeholder || null, autocomplete: f.autocomplete || 'off', maxlength: dmy ? 10 : 120,
        inputmode: dmy ? 'numeric' : null,
      });
      if (dmy) {
        // aggiunge le barre mentre si scrive: 15031998 -> 15/03/1998
        input.addEventListener('input', (ev) => {
          if (ev.inputType?.startsWith('delete')) return;
          const digits = input.value.replace(/\D/g, '').slice(0, 8);
          if (/^\d*$/.test(input.value.replace(/\//g, ''))) {
            input.value = [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean).join('/');
          }
        });
      }
    }
    inputs.set(f.key, input);
    return field(f.label + (f.required ? '' : ' (facoltativo)'), input, f.hint);
  });
  return {
    node: h('div', { class: 'grid2' }, nodes),
    read(errEl) {
      const out = {};
      let bad = null;
      let badDate = false;
      for (const f of fields) {
        const el = inputs.get(f.key);
        let v = el.value.trim();
        let wrong = f.required && !v;
        if (v && f.type === 'dmy') {
          const iso = dmyToIso(v);
          if (!iso) { wrong = true; badDate = true; } else v = iso;
        }
        el.closest('.field').classList.toggle('invalid', wrong);
        if (wrong && !bad) bad = el;
        if (v && !wrong) out[f.key] = f.key === 'residenza' && v.length === 2 ? v.toUpperCase() : v;
      }
      if (bad) {
        if (errEl) errEl.textContent = badDate ? 'Scrivi le date come gg/mm/aaaa, per esempio 15/03/1998.' : 'Mancano alcuni campi obbligatori.';
        bad.focus();
        return null;
      }
      return out;
    },
  };
}

// ---------- Nuova spesa ----------
export function expenseDialog(ctx) {
  const { S, api } = ctx;
  const desc = h('input', { type: 'text', id: 'x-desc', maxlength: 200, required: true, placeholder: 'Es. spesa al supermercato' });
  const amount = h('input', { type: 'text', id: 'x-amount', inputmode: 'decimal', required: true, placeholder: '0,00' });
  const day = h('input', { type: 'date', id: 'x-day' });
  const cats = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'Categoria' },
    Object.entries(CATEGORIES).map(([k, c], i) => h('label', null,
      h('input', { type: 'radio', name: 'x-cat', value: k, checked: i === 1 }),
      h('b', null, c.label), h('small', null, c.hint))));
  const members = S.profiles.filter((p) => p.role !== 'pending');
  const payer = ctx.isAdmin() ? h('select', { id: 'x-payer' }, members.map((p) => h('option', { value: p.id, selected: p.id === S.me.id }, p.nickname))) : null;
  const err = h('p', { class: 'err', role: 'alert' });
  const save = h('button', { class: 'btn', type: 'submit' }, 'Aggiungi la spesa');

  openDialog((close) => h('form', {
    class: 'dlg',
    onsubmit: async (e) => {
      e.preventDefault();
      const cents = parseEuro(amount.value);
      if (!desc.value.trim()) { err.textContent = 'Scrivi cosa hai comprato.'; desc.focus(); return; }
      if (!cents) { err.textContent = 'Scrivi un importo valido, per esempio 12,50.'; amount.focus(); return; }
      busy(save, true, 'Salvo…');
      try {
        await api.addExpense({
          edition_id: S.edition.id, payer_id: payer ? payer.value : S.me.id, created_by: S.me.id,
          category: cats.querySelector('input:checked').value, description: desc.value.trim(),
          amount_cents: cents, spent_on: day.value || null,
        });
        close();
        toast('Spesa aggiunta');
        await ctx.refresh();
      } catch (ex) { err.textContent = errorMessage(ex); busy(save, false); }
    },
  },
  closeButton(close),
  h('h2', null, 'Nuova spesa'),
  field('Cosa', desc),
  field('Importo in euro', amount),
  h('div', { class: 'field' }, h('span', null, 'Categoria'), cats,
    h('small', null, 'Casa e spesa si dividono in base alle notti di ciascuno; l\'auto in parti uguali tra chi viaggia con il gruppo.')),
  payer ? field('Pagata da', payer) : null,
  field('Data (facoltativa)', day),
  err,
  h('div', { class: 'actions' }, h('button', { class: 'btn ghost', type: 'button', onclick: close }, 'Annulla'), save)));
  desc.focus();
}

// ---------- Pagamento verso la cassa (lo segnala chi paga) ----------
export function paymentDialog(ctx, { to, cents }) {
  const { S, api } = ctx;
  const amount = h('input', { type: 'text', id: 'y-amount', inputmode: 'decimal', value: cents ? euroPlain(cents).replace('.', ',') : '' });
  const method = h('select', { id: 'y-method' }, ['Bonifico', 'Contanti', 'PayPal', 'Altro'].map((m) => h('option', { value: m.toLowerCase() }, m)));
  const err = h('p', { class: 'err', role: 'alert' });
  const save = h('button', { class: 'btn', type: 'submit' }, 'Segna come pagato');
  openDialog((close) => h('form', {
    class: 'dlg',
    onsubmit: async (e) => {
      e.preventDefault();
      const c = parseEuro(amount.value);
      if (!c) { err.textContent = 'Scrivi un importo valido.'; return; }
      busy(save, true, 'Salvo…');
      try {
        await api.addPayment({ edition_id: S.edition.id, from_id: S.me.id, to_id: to, amount_cents: c, method: method.value, status: 'dichiarato', created_by: S.me.id });
        close();
        toast(`Pagamento segnato: ${ctx.nick(to)} lo conferma quando vede i soldi`);
        await ctx.refresh();
      } catch (ex) { err.textContent = errorMessage(ex); busy(save, false); }
    },
  },
  closeButton(close),
  h('h2', null, `Hai pagato ${ctx.nick(to)}?`),
  h('p', { class: 'muted' }, `Segnalalo qui dopo aver pagato: ${ctx.nick(to)} lo conferma quando vede arrivare i soldi.`),
  field('Importo in euro', amount),
  field('Come hai pagato', method),
  err,
  h('div', { class: 'actions' }, h('button', { class: 'btn ghost', type: 'button', onclick: close }, 'Annulla'), save)));
}

// ---------- Pagamento registrato dall'admin (contanti, rimborsi): già confermato ----------
export function recordPaymentDialog(ctx, { from, to, cents } = {}) {
  const { S, api } = ctx;
  const members = S.profiles.filter((p) => p.role !== 'pending');
  const sel = (id, val) => h('select', { id }, members.map((p) => h('option', { value: p.id, selected: p.id === val }, p.nickname)));
  const fromSel = sel('z-from', from || members[0]?.id);
  const toSel = sel('z-to', to || S.ledger.treasurerId);
  const amount = h('input', { type: 'text', id: 'z-amount', inputmode: 'decimal', value: cents ? euroPlain(cents).replace('.', ',') : '' });
  const method = h('select', { id: 'z-method' }, ['Bonifico', 'Contanti', 'PayPal', 'Altro'].map((m) => h('option', { value: m.toLowerCase() }, m)));
  const err = h('p', { class: 'err', role: 'alert' });
  const save = h('button', { class: 'btn', type: 'submit' }, 'Registra');
  openDialog((close) => h('form', {
    class: 'dlg',
    onsubmit: async (e) => {
      e.preventDefault();
      const c = parseEuro(amount.value);
      if (!c) { err.textContent = 'Scrivi un importo valido.'; return; }
      if (fromSel.value === toSel.value) { err.textContent = 'Chi paga e chi riceve devono essere persone diverse.'; return; }
      busy(save, true, 'Salvo…');
      try {
        await api.addPayment({ edition_id: S.edition.id, from_id: fromSel.value, to_id: toSel.value, amount_cents: c, method: method.value, status: 'confermato', confirmed_at: new Date().toISOString(), created_by: S.me.id });
        close();
        toast('Pagamento registrato');
        await ctx.refresh();
      } catch (ex) { err.textContent = errorMessage(ex); busy(save, false); }
    },
  },
  closeButton(close),
  h('h2', null, 'Registra un pagamento'),
  h('p', { class: 'muted' }, 'Per contanti ricevuti o rimborsi fatti: viene segnato subito come confermato.'),
  h('div', { class: 'grid2' }, field('Chi paga', fromSel), field('Chi riceve', toSel)),
  field('Importo in euro', amount),
  field('Come', method),
  err,
  h('div', { class: 'actions' }, h('button', { class: 'btn ghost', type: 'button', onclick: close }, 'Annulla'), save)));
}
