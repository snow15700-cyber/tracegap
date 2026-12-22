// Exact destination names, not transition labels or partial regexes.
const norm = x => String(x ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
const phases = {
  receipt: { name: '신규 접수', category: 'new', aliases: ['신규 접수','new intake','received'], legacy: ['할 일','to do'] },
  prepare: { name: '조치 준비', category: 'new', aliases: ['조치 준비','action preparation','prepare actions'], legacy: ['분석 중','analyzing','analysis'] },
  active: { name: '조치·검증', category: 'indeterminate', aliases: ['조치·검증','조치 · 검증','action & verification','actions & verification'], legacy: ['조치 중','in action','containment','진행 중','in progress'] },
};
const group = s => s?.statusCategory?.key ?? s?.category;
export function matchesPhase(status, phase, legacy = false) {
  const p = phases[phase];
  if (!p || !status || group(status) === 'done') return false;
  if (p.aliases.includes(norm(status.name))) return group(status) === p.category;
  return legacy && p.legacy.includes(norm(status.name)) && (group(status) === p.category || (phase === 'prepare' && group(status) === 'indeterminate'));
}
export function phaseTransition(current, transitions, phase) {
  if (group(current) === 'done') return { blocked: true };
  // Do not pull an already active case back to its preparation state.
  if (phase === 'prepare' && matchesPhase(current, 'active', false)) return { blocked: true };
  if (matchesPhase(current, phase)) return { already: true };
  const exact = transitions.find(t => matchesPhase(t.to, phase));
  if (exact) return { transition: exact, legacy: false };
  if (matchesPhase(current, phase, true)) return { already: true, legacy: true };
  const old = transitions.find(t => matchesPhase(t.to, phase, true));
  return old ? { transition: old, legacy: true } : {};
}
export function phaseName(phase) { return phases[phase]?.name ?? phase; }
export function actionStage(state, category) {
  if (category === 'done') return 'closed';
  if (!state?.cause) return 'awaiting';
  if (!state.tasks?.length || !state.tasks.every(t => t.jiraKey)) return 'preparing';
  return state.closure?.ok && !state.inputChanged ? 'ready' : 'progress';
}
