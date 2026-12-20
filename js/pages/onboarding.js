// Primo accesso: date e dati per la lista presenze. Chi è in attesa di approvazione resta qui.
import { h, busy, errorMessage, toast, field, fill } from '../lib/dom.js';
import { datesForm, guestFields } from './forms.js';
import { GUEST_FIELDS, DOC_FIELDS } from '../fields.js';

export async function render(ctx, { pending }) {
  const { S, api } = ctx;
  const edition = S.edition || (await api.editionBasic());
  const stay = pending ? (await api.participations(edition?.id || '')).find((p) => p.user_id === S.me.id) : ctx.myStay();
  const capo = !pending && S.edition?.capogruppo_id === S.me.id;
  const data = S.myPrivate?.data || {};

  const wrap = h('div', { class: 'wrap narrow' });
  const head = h('div', { class: 'page-head' },
    h('h1', null, `Ciao ${S.me.nickname}`),
    h('p', null, pending
      ? 'La tua registrazione deve ancora essere approvata. Intanto compila date e dati: quando il Presidente ti approva trovi già tutto pronto.'
      : 'Prima di entrare servono le tue date e i dati per la lista presenze della casa.'));

  if (!edition) {
    wrap.append(head, h('p', { class: 'note' }, 'Le date della vacanza non sono ancora state decise. Torna più tardi.'), logout(ctx));
    return wrap;
  }

  const dates = datesForm(edition, stay);
  const guest = guestFields(capo ? [...GUEST_FIELDS, ...DOC_FIELDS] : GUEST_FIELDS, data);
  const food = h('textarea', { id: 'o-food', rows: 2, maxlength: 300, placeholder: 'Es. celiaco, vegetariana, niente frutta secca' }, data.note_alimentari || '');
  const err = h('p', { class: 'err', role: 'alert' });
  const save = h('button', { class: 'btn', type: 'submit' }, pending ? 'Salva' : 'Salva ed entra');

  const form = h('form', {
    onsubmit: async (e) => {
      e.preventDefault();
      err.textContent = '';
      const g = guest.read(err);
      if (!g) return;
      busy(save, true, 'Salvo…');
      try {
        await api.saveParticipation({ ...dates.value(), user_id: S.me.id });
        await api.savePrivate(S.me.id, { data: { ...data, ...g, note_alimentari: food.value.trim() } });
        if (pending) {
          toast('Salvato');
          busy(save, false);
          wrap.querySelector('.after')?.removeAttribute('hidden');
        } else ctx.reload();
      } catch (ex) { err.textContent = errorMessage(ex); busy(save, false); }
    },
  },
  h('section', { class: 'block' }, h('h2', null, `Le tue date per ${edition.title}`), dates.node),
  h('section', { class: 'block' },
    h('h2', null, 'Dati per la lista presenze'),
    h('p', { class: 'muted' }, 'La casa li chiede per legge (art. 109 TULPS). Li vedete solo tu e il Presidente.'),
    capo ? h('p', { class: 'note' }, 'Quest\'anno sei il capogruppo: per te servono anche i dati del documento.') : null,
    guest.node),
  h('section', { class: 'block' },
    h('h2', null, 'Allergie ed esigenze alimentari'),
    field('Facoltativo: lo vede solo chi organizza il menù', food)),
  err,
  h('div', { class: 'row' }, save));

  fill(wrap, head, form,
    pending ? h('p', { class: 'note after', hidden: !stay }, 'Fatto. Appena il Presidente ti approva, ricarica la pagina e sei dentro.') : null,
    h('div', { style: { marginTop: '28px' } }, logout(ctx)));
  return wrap;
}

function logout(ctx) {
  return h('button', { class: 'link-btn', type: 'button', onclick: async () => { await ctx.api.signOut(); ctx.reload(); } }, 'Esci');
}
