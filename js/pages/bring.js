// Cose da portare per il gruppo: chiunque aggiunge una voce, ognuno segna quello che porta lui.
import { h, icon, busy, toast, errorMessage, confirmDialog } from '../lib/dom.js';

export async function render(ctx) {
  const { S, api } = ctx;
  const e = S.edition;
  const { items, claims } = S.bring;
  const whoBrings = (id) => claims.filter((c) => c.item_id === id);
  const missing = items.filter((it) => !whoBrings(it.id).length);
  const mine = items.filter((it) => whoBrings(it.id).some((c) => c.user_id === S.me.id));

  const toggle = async (btn, it, on) => {
    busy(btn, true);
    try { await api.claimBringItem(it.id, S.me.id, on); toast(on ? `Porti tu: ${it.name}` : 'Tolto'); await ctx.refresh(); }
    catch (ex) { toast(errorMessage(ex)); busy(btn, false); }
  };

  const list = items.length ? h('ul', { class: 'list bring' }, items.map((it) => {
    const who = whoBrings(it.id);
    const meToo = who.some((c) => c.user_id === S.me.id);
    const canDelete = it.created_by === S.me.id || ctx.isAdmin();
    return h('li', { class: who.length ? null : 'need' },
      h('span', { class: 't' }, it.name),
      h('span', { class: 's' }, who.length
        ? h('span', { class: 'who' }, who.map((c) => h('span', { class: 'chip' + (c.user_id === S.me.id ? ' ok' : '') }, ctx.nick(c.user_id))))
        : h('span', { class: 'chip wait' }, 'Serve qualcuno')),
      h('span', { class: 'a' },
        h('button', {
          class: 'btn small' + (meToo ? ' ghost' : ''), type: 'button', 'aria-pressed': String(meToo),
          onclick: (ev) => toggle(ev.currentTarget, it, !meToo),
        }, meToo ? 'Non lo porto più' : [icon('check'), 'Lo porto io']),
        canDelete ? h('button', {
          class: 'link-btn small', type: 'button', onclick: async () => {
            if (!(await confirmDialog('Togliere dalla lista?', it.name, 'Togli'))) return;
            try { await api.deleteBringItem(it.id); toast('Tolto dalla lista'); await ctx.refresh(); } catch (ex) { toast(errorMessage(ex)); }
          },
        }, 'togli') : null));
  })) : h('p', { class: 'muted' }, 'La lista è vuota: aggiungi la prima cosa.');

  const name = h('input', { type: 'text', id: 'b-name', maxlength: 80, placeholder: 'Es. chitarra, casse, palla da calcio', autocomplete: 'off' });
  const add = h('button', { class: 'btn', type: 'submit' }, icon('plus'), 'Aggiungi');
  const form = h('form', {
    class: 'bring-add',
    onsubmit: async (ev) => {
      ev.preventDefault();
      const v = name.value.trim();
      if (!v) return;
      if (items.some((it) => it.name.toLowerCase() === v.toLowerCase())) { toast('C\'è già nella lista'); return; }
      busy(add, true);
      try { await api.addBringItem({ edition_id: e.id, name: v, created_by: S.me.id }); toast('Aggiunto'); await ctx.refresh(); }
      catch (ex) { toast(errorMessage(ex)); busy(add, false); }
    },
  }, h('label', { class: 'sr', for: 'b-name' }, 'Cosa serve'), name, add);

  return h('div', { class: 'wrap narrow' },
    h('div', { class: 'page-head' }, h('h1', null, 'Cose da portare'),
      h('p', null, 'Quello che serve al gruppo. Se lo porti tu, premi «Lo porto io»: così non arrivano tre chitarre e zero casse.')),
    h('div', { class: 'figures' },
      h('div', { class: 'figure' }, h('b', { class: missing.length ? 'accent' : null }, String(missing.length)), h('span', null, missing.length === 1 ? 'cosa senza nessuno che la porta' : 'cose senza nessuno che le porta')),
      h('div', { class: 'figure' }, h('b', null, String(mine.length)), h('span', null, mine.length === 1 ? 'la porti tu (la trovi nel tuo zaino, nel Profilo)' : 'le porti tu (le trovi nel tuo zaino, nel Profilo)'))),
    h('section', { class: 'block' }, h('h2', null, 'Aggiungi alla lista'), form),
    h('section', { class: 'block' }, h('h2', null, 'La lista'), list));
}
