// Logica dei conti, ricavata dall'Excel "schei":
//  - Casa e Spesa si dividono in proporzione alle notti di ciascuno;
//  - Auto si divide in parti uguali tra chi viaggia con le auto del gruppo
//    (chi viene per conto suo non partecipa alle spese di benzina).
//  - Regola della permanenza minima: chi sta meno di tre notti paga comunque tre notti.
// Tutto in centesimi interi: le quote sommano sempre esattamente al totale.

import { nightsBetween, addDays } from './dates.js';

export const CATEGORIES = {
  casa: { label: 'Casa', hint: 'affitto, caparra', split: 'notti' },
  spesa: { label: 'Spesa', hint: 'cibo, bere, varie', split: 'notti' },
  auto: { label: 'Auto', hint: 'benzina, pedaggi', split: 'auto' },
};

// Notti minime pagate da chi viene (regola "La permanenza minima è tre notti").
export const MIN_NIGHTS = 3;

export const isMember = (p) => p && (p.role === 'member' || p.role === 'admin');

// Divide `total` centesimi secondo pesi interi con il metodo dei resti più grandi.
// Le voci vanno passate in un ordine stabile, così ogni dispositivo ottiene lo stesso risultato.
export function apportion(total, entries) {
  const out = new Map(entries.map((e) => [e.id, 0]));
  const W = entries.reduce((s, e) => s + e.w, 0);
  if (W <= 0 || total <= 0) return out;
  let assigned = 0;
  const rest = entries.map((e, i) => {
    const num = total * e.w;
    const base = Math.floor(num / W);
    assigned += base;
    out.set(e.id, base);
    return { id: e.id, rem: num - base * W, i };
  });
  rest.sort((a, b) => b.rem - a.rem || a.i - b.i);
  for (let k = 0; k < total - assigned; k++) out.set(rest[k].id, out.get(rest[k].id) + 1);
  return out;
}

const byId = (a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

export function computeLedger({ edition, profiles, participations, expenses, payments }) {
  const prof = new Map(profiles.map((p) => [p.id, p]));
  const endDay = addDays(edition.last_night, 1);
  const editionNights = Math.max(1, nightsBetween(edition.first_night, endDay));
  // Notti pagate: almeno MIN_NIGHTS (ma mai più di quante ne dura la vacanza).
  const billedOf = (n) => (n > 0 ? Math.max(n, Math.min(MIN_NIGHTS, editionNights)) : 0);

  // Notti di ciascun membro approvato, limitate alle date dell'edizione.
  const stay = new Map();
  for (const p of participations) {
    if (p.edition_id && p.edition_id !== edition.id) continue;
    if (!isMember(prof.get(p.user_id))) continue;
    const arrival = p.arrival < edition.first_night ? edition.first_night : p.arrival;
    const departure = p.departure > endDay ? endDay : p.departure;
    const nights = Math.max(0, nightsBetween(arrival, departure));
    stay.set(p.user_id, {
      arrival, departure,
      nights,
      billed: billedOf(nights),
      ownTransport: !!p.own_transport,
      note: p.note || '',
    });
  }

  const totals = { casa: 0, spesa: 0, auto: 0 };
  for (const e of expenses) totals[e.category] = (totals[e.category] || 0) + e.amount_cents;
  totals.all = totals.casa + totals.spesa + totals.auto;

  const nightW = [...stay].filter(([, s]) => s.nights > 0).map(([id, s]) => ({ id, w: s.billed })).sort(byId);
  const carW = [...stay].filter(([, s]) => s.nights > 0 && !s.ownTransport).map(([id]) => ({ id, w: 1 })).sort(byId);
  const billedTotal = nightW.reduce((s, e) => s + e.w, 0);
  const nightsTotal = [...stay.values()].reduce((s, x) => s + x.nights, 0);

  const shareCasa = apportion(totals.casa, nightW);
  const shareSpesa = apportion(totals.spesa, nightW);
  const shareAuto = apportion(totals.auto, carW);
  const unallocated = (nightW.length ? 0 : totals.casa + totals.spesa) + (carW.length ? 0 : totals.auto);

  // Righe: tutti i membri, più chiunque compaia in spese o pagamenti.
  const ids = new Set([...profiles.filter(isMember).map((p) => p.id)]);
  expenses.forEach((e) => ids.add(e.payer_id));
  payments.forEach((p) => { ids.add(p.from_id); ids.add(p.to_id); });

  const rows = new Map();
  for (const id of ids) {
    const s = stay.get(id);
    const owedCasa = shareCasa.get(id) || 0;
    const owedSpesa = shareSpesa.get(id) || 0;
    const owedAuto = shareAuto.get(id) || 0;
    rows.set(id, {
      id,
      nickname: prof.get(id)?.nickname || 'Ex membro',
      role: prof.get(id)?.role || 'pending',
      nights: s?.nights || 0,
      billed: s?.billed || 0,
      arrival: s?.arrival || null,
      departure: s?.departure || null,
      ownTransport: s?.ownTransport || false,
      note: s?.note || '',
      owedCasa, owedSpesa, owedAuto,
      owed: owedCasa + owedSpesa + owedAuto,
      paid: 0, sent: 0, received: 0, pendingSent: 0, pendingReceived: 0,
    });
  }
  for (const e of expenses) rows.get(e.payer_id).paid += e.amount_cents;
  for (const p of payments) {
    const from = rows.get(p.from_id), to = rows.get(p.to_id);
    if (p.status === 'confermato') { from.sent += p.amount_cents; to.received += p.amount_cents; }
    else { from.pendingSent += p.amount_cents; to.pendingReceived += p.amount_cents; }
  }
  // Saldo > 0: il gruppo deve soldi a te. Saldo < 0: devi soldi al gruppo.
  for (const r of rows.values()) r.balance = r.paid + r.sent - r.received - r.owed;

  const treasurerId = edition.treasurer_id && rows.has(edition.treasurer_id)
    ? edition.treasurer_id
    : (profiles.find((p) => p.role === 'admin') || {}).id || null;

  const treasury = { collected: 0, refunded: 0, toCollect: 0, toRefund: 0, pending: 0 };
  for (const r of rows.values()) {
    if (r.id === treasurerId) {
      treasury.collected = r.received;
      treasury.refunded = r.sent;
      treasury.pending = r.pendingReceived;
      continue;
    }
    if (r.balance < 0) treasury.toCollect += -r.balance;
    else treasury.toRefund += r.balance;
  }

  const list = [...rows.values()].sort((a, b) => a.nickname.localeCompare(b.nickname, 'it'));
  return {
    totals,
    nightsTotal,
    billedTotal,
    minNights: Math.min(MIN_NIGHTS, editionNights),
    carCount: carW.length,
    rates: {
      casa: billedTotal ? totals.casa / billedTotal : 0,
      spesa: billedTotal ? totals.spesa / billedTotal : 0,
      night: billedTotal ? (totals.casa + totals.spesa) / billedTotal : 0,
      auto: carW.length ? totals.auto / carW.length : 0,
    },
    rows: list,
    byId: rows,
    unallocated,
    treasurerId,
    treasury,
  };
}

// Quanto deve ancora versare chi è in negativo, tolti i pagamenti già segnalati ma non confermati.
export function stillToPay(row) {
  return Math.max(0, -row.balance - row.pendingSent);
}

const euroFmt = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' });
export const euro = (cents) => euroFmt.format((cents || 0) / 100);
export const euroPlain = (cents) => ((cents || 0) / 100).toFixed(2);

// "12,50" / "12.5" / "12" -> 1250 centesimi; null se non valido.
export function parseEuro(text) {
  const s = String(text).trim().replace(/\s|€/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const c = Math.round(parseFloat(s) * 100);
  return c > 0 ? c : null;
}
