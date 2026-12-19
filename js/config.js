// Impostazioni del sito. Con SUPABASE_URL vuoto il sito parte in modalità demo (dati di esempio).
export const CONFIG = {
  // Supabase › Project Settings › API (o "Connect"): Project URL e chiave "publishable" (o "anon").
  // Sono pensate per stare nel codice pubblico: i dati sono protetti dalle regole del database.
  SUPABASE_URL: 'https://xhysvepqsfcyblvduycf.supabase.co',
  SUPABASE_KEY: 'sb_publishable_-Q-NjTg9g2GN9572mtS_zQ_9-x5noPj',

  // Titolo mostrato nella pagina di accesso.
  SITE_NAME: 'Capodanno con i Fiori',

  // Metti true solo dopo aver configurato un server email (SMTP) in Supabase:
  // senza, le email di recupero password non arrivano a nessuno.
  PASSWORD_RESET_BY_EMAIL: false,
};
