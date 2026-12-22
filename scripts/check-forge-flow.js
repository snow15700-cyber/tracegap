// Real Forge resolver/backend functions with local in-memory Jira and KVS doubles.
// No network, credentials, remote effects, or package installations.
import assert from 'node:assert/strict';
import { mock } from 'node:test';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {loadRawFromDir} from './load-sample.js';
const store=new Map(), defs=new Map(), requests=[], created=[], childFields=new Map();
const sampleDir=new URL('../data/sample/',import.meta.url);
const raw=loadRawFromDir(fileURLToPath(sampleDir));
const status=(name,key)=>({name,statusCategory:{key}});
const receipt=status('신규 접수','new'), prepare=status('조치 준비','new'), active=status('조치·검증','indeterminate'), closed=status('종결','done');
let parentStatus=receipt, denyRoles=false, denyTransition=false, denyCreate=false, failAfterOne=false, uncertainCreate=false, denyVerification=false, counter=0;
let directMembers=['a','b','bot'];
const types=[{id:'1',name:'Outsourced defect case',subtask:false,hierarchyLevel:0},{id:'2',name:'Subtask',subtask:true,hierarchyLevel:-1},{id:'3',name:'Vendor corrective action',subtask:false,hierarchyLevel:0}];
const files=['mes_lots','mes_outsourcing','mes_shipments'].map((f,i)=>({id:String(i+1),filename:f+'.csv',size:100,text:readFileSync(new URL(f+'.csv',sampleDir),'utf8')}));
const fields=()=>({project:{id:'10000',key:'DEMO'},issuetype:types[0],status:parentStatus,attachment:files.map(({text,...f})=>f),sym:'fracture',def:'BOX-001, BOX-005',good:'BOX-009',cause:null,suspect:null,unverified:null,rate:null,issuelinks:[]});
const names={sym:'Symptom',def:'Defective boxes',good:'Good boxes',cause:'Cause batch',suspect:'Suspect qty',unverified:'Unverified qty',rate:'Trace rate (%)'};
const res=(body,status=200)=>({ok:status>=200&&status<300,status,json:async()=>structuredClone(body),text:async()=>String(body)});
const request=async(mode,url,opts={})=>{
 const u=new URL(url,'https://mock.invalid'), path=u.pathname, method=opts.method??'GET';
 requests.push({mode,path,method,body:opts.body?JSON.parse(opts.body):null});
 if(path==='/rest/api/3/project/search'){assert.equal(mode,'user');return res({values:[{key:'DEMO',name:'Quality Cases'}],isLast:true});}
 if(path==='/rest/api/3/project/DEMO'){assert.equal(mode,'user');return res({id:'10000',key:'DEMO',name:'Quality Cases'});}
 if(path==='/rest/api/3/issuetype/project')return res(types);
 if(path==='/rest/api/3/project/DEMO/role'){assert.equal(mode,'user');return denyRoles?res({},403):res({Admin:'https://mock.invalid/rest/api/3/project/DEMO/role/10',Member:'https://mock.invalid/rest/api/3/project/DEMO/role/11'});}
 if(path.endsWith('/role/10'))return res({actors:[...directMembers.map(accountId=>({type:'atlassian-user-role-actor',actorUser:{accountId}})),{type:'atlassian-group-role-actor',actorGroup:{name:'all-site-users'}}]});
 if(path.endsWith('/role/11'))return res({actors:[{type:'atlassian-user-role-actor',actorUser:{accountId:'a'}}]});
 if(path==='/rest/api/3/user'){assert.equal(mode,'user');const id=u.searchParams.get('accountId');return res({accountId:id,displayName:id==='a'?'Alice':id==='b'?'Bob':'automation-bot',active:true,accountType:'atlassian'});}
 if(path==='/rest/api/3/issue/DEMO-1/transitions'){
   if(method==='GET')return res({transitions:[{id:'1',to:receipt},{id:'2',to:prepare},{id:'3',to:active},{id:'4',to:closed}]});
   const id=JSON.parse(opts.body).transition.id;
   if(denyTransition)return res({errorMessages:['blocked']},400);
   if(id==='4'){const r=await validator({issue:{key:'DEMO-1'}});if(!r.result)return res({errorMessages:[r.errorMessage]},400);}
   parentStatus={1:receipt,2:prepare,3:active,4:closed}[id];return res(null,204);
 }
 if(path==='/rest/api/3/issue/DEMO-1'&&method==='GET')return res({key:'DEMO-1',fields:fields(),names});
 if(path==='/rest/api/3/issue/DEMO-1'&&method==='PUT')return res(null,204);
 if(path.startsWith('/rest/api/3/issue/DEMO-1/comment'))return res({id:'c1'},201);
 if(path.startsWith('/rest/api/3/attachment/content/'))return res(files.find(f=>f.id===path.split('/').at(-1)).text);
 if(path==='/rest/api/3/search/jql')return res({issues:[]});
 if(path==='/rest/api/3/issue'&&method==='POST'){
   if(uncertainCreate)throw new Error('mock timeout');
   if(denyCreate || (failAfterOne&&created.length===1))return res({errors:{summary:'mock rejected'}},400);
   const body=JSON.parse(opts.body);
   if(denyVerification && body.fields.summary.startsWith('[Verification]')) return res({errors:{summary:'mock verification rejected'}},400);
   const key='DEMO-'+(++counter+10);created.push({key,body});
   childFields.set(key,{status:status('할 일','new'),attachment:[],issuelinks:[]});return res({key},201);
 }
 if(path==='/rest/api/3/issueLinkType')return res({issueLinkTypes:[{name:'Relates'}]});
 if(path==='/rest/api/3/issueLink')return res(null,201);
 if(path.startsWith('/rest/api/3/issue/')&&method==='GET'){
   const key=path.split('/').at(-1);if(childFields.has(key))return res({fields:childFields.get(key)});
 }
 throw Error('Unmocked endpoint: '+method+' '+path);
};
const api={asUser:()=>({requestJira:(...a)=>request('user',...a)}),asApp:()=>({requestJira:(...a)=>request('app',...a)})};
const route=(parts,...values)=>parts.reduce((out,p,i)=>out+p+(i<values.length?encodeURIComponent(values[i]):''),'');
mock.module('@forge/api',{defaultExport:api,namedExports:{route}});
mock.module('@forge/kvs',{namedExports:{kvs:{get:async k=>structuredClone(store.get(k)),set:async(k,v,o)=>{if(o?.keyPolicy==='FAIL_IF_EXISTS'&&store.has(k))throw Error('mock key conflict');store.set(k,structuredClone(v));},delete:async k=>store.delete(k)}}});
class Resolver{define(k,fn){defs.set(k,fn);}getDefinitions(){return defs;}}
mock.module('@forge/resolver',{defaultExport:Resolver});
await import('../src/resolvers.js');
const {validate:validator}=await import('../src/validator.js');
const {createCorrectiveAction}=await import('../src/followup.js');
const {onIssueEvent}=await import('../src/trigger.js');
const {getRoles, saveRaw, getCase, saveCase}=await import('../src/storage.js');
const {moveCaseToPhase}=await import('../src/jira.js');
await saveRaw(raw);
const context={extension:{issue:{key:'DEMO-1'}},accountId:'a'};
const call=(key,payload={})=>defs.get(key)({payload,context});
let count=0;
const test=async(name,fn)=>{await fn();count++;console.log('PASS',name)};
await test('Settings lists visible space and actual direct members, excluding bot and site group',async()=>{
 const s=await call('getRoleSettings');assert.equal(s.spaceKey,'DEMO');
 const r=await call('getRoleSettings',{spaceKey:'DEMO'});assert.deepEqual(r.users.map(u=>u.accountId),['a','b']);assert.equal(r.groupActors,1);
 assert.equal(requests.some(r=>r.path.includes('/users/search')),false);
});
await test('Member name search/list selection saves real account and readback',async()=>{
 await call('saveRoleSettings',{spaceKey:'DEMO',roles:{sales:{accountId:'a',displayName:'fake'},quality:{accountId:'b'},purchasing:{accountId:'a'}}});
 const r=await call('getRoleSettings',{spaceKey:'DEMO'});assert.equal(r.roles.sales.displayName,'Alice');assert.equal(r.roles.quality.displayName,'Bob');
 assert.deepEqual(await getRoles('OTHER'),{});
});
await test('Removed member and permission denial fail without overwriting stored settings',async()=>{
 const old=structuredClone(store.get('settings:roles'));directMembers=['a','bot'];
 await assert.rejects(call('saveRoleSettings',{spaceKey:'DEMO',roles:{sales:null,quality:{accountId:'b'},purchasing:null}}),/not an active/);
 denyRoles=true;await assert.rejects(call('getRoleSettings',{spaceKey:'DEMO'}),/403/);denyRoles=false;directMembers=['a','b','bot'];
 assert.deepEqual(store.get('settings:roles'),old);
});
await test('Real analysis: HT-101 selected; moves to preparation, no actions',async()=>{
 const r=await call('analyzeFromIssue');assert.equal(r.ok,true);assert.equal(r.state.candidates[0].batch,'HT-101');assert.equal(parentStatus.name,'조치 준비');assert.equal(created.length,0);
});
await test('Failed transition retains analysis and returns explicit warning',async()=>{
 parentStatus=receipt;denyTransition=true;
 const r=await call('analyzeFromIssue');assert.equal(r.ok,true);assert.ok(r.workflow.warning);assert.equal(parentStatus.name,'신규 접수');assert.equal(r.state.candidates[0].batch,'HT-101');
 denyTransition=false;await call('analyzeFromIssue');assert.equal(parentStatus.name,'조치 준비');
});
await test('Confirmation computes 14,000 and remains in preparation',async()=>{
 const r=await call('confirmCause',{process:'heat_treat',batch:'HT-101'});assert.equal(r.trace.suspectQty,14000);assert.equal(parentStatus.name,'조치 준비');assert.equal(created.length,0);assert.equal(r.tasks.length,5);
});
await test('Closure blocked before action creation',async()=>{assert.equal((await validator({issue:{key:'DEMO-1'}})).result,false);});
await test('Failed action creation does not move to active',async()=>{
 denyCreate=true;await assert.rejects(call('createTasks'),/Create sub-task failed/);denyCreate=false;assert.equal(parentStatus.name,'조치 준비');assert.equal(created.length,0);
});
await test('Ambiguous creation response is not automatically retried',async()=>{
 const saved=await getCase('DEMO-1');uncertainCreate=true;
 await assert.rejects(call('createTasks'),/could not be verified/);uncertainCreate=false;
 assert.equal((await getCase('DEMO-1')).tasksCreationUncertain,true);
 await assert.rejects(call('createTasks'),/not been reconciled/);
 assert.equal(parentStatus.name,'조치 준비');assert.equal(created.length,0);
 // Restore only the simulated fixture after proving no remote action was created.
 await saveCase('DEMO-1',saved);
});
await test('Partial explicit rejection preserves acknowledged key, remains preparation',async()=>{
 failAfterOne=true;await assert.rejects(call('createTasks'),/Existing successfully created/);failAfterOne=false;
 const st=await getCase('DEMO-1');assert.equal(st.tasks.filter(t=>t.jiraKey).length,1);assert.equal(created.length,1);
 assert.equal(parentStatus.name,'조치 준비');assert.equal((await validator({issue:{key:'DEMO-1'}})).result,false);
});
await test('Successful creation creates 5 real action records, scoped owners, moves active',async()=>{
 const r=await call('createTasks');assert.equal(r.tasks.length,5);assert.ok(r.tasks.every(t=>t.jiraKey));assert.equal(parentStatus.name,'조치·검증');assert.equal(created.length,5);assert.equal(new Set(created.map(c=>c.body.fields.summary)).size,5);
 assert.ok(created.every(c=>['a','b'].includes(c.body.fields.assignee.accountId)));
 const st=await call('createTasks');assert.equal(st.tasks.length,5);assert.equal(created.length,5);
});
await test('Closure still blocked for unverified/incomplete actions',async()=>{
 const r=await call('closeCase');assert.equal(r.ok,false);assert.equal(parentStatus.name,'조치·검증');assert.equal(created.length,5);
});
await test('All tasks verified with evidence: close through original validator',async()=>{
 const s=await getCase('DEMO-1');
 for(const t of s.tasks){childFields.set(t.jiraKey,{status:closed,attachment:t.locationType==='vendor'?[{id:'photo'}]:[]});await call('updateTask',{location:t.location,changes:{confirmedQty:t.qty}});}
 const refresh=await call('refreshTasks');assert.equal(refresh.closure.ok,true);
 // All roles intentionally use the same person; no assignee change needed.
 await call('saveRoleSettings',{spaceKey:'DEMO',roles:{sales:{accountId:'a'},quality:{accountId:'a'},purchasing:{accountId:'a'}}});
 const r=await call('closeCase');assert.equal(r.ok,true);assert.equal(parentStatus.name,'종결');
 assert.equal(r.state.capaProgress,'complete');assert.equal(created.length,7);
 assert.equal(r.state.capaKey,created[5].key);assert.equal(r.state.capaCheckKey,created[6].key);
 assert.equal(created[5].body.fields.issuetype.id,'3');assert.equal(created[6].body.fields.parent.key,created[5].key);
 assert.equal(created[5].body.fields.assignee.accountId,'a');assert.equal(created[6].body.fields.assignee.accountId,'a');
});
await test('Closed cannot re-analyze or create actions; active transition never reopens',async()=>{
 const r=await call('analyzeFromIssue');assert.equal(r.skipped,'case closed');await assert.rejects(call('createTasks'),/closed/);
 assert.equal((await moveCaseToPhase('DEMO-1','active')).skipped,true);assert.equal(parentStatus.name,'종결');
});
await test('Existing CAPA follow-up and verification created once after closure',async()=>{
 assert.equal(created.length,7);assert.equal(await createCorrectiveAction('DEMO-1'),null);assert.equal(created.length,7);
});
// Each reset below is limited to the isolated mock fixture, never a real Jira case.
const completed=await getCase('DEMO-1');
const resetMockFollowup=async()=>{
 const fresh=structuredClone(completed);delete fresh.capaKey;delete fresh.capaCheckKey;delete fresh.capaProgress;
 store.delete('followup:DEMO-1');await saveCase('DEMO-1',fresh);parentStatus=closed;
};
await test('No follow-up created before actual closure',async()=>{
 await resetMockFollowup();const before=created.length;parentStatus=active;
 assert.equal(await createCorrectiveAction('DEMO-1'),null);assert.equal(created.length,before);assert.equal(store.has('followup:DEMO-1'),false);
});
await test('Jira status event creates CAPA and verification without an assignee update',async()=>{
 await resetMockFollowup();const before=created.length;
 await onIssueEvent({issue:{key:'DEMO-1'}});
 assert.equal(created.length,before+2);assert.equal((await getCase('DEMO-1')).capaProgress,'complete');
 assert.ok(requests.some(r=>r.path==='/rest/api/3/issueLink'&&r.body.inwardIssue.key==='DEMO-1'&&r.body.outwardIssue.key===created[before].key));
});
await test('Concurrent close invocations create only one CAPA and one verification',async()=>{
 await resetMockFollowup();const before=created.length;
 const r=await Promise.all([createCorrectiveAction('DEMO-1'),createCorrectiveAction('DEMO-1')]);
 assert.equal(r.filter(Boolean).length,1);assert.equal(created.length,before+2);
 assert.equal(await createCorrectiveAction('DEMO-1'),null);assert.equal(created.length,before+2);
});
await test('Rejected verification preserves CAPA key and prevents duplicate CAPA on repeat',async()=>{
 await resetMockFollowup();const before=created.length;denyVerification=true;
 await assert.rejects(createCorrectiveAction('DEMO-1'),/mock verification rejected/);denyVerification=false;
 const st=await getCase('DEMO-1');assert.equal(st.capaProgress,'failed');assert.equal(st.capaKey,created[before].key);assert.equal(st.capaCheckKey,null);
 assert.equal(created.length,before+1);assert.equal(await createCorrectiveAction('DEMO-1'),null);assert.equal(created.length,before+1);
});
await test('Direct close reports incomplete follow-up without falsely reporting transition failed',async()=>{
 await resetMockFollowup();const before=created.length;parentStatus=active;denyVerification=true;
 const r=await call('closeCase');denyVerification=false;
 assert.equal(r.ok,true);assert.equal(parentStatus.name,'종결');assert.ok(r.followupWarning);
 assert.equal(r.state.capaProgress,'failed');assert.equal(created.length,before+1);assert.equal(r.state.capaCheckKey,null);
});
await test('Legacy completed case retains recorded CAPA and does not create duplicates',async()=>{
 await resetMockFollowup();const before=created.length;
 await saveCase('DEMO-1',{...(await getCase('DEMO-1')),capaKey:'DEMO-1001',capaCheckKey:'DEMO-1002'});
 assert.equal((await getCase('DEMO-1')).capaKey,'DEMO-1001');assert.equal(await createCorrectiveAction('DEMO-1'),null);assert.equal(created.length,before);
});
await test('Ambiguous CAPA creation response blocks unsafe automatic retry',async()=>{
 await resetMockFollowup();const before=created.length;uncertainCreate=true;
 await assert.rejects(createCorrectiveAction('DEMO-1'),/mock timeout/);uncertainCreate=false;
 assert.equal((await getCase('DEMO-1')).capaProgress,'failed');assert.equal(await createCorrectiveAction('DEMO-1'),null);assert.equal(created.length,before);
});
console.log(`PASS all ${count} real resolver integration checks (mock Jira and KVS; no live network)`);
