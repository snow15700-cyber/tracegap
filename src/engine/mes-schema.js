// Deterministic field mapping for case attachments. No guessing identifiers or quantities.
export const MES_SPECS = {
  lots: { label: 'MES lots', required: ['lot', 'part_no', 'qty_produced'], numeric: ['qty_produced'], name: /lot|생산|제조/i },
  outsourcing: { label: 'MES outsourcing', required: ['lot', 'process', 'vendor', 'qty_out', 'qty_in'], numeric: ['qty_out', 'qty_in'], name: /outsourc|외주/i },
  shipments: { label: 'MES shipments', required: ['box', 'lot', 'customer', 'qty', 'sub_batch'], numeric: ['qty'], name: /ship|출하/i },
};
const common = {
  lot: ['lot no','lot number','lot id','production lot','manufacturing lot','제조 lot','생산 lot','lot 번호','로트번호','로트','제조로트','생산로트'],
};
const kindAliases = {
  lots: {
    part_no: ['part number','part code','item code','item no','product code','품번','품목코드','제품코드'],
    qty_produced: ['production qty','produced quantity','manufactured qty','생산수량','제조수량','생산량'],
    heat_no: ['heat number','heat id','heat번호','용해번호'],
    produced_date: ['production date','manufacturing date','생산일','생산일자','제조일자'],
  },
  outsourcing: {
    process: ['process name','process code','operation','공정','공정명','공정코드'],
    vendor: ['vendor name','supplier','supplier name','subcontractor','외주업체','외주처','업체명','협력사'],
    qty_out: ['sent qty','dispatch qty','outbound qty','외주출고수량','출고수량','발송수량','외주송부수량'],
    qty_in: ['received qty','return qty','inbound qty','외주입고수량','입고수량','회수수량','반입수량'],
    date_out: ['dispatch date','출고일','출고일자'], date_in: ['return date','입고일','입고일자'],
  },
  shipments: {
    box: ['box no','box number','box id','carton id','carton no','상자번호','박스번호','박스id','포장번호'],
    sub_batch: ['sub batch no','sub lot','basket id','basket no','하위배치','하위로트','바스켓번호','바스켓id'],
    customer: ['customer name','customer code','client','고객','고객명','고객사','거래처'],
    qty: ['shipment qty','shipped qty','shipped quantity','출하수량','납품수량'],
    ship_date: ['shipment date','delivery date','출하일','출하일자','납품일자'],
  },
};
export const normalizeHeader = (v) => String(v ?? '').normalize('NFKC').trim().toLowerCase().replace(/[\s_.\-()\[\]]+/g, '');
export const schemaFields = (kind) => [...new Set([...MES_SPECS[kind].required, ...Object.keys(kindAliases[kind])])];

export function mapHeaders(kind, headers, overrides = {}) {
  const byField = {}, problems = [];
  for (const key of schemaFields(kind)) {
    const aliases = new Set([key, ...(common[key] ?? []), ...(kindAliases[kind][key] ?? [])].map(normalizeHeader));
    const matches = headers.filter((h) => aliases.has(normalizeHeader(h)));
    if (Object.hasOwn(overrides, key)) {
      const selected = overrides[key];
      if (selected && headers.includes(selected)) byField[key] = selected;
      else if (selected) problems.push(`${key}: selected column not found`);
    } else if (matches.length === 1) byField[key] = matches[0];
    else if (matches.length > 1) problems.push(`${key}: ambiguous columns (${matches.join(', ')})`);
  }
  const missing = MES_SPECS[kind].required.filter((key) => !byField[key]);
  if (missing.length) problems.push(`missing column(s): ${missing.join(', ')}`);
  if (new Set(Object.values(byField)).size !== Object.keys(byField).length) problems.push('A source column cannot be assigned to multiple fields');
  return { byField, problems };
}

// Strict CSV parsing for uploaded data: reject malformed quoting, duplicate headers and ragged rows.
export function parseStrictCsv(text) {
  const rows = [];
  let row = [], cell = '', quoted = false, endedQuote = false;
  const src = String(text ?? '').replace(/^\uFEFF/, '');
  if (src.includes('\uFFFD') || src.includes('\0')) throw new Error('Invalid encoding; export CSV as UTF-8');
  const push = () => { row.push(cell.trim()); cell = ''; endedQuote = false; };
  const end = () => { push(); if (row.some(Boolean)) rows.push(row); row = []; };
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') { quoted = false; endedQuote = true; }
      else cell += c;
    } else if (c === ',') push();
    else if (c === '\n' || c === '\r') { if (c === '\r' && src[i+1] === '\n') i++; end(); }
    else if (endedQuote) { if (c !== ' ' && c !== '\t') throw new Error('Unexpected text after quoted field'); }
    else if (c === '"') { if (cell.trim()) throw new Error('Unexpected quote in unquoted field'); cell = ''; quoted = true; }
    else cell += c;
  }
  if (quoted) throw new Error('Unclosed quoted field');
  end();
  const headers = rows.shift() ?? [];
  if (!headers.length || headers.some((h) => !normalizeHeader(h))) throw new Error('Missing or empty CSV header');
  if (new Set(headers.map(normalizeHeader)).size !== headers.length) throw new Error('Duplicate CSV column names');
  return { headers, rows: rows.map((r, i) => {
    if (r.length !== headers.length) throw new Error(`Row ${i+2}: expected ${headers.length} columns, found ${r.length}`);
    return Object.fromEntries(headers.map((h, j) => [h, r[j]]));
  }) };
}
export const validQty = (v) => /^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.0+)?$/.test(String(v)) && Number.isSafeInteger(Number(String(v).replace(/,/g, '')));
