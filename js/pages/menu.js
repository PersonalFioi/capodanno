// Menù giorno per giorno, come la carta di un rifugio.
// Nel testo di ogni pasto: una portata per riga ("Primo: Risotto"); FSFD = formaggio, salame, frutta, dolce.
import { h, icon, busy, toast, errorMessage, fill, photoDialog } from '../lib/dom.js';
import { addDays, daysRange, longDate } from '../lib/dates.js';

const MEALS = [['brunch', 'Brunch'], ['cena', 'Cena']];
const FSFD = 'formaggio, salame, frutta, dolce';
const cap = (t) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : t);

function courses(text, mealLabel) {
  return String(text || '').split('\n').map((l) => l.trim()).filter((l) => l && l !== '-')
    .filter((l) => l.toLowerCase() !== mealLabel.toLowerCase())
    .map((l) => {
      if (/^fsfd\*?$/i.test(l)) return { label: 'Per finire', dish: 'FSFD', fsfd: true };
      const m = l.match(/^([^:]{1,24}):\s*(.+)$/);
      return m ? { label: cap(m[1].trim()), dish: cap(m[2].trim()), fsfd: /\bFSFD\b/.test(m[2]) } : { label: null, dish: cap(l), fsfd: /\bFSFD\b/.test(l) };
    });
}

export async function render(ctx) {
  const { S, api } = ctx;
  const e = S.edition;
  const [chef, catIcon, full] = await Promise.all([ctx.siteUrl('menu'), ctx.siteUrl('menu_icon'), ctx.siteUrl('merch_panna')]);
  // La faccina del menù: se c'è la foto con la panna, cliccandola si apre intera.
  const marker = () => (full
    ? h('button', { class: 'marker', type: 'button', 'aria-label': 'Guarda la foto intera', onclick: () => photoDialog(full, 'La foto intera') },
      h('img', { src: catIcon, alt: '' }))
    : h('span', { class: 'marker' }, h('img', { src: catIcon, alt: '' })));
  const days = daysRange(e.first_night, addDays(e.last_night, 1));
  const raw = (day, meal) => S.menu.find((m) => m.day === day && m.meal === meal)?.dish || '';
  let editing = false;

  const wrap = h('div', { class: 'wrap narrow' });
  const draw = () => {
    const inputs = [];
    let anyFsfd = false;
    const list = h('ol', { class: 'trail' + (catIcon ? ' cats' : '') }, days.map((day) => {
      const meals = MEALS.map(([k, label]) => {
        const text = raw(day, k);
        if (editing) {
          const ta = h('textarea', { rows: 3, maxlength: 300, 'aria-label': `${label} del ${longDate(day)}` }, text);
          inputs.push({ day, meal: k, ta, old: text });
          return h('div', { class: 'meal2' }, h('h4', null, label), ta);
        }
        if (!text.trim() || text.trim() === '-') return null;
        const list2 = courses(text, label);
        if (list2.some((c) => c.fsfd)) anyFsfd = true;
        return h('div', { class: 'meal2' }, h('h4', null, label),
          list2.map((c) => c.label
            ? h('div', { class: 'course' }, h('span', { class: 'cl' }, c.label), h('span', { class: 'cd' }, c.dish, c.fsfd ? '*' : ''))
            : h('div', { class: 'course plain' }, h('span', { class: 'cd' }, c.dish, c.fsfd ? '*' : ''))));
      });
      return h('li', null,
        catIcon ? marker() : null,
        h('h3', null, longDate(day)),
        meals);
    }));

    const actions = ctx.isAdmin() ? h('div', { class: 'row', style: { marginBottom: '18px' } }, editing
      ? [h('button', {
        class: 'btn', type: 'button', onclick: async (ev) => {
          const changed = inputs.filter((x) => x.ta.value.trim() !== x.old.trim())
            .map((x) => ({ edition_id: e.id, day: x.day, meal: x.meal, dish: x.ta.value.trim() || null }));
          busy(ev.currentTarget, true, 'Salvo…');
          try { await api.saveMenu(changed); toast('Menù salvato'); editing = false; await ctx.refresh(); }
          catch (ex) { toast(errorMessage(ex)); busy(ev.currentTarget, false); }
        },
      }, 'Salva il menù'), h('button', { class: 'btn ghost', type: 'button', onclick: () => { editing = false; draw(); } }, 'Annulla')]
      : h('button', { class: 'btn ghost', type: 'button', onclick: () => { editing = true; draw(); } }, icon('edit'), 'Modifica il menù')) : null;

    fill(wrap,
      h('div', { class: 'page-head' }, h('h1', null, 'Menù'), h('p', null, 'Occhio alla torta, potrebbe essere... SPAZIALE')),
      chef ? h('figure', { class: 'chef' }, h('img', { src: chef, alt: 'Due amici a tavola con una teglia di dolce' })) : null,
      actions,
      editing ? h('p', { class: 'note' }, 'Una portata per riga, per esempio «Primo: Risotto». Scrivi FSFD per formaggio, salame, frutta e dolce.') : null,
      list,
      !editing && anyFsfd ? h('p', { class: 'footnote' }, `* FSFD: ${FSFD}.`) : null,
      ctx.isAdmin() && !editing ? foodNotes(ctx) : null);
  };
  draw();
  return wrap;
}

// Per chi organizza: allergie ed esigenze segnalate nei profili.
function foodNotes(ctx) {
  const box = h('section', { class: 'block' }, h('h2', null, 'Allergie ed esigenze'), h('p', { class: 'muted' }, 'Carico…'));
  ctx.api.allPrivate().then((all) => {
    const notes = all.filter((p) => p.data?.note_alimentari && ctx.S.ledger.byId.get(p.id)?.nights)
      .map((p) => h('li', null, h('span', { class: 't' }, ctx.nick(p.id)), h('span', { class: 's' }, p.data.note_alimentari)));
    box.replaceChildren(h('h2', null, 'Allergie ed esigenze'),
      notes.length ? h('ul', { class: 'list' }, notes) : h('p', { class: 'muted' }, 'Nessuno ha segnalato allergie o esigenze particolari.'),
      h('p', { class: 'small muted' }, 'Lo vedi solo tu, come Presidente.'));
  }).catch(() => box.remove());
  return box;
}
