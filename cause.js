// ① 원인 후보 찾기: A 현상 표 → B 공통 배치 → C 이상 신호
// 앱은 정답을 정하지 않아요. 점수와 근거를 보여주고 품질팀이 확정해요.
import { refOf } from './model.js';

// 상자 하나를 거꾸로 따라가서 공정별로 거친 배치를 찾아요.
export function backtrace(ds, boxId) {
  const order = ds.config.processes.map((p) => p.id);
  const ship = ds.shipments.find((s) => s.box === boxId);
  if (!ship) return { box: boxId, found: false, steps: [] };
  // 출하 번호(sub_batch)를 가진 가장 마지막 공정부터 시작
  let idx = order.length - 1;
  let recs = [];
  for (; idx >= 0; idx--) {
    recs = ds.records.filter((r) => r.process === order[idx] && r.lot === ship.lot && refOf(r) === ship.sub);
    if (recs.length) break;
  }
  const steps = [];
  while (idx >= 0 && recs.length) {
    const batches = [...new Set(recs.map((r) => r.outBatch))];
    steps.unshift({ process: order[idx], batches, certain: batches.length === 1, recordIds: recs.map((r) => r.id) });
    const refs = new Set(recs.flatMap((r) => r.inSubs));
    idx--;
    if (idx < 0) break;
    recs = refs.size
      ? ds.records.filter((r) => r.process === order[idx] && r.lot === ship.lot && refs.has(refOf(r)))
      : [];
  }
  return { box: boxId, lot: ship.lot, customer: ship.customer, found: true, steps };
}

// C. 이상 신호: 배치 하나에 대해 업체 기록에서 수상한 점을 찾아요
export function anomalySignals(ds, process, batch) {
  const recs = ds.records.filter((r) => r.process === process && r.outBatch === batch);
  const proc = ds.config.processes.find((p) => p.id === process);
  const signals = [];
  for (const r of recs) {
    const where = `${r.lot}${r.outBasket ? ' ' + r.outBasket : ''}`;
    if (r.note) signals.push({ code: 'note', text: `Vendor note (${where}): ${r.note}` });
    for (const c of proc?.checks ?? []) {
      const m = String(r.inspection ?? '').match(new RegExp(c.pattern, 'i'));
      if (!m) continue;
      const v = Number(m[1]);
      if (v < c.min || v > c.max) signals.push({ code: 'out_of_spec', text: `${c.name} ${v} out of spec ${c.min}–${c.max} (${where})` });
      else if (v - c.min <= c.near || c.max - v <= c.near) signals.push({ code: 'near_limit', text: `${c.name} ${v} is near the limit ${c.min}–${c.max} (${where})` });
    }
    if (r.sentTo !== 'VENDOR_HOLD' && r.qtyIn !== r.qtyOut + r.qtyScrap) signals.push({ code: 'qty_mismatch', text: `Quantity mismatch ${r.qtyIn} → ${r.qtyOut} + scrap ${r.qtyScrap} (${where})` });
    if (r.commingled) signals.push({ code: 'commingled', text: `Different LOTs mixed in one container (${where})` });
    // 같은 LOT을 나눠 처리했는데 조건이 다르면 신호 (사이클 번호는 빼고 비교)
    const strip = (s) => String(s ?? '').replace(/cycle\s*\S+/i, '').trim();
    const siblings = ds.records.filter((x) => x.process === process && x.lot === r.lot && x.id !== r.id);
    if (siblings.some((x) => x.processCond && r.processCond && strip(x.processCond) !== strip(r.processCond))) {
      signals.push({ code: 'cond_diff', text: `Split batches of ${r.lot} ran with different conditions` });
    }
  }
  // MES 출고 수량과 업체 입고 수량이 다르면 기록 누락 의심
  for (const lot of new Set(recs.map((r) => r.lot))) {
    const mes = ds.outsourcing.find((o) => o.lot === lot && o.process === process);
    const vendorIn = ds.records.filter((r) => r.lot === lot && r.process === process).reduce((s, r) => s + r.qtyIn, 0);
    if (mes && mes.qtyOut !== vendorIn) signals.push({ code: 'record_missing', text: `${lot}: MES sent ${mes.qtyOut}, vendor records show ${vendorIn}` });
  }
  return signals;
}

export function findCauseCandidates(ds, { symptom, defectiveBoxes = [], goodBoxes = [] }) {
  const suspectProcs = ds.symptomMap[symptom] ?? ds.config.processes.map((p) => p.id); // A
  const defects = defectiveBoxes.map((b) => backtrace(ds, b));
  const goods = goodBoxes.map((b) => backtrace(ds, b));
  const label = (id) => ds.config.processes.find((p) => p.id === id)?.label ?? id;

  const cands = new Map();
  const touch = (process, batch) => {
    const k = `${process}|${batch}`;
    if (!cands.has(k)) cands.set(k, { process, processLabel: label(process), batch, score: 0, defectHits: 0, possibleHits: 0, goodHits: 0, reasons: [] });
    return cands.get(k);
  };
  // B. 공통 배치
  for (const d of defects) {
    for (const s of d.steps) {
      if (!suspectProcs.includes(s.process)) continue;
      for (const b of s.batches) {
        const c = touch(s.process, b);
        if (s.certain) c.defectHits++; else c.possibleHits++;
      }
    }
  }
  for (const g of goods) {
    for (const s of g.steps) for (const b of s.batches) if (cands.has(`${s.process}|${b}`)) cands.get(`${s.process}|${b}`).goodHits++;
  }
  const n = defects.length;
  for (const c of cands.values()) {
    c.score += 2;
    c.reasons.push({ type: 'symptom', text: `${label(c.process)} can cause "${symptom}"` });
    const hits = c.defectHits + c.possibleHits;
    c.score += c.defectHits * 3 + c.possibleHits * 1.5;
    if (n >= 2 && hits === n) c.reasons.push({ type: 'common', text: `Passed by all ${n} defective boxes` + (c.possibleHits ? ` (${c.possibleHits} via rejoined batch)` : '') });
    else c.reasons.push({ type: 'common', text: `Passed by ${hits} of ${n} defective boxes` });
    if (c.goodHits) { c.score -= c.goodHits * 2; c.reasons.push({ type: 'good', text: `Also passed by ${c.goodHits} good box(es)` }); }
    // C. 이상 신호
    for (const s of anomalySignals(ds, c.process, c.batch)) { c.score += 1; c.reasons.push({ type: 'signal', text: s.text }); }
  }
  return {
    symptom,
    suspectProcesses: suspectProcs,
    backtraces: { defects, goods },
    candidates: [...cands.values()].sort((a, b) => b.score - a.score),
  };
}
