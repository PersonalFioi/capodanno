// Collegamento con Supabase (database, login, foto).
import { CONFIG } from '../config.js';
import { loadScript } from '../lib/dom.js';

let sb;
const urlCache = new Map();
// La foto di copertina sta nel bucket pubblico (la vede chi apre il link d'invito), le altre in quello privato.
const PUBLIC_IMAGES = ['welcome'];
const randomName = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);
const bucketOf = (key) => (PUBLIC_IMAGES.includes(key) ? 'public-site' : 'site');
const ok = ({ data, error }) => { if (error) throw error; return data; };

export const api = {
  mode: 'supabase',

  async init() {
    if (!window.supabase) await loadScript('vendor/supabase.js');
    sb = window.supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    });
  },

  // ---------- Accesso ----------
  async getUser() {
    const { data } = await sb.auth.getSession();
    const u = data.session?.user;
    return u ? { id: u.id, email: u.email } : null;
  },
  onAuth(cb) { sb.auth.onAuthStateChange((event) => setTimeout(() => cb(event), 0)); },
  async signUp({ email, password, nickname, invito }) {
    const data = ok(await sb.auth.signUp({ email, password, options: { data: { nickname, invito: invito || '' }, emailRedirectTo: location.origin + location.pathname } }));
    return { needsConfirm: !data.session };
  },
  async signIn({ email, password }) { ok(await sb.auth.signInWithPassword({ email, password })); },
  async signOut() { await sb.auth.signOut(); },
  async resetPassword(email) { ok(await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname })); },
  async updatePassword(password) { ok(await sb.auth.updateUser({ password })); },

  // ---------- Profili ----------
  async myProfile() {
    const u = await this.getUser();
    return u ? ok(await sb.from('profiles').select('*').eq('id', u.id).maybeSingle()) : null;
  },
  async profiles() { return ok(await sb.from('profiles').select('*').order('nickname')); },
  async setNickname(id, nickname) { ok(await sb.from('profiles').update({ nickname }).eq('id', id)); },
  async setRole(id, role) { ok(await sb.rpc('set_member_role', { p_user: id, p_role: role })); },
  async privateOf(id) { return ok(await sb.from('private_profiles').select('*').eq('id', id).maybeSingle()); },
  async allPrivate() { return ok(await sb.from('private_profiles').select('*')); },
  async savePrivate(id, patch) { ok(await sb.from('private_profiles').update(patch).eq('id', id)); },

  // ---------- Edizione ----------
  async publicHome(code) { return ok(await sb.rpc('public_home', { p_code: code || null })) || null; },
  async editionBasic() { return (ok(await sb.rpc('current_edition_basic')) || [])[0] || null; },
  async edition() { return ok(await sb.from('editions').select('*').eq('is_current', true).maybeSingle()); },
  async createEdition(row) { return ok(await sb.from('editions').insert({ ...row, is_current: true }).select().single()); },
  async saveEdition(id, patch) { ok(await sb.from('editions').update(patch).eq('id', id)); },

  // ---------- Presenze, spese, pagamenti, menù ----------
  async participations(ed) { return ok(await sb.from('participations').select('*').eq('edition_id', ed)); },
  async saveParticipation(row) { ok(await sb.from('participations').upsert(row, { onConflict: 'edition_id,user_id' })); },
  async expenses(ed) { return ok(await sb.from('expenses').select('*').eq('edition_id', ed).order('created_at', { ascending: false })); },
  async addExpense(row) { ok(await sb.from('expenses').insert(row)); },
  async deleteExpense(id) { ok(await sb.from('expenses').delete().eq('id', id)); },
  async payments(ed) { return ok(await sb.from('payments').select('*').eq('edition_id', ed).order('created_at', { ascending: false })); },
  async addPayment(row) { ok(await sb.from('payments').insert(row)); },
  async confirmPayment(id) { ok(await sb.rpc('confirm_payment', { p_id: id })); },
  async deletePayment(id) { ok(await sb.from('payments').delete().eq('id', id)); },
  async menu(ed) { return ok(await sb.from('menu_items').select('*').eq('edition_id', ed)); },
  async saveMenu(rows) { if (rows.length) ok(await sb.from('menu_items').upsert(rows, { onConflict: 'edition_id,day,meal' })); },

  // ---------- Cose da portare ----------
  async bringItems(ed) { return ok(await sb.from('bring_items').select('*').eq('edition_id', ed).order('created_at').order('name')); },
  async bringClaims(ed) {
    const rows = ok(await sb.from('bring_claims').select('item_id, user_id, created_at, bring_items!inner(edition_id)').eq('bring_items.edition_id', ed).order('created_at'));
    return rows.map(({ item_id, user_id }) => ({ item_id, user_id }));
  },
  async addBringItem(row) { ok(await sb.from('bring_items').insert(row)); },
  async deleteBringItem(id) { ok(await sb.from('bring_items').delete().eq('id', id)); },
  async claimBringItem(itemId, userId, on) {
    if (on) ok(await sb.from('bring_claims').upsert({ item_id: itemId, user_id: userId }, { onConflict: 'item_id,user_id', ignoreDuplicates: true }));
    else ok(await sb.from('bring_claims').delete().eq('item_id', itemId).eq('user_id', userId));
  },

  // ---------- Galleria ----------
  async photos(ed) {
    const rows = ok(await sb.from('photos').select('*, photo_comments(count)').eq('edition_id', ed).order('created_at', { ascending: false }));
    return rows.map(({ photo_comments, ...r }) => ({ ...r, comment_count: photo_comments?.[0]?.count || 0 }));
  },
  async reactions(ed) {
    const rows = ok(await sb.from('photo_reactions').select('photo_id, user_id, value, photos!inner(edition_id)').eq('photos.edition_id', ed));
    return rows.map(({ photo_id, user_id, value }) => ({ photo_id, user_id, value }));
  },
  async react(photoId, userId, value) {
    if (!value) ok(await sb.from('photo_reactions').delete().eq('photo_id', photoId).eq('user_id', userId));
    else ok(await sb.from('photo_reactions').upsert({ photo_id: photoId, user_id: userId, value }, { onConflict: 'photo_id,user_id' }));
  },
  async comments(photoId) { return ok(await sb.from('photo_comments').select('*').eq('photo_id', photoId).order('created_at')); },
  async addComment(photoId, userId, body) { ok(await sb.from('photo_comments').insert({ photo_id: photoId, user_id: userId, body })); },
  async deleteComment(id) { ok(await sb.from('photo_comments').delete().eq('id', id)); },
  async uploadPhoto(ed, userId, img, caption) {
    const id = crypto.randomUUID();
    const path = `${ed}/${userId}/${id}.jpg`;
    const thumb = `${ed}/${userId}/${id}_t.jpg`;
    const bucket = sb.storage.from('gallery');
    const opts = { contentType: 'image/jpeg', cacheControl: '31536000' };
    ok(await bucket.upload(path, img.full, opts));
    ok(await bucket.upload(thumb, img.thumb, opts));
    const { error } = await sb.from('photos').insert({
      id, edition_id: ed, uploader_id: userId, path, thumb_path: thumb,
      caption: caption || null, width: img.width, height: img.height, size_bytes: img.size,
    });
    if (error) { await bucket.remove([path, thumb]); throw error; }
  },
  async deletePhoto(photo) {
    ok(await sb.from('photos').delete().eq('id', photo.id));
    await sb.storage.from('gallery').remove([photo.path, photo.thumb_path]);
  },
  async updateCaption(id, caption) { ok(await sb.from('photos').update({ caption }).eq('id', id)); },

  // Link temporanei (1 ora) per vedere le immagini private.
  async urls(bucket, paths) {
    const now = Date.now();
    const out = new Map();
    const missing = [];
    for (const p of new Set(paths.filter(Boolean))) {
      const c = urlCache.get(bucket + ':' + p);
      if (c && c.exp > now) out.set(p, c.url); else missing.push(p);
    }
    for (let i = 0; i < missing.length; i += 100) {
      const chunk = missing.slice(i, i + 100);
      const data = ok(await sb.storage.from(bucket).createSignedUrls(chunk, 3600));
      for (const d of data) {
        if (!d.signedUrl) continue;
        urlCache.set(bucket + ':' + d.path, { url: d.signedUrl, exp: now + 50 * 60 * 1000 });
        out.set(d.path, d.signedUrl);
      }
    }
    return out;
  },
  async siteImageUrl(key, path) {
    if (!path) return null;
    if (bucketOf(key) === 'public-site') return sb.storage.from('public-site').getPublicUrl(path).data.publicUrl;
    return (await this.urls('site', [path])).get(path) || null;
  },
  async uploadSiteImage(key, blob) {
    const png = blob.type === 'image/png';
    const path = `${key}-${randomName()}.${png ? 'png' : 'jpg'}`;
    ok(await sb.storage.from(bucketOf(key)).upload(path, blob, { contentType: png ? 'image/png' : 'image/jpeg', cacheControl: '31536000' }));
    return path;
  },
  async removeSiteImage(key, path) { if (path) await sb.storage.from(bucketOf(key)).remove([path]); },
};
