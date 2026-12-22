// Project role API returns user and group actors. Only directly added, active human accounts
// are eligible; product-wide/open-access groups are NOT treated as explicitly added members.
export const projectKeyValid = key => typeof key === 'string' && /^[A-Za-z][A-Za-z0-9_]{0,79}$/.test(key);
export function roleIds(roleMap) {
  if (!roleMap || typeof roleMap !== 'object' || Array.isArray(roleMap)) throw Error('Unexpected Jira space roles response.');
  const entries = Object.values(roleMap);
  const ids = entries.map(value => typeof value === 'string' ? value.match(/\/role\/(\d+)\/?$/)?.[1] : null);
  if (ids.some(id => !id)) throw Error('Unexpected Jira space role URL.');
  return [...new Set(ids)];
}
export function collectActors(roles) {
  const ids = new Set();
  let groups = 0;
  for (const role of roles) {
    if (!Array.isArray(role?.actors)) throw Error('Jira did not return the space role member list.');
    for (const actor of role.actors) {
      if (actor.type === 'atlassian-group-role-actor' || actor.actorGroup) { groups++; continue; }
      if (actor.actorUser?.accountId && typeof actor.actorUser.accountId === 'string') ids.add(actor.actorUser.accountId);
    }
  }
  return { ids: [...ids], groups };
}
export function eligibleMembers(users, ids) {
  const allowed = new Set(ids);
  const people = new Map();
  for (const u of users) {
    if (allowed.has(u?.accountId) && u.active === true && u.accountType === 'atlassian' && typeof u.displayName === 'string' && u.displayName.trim() && !/(?:^|[-_\s])bot(?:$|[-_\s])|^OneAtlassian Bitbucket$/i.test(u.displayName)) {
      people.set(u.accountId, { accountId: u.accountId, displayName: u.displayName });
    }
  }
  return [...people.values()].sort((a,b) => a.displayName.localeCompare(b.displayName));
}
export function validateOwners(roles, users, keys) {
  if (!roles || typeof roles !== 'object' || Array.isArray(roles)) throw Error('Invalid owner settings.');
  const byId = new Map(users.map(u => [u.accountId, u]));
  return Object.fromEntries(keys.map(key => {
    if (!Object.hasOwn(roles,key)) throw Error('All owner roles must be provided.');
    const chosen = roles[key];
    if (chosen == null) return [key,null];
    const valid = byId.get(chosen.accountId);
    if (!valid) throw Error('A selected owner is not an active, directly registered space member. Refresh and choose again.');
    return [key,valid];
  }));
}
export function scopeRoles(raw, spaceKey) {
  if (spaceKey && raw?._spaceKey && raw._spaceKey !== spaceKey) return {};
  return Object.fromEntries(['sales','quality','purchasing'].filter(k => Object.hasOwn(raw ?? {},k)).map(k => [k,raw[k]]));
}
