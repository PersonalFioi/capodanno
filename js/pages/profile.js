// Profilo: il pass con saldo e QR, i dettagli dei conti, le date, i dati per la casa.
import { h, icon, copyBtn, toast, errorMessage, busy, field, confirmDialog } from '../lib/dom.js';
import { euro, stillToPay, CATEGORIES } from '../lib/money.js';
import { shortDate } from '../lib/dates.js';
import { epcPayload, qrSvg, formatIBAN, validIBAN, cleanIBAN } from '../lib/epc.js';
import { datesForm, guestFields, expenseDialog, paymentDialog } from './forms.js';
import { GUEST_FIELDS, DOC_FIELDS } from '../fields.js';

const eur4 = (c) => new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 4 }).format(c / 100);

export async function render(ctx) {
  const { S, api } = ctx;
  const e = S.edition;
  const L = S.ledger;
  const me = L.byId.get(S.me.id) || { nights: 0, owed: 0, paid: 0, sent: 0, received: 0, balance: 0, pendingSent: 0, owedCasa: 0, owedSpesa: 0, owedAuto: 0 };
  const T = L.treasurerId;
  const isT = T === S.me.id;
  const cassa = ctx.cassa();
  const due = stillToPay(me);
  const open = !!e.payments_open || ctx.isAdmin();   // conti aperti (il Presidente li vede sempre)
  const canPay = open && !isT && due > 0 && e.iban;
  const causale = `${e.payment_note || e.title} - ${S.me.nickname}`.slice(0, 140);

  // ---------- Il pass ----------
  let qr = null;
  if (canPay) {
    const svg = await qrSvg(epcPayload({ name: e.iban_holder || ctx.nick(T), iban: e.iban, cents: due, text: causale }));
    qr = h('div', { class: 'qr' });
    qr.innerHTML = svg;
    qr.appendChild(h('small', null, 'Inquadralo con l\'app della banca'));
  }
  const stay = ctx.myStay();
  let balText, balSub, balClass = '';
  if (!open) {
    balText = 'Conti non ancora aperti';
    balSub = 'Quando il Presidente li apre trovi qui la tua quota e come pagare.';
  } else if (isT) {
    balText = `Cassa: ${euro(L.treasury.collected - L.treasury.refunded)}`;
    balSub = `Da incassare ${euro(L.treasury.toCollect)}, da rimborsare ${euro(L.treasury.toRefund)}.`;
  } else if (me.balance < 0) {
    balClass = due > 0 ? 'neg' : '';
    balText = due > 0 ? `Devi ${euro(due)} ${cassa.a}` : `Hai pagato ${euro(me.pendingSent)}`;
    balSub = due > 0
      ? (me.pendingSent ? `Hai già segnalato ${euro(me.pendingSent)}, in attesa di conferma.` : 'Paga con il QR o con i dati qui sotto.')
      : `${cassa.Chi} deve ancora confermare di averli ricevuti.`;
  } else if (me.balance > 0) {
    balClass = 'pos';
    balText = `${cassa.Chi} ti deve ${euro(me.balance)}`;
    balSub = 'Hai anticipato più della tua quota: ti rimborsa a fine vacanza.';
  } else {
    balText = 'Sei in pari';
    balSub = me.owed ? 'Tutto pagato, grazie.' : 'Ancora nessuna spesa da dividere.';
  }

  const pass = h('div', { class: 'pass' },
    h('span', { class: 'slot' }),
    h('div', { class: 'strip' }, h('b', null, e.welcome_title || e.title), h('span', null, e.house_name || '')),
    h('div', { class: 'body' },
      h('div', null,
        h('div', { class: 'name' }, S.me.nickname),
        stay ? h('div', { class: 'stay' }, `${shortDate(stay.arrival)} → ${shortDate(stay.departure)}`,
          h('small', null, `${me.nights} ${me.nights === 1 ? 'notte' : 'notti'}${stay.own_transport ? ', vieni per conto tuo' : ''}`)) : null),
      qr),
    h('div', { class: 'stub' }, h('div', { class: 'bal ' + balClass }, balText), h('p', null, balSub)));

  // ---------- Dati per pagare ----------
  const pay = canPay ? h('section', { class: 'block' },
    h('h2', null, 'Come pagare'),
    h('div', { class: 'paydata' },
      payRow('IBAN', formatIBAN(e.iban), cleanIBAN(e.iban), 'IBAN'),
      payRow('Intestato a', e.iban_holder || ctx.nick(T), e.iban_holder || '', 'intestatario'),
      payRow('Importo', euro(due), (due / 100).toFixed(2).replace('.', ','), 'importo'),
      payRow('Causale', causale, causale, 'causale')),
    h('p', { class: 'small muted', style: { marginTop: '10px' } }, 'Il QR funziona con le app che leggono i QR per bonifici; con le altre copia i dati.'),
    h('div', { class: 'row', style: { marginTop: '12px' } },
      h('button', { class: 'btn', type: 'button', onclick: () => paymentDialog(ctx, { to: T, cents: due }) }, icon('check'), 'Ho pagato'))) : null;

  // ---------- Il dettaglio del conto ----------
  const myExpenses = S.expenses.filter((x) => x.payer_id === S.me.id);
  const own = me.paid - me.owed; // per chi fa da cassa: il suo conto, senza i soldi del gruppo
  const breakdown = !open ? null : h('section', { class: 'block' },
    h('h2', null, 'Il tuo conto'),
    h('div', { class: 'breakdown' },
      line(`Casa: ${me.billed || 0} notti × ${eur4(L.rates.casa)}`, euro(me.owedCasa)),
      line(`Spesa: ${me.billed || 0} notti × ${eur4(L.rates.spesa)}`, euro(me.owedSpesa)),
      line(me.ownTransport ? 'Auto: vieni per conto tuo' : L.carCount ? `Auto: ${euro(L.totals.auto)} diviso ${L.carCount}` : 'Auto: nessuna spesa', euro(me.owedAuto)),
      line('La tua quota', euro(me.owed), 'tot'),
      line('Hai anticipato', signed(me.paid, '−')),
      ...(isT ? [
        line(own < 0 ? 'Saldo personale: devi alla cassa' : own > 0 ? 'Saldo personale: ti spettano' : 'Saldo personale', euro(Math.abs(own)), 'tot'),
        line('In cassa (incassati meno rimborsati)', euro(me.received - me.sent)),
      ] : [
        line('Hai versato', signed(me.sent, '−')),
        line('Hai ricevuto', signed(me.received, '+')),
        line(me.balance < 0 ? 'Saldo: devi' : me.balance > 0 ? 'Saldo: ti spettano' : 'Saldo', euro(Math.abs(me.balance)), 'tot'),
      ])),
    me.billed > me.nights ? h('p', { class: 'small muted', style: { marginTop: '10px' } }, `Dormi ${me.nights} ${me.nights === 1 ? 'notte' : 'notti'}, ma la permanenza minima è ${L.minNights}: chi sta meno ne paga comunque ${L.minNights}.`) : null,
    h('p', { class: 'small muted', style: { marginTop: '10px' } }, 'Il saldo cambia finché arrivano nuove spese: quello definitivo è a fine vacanza.'));

  const expenses = h('section', { class: 'block' },
    h('div', { class: 'head-row' }, h('h2', null, 'Le tue spese'),
      h('button', { class: 'btn', type: 'button', onclick: () => expenseDialog(ctx) }, icon('plus'), 'Aggiungi spesa')),
    myExpenses.length ? h('ul', { class: 'list' }, myExpenses.map((x) => h('li', null,
      h('span', { class: 't' }, x.description),
      h('span', { class: 's' }, CATEGORIES[x.category].label + (x.spent_on ? ', ' + shortDate(x.spent_on) : '')),
      h('span', { class: 'a' }, euro(x.amount_cents), h('button', {
        class: 'link-btn small', type: 'button', onclick: async () => {
          if (!(await confirmDialog('Eliminare la spesa?', `${x.description}, ${euro(x.amount_cents)}`, 'Elimina'))) return;
          try { await api.deleteExpense(x.id); toast('Spesa eliminata'); await ctx.refresh(); } catch (ex) { toast(errorMessage(ex)); }
        },
      }, 'elimina')))))
      : h('p', { class: 'muted' }, open ? 'Hai anticipato qualcosa per il gruppo? Aggiungilo qui: verrà diviso tra tutti.'
        : 'Hai anticipato qualcosa per il gruppo? Aggiungilo qui: entra nei conti quando il Presidente li apre.'));

  // ---------- Lo zaino ----------
  const zaino = zainoBlock(ctx);

  // ---------- Rimborso: IBAN di chi deve ricevere ----------
  const refund = (open && !isT && me.balance > 0) ? refundBlock(ctx) : null;

  // ---------- Date ----------
  const dates = datesForm(e, stay);
  const dErr = h('p', { class: 'err', role: 'alert' });
  const dSave = h('button', { class: 'btn', type: 'submit' }, 'Salva le date');
  const datesBlock = h('section', { class: 'block' }, h('h2', null, 'Le tue date'),
    h('form', {
      onsubmit: async (ev) => {
        ev.preventDefault();
        busy(dSave, true, 'Salvo…');
        try { await api.saveParticipation({ ...dates.value(), user_id: S.me.id }); toast('Date salvate'); await ctx.refresh(); }
        catch (ex) { dErr.textContent = errorMessage(ex); busy(dSave, false); }
      },
    }, dates.node, dErr, dSave));

  // ---------- Dati per la casa ----------
  const capo = e.capogruppo_id === S.me.id;
  const fields = [...GUEST_FIELDS, ...(capo ? DOC_FIELDS : [])];
  const guest = guestFields(fields, S.myPrivate?.data || {});
  const gErr = h('p', { class: 'err', role: 'alert' });
  const gSave = h('button', { class: 'btn', type: 'submit' }, 'Salva i dati');
  const guestBlock = h('section', { class: 'block' }, h('h2', null, 'Dati per la lista presenze'),
    h('p', { class: 'muted' }, `Li vedete solo tu e il Presidente.${capo ? ' Quest\'anno sei il capogruppo: servono anche i dati del documento.' : ''}`),
    h('form', {
      onsubmit: async (ev) => {
        ev.preventDefault();
        gErr.textContent = '';
        const data = guest.read(gErr);
        if (!data) return;
        busy(gSave, true, 'Salvo…');
        try { await api.savePrivate(S.me.id, { data: { ...(S.myPrivate?.data || {}), ...data } }); toast('Dati salvati'); await ctx.refresh(); }
        catch (ex) { gErr.textContent = errorMessage(ex); busy(gSave, false); }
      },
    }, guest.node, gErr, gSave));

  // ---------- Allergie ed esigenze alimentari ----------
  const food = h('textarea', { id: 'p-food', rows: 2, maxlength: 300, placeholder: 'Es. celiaco, vegetariana, niente frutta secca' }, S.myPrivate?.data?.note_alimentari || '');
  const fSave = h('button', { class: 'btn ghost', type: 'submit' }, 'Salva');
  const foodBlock = h('section', { class: 'block' }, h('h2', null, 'Allergie ed esigenze alimentari'),
    h('p', { class: 'muted' }, 'Facoltativo: lo vede solo il Presidente, che organizza il menù.'),
    h('form', {
      onsubmit: async (ev) => {
        ev.preventDefault();
        busy(fSave, true, 'Salvo…');
        try { await api.savePrivate(S.me.id, { data: { ...(S.myPrivate?.data || {}), note_alimentari: food.value.trim() } }); toast('Salvato'); await ctx.refresh(); }
        catch (ex) { toast(errorMessage(ex)); busy(fSave, false); }
      },
    }, h('label', { class: 'field' }, h('span', { class: 'sr' }, 'Allergie ed esigenze alimentari'), food), fSave));

  // ---------- Account ----------
  const nick = h('input', { type: 'text', id: 'p-nick', value: S.me.nickname, maxlength: 40 });
  const account = h('section', { class: 'block' }, h('h2', null, 'Account'),
    h('form', {
      class: 'row', style: { alignItems: 'end' },
      onsubmit: async (ev) => {
        ev.preventDefault();
        const v = nick.value.trim();
        if (!v || v === S.me.nickname) return;
        try { await api.setNickname(S.me.id, v); toast('Soprannome cambiato'); await ctx.refresh(); } catch (ex) { toast(errorMessage(ex)); }
      },
    }, h('div', { style: { flex: '1 1 220px' } }, field('Soprannome', nick)), h('button', { class: 'btn ghost', type: 'submit', style: { marginBottom: '14px' } }, 'Cambia')),
    h('p', { class: 'muted' }, S.user?.email || ''),
    h('div', { class: 'row' },
      ctx.isAdmin() ? h('a', { class: 'btn sky', href: '#admin' }, icon('key'), 'Pannello del Presidente') : null,
      api.mode === 'demo' ? null : h('button', { class: 'btn ghost', type: 'button', onclick: async () => { await api.signOut(); ctx.reload(); } }, icon('out'), 'Esci')));

  return h('div', { class: 'wrap narrow' },
    h('div', { class: 'page-head' }, h('h1', null, 'Profilo')),
    pass, pay, breakdown, expenses, refund, zaino, datesBlock, guestBlock, foodBlock, account);
}

const signed = (c, sign) => (c ? sign + euro(c) : euro(0));

function line(label, value, cls) {
  return h('div', { class: cls || null }, h('span', null, label), h('span', null, value));
}

function payRow(k, shown, copy, label) {
  return h('div', null, h('span', { class: 'k' }, k), h('span', { class: 'v' }, shown), copy ? copyBtn(copy, label) : h('span'));
}

function refundBlock(ctx) {
  const { S, api } = ctx;
  const iban = h('input', { type: 'text', id: 'p-iban', value: S.myPrivate?.refund_iban ? formatIBAN(S.myPrivate.refund_iban) : '', autocomplete: 'off', placeholder: 'IT00 X000 0000 0000 0000 0000 000' });
  const err = h('p', { class: 'err', role: 'alert' });
  return h('section', { class: 'block' }, h('h2', null, 'Dove ricevere il rimborso'),
    h('form', {
      onsubmit: async (ev) => {
        ev.preventDefault();
        const v = cleanIBAN(iban.value);
        if (v && !validIBAN(v)) { err.textContent = 'Questo IBAN non sembra corretto: controlla le cifre.'; return; }
        try { await api.savePrivate(S.me.id, { refund_iban: v || null }); toast('IBAN salvato'); await ctx.refresh(); } catch (ex) { err.textContent = errorMessage(ex); }
      },
    }, field('Il tuo IBAN', iban, `Lo vede solo ${ctx.cassa().chi}, per farti il bonifico.`), err,
    h('button', { class: 'btn ghost', type: 'submit' }, 'Salva l\'IBAN')));
}

// La lista dello zaino la scrive il Presidente (una cosa per riga, "## Titolo" per i gruppi).
// Le spunte sono di ognuno e restano salvate nei suoi dati (private_profiles.data.zaino).
export function packingSections(text) {
  const out = [];
  let cur = null;
  for (const raw of String(text || '').split('\n')) {
    const l = raw.trim();
    if (!l) continue;
    const head = l.match(/^#+\s*(.+)$/);
    if (head) { cur = { title: head[1].trim(), items: [] }; out.push(cur); continue; }
    if (!cur) { cur = { title: null, items: [] }; out.push(cur); }
    cur.items.push(l.replace(/^[-•*]\s*/, ''));
  }
  return out.filter((x) => x.items.length);
}

function zainoBlock(ctx) {
  const { S, api } = ctx;
  const sections = packingSections(S.edition.packing_list);
  const { items, claims } = S.bring;
  const forGroup = items.filter((it) => claims.some((c) => c.item_id === it.id && c.user_id === S.me.id));
  if (forGroup.length) sections.push({ title: 'Per il gruppo (le porti tu)', items: forGroup.map((it) => it.name), group: forGroup });
  if (!sections.length) {
    return ctx.isAdmin() ? h('section', { class: 'block' }, h('h2', null, 'Il tuo zaino'),
      h('p', { class: 'muted' }, 'La lista è vuota: la scrivi dal pannello del Presidente, in "Checklist dello zaino".')) : null;
  }

  const checked = new Set(Array.isArray(S.myPrivate?.data?.zaino) ? S.myPrivate.data.zaino : []);
  const keyOf = (sec, i) => (sec.group ? 'gruppo:' + sec.group[i].id : sec.items[i]);
  const allKeys = sections.flatMap((sec) => sec.items.map((_, i) => keyOf(sec, i)));
  const count = h('span', null);
  const bar = h('i', null);
  const progress = () => {
    const n = allKeys.filter((k) => checked.has(k)).length;
    count.textContent = n === allKeys.length ? 'Zaino pronto, si parte!' : `${n} di ${allKeys.length} nello zaino`;
    bar.style.width = `${Math.round((n / allKeys.length) * 100)}%`;
  };
  progress();

  // Salva qualche istante dopo l'ultima spunta, così più clic di fila fanno un solo salvataggio.
  let timer = null;
  const save = () => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const data = { ...(S.myPrivate?.data || {}), zaino: allKeys.filter((k) => checked.has(k)) };
      try {
        await api.savePrivate(S.me.id, { data });
        if (S.myPrivate) S.myPrivate.data = data;
      } catch (ex) { toast(errorMessage(ex)); }
    }, 700);
  };

  return h('section', { class: 'block zaino' },
    h('h2', null, 'Il tuo zaino'),
    h('p', { class: 'muted' }, 'Spunta quello che hai già messo nello zaino: le spunte sono solo tue, restano salvate e le ritrovi su ogni dispositivo.'),
    h('div', { class: 'small', style: { fontWeight: 600 } }, count),
    h('div', { class: 'zaino-bar', role: 'presentation' }, bar),
    sections.map((sec) => h('div', null,
      sec.title ? h('h3', null, sec.title) : null,
      h('ul', null, sec.items.map((it, i) => {
        const k = keyOf(sec, i);
        const box = h('input', {
          type: 'checkbox', checked: checked.has(k),
          onchange: () => { if (box.checked) checked.add(k); else checked.delete(k); progress(); save(); },
        });
        return h('li', null, h('label', null, box, h('span', null, it)));
      })))),
    ctx.isAdmin() ? h('p', { class: 'small muted', style: { marginTop: '12px' } }, 'La lista la cambi dal pannello del Presidente, in "Checklist dello zaino".') : null);
}
