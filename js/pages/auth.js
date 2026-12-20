// Accesso e registrazione.
import { h, field, flowerMark, busy, errorMessage, toast, fill } from '../lib/dom.js';

// canRegister: la registrazione si apre solo a chi ha il link d'invito (o al primo account, setup).
export function render(ctx, { section = null, canGoHome = false, canRegister = true, setup = false } = {}) {
  const { api, CONFIG } = ctx;
  let mode = setup ? 'signup' : 'login';
  const card = h('div', { class: 'card' });

  function draw() {
    const err = h('p', { class: 'err', role: 'alert' });
    const tabs = !canRegister ? null : h('div', { class: 'tabs', role: 'group', 'aria-label': 'Accedi o registrati' },
      h('button', { type: 'button', 'aria-pressed': String(mode === 'login'), onclick: () => { mode = 'login'; draw(); } }, 'Entra'),
      h('button', { type: 'button', 'aria-pressed': String(mode === 'signup'), onclick: () => { mode = 'signup'; draw(); } }, 'Registrati'));

    const email = h('input', { type: 'email', id: 'a-email', autocomplete: 'email', required: true, inputmode: 'email' });
    const pass = h('input', { type: 'password', id: 'a-pass', autocomplete: mode === 'login' ? 'current-password' : 'new-password', required: true, minlength: 8 });
    const nick = h('input', { type: 'text', id: 'a-nick', required: true, maxlength: 40, autocomplete: 'nickname' });
    const submit = h('button', { class: 'btn', type: 'submit', style: { width: '100%' } }, mode === 'login' ? 'Entra' : 'Crea l\'account');

    const form = h('form', {
      onsubmit: async (e) => {
        e.preventDefault();
        err.textContent = '';
        busy(submit, true, mode === 'login' ? 'Entro…' : 'Creo l\'account…');
        try {
          if (mode === 'login') {
            await api.signIn({ email: email.value.trim(), password: pass.value });
            ctx.reload();
          } else {
            if (pass.value.length < 8) throw new Error('La password deve avere almeno 8 caratteri.');
            const r = await api.signUp({ email: email.value.trim(), password: pass.value, nickname: nick.value.trim(), invito: ctx.invite.get() });
            if (r.needsConfirm) {
              card.replaceChildren(h('h2', null, 'Controlla la posta'),
                h('p', null, `Ti abbiamo mandato un link per confermare l'indirizzo ${email.value.trim()}. Aprilo, poi torna qui ed entra.`));
            } else ctx.reload();
          }
        } catch (ex) {
          err.textContent = errorMessage(ex);
          busy(submit, false);
        }
      },
    },
    mode === 'signup' ? field('Soprannome', nick, 'Come ti chiamano nel gruppo: lo vedranno tutti') : null,
    field('Email', email),
    field('Password', pass, mode === 'signup' ? 'Almeno 8 caratteri' : null),
    err, submit);

    const forgot = mode === 'login' ? h('p', { class: 'small', style: { marginTop: '14px' } },
      h('button', {
        class: 'link-btn', type: 'button', onclick: async () => {
          if (!CONFIG.PASSWORD_RESET_BY_EMAIL) {
            err.textContent = 'Scrivi al Presidente: ti imposta una password nuova.';
            return;
          }
          if (!email.value.trim()) { err.textContent = 'Scrivi prima la tua email qui sopra.'; return; }
          try { await api.resetPassword(email.value.trim()); toast('Ti abbiamo mandato un link per cambiare password'); }
          catch (ex) { err.textContent = errorMessage(ex); }
        },
      }, 'Password dimenticata?')) : h('p', { class: 'small muted', style: { marginTop: '14px' } },
      setup ? 'Sei il primo a registrarti: questo account sarà quello del Presidente.' : 'Il sito è privato: la tua registrazione deve essere approvata.');

    fill(card, tabs, form, forgot);
  }
  draw();

  return h('div', { class: 'auth' },
    flowerMark('logo'),
    h('h1', null, CONFIG.SITE_NAME),
    h('p', null, section
      ? `Per vedere ${section === 'Menù' ? 'il menù' : section === 'Merch' ? 'il merch' : section === 'Galleria' ? 'la galleria' : section === 'Trasparenza' ? 'la pagina Trasparenza' : 'questa sezione'} entra con il tuo account.`
      : setup ? 'Crea il primo account: sarà quello del Presidente, che approva tutti gli altri.'
        : !canRegister ? 'Questo sito è privato. Per registrarti apri il link d\'invito che ti hanno mandato; se hai già un account, entra qui sotto.'
          : 'Date, menù, foto e conti della vacanza, in un posto solo.'),
    card,
    canGoHome ? h('a', { class: 'back', href: '#home' }, '← Torna alla home') : null);
}

export function renderNewPassword(ctx) {
  const pass = h('input', { type: 'password', autocomplete: 'new-password', minlength: 8, required: true });
  const err = h('p', { class: 'err', role: 'alert' });
  const btn = h('button', { class: 'btn', type: 'submit', style: { width: '100%' } }, 'Salva la password');
  return h('div', { class: 'auth' }, flowerMark('logo'), h('h1', null, 'Nuova password'),
    h('div', { class: 'card' }, h('form', {
      onsubmit: async (e) => {
        e.preventDefault();
        busy(btn, true);
        try { await ctx.api.updatePassword(pass.value); toast('Password cambiata'); ctx.reload(); }
        catch (ex) { err.textContent = errorMessage(ex); busy(btn, false); }
      },
    }, field('Password nuova', pass, 'Almeno 8 caratteri'), err, btn)));
}
