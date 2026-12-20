// Programma giorno per giorno. Il Presidente lo scrive, una voce per riga:
// "Ora o momento: cosa si fa" (es. "18:00: Arrivi" oppure "Pomeriggio: Ciaspolata").
import { h, icon, busy, toast, errorMessage, fill } from '../lib/dom.js';
import { addDays, daysRange, longDate } from '../lib/dates.js';

const cap = (t) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : t);

export function programItems(text) {
  return String(text || '').split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
    // "18:00 Arrivi", "18:00: Arrivi", "Sera: Cena", "Sera – Cena"
    const t = l.match(/^(\d{1,2}[:.]\d{2})\s*[:\-–]?\s*(.+)$/);
    if (t) return { when: t[1].replace('.', ':'), what: cap(t[2]) };
    const m = l.match(/^([^:]{1,24}):\s*(.+)$/);
    return m ? { when: cap(m[1].trim()), what: cap(m[2].trim()) } : { when: null, what: cap(l) };
  });
}

export async function render(ctx) {
  const { S, api } = ctx;
  const e = S.edition;
  const days = daysRange(e.first_night, addDays(e.last_night, 1));
  const program = () => ctx.S.edition.program || {};
  let editing = false;

  const wrap = h('div', { class: 'wrap narrow' });
  const draw = () => {
    const inputs = [];
    const items = days.map((day) => {
      const text = program()[day] || '';
      if (editing) {
        const ta = h('textarea', { rows: 4, maxlength: 1000, 'aria-label': `Programma del ${longDate(day)}` }, text);
        inputs.push({ day, ta });
        return h('li', null, h('h3', null, longDate(day)), h('div', { class: 'meal2' }, ta));
      }
      const list = programItems(text);
      return h('li', null,
        h('h3', null, longDate(day)),
        list.length
          ? h('ul', { class: 'agenda' }, list.map((x) => h('li', null,
            h('span', { class: 'when' }, x.when || ''), h('span', { class: 'what' }, x.what))))
          : h('p', { class: 'muted' }, 'Da decidere.'));
    });

    const actions = ctx.isAdmin() ? h('div', { class: 'row', style: { marginBottom: '18px' } }, editing
      ? [h('button', {
        class: 'btn', type: 'button', onclick: async (ev) => {
          const next = {};
          for (const x of inputs) if (x.ta.value.trim()) next[x.day] = x.ta.value.trim();
          busy(ev.currentTarget, true, 'Salvo…');
          try { await api.saveEdition(e.id, { program: next }); toast('Programma salvato'); editing = false; await ctx.refresh(); }
          catch (ex) { toast(errorMessage(ex)); busy(ev.currentTarget, false); }
        },
      }, 'Salva il programma'), h('button', { class: 'btn ghost', type: 'button', onclick: () => { editing = false; draw(); } }, 'Annulla')]
      : h('button', { class: 'btn ghost', type: 'button', onclick: () => { editing = true; draw(); } }, icon('edit'), 'Modifica il programma')) : null;

    fill(wrap,
      h('div', { class: 'page-head' }, h('h1', null, 'Programma'), h('p', null, 'Cosa si fa, giorno per giorno.')),
      actions,
      editing ? h('p', { class: 'note' }, 'Una voce per riga, con l\'ora o il momento davanti: «18:00: Arrivi» oppure «Pomeriggio: Ciaspolata».') : null,
      h('ol', { class: 'trail program' }, items));
  };
  draw();
  return wrap;
}
