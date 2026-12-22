// 사건 이슈의 필드 값과 첨부한 MES 파일을 계산에 쓸 모양으로 바꿔요 (Jira와 상관없는 순수 계산).
import { parseCsv } from './csv.js';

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
export const MES_SPECS = {
  lots: { label: 'MES lots', required: ['lot', 'part_no', 'qty_produced'], numeric: ['qty_produced'], name: /lot/i },
  outsourcing: { label: 'MES outsourcing', required: ['lot', 'process', 'vendor', 'qty_out', 'qty_in'], numeric: ['qty_out', 'qty_in'], name: /outsourc|외주/i },
  shipments: { label: 'MES shipments', required: ['box', 'lot', 'customer', 'qty'], numeric: ['qty'], name: /ship|출하/i },
};

function headerOf(text) {
  const first = String(text).replace(/^\uFEFF/, '').split(/\r?\n/)[0] ?? '';
  return first.split(',').map((h) => h.trim().replace(/^"|"$/g, ''));
}

// 어떤 MES 파일인지: 제목 줄로 먼저, 안 되면 파일 이름으로
export function detectMesKind(fileName, text) {
  const header = headerOf(text);
  const byHeader = Object.entries(MES_SPECS).find(([, s]) => s.required.every((c) => header.includes(c)));
  if (byHeader) return byHeader[0];
  if (MES_SPECS.outsourcing.name.test(fileName)) return 'outsourcing';
  if (MES_SPECS.shipments.name.test(fileName)) return 'shipments';
  if (MES_SPECS.lots.name.test(fileName)) return 'lots';
  return null;
}

// 첨부 파일들 [{fileName, text}] → { mes: {lots, outsourcing, shipments}, files, issues }
export function readMesFiles(files) {
  const mes = {};
  const used = [];
  const issues = [];
  for (const f of files) {
    if (!/\.csv$/i.test(f.fileName)) continue;
    const kind = detectMesKind(f.fileName, f.text);
    if (!kind) continue; // MES 파일이 아닌 첨부 (사진 등)는 그냥 넘어가요
    const spec = MES_SPECS[kind];
    const header = headerOf(f.text);
    const missingCols = spec.required.filter((c) => !header.includes(c));
    if (missingCols.length) {
      issues.push({ file: f.fileName, row: 1, level: 'error', message: `missing column(s): ${missingCols.join(', ')}` });
      continue;
    }
    const rows = parseCsv(f.text);
    if (!rows.length) issues.push({ file: f.fileName, row: null, level: 'error', message: 'no data rows' });
    rows.forEach((r, i) => {
      const row = i + 2; // 엑셀 줄 번호 (1줄 = 제목)
      const empty = spec.required.filter((c) => !r[c]);
      if (empty.length) issues.push({ file: f.fileName, row, level: 'error', message: `${empty.join(', ')} is empty` });
      for (const c of spec.numeric) {
        if (r[c] && !Number.isFinite(Number(String(r[c]).replace(/,/g, '')))) issues.push({ file: f.fileName, row, level: 'error', message: `${c} "${r[c]}" is not a number` });
      }
    });
    mes[kind] = rows;
    used.push({ fileName: f.fileName, kind, rows: rows.length });
  }
  return { mes, files: used, issues, ok: !issues.some((x) => x.level === 'error') };
}
