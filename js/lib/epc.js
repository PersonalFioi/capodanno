// QR per bonifico SEPA secondo lo standard EPC069-12 (detto anche "GiroCode").
// Le app bancarie che lo supportano compilano da sole beneficiario, IBAN, importo e causale.

import { loadScript } from './dom.js';

export const cleanIBAN = (s) => String(s || '').replace(/\s+/g, '').toUpperCase();

export function formatIBAN(s) {
  return cleanIBAN(s).replace(/(.{4})/g, '$1 ').trim();
}

// Controllo con il modulo 97 (lo stesso che fanno le banche).
export function validIBAN(s) {
  const iban = cleanIBAN(s);
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(iban)) return false;
  const moved = iban.slice(4) + iban.slice(0, 4);
  let rem = 0;
  for (const ch of moved) {
    const v = ch >= 'A' ? String(ch.charCodeAt(0) - 55) : ch;
    for (const d of v) rem = (rem * 10 + Number(d)) % 97;
  }
  return rem === 1;
}

export function epcPayload({ name, iban, cents, text }) {
  const amount = (cents / 100).toFixed(2);
  return [
    'BCD', '002', '1', 'SCT', '',
    String(name || '').slice(0, 70),
    cleanIBAN(iban),
    'EUR' + amount,
    '', '',
    String(text || '').slice(0, 140),
  ].join('\n');
}

export async function qrSvg(payload) {
  if (!window.qrcode) await loadScript('vendor/qrcode.js');
  const qrcode = window.qrcode;
  qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8'];
  const qr = qrcode(0, 'M');
  qr.addData(payload, 'Byte');
  qr.make();
  const n = qr.getModuleCount();
  const m = 4; // margine bianco richiesto dai lettori
  let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c + m} ${r + m}h1v1h-1z`;
  const size = n + 2 * m;
  return `<svg viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges" role="img" aria-label="QR del bonifico"><rect width="${size}" height="${size}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}
