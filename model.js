// 업체 기록 한 줄을 계산하기 쉬운 모양으로 바꿔요.
const num = (v) => (v === '' || v == null ? 0 : Number(String(v).replace(/,/g, '')));

export function normalizeVendorRecords(rows) {
  return rows.map((r, i) => ({
    id: `R${i + 1}`,
    vendor: r.vendor,
    process: r.process,
    lot: r.in_lot,
    inSubs: splitSubs(r.in_sub_batch),
    outBatch: r.out_batch,
    outBasket: r.out_basket,
    qtyIn: num(r.qty_in),
    qtyOut: num(r.qty_out),
    qtyScrap: num(r.qty_scrap),
    sentTo: r.sent_to,
    date: r.date,
    processCond: r.process_cond,
    reassembledFrom: splitSubs(r.reassembled_from),
    commingled: String(r.commingled).toUpperCase() === 'Y',
    inspection: r.inspection,
    note: r.note,
  }));
}

export function normalizeShipments(rows) {
  return rows.map((r) => ({ box: r.box, lot: r.lot, sub: r.sub_batch, customer: r.customer, qty: num(r.qty), date: r.ship_date }));
}

export function normalizeOutsourcing(rows) {
  return rows.map((r) => ({ lot: r.lot, process: r.process, vendor: r.vendor, qtyOut: num(r.qty_out), qtyIn: num(r.qty_in) }));
}

export function normalizeLots(rows) {
  return rows.map((r) => ({ lot: r.lot, partNo: r.part_no, heatNo: r.heat_no, qty: num(r.qty_produced) }));
}

// "BK-02+BK-04" → ["BK-02", "BK-04"]
export function splitSubs(v) {
  return String(v ?? '').split('+').map((s) => s.trim()).filter(Boolean);
}

// 다음 공정이 이 기록을 부를 때 쓰는 번호: 바스켓 번호가 있으면 바스켓, 없으면 배치 번호
export const refOf = (rec) => rec.outBasket || rec.outBatch;

export const SPECIAL = { OUR_PLANT: 'OUR_PLANT', VENDOR_HOLD: 'VENDOR_HOLD' };

// 같은 LOT, 같은 공정에서 이 하위배치 번호를 받은 기록들
export function rowsReceiving(records, process, lot, ref) {
  return records.filter((r) => r.process === process && r.lot === lot && r.inSubs.includes(ref));
}

// 첫 공정은 in_sub_batch가 비어 있어요 (LOT 통째로 받음)
export function rowsOfFirstProcess(records, process, lot) {
  return records.filter((r) => r.process === process && r.lot === lot);
}

// 모든 입력 파일을 한 번에 정리
export function buildDataset(raw) {
  return {
    lots: normalizeLots(raw.lots ?? []),
    outsourcing: normalizeOutsourcing(raw.outsourcing ?? []),
    shipments: normalizeShipments(raw.shipments ?? []),
    records: normalizeVendorRecords(raw.vendorRecords ?? []),
    symptomMap: raw.symptomMap ?? {},
    config: raw.processConfig,
  };
}
