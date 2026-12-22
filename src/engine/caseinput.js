// 사건 이슈의 필드 값과 첨부한 MES 파일을 계산에 쓸 모양으로 바꿔요 (Jira와 상관없는 순수 계산).
import { MES_SPECS, mapHeaders, parseStrictCsv, validQty, schemaFields } from './mes-schema.js';
export { MES_SPECS };

// 이슈 필드 이름 → 우리 입력값. 영어·한국어 이름 모두 찾아요.
export const FIELD_NAMES = {
  symptom: /^(symptom|defect symptom|불량\s*현상)$/i,
  defectiveBoxes: /(defective\s*box|불량\s*상자)/i,
  goodBoxes: /(good\s*box|정상\s*상자)/i,
  complaints: /(complaint|컴플레인)/i,
  rationale: /(rationale|external cause|외부.*근거|근거)/i,
};

// 화면에 보이는 현상 이름 → 계산용 코드
const SYMPTOM_ALIASES = {
  fracture: 'fracture', broken: 'fracture', 파손: 'fracture', 파단: 'fracture',
  'low hardness': 'low_hardness', 경도미달: 'low_hardness', '경도 미달': 'low_hardness',
  rust: 'rust', 녹: 'rust', 부식: 'rust',
  'coating peel': 'coating_peel', 도금박리: 'coating_peel', '도금 박리': 'coating_peel',
  'mixed parts': 'mixed_parts', 이종혼입: 'mixed_parts', '이종 혼입': 'mixed_parts',
  'dimension escape': 'dimension_escape', 치수불량: 'dimension_escape', '치수 불량': 'dimension_escape',
};

export function normalizeSymptom(v) {
  const s = String(v ?? '').trim().toLowerCase();
  if (!s) return '';
  const spaced = s.replace(/_/g, ' ');
  return SYMPTOM_ALIASES[s] ?? SYMPTOM_ALIASES[spaced] ?? s.replace(/\s+/g, '_');
}

// "BOX-001, BOX-005" 또는 "BOX-001 BOX-005" → ["BOX-001", "BOX-005"]
export const splitList = (v) => String(v ?? '').split(/[,;\s]+/).map((x) => x.trim()).filter(Boolean);

// Jira 필드 값(글자, 선택 목록, 여러 선택, 문서 형식)을 글자로
export function fieldText(value) {
  if (value == null) return '';
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  if (Array.isArray(value)) return value.map(fieldText).filter(Boolean).join(', ');
  if (value.type === 'doc') return adfText(value).trim();
  return String(value.value ?? value.name ?? value.displayName ?? '');
}

function adfText(node) {
  if (!node) return '';
  if (node.type === 'text') return node.text ?? '';
  const inner = (node.content ?? []).map(adfText).join('');
  return ['paragraph', 'heading', 'listItem'].includes(node.type) ? `${inner}\n` : inner;
}

// fields: 이슈의 fields, names: {필드ID: 필드이름}
export function readCaseFields(fields, names) {
  const out = { symptom: '', defectiveBoxes: [], goodBoxes: [], complaints: '', rationale: '', found: [] };
  for (const [id, name] of Object.entries(names ?? {})) {
    for (const [key, re] of Object.entries(FIELD_NAMES)) {
      if (!re.test(name) || out.found.includes(key)) continue;
      const text = fieldText(fields?.[id]);
      if (!text) continue;
      out.found.push(key);
      if (key === 'symptom') out.symptom = normalizeSymptom(text);
      else if (key === 'defectiveBoxes' || key === 'goodBoxes') out[key] = splitList(text);
      else out[key] = text;
    }
  }
  return out;
}

// ── MES 파일 ──
// Identify the document by unambiguous required headers; a filename is only a hint.
function detectKind(headers, fileName) {
  const kinds = Object.keys(MES_SPECS);
  const hits = kinds.filter((k) => !mapHeaders(k, headers).problems.length);
  if (hits.length === 1) return hits[0];
  if (hits.length > 1) return null;
  const hints = kinds.filter((k) => MES_SPECS[k].name.test(fileName));
  return hints.length === 1 ? hints[0] : null;
}
export function detectMesKind(fileName, text) {
  try { return detectKind(parseStrictCsv(text).headers, fileName); } catch { return null; }
}

// Mappings are explicit, per attachment filename, and validated again on the server.
export function readMesFiles(files, mappings = {}) {
  const mes = {}, used = [], issues = [], documents = [];
  const fail = (file, message, row = null) => issues.push({ file, row, level: 'error', message });
  const names = new Set();
  for (const f of files) {
    if (!/\.csv$/i.test(f.fileName)) continue;
    if (names.has(f.fileName)) { fail(f.fileName, 'Duplicate attachment name; remove the superseded file'); continue; }
    names.add(f.fileName);
    const override = Object.hasOwn(mappings ?? {}, f.fileName) ? mappings[f.fileName] : null;
    if (override?.kind === 'ignore') continue;
    let parsed;
    try { parsed = parseStrictCsv(f.text); } catch (e) { documents.push({ fileName: f.fileName, headers: [], kind: null, byField: {}, fields: [] }); fail(f.fileName, e.message); continue; }
    const { headers, rows } = parsed;
    const kind = override?.kind || detectKind(headers, f.fileName);
    if (!Object.hasOwn(MES_SPECS, kind ?? '')) {
      documents.push({ fileName: f.fileName, headers, kind: null, byField: {}, fields: [] });
      fail(f.fileName, 'File type not identified. Choose its MES type or mark it as unrelated evidence.');
      continue;
    }
    const spec = MES_SPECS[kind];
    const { byField, problems } = mapHeaders(kind, headers, override?.columns);
    documents.push({ fileName: f.fileName, headers, kind, byField, fields: schemaFields(kind) });
    if (problems.length) { for (const message of problems) fail(f.fileName, message, 1); continue; }
    if (Object.hasOwn(mes, kind)) { fail(f.fileName, 'More than one file of this MES type; remove the superseded file'); continue; }
    if (!rows.length) fail(f.fileName, 'no data rows');
    const mapped = rows.map((r) => Object.fromEntries(Object.entries(byField).map(([key, h]) => [key, r[h]])));
    mapped.forEach((r, i) => {
      if (kind === 'outsourcing' && r.process) {
        const aliases = { heattreatment: 'heat_treat', heattreat: 'heat_treat', '열처리': 'heat_treat', plating: 'plating', '도금': 'plating', sorting: 'sorting', '선별': 'sorting' };
        const key = r.process.toLowerCase().replace(/[\s_-]+/g, '');
        if (Object.hasOwn(aliases, key)) r.process = aliases[key];
      }
      const empty = spec.required.filter((c) => !r[c]);
      if (empty.length) fail(f.fileName, `${empty.join(', ')} is empty`, i + 2);
      for (const c of spec.numeric) if (r[c] && !validQty(r[c])) fail(f.fileName, `${c} "${r[c]}" is not a non-negative whole quantity`, i + 2);
    });
    mes[kind] = mapped;
    used.push({ fileName: f.fileName, kind, rows: mapped.length, mapping: byField });
  }
  return { mes, files: used, issues, documents, ok: !issues.some((x) => x.level === 'error') };
}
