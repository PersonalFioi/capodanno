// Pannello admin: approvazioni, pagamenti, lista per la casa, impostazioni dell'edizione.
import { h, icon, field, toast, errorMessage, busy, confirmDialog, copyBtn, copyText } from '../lib/dom.js';
import { euro } from '../lib/money.js';
import { timeAgo, todayISO } from '../lib/dates.js';
import { validIBAN, cleanIBAN, formatIBAN } from '../lib/epc.js';
import { prepareImage } from '../lib/image.js';
import { houseList, backup, saveFile } from '../lib/export.js';
import { missingFields } from '../fields.js';
import { recordPaymentDialog } from './forms.js';

export async function render(ctx) {
  const { S, api } = ctx;
  const e = S.edition;
  const L = S.ledger;
  const privates = await api.allPrivate();
  const priv = new Map(privates.map((p) => [p.id, p]));
  const pending = S.profiles.filter((p) => p.role === 'pending');
  const members = S.profiles.filter((p) => p.role !== 'pending');

  // ---------- Link d'invito ----------
  // Chi lo apre vede la home e può registrarsi; senza, il sito mostra solo la pagina per entrare.
  const base = api.mode === 'demo' ? 'https://tuonome.github.io/capodanno/' : location.origin + location.pathname;
  const link = `${base}#invito=${e.invite_code}`;
  const inviteBlock = h('section', { class: 'block' }, h('h2', null, 'Link d\'invito'),
    h('p', { class: 'muted' }, 'Mandalo nel gruppo: chi lo apre vede la home e può registrarsi. Chi arriva all\'indirizzo senza questo link vede solo la pagina per entrare.'),
    h('div', { class: 'invite' }, h('input', { type: 'text', readonly: true, value: link, 'aria-label': 'Link d\'invito', onfocus: (ev) => ev.target.select() }),
      h('button', { class: 'btn small', type: 'button', onclick: () => copyText(link, 'Link copiato') }, icon('copy'), 'Copia')),
    h('button', {
      class: 'link-btn small', type: 'button', onclick: async () => {
        if (!(await confirmDialog('Cambiare il link d\'invito?', 'Il link vecchio smette di funzionare per chi non si è ancora registrato. Chi ha già l\'account non deve fare niente.', 'Cambia link'))) return;
        const bytes = crypto.getRandomValues(new Uint8Array(8));
        const code = [...bytes].map((x) => x.toString(16).padStart(2, '0')).join('');
        try { await api.saveEdition(e.id, { invite_code: code }); toast('Link cambiato: manda quello nuovo'); await ctx.refresh(); }
        catch (ex) { toast(errorMessage(ex)); }
      },
    }, 'Cambia link'));

  // ---------- Conti e pagamenti: aperti o chiusi ----------
  const open = !!e.payments_open;
  const payGate = h('section', { class: 'block' }, h('h2', null, 'Conti e pagamenti'),
    h('p', { class: 'muted' }, open
      ? 'Aperti: tutti vedono Trasparenza completa, la loro quota, QR e IBAN, e possono segnalare i pagamenti.'
      : 'Chiusi: in Trasparenza gli altri vedono solo chi dorme quando; nel profilo niente quote, QR né IBAN. Le spese si possono aggiungere lo stesso. Aprili quando le hai inserite tutte.'),
    h('button', {
      class: open ? 'btn ghost' : 'btn', type: 'button', onclick: async () => {
        if (!open && !(await confirmDialog('Aprire i conti?', 'Tutti vedranno spese, quote e pagamenti in Trasparenza, e nel profilo QR e IBAN per pagare. Le spese si possono ancora aggiungere: le quote si aggiornano da sole.', 'Apri i conti'))) return;
        try { await api.saveEdition(e.id, { payments_open: !open }); toast(open ? 'Conti chiusi' : 'Conti aperti'); await ctx.refresh(); }
        catch (ex) { toast(errorMessage(ex)); }
      },
    }, open ? 'Chiudi i conti' : 'Apri i conti'));

  // ---------- Richieste di accesso ----------
  const requests = h('section', { class: 'block' }, h('h2', null, `Richieste di accesso${pending.length ? ` (${pending.length})` : ''}`),
    pending.length ? h('ul', { class: 'list' }, pending.map((p) => h('li', null,
      h('span', { class: 't' }, p.nickname),
      h('span', { class: 's' }, `${priv.get(p.id)?.email || ''}, registrato ${timeAgo(p.created_at)}`),
      h('span', { class: 'a' }, h('button', {
        class: 'btn small', type: 'button', onclick: async (ev) => {
          busy(ev.currentTarget, true);
          try { await api.setRole(p.id, 'member'); toast(`${p.nickname} approvato`); await ctx.refresh(); } catch (ex) { toast(errorMessage(ex)); busy(ev.currentTarget, false); }
        },
      }, 'Approva')))))
      : h('p', { class: 'muted' }, 'Nessuna richiesta in attesa. Chi si registra compare qui e non vede niente finché non lo approvi.'));

  // ---------- Pagamenti da confermare ----------
  const toConfirm = S.payments.filter((p) => p.status !== 'confermato');
  const confirms = h('section', { class: 'block' }, h('div', { class: 'head-row' }, h('h2', null, 'Pagamenti da confermare'),
    h('button', { class: 'btn ghost', type: 'button', onclick: () => recordPaymentDialog(ctx) }, icon('plus'), 'Registra un pagamento')),
    toConfirm.length ? h('ul', { class: 'list' }, toConfirm.map((p) => h('li', null,
      h('span', { class: 't' }, `${ctx.nick(p.from_id)} → ${ctx.nick(p.to_id)}`),
      h('span', { class: 's' }, `${p.method || 'pagamento'}, segnalato ${timeAgo(p.created_at)}`),
      h('span', { class: 'a' }, euro(p.amount_cents), h('span', { class: 'row', style: { gap: '6px' } },
        h('button', {
          class: 'btn small', type: 'button', onclick: async (ev) => {
            busy(ev.currentTarget, true);
            try { await api.confirmPayment(p.id); toast('Pagamento confermato'); await ctx.refresh(); } catch (ex) { toast(errorMessage(ex)); busy(ev.currentTarget, false); }
          },
        }, 'Confermo, li ho ricevuti'),
        h('button', {
          class: 'link-btn small', type: 'button', onclick: async () => {
            if (!(await confirmDialog('Eliminare il pagamento?', `${ctx.nick(p.from_id)}, ${euro(p.amount_cents)}. Usalo se i soldi non sono mai arrivati.`, 'Elimina'))) return;
            try { await api.deletePayment(p.id); toast('Pagamento eliminato'); await ctx.refresh(); } catch (ex) { toast(errorMessage(ex)); }
          },
        }, 'elimina'))))))
      : h('p', { class: 'muted' }, 'Niente da confermare.'));

  // ---------- Rimborsi da fare ----------
  const T = L.treasurerId;
  const creditors = L.rows.filter((r) => r.id !== T && r.balance > 0);
  const refunds = h('section', { class: 'block' }, h('h2', null, 'Rimborsi da fare'),
    creditors.length ? h('ul', { class: 'list' }, creditors.map((r) => {
      const iban = priv.get(r.id)?.refund_iban;
      return h('li', null,
        h('span', { class: 't' }, r.nickname),
        h('span', { class: 's' }, iban ? h('span', null, formatIBAN(iban), ' ', copyBtn(cleanIBAN(iban), 'IBAN')) : 'IBAN non ancora inserito'),
        h('span', { class: 'a' }, euro(r.balance), h('button', {
          class: 'btn small ghost', type: 'button', onclick: () => recordPaymentDialog(ctx, { from: T, to: r.id, cents: r.balance }),
        }, 'Segna rimborsato')));
    })) : h('p', { class: 'muted' }, 'Nessuno deve ricevere soldi, per ora.'),
    h('p', { class: 'small muted' }, 'Conviene rimborsare a fine vacanza, quando tutte le spese sono state inserite.'));

  // ---------- Lista presenze per la casa ----------
  const stayers = L.rows.filter((r) => r.nights > 0 && r.id !== e.capogruppo_id);
  const capoMissing = e.capogruppo_id ? missingFields(priv.get(e.capogruppo_id)?.data, { capogruppo: true }) : null;
  const missing = stayers.filter((r) => missingFields(priv.get(r.id)?.data).length);
  const capoSel = h('select', { id: 'h-capo' }, h('option', { value: '' }, 'Scegli…'),
    members.map((p) => h('option', { value: p.id, selected: p.id === e.capogruppo_id }, p.nickname)));
  const resp = h('input', { type: 'text', id: 'h-resp', value: e.responsabile || '', placeholder: 'Se vuoto: nome e cognome del capogruppo' });
  const house = h('input', { type: 'text', id: 'h-house', value: e.house_name || '' });
  const group = h('input', { type: 'text', id: 'h-group', value: e.group_name || '' });
  const hSave = h('button', { class: 'btn ghost', type: 'submit' }, 'Salva');
  const houseBlock = h('section', { class: 'block' }, h('h2', null, 'Lista presenze per la casa'),
    h('p', { class: 'muted' }, 'Ricrea il foglio "Lista presenze – Art. 109 TULPS" con i dati che ognuno ha inserito nel profilo.'),
    h('form', {
      onsubmit: async (ev) => {
        ev.preventDefault();
        busy(hSave, true);
        try {
          await api.saveEdition(e.id, { capogruppo_id: capoSel.value || null, responsabile: resp.value.trim() || null, house_name: house.value.trim() || null, group_name: group.value.trim() || null });
          toast('Salvato'); await ctx.refresh();
        } catch (ex) { toast(errorMessage(ex)); busy(hSave, false); }
      },
    },
    h('div', { class: 'grid2' }, field('Casa per ferie', house), field('Gruppo', group),
      field('Capogruppo', capoSel, 'Gli verranno chiesti anche i dati del documento'), field('Responsabile', resp)),
    hSave),
    h('div', { class: 'note', style: { marginTop: '16px' } },
      !e.capogruppo_id ? h('p', null, 'Scegli il capogruppo.') : capoMissing.length ? h('p', null, `Al capogruppo (${ctx.nick(e.capogruppo_id)}) mancano: ${capoMissing.map((f) => f.label.toLowerCase()).join(', ')}.`) : null,
      !stayers.length ? h('p', null, 'Ancora nessuno ha inserito le date.')
        : missing.length ? h('p', null, `Dati incompleti per ${missing.length} ${missing.length === 1 ? 'persona' : 'persone'}: ${missing.map((r) => r.nickname).join(', ')}.`)
        : h('p', null, `Dati completi per tutte le ${stayers.length} persone in lista.`),
      h('button', {
        class: 'btn', type: 'button', onclick: async (ev) => {
          busy(ev.currentTarget, true, 'Preparo il file…');
          try {
            const capo = e.capogruppo_id ? priv.get(e.capogruppo_id) : null;
            // In ordine di cognome; chi non ha ancora compilato i dati va in fondo.
            const key = (p) => (p.data?.cognome ? '0' : '1') + `${p.data?.cognome || ''} ${p.data?.nome || ''}`;
            const people = stayers.map((r) => priv.get(r.id) || { data: {} }).sort((a, b) => key(a).localeCompare(key(b), 'it'));
            const responsabile = e.responsabile || (capo?.data ? `${capo.data.nome || ''} ${capo.data.cognome || ''}`.trim() : '');
            const blob = await houseList({ edition: e, capo, people, responsabile });
            await saveFile(blob, `Lista presenze ${e.house_name || ''} ${e.first_night.slice(0, 4)}.xlsx`.replace(/\s+/g, ' '));
          } catch (ex) { toast(errorMessage(ex)); }
          busy(ev.currentTarget, false);
        },
      }, icon('download'), 'Scarica l\'Excel per la casa')));

  // ---------- Edizione ----------
  const f = {
    title: h('input', { type: 'text', id: 'e-title', value: e.title || '' }),
    num: h('input', { type: 'number', id: 'e-num', min: 1, value: e.edition_number || '' }),
    first: h('input', { type: 'date', id: 'e-first', value: e.first_night }),
    last: h('input', { type: 'date', id: 'e-last', value: e.last_night }),
    wtitle: h('input', { type: 'text', id: 'e-wtitle', value: e.welcome_title || '' }),
    wtext: h('textarea', { id: 'e-wtext', rows: 3 }, e.welcome_text || ''),
    info: h('textarea', { id: 'e-info', rows: 5, placeholder: 'Indirizzo, orari, come arrivare, cosa c\'è in casa…' }, e.info_text || ''),
    house: h('textarea', { id: 'e-house', rows: 4 }, e.house_text || ''),
    iban: h('input', { type: 'text', id: 'e-iban', value: e.iban ? formatIBAN(e.iban) : '', autocomplete: 'off' }),
    holder: h('input', { type: 'text', id: 'e-holder', value: e.iban_holder || '' }),
    note: h('input', { type: 'text', id: 'e-note', value: e.payment_note || '', maxlength: 100 }),
    treasurer: h('select', { id: 'e-treas' }, members.map((p) => h('option', { value: p.id, selected: p.id === T }, p.nickname))),
    obblighi: h('textarea', { id: 'e-obb', rows: 8 }, (e.rules?.obblighi || []).join('\n')),
    divieti: h('textarea', { id: 'e-div', rows: 3 }, (e.rules?.divieti || []).join('\n')),
    packing: h('textarea', { id: 'e-pack', rows: 10, placeholder: '## Per dormire\nSacco a pelo\nFedera' }, e.packing_list || ''),
    history: h('textarea', { id: 'e-hist', rows: 6, placeholder: '2017 Agner' }, (e.history || []).map((x) => `${x.year} ${x.place}`).join('\n')),
  };
  const eErr = h('p', { class: 'err', role: 'alert' });
  const eSave = h('button', { class: 'btn', type: 'submit' }, 'Salva le impostazioni');
  const lines = (t) => t.value.split('\n').map((s) => s.trim()).filter(Boolean);
  const settings = h('section', { class: 'block' }, h('h2', null, 'Impostazioni dell\'edizione'),
    h('form', {
      onsubmit: async (ev) => {
        ev.preventDefault();
        eErr.textContent = '';
        if (!f.first.value || !f.last.value || f.last.value < f.first.value) { eErr.textContent = 'L\'ultima notte deve venire dopo la prima.'; return; }
        const iban = cleanIBAN(f.iban.value);
        if (iban && !validIBAN(iban)) { eErr.textContent = 'L\'IBAN non sembra corretto: controlla le cifre.'; return; }
        const history = lines(f.history).map((l) => { const m = l.match(/^(\d{4})\s+(.+)$/); return m ? { year: Number(m[1]), place: m[2] } : null; }).filter(Boolean);
        busy(eSave, true, 'Salvo…');
        try {
          await api.saveEdition(e.id, {
            title: f.title.value.trim() || e.title, edition_number: Number(f.num.value) || null,
            first_night: f.first.value, last_night: f.last.value,
            welcome_title: f.wtitle.value.trim() || null, welcome_text: f.wtext.value.trim() || null, info_text: f.info.value.trim() || null,
            house_text: f.house.value.trim() || null,
            iban: iban || null, iban_holder: f.holder.value.trim() || null, payment_note: f.note.value.trim() || null,
            treasurer_id: f.treasurer.value || null,
            rules: { obblighi: lines(f.obblighi), divieti: lines(f.divieti) },
            packing_list: f.packing.value.trim() || null,
            history,
          });
          toast('Impostazioni salvate'); await ctx.refresh();
        } catch (ex) { eErr.textContent = errorMessage(ex); busy(eSave, false); }
      },
    },
    h('div', { class: 'grid2' }, field('Nome dell\'edizione', f.title), field('Numero dell\'edizione', f.num),
      field('Prima notte', f.first, 'Es. 29 dicembre'), field('Ultima notte', f.last, `Il check-out è il giorno dopo`)),
    field('Titolo della home', f.wtitle), field('Frase di benvenuto', f.wtext),
    field('Descrizione della casa', f.house, 'In home, accanto alla foto della casa. Separa i paragrafi con una riga vuota'),
    field('Informazioni pratiche', f.info, 'Separa i paragrafi con una riga vuota'),
    h('div', { class: 'grid2' }, field('IBAN per i pagamenti', f.iban), field('Intestatario del conto', f.holder),
      field('Causale', f.note, 'Al bonifico si aggiunge il soprannome di chi paga'), field('Chi fa da cassa', f.treasurer)),
    field('Regole: obblighi', f.obblighi, 'Una regola per riga. Se la inizi con un\'emoji (🌀 Portare UN BEYBLADE), in home compare come icona'),
    field('Regole: divieti', f.divieti, 'Una regola per riga, anche qui con l\'emoji davanti'),
    field('Checklist dello zaino', f.packing, 'Compare nel Profilo di ognuno, da spuntare. Una cosa per riga; una riga che inizia con ## è il titolo di un gruppo. Ognuno ci trova anche le cose che ha detto di portare in "Da portare"'),
    field('I nostri Capodanni', f.history, 'Una riga per anno: anno, spazio, posto'),
    eErr, eSave));

  // ---------- Immagini ----------
  const imgRow = async (key, label, max = 2400) => {
    const url = await ctx.siteUrl(key);
    const input = h('input', { type: 'file', accept: 'image/*', class: 'sr', id: 'img-' + key });
    input.addEventListener('change', async () => {
      const file = input.files[0];
      if (!file) return;
      toast('Carico…');
      try {
        const img = await prepareImage(file, { max, quality: 0.85, png: max <= 600 });
        const path = await api.uploadSiteImage(key, img.full);
        const old = S.edition.images?.[key];
        await api.saveEdition(e.id, { images: { ...(S.edition.images || {}), [key]: path } });
        await api.removeSiteImage(key, old);
        toast('Immagine aggiornata'); await ctx.refresh();
      } catch (ex) { toast(errorMessage(ex)); }
    });
    const pub = key === 'welcome';
    return h('li', null,
      h('span', { class: 't' }, label, pub ? h('span', { class: 'chip', style: { marginLeft: '8px' } }, 'la vede anche chi ha solo il link d\'invito') : null),
      h('span', { class: 's' }, url ? h('img', { src: url, alt: '', style: { height: '64px', borderRadius: '6px', marginTop: '4px' } }) : 'Nessuna immagine'),
      h('span', { class: 'a' }, input, h('label', { class: 'btn small ghost', for: 'img-' + key }, icon('upload'), url ? 'Cambia' : 'Carica')));
  };
  const images = h('section', { class: 'block' }, h('h2', null, 'Immagini del sito'),
    h('ul', { class: 'list' },
      await imgRow('welcome', 'Foto di copertina'),
      await imgRow('casa', 'Foto della casa'),
      await imgRow('casa2', 'Seconda foto della casa, sotto la prima'),
      await imgRow('menu', 'Foto nel menù'),
      await imgRow('menu_icon', 'Icona dei giorni del menù (quadrata)', 400),
      await imgRow('merch_front', 'Maglietta, fronte'),
      await imgRow('merch_back', 'Maglietta, retro'),
      await imgRow('merch_panna', 'Foto con la panna: si apre con "Avvisami" e cliccando le faccine del menù'),
      await imgRow('powered_logo', 'Logo del partner, sotto l\'introduzione di Trasparenza', 600)),
    h('p', { class: 'small muted' }, 'La foto di copertina la vede anche chi ha solo il link d\'invito; le altre immagini solo i membri approvati.'));

  // ---------- Membri ----------
  const roles = h('section', { class: 'block' }, h('h2', null, `Membri (${members.length})`),
    h('ul', { class: 'list' }, members.map((p) => h('li', null,
      h('span', { class: 't' }, p.nickname, p.role === 'admin' ? h('span', { class: 'chip', style: { marginLeft: '8px' } }, 'Presidente') : null),
      h('span', { class: 's' }, priv.get(p.id)?.email || ''),
      h('span', { class: 'a' }, p.id === S.me.id ? null : h('span', { class: 'row', style: { gap: '10px' } },
        h('button', { class: 'link-btn small', type: 'button', onclick: () => setRole(ctx, p, p.role === 'admin' ? 'member' : 'admin') }, p.role === 'admin' ? 'Togli Presidente' : 'Rendi Presidente'),
        h('button', { class: 'link-btn small', type: 'button', onclick: () => setRole(ctx, p, 'pending') }, 'Sospendi')))))));

  // ---------- Backup e spazio ----------
  const photos = await api.photos(e.id);
  const mb = photos.reduce((a, p) => a + (p.size_bytes || 0), 0) / 1048576;
  const tools = h('section', { class: 'block' }, h('h2', null, 'Backup e spazio'),
    h('p', null, `${photos.length} foto, circa ${mb.toFixed(0)} MB su 1 GB del piano gratuito.`),
    h('button', {
      class: 'btn ghost', type: 'button', onclick: async (ev) => {
        busy(ev.currentTarget, true, 'Preparo il file…');
        try { await saveFile(await backup({ S, nick: ctx.nick }), `${e.title.replace(/[^\w\d -]+/g, '-')} conti.xlsx`); } catch (ex) { toast(errorMessage(ex)); }
        busy(ev.currentTarget, false);
      },
    }, icon('download'), 'Scarica tutto in Excel'));

  return h('div', { class: 'wrap narrow' },
    h('div', { class: 'page-head' }, h('h1', null, 'Presidente'), h('p', null, 'Lo vedi solo tu.')),
    inviteBlock, payGate, requests, confirms, refunds, houseBlock, settings, images, roles, tools);
}

async function setRole(ctx, p, role) {
  const text = role === 'pending' ? `${p.nickname} non potrà più vedere il sito finché non lo riapprovi.` : null;
  if (role === 'pending' && !(await confirmDialog(`Sospendere ${p.nickname}?`, text, 'Sospendi'))) return;
  try { await ctx.api.setRole(p.id, role); toast('Fatto'); await ctx.refresh(); } catch (ex) { toast(errorMessage(ex)); }
}

// Nessuna edizione corrente: l'admin la crea qui.
export async function renderNoEdition(ctx) {
  const y = Number(todayISO().slice(0, 4));
  const first = h('input', { type: 'date', id: 'n-first', value: `${y}-12-29` });
  const last = h('input', { type: 'date', id: 'n-last', value: `${y + 1}-01-02` });
  const title = h('input', { type: 'text', id: 'n-title', value: `Capodanno ${y}/${String(y + 1).slice(2)}` });
  const err = h('p', { class: 'err', role: 'alert' });
  const btn = h('button', { class: 'btn', type: 'submit' }, 'Crea l\'edizione');
  return h('div', { class: 'wrap narrow' },
    h('div', { class: 'page-head' }, h('h1', null, 'Prima edizione'),
      h('p', null, 'Non c\'è ancora un\'edizione. Se hai eseguito 02_seed.sql ricarica la pagina; altrimenti creala qui.')),
    h('form', {
      onsubmit: async (ev) => {
        ev.preventDefault();
        if (last.value < first.value) { err.textContent = 'L\'ultima notte deve venire dopo la prima.'; return; }
        busy(btn, true);
        try { await ctx.api.createEdition({ title: title.value.trim(), first_night: first.value, last_night: last.value, treasurer_id: ctx.S.me.id }); ctx.reload(); }
        catch (ex) { err.textContent = errorMessage(ex); busy(btn, false); }
      },
    }, field('Nome', title), h('div', { class: 'grid2' }, field('Prima notte', first), field('Ultima notte', last, 'Il check-out è il giorno dopo')), err, btn));
}
