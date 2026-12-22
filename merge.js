// 업체 기록 합치기: 새로 올린 줄을 저장된 목록에 덧붙여요.
// 같은 기록(업체·공정·LOT·받은 하위배치·배치·바스켓·보낸 곳이 같음)이 이미 있으면
//  - 내용까지 똑같으면 건너뛰고 (unchanged)
//  - 내용이 다르면 새 줄로 바꿔요 (updated: 업체가 고쳐서 다시 보낸 경우)
const KEY_COLS = ['vendor', 'process', 'in_lot', 'in_sub_batch', 'out_batch', 'out_basket', 'sent_to'];
const clean = (v) => String(v ?? '').trim();

export const recordKey = (r) => KEY_COLS.map((c) => clean(r[c]).toLowerCase()).join('|');
const sameContent = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => clean(a[k]) === clean(b[k]));

// 돌려주는 값: rows = 합친 목록, origin[i] = 올린 파일의 줄 번호 (저장돼 있던 줄이면 null)
export function mergeVendorRecords(existing, incoming) {
  const rows = [...(existing ?? [])];
  const origin = rows.map(() => null);
  const index = new Map(rows.map((r, i) => [recordKey(r), i]));
  const counts = { added: 0, updated: 0, unchanged: 0 };
  incoming.forEach((r, i) => {
    const fileRow = i + 2; // 엑셀에서 보이는 줄 번호
    const k = recordKey(r);
    const at = index.get(k);
    if (at == null) {
      index.set(k, rows.length); rows.push(r); origin.push(fileRow); counts.added++;
    } else if (sameContent(rows[at], r)) {
      counts.unchanged++;
    } else {
      rows[at] = r; origin[at] = fileRow; counts.updated++;
    }
  });
  return { rows, origin, counts };
}
