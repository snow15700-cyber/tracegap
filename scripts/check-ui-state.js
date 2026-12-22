import assert from 'node:assert/strict';
import { caseStage, filterMemberOptions, sameOwners } from '../static/app/src/ui-state.js';
const analyzed = { analyzedAt: 'now', candidates: [{batch: 'HT-101'}], mesCheck: {ok: true} };
const confirmed = {...analyzed, cause: {batch: 'HT-101'}};
const checks = [
  [null, null, '', 'Awaiting input'],
  [null, null, 'analyze', 'Analyzing…'],
  [analyzed, {name: '분석 중', category: 'indeterminate'}, '', 'Awaiting confirmation'],
  [{...analyzed, candidates: []}, null, '', 'No candidate found'],
  [{...analyzed, inputChanged: true}, null, '', 'Review evidence'],
  [{mesCheck: {ok: false}}, null, '', 'Check MES files'],
  [{inputChanged: true}, null, '', 'Awaiting input'],
  [{inputChanged: true, issueInput: {symptom:'fracture', defectiveBoxes:['BOX-1']}}, null, '', 'Check inputs and files'],
  [confirmed, null, '', 'Ready to start actions'],
  [{...confirmed, tasks: [{jiraKey:'DEMO-1',done:true},{jiraKey:'DEMO-2',done:false}]}, null, '', 'Actions in progress'],
  [{...confirmed, tasks:[{jiraKey:'DEMO-2',done:true}], closure:{ok:true}}, null, '', 'Ready to close'],
  [confirmed, {category:'done'}, '', 'Closed'],
];
for (const [state,status,busy,want] of checks) assert.equal(caseStage(state,status,busy),want);
const a = {accountId:'a',displayName:'Alice'}, b = {accountId:'b',displayName:'Bob'};
assert.deepEqual(filterMemberOptions([],a),[]);
assert.deepEqual(filterMemberOptions([b,a],a,'bob'),[b,a]);
assert.deepEqual(filterMemberOptions([b],null),[b]);
assert.equal(sameOwners({sales:a},{sales:{...a,displayName:'Updated'}},['sales','purchasing']),true);
assert.equal(sameOwners({sales:a},{sales:b},['sales']),false);
assert.equal(sameOwners({quality:null},{},['quality']),true);
console.log('PASS: 18 UI-state checks (case stages and saved owner options/readback)');
