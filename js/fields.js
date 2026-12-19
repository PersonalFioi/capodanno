// Campi della "Lista presenze" da consegnare alla casa (Art. 109 TULPS).
// Per cambiarli basta modificare questo elenco: i dati sono salvati come JSON.

export const GUEST_FIELDS = [
  { key: 'cognome', label: 'Cognome', required: true, autocomplete: 'family-name' },
  { key: 'nome', label: 'Nome', required: true, autocomplete: 'given-name' },
  { key: 'sesso', label: 'Sesso', type: 'select', options: ['M', 'F'], required: true },
  { key: 'data_nascita', label: 'Data di nascita', type: 'date', required: true, autocomplete: 'bday' },
  { key: 'luogo_nascita', label: 'Luogo di nascita', required: true, hint: 'Comune, o Stato se sei nato all\'estero' },
  { key: 'cittadinanza', label: 'Cittadinanza', required: true, placeholder: 'Italiana' },
  { key: 'residenza', label: 'Provincia di residenza', required: true, hint: 'Sigla (es. TV), o lo Stato se vivi all\'estero' },
];

// Solo per il capogruppo, scelto dall'admin.
export const DOC_FIELDS = [
  { key: 'tipo_documento', label: 'Tipo di documento', type: 'select', options: ['CI Elettronica', "Carta d'identità cartacea", 'Passaporto', 'Patente'], required: true },
  { key: 'numero_documento', label: 'Numero del documento', required: true },
  { key: 'emesso_da', label: 'Emesso da', required: true, hint: 'Es. Comune di Treviso' },
  { key: 'data_rilascio', label: 'Rilasciato il', type: 'date', required: true },
];

// Facoltativi, non vanno nella lista per la casa.
export const EXTRA_FIELDS = [
  { key: 'note_alimentari', label: 'Allergie o esigenze alimentari', hint: 'Facoltativo: lo vede solo chi organizza il menù' },
];

export function missingFields(data, { capogruppo = false } = {}) {
  const list = capogruppo ? [...GUEST_FIELDS, ...DOC_FIELDS] : GUEST_FIELDS;
  return list.filter((f) => f.required && !String(data?.[f.key] ?? '').trim());
}
