// LOT 관계도: 공정별로 세로 줄을 세우고, 기록(배치)을 상자로, 흐름을 선으로 그려요.
// 색 4가지: 초록 정밀 / 주황 정밀도 손실 / 빨강 혼합 의심 / 회색 점선 연결 끊김
import { n } from './format.js';

const COLS = ['heat_treat', 'plating', 'sorting', 'location'];
const COL_TITLE = { heat_treat: 'Heat treatment', plating: 'Plating', sorting: 'Sorting', location: 'Where now' };
const W = 170, H = 46, GAP_X = 60, GAP_Y = 16, TOP = 30;

export default function LotGraph({ graph }) {
  if (!graph?.nodes?.length) return null;
  const pos = {};
  const rows = {};
  for (const node of graph.nodes) {
    const c = COLS.indexOf(node.process);
    const col = c < 0 ? 3 : c;
    rows[col] = (rows[col] ?? 0) + 1;
    pos[node.id] = { x: col * (W + GAP_X), y: TOP + (rows[col] - 1) * (H + GAP_Y) };
  }
  const width = COLS.length * (W + GAP_X);
  const height = TOP + Math.max(...Object.values(rows)) * (H + GAP_Y);
  return (
    <svg className="graph" viewBox={`0 0 ${width} ${height}`} width="100%" role="img" aria-label="LOT relationship graph">
      {COLS.map((c, i) => (
        <text key={c} x={i * (W + GAP_X)} y={16} className="graph-col">{COL_TITLE[c]}</text>
      ))}
      {graph.edges.map((e, i) => {
        const a = pos[e.from], b = pos[e.to];
        if (!a || !b) return null;
        return (
          <path key={i} className={`edge edge-${e.cls}`}
            d={`M${a.x + W},${a.y + H / 2} C${a.x + W + GAP_X / 2},${a.y + H / 2} ${b.x - GAP_X / 2},${b.y + H / 2} ${b.x},${b.y + H / 2}`} />
        );
      })}
      {graph.nodes.map((node) => {
        const p = pos[node.id];
        return (
          <g key={node.id} transform={`translate(${p.x},${p.y})`}>
            <rect width={W} height={H} rx="6" className={`node node-${node.cls}`} />
            <text x="8" y="18" className="node-title">{node.label}</text>
            <text x="8" y="36" className="node-sub">{node.lot} · {n(node.qty)} pcs</text>
          </g>
        );
      })}
    </svg>
  );
}
