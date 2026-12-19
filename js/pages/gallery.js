// Galleria: caricamento, mi piace / non mi piace, commenti.
import { h, icon, openDialog, closeButton, toast, errorMessage, confirmDialog, fill } from '../lib/dom.js';
import { timeAgo } from '../lib/dates.js';
import { prepareImage } from '../lib/image.js';

export async function render(ctx) {
  const { S, api } = ctx;
  const ed = S.edition.id;
  let photos = await api.photos(ed);
  let reactions = await api.reactions(ed);
  let urls = await api.urls('gallery', photos.map((p) => p.thumb_path));
  let sort = 'recenti';

  const wrap = h('div', { class: 'wrap' });
  const leader = h('p', { class: 'leader' });
  const uploads = h('div', { class: 'uploads', 'aria-live': 'polite' });
  const grid = h('div', { class: 'gallery' });
  const countEl = h('p');

  const score = (id) => {
    let up = 0, down = 0, mine = 0;
    for (const r of reactions) if (r.photo_id === id) { if (r.value > 0) up++; else down++; if (r.user_id === S.me.id) mine = r.value; }
    return { up, down, mine };
  };
  const ordered = () => sort === 'recenti' ? photos
    : [...photos].sort((a, b) => { const x = score(a.id), y = score(b.id); return (y.up - y.down) - (x.up - x.down) || b.created_at.localeCompare(a.created_at); });

  async function reload() {
    photos = await api.photos(ed);
    reactions = await api.reactions(ed);
    urls = new Map([...urls, ...await api.urls('gallery', photos.map((p) => p.thumb_path))]);
    drawGrid();
  }

  // Concorso: vince chi ha caricato la foto con più "mi piace" (a parità, la prima caricata).
  function drawLeader() {
    let best = null;
    for (const p of photos) {
      const up = score(p.id).up;
      if (up > 0 && (!best || up > best.up || (up === best.up && p.created_at < best.p.created_at))) best = { p, up };
    }
    leader.textContent = best
      ? `In testa ora: ${ctx.nick(best.p.uploader_id)}, con ${best.up} mi piace.`
      : 'Per ora il premio non è di nessuno.';
  }

  function drawGrid() {
    countEl.textContent = photos.length === 1 ? '1 foto' : `${photos.length} foto`;
    drawLeader();
    if (!photos.length) {
      grid.replaceChildren(h('p', { class: 'empty', style: { gridColumn: '1 / -1' } }, 'Ancora nessuna foto. Carica la prima e parti in vantaggio.'));
      return;
    }
    const list = ordered();
    grid.replaceChildren(...list.map((p, i) => {
      const s = score(p.id);
      return h('button', { class: 'tile', type: 'button', 'aria-label': `Apri la foto di ${ctx.nick(p.uploader_id)}${p.caption ? ': ' + p.caption : ''}`, onclick: () => openViewer(list, i) },
        h('img', { src: urls.get(p.thumb_path) || '', alt: '', loading: 'lazy', decoding: 'async' }),
        h('span', { class: 'counts' },
          h('span', null, icon('up'), String(s.up)),
          p.comment_count ? h('span', null, icon('chat'), String(p.comment_count)) : null));
    }));
  }

  const file = h('input', { type: 'file', accept: 'image/*', multiple: true, class: 'sr', id: 'upload', onchange: () => upload([...file.files]) });

  async function upload(files) {
    file.value = '';
    if (!files.length) return;
    let done = 0;
    for (const f of files) {
      const row = h('div', null, h('span', null, f.name), h('span', { class: 'muted' }, 'preparo…'));
      uploads.appendChild(row);
      try {
        const img = await prepareImage(f);
        row.lastChild.textContent = 'carico…';
        await api.uploadPhoto(ed, S.me.id, img, '');
        row.lastChild.textContent = 'fatto';
        done++;
        setTimeout(() => row.remove(), 1500);
      } catch (e) {
        row.lastChild.textContent = errorMessage(e);
        row.lastChild.className = 'neg';
      }
    }
    if (done) { toast(done === 1 ? 'Foto caricata' : `${done} foto caricate`); await reload(); }
  }

  function openViewer(list, start) {
    let i = start;
    const stage = h('div', { class: 'stage' });
    const side = h('div', { class: 'side' });
    const counter = h('span', { class: 'small', style: { color: '#9aa6b8' } });

    async function show() {
      const p = list[i];
      counter.textContent = `${i + 1} di ${list.length}`;
      const full = (await api.urls('gallery', [p.path])).get(p.path);
      fill(stage,
        h('img', { src: full || urls.get(p.thumb_path) || '', alt: p.caption || `Foto di ${ctx.nick(p.uploader_id)}` }),
        list.length > 1 ? h('button', { class: 'icon-btn nav prev', type: 'button', 'aria-label': 'Foto precedente', onclick: () => step(-1) }, icon('left')) : null,
        list.length > 1 ? h('button', { class: 'icon-btn nav next', type: 'button', 'aria-label': 'Foto successiva', onclick: () => step(1) }, icon('right')) : null);
      drawSide();
    }

    async function drawSide() {
      const p = list[i];
      const s = score(p.id);
      const mine = p.uploader_id === S.me.id;
      const react = async (v) => {
        const next = s.mine === v ? 0 : v;
        reactions = reactions.filter((r) => !(r.photo_id === p.id && r.user_id === S.me.id));
        if (next) reactions.push({ photo_id: p.id, user_id: S.me.id, value: next });
        drawSide(); drawGrid();
        try { await api.react(p.id, S.me.id, next); } catch (e) { toast(errorMessage(e)); }
      };
      const comments = h('ul', { class: 'comments' }, h('li', null, 'Carico i commenti…'));
      const input = h('input', { type: 'text', maxlength: 1000, placeholder: 'Scrivi un commento', 'aria-label': 'Commento' });
      fill(side,
        h('div', { class: 'who' }, ctx.nick(p.uploader_id), h('small', null, timeAgo(p.created_at))),
        p.caption ? h('p', { style: { margin: 0 } }, p.caption) : null,
        h('div', { class: 'react' },
          h('button', { class: 'up', type: 'button', 'aria-pressed': String(s.mine === 1), 'aria-label': `Mi piace, ${s.up}`, onclick: () => react(1) }, icon('up'), String(s.up)),
          h('button', { class: 'down', type: 'button', 'aria-pressed': String(s.mine === -1), 'aria-label': `Non mi piace, ${s.down}`, onclick: () => react(-1) }, icon('down'), String(s.down))),
        comments,
        h('form', {
          class: 'cform',
          onsubmit: async (e) => {
            e.preventDefault();
            const body = input.value.trim();
            if (!body) return;
            input.value = '';
            try { await api.addComment(p.id, S.me.id, body); p.comment_count = (p.comment_count || 0) + 1; await loadComments(); drawGrid(); }
            catch (ex) { toast(errorMessage(ex)); input.value = body; }
          },
        }, input, h('button', { class: 'btn small', type: 'submit' }, 'Invia')),
        (mine || ctx.isAdmin()) ? h('button', {
          class: 'link-btn', type: 'button', style: { color: '#9aa6b8', justifySelf: 'start' },
          onclick: async () => {
            if (!(await confirmDialog('Eliminare la foto?', 'Spariscono anche i commenti. Non si può annullare.', 'Elimina'))) return;
            try { await api.deletePhoto(p); toast('Foto eliminata'); viewer.close(); await reload(); }
            catch (ex) { toast(errorMessage(ex)); }
          },
        }, 'Elimina la foto') : null);

      async function loadComments() {
        const list2 = await api.comments(p.id);
        comments.replaceChildren(...(list2.length ? list2.map((c) => h('li', null,
          (c.user_id === S.me.id || ctx.isAdmin()) ? h('button', {
            class: 'del', type: 'button', onclick: async () => {
              try { await api.deleteComment(c.id); p.comment_count = Math.max(0, (p.comment_count || 1) - 1); await loadComments(); drawGrid(); }
              catch (ex) { toast(errorMessage(ex)); }
            },
          }, 'elimina') : null,
          h('b', null, ctx.nick(c.user_id)), h('small', null, timeAgo(c.created_at)), h('div', null, c.body)))
          : [h('li', { style: { background: 'none', padding: 0, color: '#8c98ab' } }, 'Nessun commento, per ora.')]));
      }
      loadComments().catch(() => comments.replaceChildren());
    }

    const step = (d) => { i = (i + d + list.length) % list.length; show(); };
    const onKey = (e) => { if (e.key === 'ArrowLeft') step(-1); if (e.key === 'ArrowRight') step(1); };
    let x0 = null;
    stage.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
    stage.addEventListener('touchend', (e) => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 50) step(dx < 0 ? 1 : -1); x0 = null; });

    const viewer = openDialog((close) => h('div', { class: 'lb' },
      h('div', { class: 'bar' }, counter, h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Chiudi', onclick: close }, icon('close'))),
      stage, side), { cls: 'lightbox', onClose: () => document.removeEventListener('keydown', onKey) }).dlg;
    document.addEventListener('keydown', onKey);
    show();
  }

  wrap.append(
    h('div', { class: 'page-head head-row', style: { marginBottom: 0 } },
      h('div', null, h('h1', null, 'Galleria'), countEl),
      h('div', { class: 'row' },
        file,
        h('label', { class: 'btn', for: 'upload', role: 'button', tabindex: '0', onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); file.click(); } } }, icon('upload'), 'Carica foto'))),
    h('div', { class: 'contest' }, icon('trophy'), h('div', null,
      h('b', null, 'Concorso fotografico'),
      h('p', null, 'Caricate le vostre foto della vacanza: chi carica la foto con più mi piace vince un premio speciale.'),
      leader)),
    h('div', { class: 'tabs', role: 'group', 'aria-label': 'Ordina' },
      ...[['recenti', 'Più recenti'], ['top', 'Più apprezzate']].map(([k, l]) => h('button', {
        type: 'button', 'aria-pressed': String(sort === k),
        onclick: (e) => { sort = k; for (const b of e.currentTarget.parentNode.children) b.setAttribute('aria-pressed', String(b === e.currentTarget)); drawGrid(); },
      }, l))),
    uploads, grid);
  drawGrid();
  return wrap;
}
