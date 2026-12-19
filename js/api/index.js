// Sceglie il collegamento: Supabase se configurato, altrimenti la demo (se presente).
import { CONFIG } from '../config.js';

let mod = null;
if (CONFIG.SUPABASE_URL && CONFIG.SUPABASE_KEY) {
  mod = await import('./supabase.js');
} else {
  try { mod = await import('./mock.js'); } catch { mod = null; }
}

export const api = mod ? mod.api : null;
