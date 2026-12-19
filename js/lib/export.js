// File Excel: la "Lista presenze" da consegnare alla casa e un backup completo dei conti.
import { loadScript } from './dom.js';
import { addDays, nightsBetween, daysRange, parseISO } from './dates.js';
import { CATEGORIES } from './money.js';

// Testo del modulo della casa (Provincia autonoma di Trento), copiato dal loro foglio.
const LEGAL = 'Articolo 16 – bis della Legge Provinciale 11 giugno 2002 (l’articolo è stato aggiunto e poi modificato, rispettivamente, dall’articolo 68 della L.P. 30/12/2014, n. 14 e dall’articolo 2 della L.P. 6/3/2015, n. 4) -  Decreto del Presidente della Provincia 16/4/2015, n. 3 -17/Leg';

const RED = 'FFE0321F';
const BLUE_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDCEAF0' } };
const GREY_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF2F2F2' } };
const thin = { style: 'thin', color: { argb: 'FF000000' } };
const box = { top: thin, left: thin, bottom: thin, right: thin };
const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

async function excel() {
  if (!window.ExcelJS) await loadScript('vendor/exceljs.min.js');
  return window.ExcelJS;
}

const xDate = (iso) => (iso ? new Date(parseISO(iso)) : null);

export async function saveFile(blob, filename) {
  if (window.claude?.use) {
    try {
      const dl = await window.claude.use('downloads');
      if (dl) { await dl.save({ filename, data: blob }); return; }
    } catch (e) {
      if (e?.code === 'declined') return;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 15000);
}

// people: [{data}] dei membri con almeno una notte; capo: dati del capogruppo (o null).
export async function houseList({ edition, capo, people, responsabile }) {
  const ExcelJS = await excel();
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Lista presenze', {
    pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 } },
  });
  ws.columns = [5, 17, 20, 20, 17, 14, 9, 13].map((width) => ({ width }));
  const font = { name: 'Arial', size: 11 };
  const red = { ...font, color: { argb: RED } };

  ws.mergeCells('A1:H1');
  Object.assign(ws.getCell('A1'), { value: 'Lista presenze - Art. 109 - Testo unico Legge Pubblica Sicurezza -', font: { name: 'Arial', size: 18, color: { argb: RED } }, alignment: { horizontal: 'center', vertical: 'middle' } });
  ws.getRow(1).height = 34;

  const labelRow = (r, label, value, { to = 'H', fmt } = {}) => {
    ws.mergeCells(`A${r}:B${r}`);
    Object.assign(ws.getCell(`A${r}`), { value: label, font: { ...font, bold: true, size: 12 }, alignment: { horizontal: 'right', vertical: 'middle' } });
    ws.mergeCells(`C${r}:${to}${r}`);
    const c = ws.getCell(`C${r}`);
    Object.assign(c, { value, font: red, alignment: { horizontal: 'center', vertical: 'middle' }, border: box });
    if (fmt) c.numFmt = fmt;
    ws.getRow(r).height = 22;
  };
  const checkIn = edition.first_night;
  const checkOut = addDays(edition.last_night, 1);
  labelRow(3, 'Casa per Ferie', edition.house_name || '');
  labelRow(5, 'Gruppo', edition.group_name || '');
  labelRow(7, 'Responsabile', responsabile || '');
  labelRow(9, 'Chek-in', xDate(checkIn), { to: 'E', fmt: '[$-410]dddd, mmmm dd, yyyy' });
  labelRow(10, 'Chek-out', xDate(checkOut), { to: 'E', fmt: '[$-410]dddd, mmmm dd, yyyy' });
  ws.mergeCells('F10:G10');
  Object.assign(ws.getCell('F10'), { value: 'Totale Giorni***', font: { ...font, bold: true }, alignment: { horizontal: 'right', vertical: 'middle' } });
  Object.assign(ws.getCell('H10'), { value: nightsBetween(checkIn, checkOut), font: red, alignment: { horizontal: 'center', vertical: 'middle' }, border: box });

  ws.mergeCells('A12:H12');
  Object.assign(ws.getCell('A12'), { value: LEGAL, font: { ...font, size: 10 }, alignment: { horizontal: 'center', vertical: 'middle', wrapText: true }, fill: GREY_FILL });
  ws.getRow(12).height = 42;

  const HEAD = ['Cittadinanza', 'Luogo/Nascita', 'Cognome', 'Nome', 'Data/Nascita', 'Sesso', 'P.res.'];
  const personCells = (d) => [d.cittadinanza || '', d.luogo_nascita || '', d.cognome || '', d.nome || '', xDate(d.data_nascita), d.sesso || '', d.residenza || ''];
  const headerCells = (r, cols, startCol = 2) => cols.forEach((t, i) => {
    Object.assign(ws.getRow(r).getCell(startCol + i), { value: t, font: { ...font, bold: true }, fill: BLUE_FILL, border: box, alignment: { horizontal: 'center', vertical: 'middle' } });
  });
  const valueCells = (r, vals, startCol = 2, fill = BLUE_FILL) => vals.forEach((v, i) => {
    const c = ws.getRow(r).getCell(startCol + i);
    Object.assign(c, { value: v, font, fill, border: box, alignment: { horizontal: 'center', vertical: 'middle' } });
    if (v instanceof Date) c.numFmt = 'dd/mm/yyyy';
  });

  Object.assign(ws.getCell('B14'), { value: 'Capogruppo', font: { ...font, bold: true, underline: true, color: { argb: RED }, size: 12 } });
  headerCells(15, HEAD);
  const cd = capo?.data || {};
  valueCells(16, personCells(cd));
  headerCells(17, ['Tipo Documento', 'Nr.', 'Emesso da', 'In data']);
  valueCells(18, [cd.tipo_documento || '', cd.numero_documento || '', cd.emesso_da || '', xDate(cd.data_rilascio)]);

  const start = 20;
  ['Nr.', ...HEAD].forEach((t, i) => Object.assign(ws.getRow(start).getCell(1 + i), { value: t, font: { ...font, bold: true }, border: box, alignment: { horizontal: 'center' } }));
  people.forEach((p, i) => {
    const r = ws.getRow(start + 1 + i);
    [i + 1, ...personCells(p.data || {})].forEach((v, j) => {
      const c = r.getCell(1 + j);
      Object.assign(c, { value: v, font, border: box });
      if (v instanceof Date) c.numFmt = 'dd/mm/yyyy';
    });
  });

  const buf = await wb.xlsx.writeBuffer();
  return new Blob([buf], { type: XLSX_TYPE });
}

// Backup di tutto: presenze, spese, pagamenti, saldi, menù. Il vecchio Excel, ma sempre aggiornato.
export async function backup({ S, nick }) {
  const ExcelJS = await excel();
  const wb = new ExcelJS.Workbook();
  const e = S.edition;
  const L = S.ledger;
  const bold = { bold: true };
  const money = '#,##0.00 "€"';
  const sheet = (name, cols) => {
    const ws = wb.addWorksheet(name);
    ws.columns = cols.map(([header, width, numFmt]) => ({ header, width, style: numFmt ? { numFmt } : {} }));
    ws.getRow(1).font = bold;
    return ws;
  };

  const nights = daysRange(e.first_night, e.last_night);
  const pres = sheet('Presenze', [['Nome', 18], ...nights.map((d) => [d.slice(8, 10) + '/' + d.slice(5, 7), 7]), ['Notti', 8], ['Per conto suo', 14], ['Note', 40]]);
  for (const r of L.rows.filter((x) => x.nights > 0)) {
    pres.addRow([r.nickname, ...nights.map((d) => (r.arrival <= d && d < r.departure ? 'x' : '')), r.nights, r.ownTransport ? 'sì' : '', r.note]);
  }
  pres.addRow(['Per notte', ...nights.map((d) => L.rows.filter((r) => r.nights && r.arrival <= d && d < r.departure).length), L.nightsTotal]).font = bold;

  const sp = sheet('Spese', [['Chi', 16], ['Categoria', 12], ['Descrizione', 40], ['Importo', 12, money], ['Data', 12, 'dd/mm/yyyy']]);
  for (const x of S.expenses) sp.addRow([nick(x.payer_id), CATEGORIES[x.category].label, x.description, x.amount_cents / 100, xDate(x.spent_on)]);

  const pg = sheet('Pagamenti', [['Da', 16], ['A', 16], ['Importo', 12, money], ['Come', 12], ['Stato', 14], ['Segnalato il', 18, 'dd/mm/yyyy hh:mm']]);
  for (const p of S.payments) pg.addRow([nick(p.from_id), nick(p.to_id), p.amount_cents / 100, p.method || '', p.status, new Date(p.created_at)]);

  const sa = sheet('Saldi', [['Chi', 18], ['Notti', 8], ['Casa', 12, money], ['Spesa', 12, money], ['Auto', 12, money], ['Quota', 12, money], ['Ha speso', 12, money], ['Versato', 12, money], ['Ricevuto', 12, money], ['Saldo', 12, money]]);
  for (const r of L.rows) sa.addRow([r.nickname, r.nights, r.owedCasa / 100, r.owedSpesa / 100, r.owedAuto / 100, r.owed / 100, r.paid / 100, r.sent / 100, r.received / 100, r.balance / 100]);
  sa.addRow([]);
  sa.addRow(['Casa a notte', L.rates.casa / 100]);
  sa.addRow(['Spesa a notte', L.rates.spesa / 100]);
  sa.addRow(['Auto a testa', L.rates.auto / 100]);

  const mn = sheet('Menù', [['Giorno', 12, 'dd/mm/yyyy'], ['Pasto', 10], ['Piatto', 50]]);
  for (const m of [...S.menu].sort((a, b) => (a.day + a.meal).localeCompare(b.day + b.meal))) mn.addRow([xDate(m.day), m.meal, m.dish || '']);

  const buf = await wb.xlsx.writeBuffer();
  return new Blob([buf], { type: XLSX_TYPE });
}
