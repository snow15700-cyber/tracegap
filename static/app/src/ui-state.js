// Presentation-only states. Jira workflow categories and closure checks remain authoritative.
export function caseStage(state, status, busy = '') {
  const created = (state?.tasks ?? []).filter(t => t.jiraKey);
  if (status?.category === 'done') return 'Closed';
  if (busy === 'analyze') return 'Analyzing…';
  if (state?.inputChanged && (state?.analyzedAt || state?.cause)) return 'Review evidence';
  if (state?.mesCheck && !state.mesCheck.ok) return 'Check MES files';
  if (state?.cause && created.length && created.length === state.tasks.length && state?.closure?.ok) return 'Ready to close';
  if (state?.cause && created.length === state.tasks?.length && created.length) return 'Actions in progress';
  if (state?.cause) return 'Ready to start actions';
  if (state?.inputChanged && state?.issueInput?.symptom && state?.issueInput?.defectiveBoxes?.length) return 'Check inputs and files';
  if (state?.analyzedAt) return state?.candidates?.length ? 'Awaiting confirmation' : 'No candidate found';
  return 'Awaiting input';
}

// Search filters only the actual member list; stale saved users are never selectable.
export function filterMemberOptions(users, saved, query = '') {
  const q=query.trim().toLowerCase();
  return (users??[]).filter(u=>u.accountId===saved?.accountId||u.displayName.toLowerCase().includes(q));
}

export function sameOwners(before, after, keys) {
  return keys.every(key => (before?.[key]?.accountId ?? '') === (after?.[key]?.accountId ?? ''));
}
