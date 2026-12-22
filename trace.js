// ② 영향 범위 (순추적) + ③ 추적 불확실 분류
// 확정된 원인 배치에서 출발해 → 다음 외주 공정 → 우리 공장 → 출하 상자까지 따라가요.
import { refOf, rowsReceiving, SPECIAL } from './model.js';

// 분류 4가지 (기획서 6장 ③)
export const CLASS = {
  PRECISE: 'precise', // 초록: 하위배치 번호가 끝까지 이어짐
  PRECISION_LOSS: 'precision_loss', // 주황: 다시 합쳐져서 골라낼 수 없음 (ISO 허용)
  COMMINGLED: 'commingled', // 빨강: 서로 다른 LOT 혼합 의심 (ISO 5.3)
  BROKEN: 'broken', // 회색 점선: 번호 누락·수량 불일치 → 행방 모름
};

const worse = (a, b) => {
  const rank = [CLASS.PRECISE, CLASS.PRECISION_LOSS, CLASS.COMMINGLED, CLASS.BROKEN];
  return rank.indexOf(a) >= rank.indexOf(b) ? a : b;
};

export function forwardTrace(ds, cause) {
  const order = ds.config.processes.map((p) => p.id);
  const startIdx = order.indexOf(cause.process);
  if (startIdx < 0) throw new Error(`Unknown process: ${cause.process}`);

  const lines = []; // 위치별 결과 한 줄씩
  const warnings = [];
  const nodes = new Map(); // 그래프용
  const edges = [];
  let precisionLossExtra = 0;

  const addNode = (rec, cls) => {
    const prev = nodes.get(rec.id);
    nodes.set(rec.id, {
      id: rec.id,
      process: rec.process,
      lot: rec.lot,
      label: rec.outBasket ? `${rec.outBatch} / ${rec.outBasket}` : rec.outBatch,
      qty: rec.qtyIn,
      cls: prev ? worse(prev.cls, cls) : cls,
    });
  };
  const addLine = (line) => {
    if (line.qty <= 0) return;
    const nodeId = `LOC:${line.locationType}:${line.location}:${line.lot}:${line.ref ?? ''}`;
    nodes.set(nodeId, { id: nodeId, process: 'location', lot: line.lot, label: line.location, qty: line.qty, cls: line.cls });
    if (line.from) edges.push({ from: line.from, to: nodeId, qty: line.qty, cls: line.cls });
    lines.push(line);
  };

  // 한 기록을 지난 뒤 남는 흐름 만들기 (수량 차이, 업체 보관 처리)
  const afterRecord = (rec, cls) => {
    const lost = rec.qtyIn - rec.qtyOut - rec.qtyScrap;
    const hold = rec.sentTo === SPECIAL.VENDOR_HOLD;
    if (rec.qtyScrap > 0) {
      addLine({ location: `Scrapped at ${rec.vendor}`, locationType: 'scrap', lot: rec.lot, ref: refOf(rec), qty: rec.qtyScrap, cls, from: rec.id, reason: 'vendor scrap record' });
    }
    if (hold) {
      addLine({ location: rec.vendor, locationType: 'vendor', lot: rec.lot, ref: refOf(rec), qty: rec.qtyIn - rec.qtyScrap, cls, from: rec.id, reason: 'held at vendor' });
      return null;
    }
    if (lost > 0) {
      addLine({ location: 'Unknown', locationType: 'unknown', lot: rec.lot, ref: refOf(rec), qty: lost, cls: CLASS.BROKEN, from: rec.id, reason: `qty_in ${rec.qtyIn} ≠ qty_out ${rec.qtyOut} + scrap ${rec.qtyScrap} at ${rec.outBatch}` });
      warnings.push({ code: 'qty_mismatch', recordId: rec.id, qty: lost, message: `${rec.vendor} ${rec.outBatch}${rec.outBasket ? ' ' + rec.outBasket : ''}: ${lost} pcs missing` });
    }
    return { lot: rec.lot, ref: refOf(rec), qty: rec.qtyOut, cls, sentTo: rec.sentTo, from: rec.id };
  };

  // 출발점: 원인 배치를 거친 기록들
  const startRecs = ds.records.filter((r) => r.process === cause.process && r.outBatch === cause.batch);
  if (startRecs.length === 0) throw new Error(`No records for ${cause.process} ${cause.batch}`);
  const riskQty = startRecs.reduce((s, r) => s + r.qtyOut, 0);
  const visited = new Set();
  let flows = [];
  for (const rec of startRecs) {
    visited.add(rec.id);
    const cls = rec.commingled ? CLASS.COMMINGLED : CLASS.PRECISE;
    if (rec.commingled) warnings.push({ code: 'commingled', recordId: rec.id, message: `${rec.outBatch}: different LOTs mixed in one container (ISO 16426 5.3)` });
    addNode(rec, cls);
    const f = afterRecord(rec, cls);
    if (f) flows.push(f);
  }

  // 다음 공정들
  for (let i = startIdx + 1; i < order.length; i++) {
    const proc = order[i];
    // 1단계: 각 기록에 위험 수량이 얼마나 들어갔는지 모으기
    const feed = new Map(); // recId → { rec, qty, cls, from[] }
    const next = [];
    for (const f of flows) {
      if (f.sentTo === SPECIAL.OUR_PLANT) { next.push(f); continue; }
      const matches = rowsReceiving(ds.records, proc, f.lot, f.ref);
      if (matches.length === 0) {
        addLine({ location: 'Unknown', locationType: 'unknown', lot: f.lot, ref: f.ref, qty: f.qty, cls: CLASS.BROKEN, from: f.from, reason: `no ${proc} record received ${f.lot} ${f.ref}` });
        warnings.push({ code: 'broken_link', message: `${f.lot} ${f.ref}: no ${proc} record links to it`, qty: f.qty });
        continue;
      }
      const single = matches.filter((m) => m.inSubs.length <= 1);
      const matchedIn = single.reduce((s, m) => s + m.qtyIn, 0);
      const multi = matches.filter((m) => m.inSubs.length > 1);
      const flowShareToMulti = Math.max(0, f.qty - matchedIn);
      if (multi.length === 0 && matchedIn < f.qty) {
        addLine({ location: 'Unknown', locationType: 'unknown', lot: f.lot, ref: f.ref, qty: f.qty - matchedIn, cls: CLASS.BROKEN, from: f.from, reason: `${proc} received only ${matchedIn} of ${f.qty}` });
      }
      for (const m of single) {
        const e = feed.get(m.id) ?? { rec: m, qty: 0, cls: f.cls, from: [] };
        e.qty += m.qtyIn; e.cls = worse(e.cls, f.cls); e.from.push(f.from);
        feed.set(m.id, e);
      }
      for (const m of multi) {
        const e = feed.get(m.id) ?? { rec: m, qty: 0, cls: f.cls, from: [] };
        e.qty += flowShareToMulti / multi.length; e.cls = worse(e.cls, f.cls); e.from.push(f.from);
        feed.set(m.id, e);
      }
    }
    // 2단계: 기록마다 분류하고 다음 흐름 만들기
    for (const { rec, qty, cls: inCls, from } of feed.values()) {
      if (visited.has(rec.id)) continue;
      visited.add(rec.id);
      let cls = inCls;
      if (rec.inSubs.length > 1 || rec.reassembledFrom.length > 1) {
        cls = worse(cls, CLASS.PRECISION_LOSS);
        const extra = Math.max(0, rec.qtyIn - qty);
        precisionLossExtra += extra;
        warnings.push({ code: 'precision_loss', recordId: rec.id, qty: extra, message: `${rec.outBatch}: ${rec.inSubs.join('+')} were rejoined, so ${extra} extra pcs must be checked` });
      }
      if (rec.commingled) {
        cls = worse(cls, CLASS.COMMINGLED);
        warnings.push({ code: 'commingled', recordId: rec.id, message: `${rec.outBatch}: different LOTs mixed in one container (ISO 16426 5.3)` });
      }
      addNode(rec, cls);
      for (const src of from) edges.push({ from: src, to: rec.id, qty: rec.qtyIn, cls });
      const f = afterRecord(rec, cls);
      if (f) next.push(f);
    }
    flows = next;
  }

  // 우리 공장 도착 → 출하 상자 / 창고
  const atPlant = new Map();
  for (const f of flows) {
    if (f.sentTo !== SPECIAL.OUR_PLANT) {
      addLine({ location: 'Unknown', locationType: 'unknown', lot: f.lot, ref: f.ref, qty: f.qty, cls: CLASS.BROKEN, from: f.from, reason: `sent to "${f.sentTo}" with no further record` });
      continue;
    }
    const key = `${f.lot}|${f.ref}`;
    const e = atPlant.get(key) ?? { lot: f.lot, ref: f.ref, qty: 0, cls: f.cls, from: f.from };
    e.qty += f.qty; e.cls = worse(e.cls, f.cls);
    atPlant.set(key, e);
  }
  for (const p of atPlant.values()) {
    let left = p.qty;
    for (const s of ds.shipments.filter((x) => x.lot === p.lot && x.sub === p.ref)) {
      const q = Math.min(s.qty, left);
      left -= q;
      addLine({ location: s.customer, locationType: 'customer', lot: p.lot, ref: p.ref, qty: q, cls: p.cls, from: p.from, box: s.box, reason: `shipped in ${s.box}` });
    }
    addLine({ location: 'Our warehouse', locationType: 'warehouse', lot: p.lot, ref: p.ref, qty: left, cls: p.cls, from: p.from, reason: 'returned, not shipped' });
  }

  const suspectQty = sum(lines);
  const unknownQty = sum(lines.filter((l) => l.locationType === 'unknown'));
  return {
    cause,
    riskQty,
    suspectQty,
    precisionLossExtra,
    unknownQty,
    traceRate: suspectQty ? (suspectQty - unknownQty) / suspectQty : 1,
    lines,
    byLocation: groupBy(lines, (l) => l.location),
    byClass: groupBy(lines, (l) => l.cls),
    riskByLot: groupBy(startRecs.map((r) => ({ qty: r.qtyOut, lot: r.lot })), (r) => r.lot),
    warnings,
    graph: { nodes: [...nodes.values()], edges },
  };
}

// 함정 비교: "LOT 전체를 확인하는 기존 방식"이 실제로 위험 제품을 얼마나 잡는지
export function compareLotMethod(ds, trace, checkedLots) {
  const checkedQty = ds.lots.filter((l) => checkedLots.includes(l.lot)).reduce((s, l) => s + l.qty, 0);
  const caught = checkedLots.reduce((s, lot) => s + (trace.riskByLot[lot] ?? 0), 0);
  return {
    checkedLots,
    checkedQty,
    caughtRisk: caught,
    missedRisk: trace.riskQty - caught,
    unnecessaryChecks: checkedQty - caught,
    actualRate: trace.riskQty ? caught / trace.riskQty : 1,
  };
}

const sum = (arr) => arr.reduce((s, x) => s + x.qty, 0);
function groupBy(arr, keyFn) {
  const out = {};
  for (const x of arr) out[keyFn(x)] = (out[keyFn(x)] ?? 0) + x.qty;
  return out;
}
