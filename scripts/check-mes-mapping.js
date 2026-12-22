import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readMesFiles, buildDataset, findCauseCandidates, forwardTrace } from '../src/engine/index.js';
import { parseStrictCsv, validQty } from '../src/engine/mes-schema.js';
import { loadRawFromDir } from './load-sample.js';
import { fileURLToPath } from 'node:url';

const dir = new URL('../data/sample/', import.meta.url);
const files = ['mes_lots','mes_outsourcing','mes_shipments'].map(n => ({fileName:n+'.csv', text:readFileSync(new URL(n+'.csv',dir),'utf8')}));
const baseline = readMesFiles(files);
assert.equal(baseline.ok,true);
let tests=0;
function test(name, fn){ fn(); tests++; console.log('PASS',name); }
const csv = (headers,rows) => [headers,...rows].map(r=>r.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(',')).join('\n');
const aliases = {
  mes_lots: {lot:'제조 LOT',part_no:'품번',qty_produced:'생산수량',heat_no:'Heat Number',produced_date:'제조일자'},
  mes_outsourcing: {lot:'Lot ID',process:'공정명',vendor:'외주업체',qty_out:'외주출고수량',qty_in:'외주입고수량',date_out:'출고일자',date_in:'입고일자'},
  mes_shipments: {box:'박스번호',lot:'Lot Number',customer:'고객사',qty:'출하수량',sub_batch:'바스켓번호',ship_date:'납품일자'},
};
const alternative = files.map((f,i)=>{
  const parsed=parseStrictCsv(f.text);
  const name=f.fileName.replace('.csv','');
  const fields=[...parsed.headers].reverse();
  return {fileName:'export_'+i+'.csv',text:'\uFEFF'+csv([...fields.map(h=>aliases[name][h]?? h),'extra information'],parsed.rows.map(r=>[...fields.map(h=>r[h]),'other']))};
});
test('Korean/English columns, reordered, extra columns, BOM, arbitrary file names',()=>{
  const alt=readMesFiles(alternative);
  assert.equal(alt.ok,true,JSON.stringify(alt.issues));
  assert.deepEqual(alt.mes,baseline.mes);
  const ds=buildDataset({...loadRawFromDir(fileURLToPath(dir)),...alt.mes});
  assert.equal(findCauseCandidates(ds,{symptom:'fracture',defectiveBoxes:['BOX-001','BOX-005'],goodBoxes:['BOX-009']}).candidates[0].batch,'HT-101');
  const trace=forwardTrace(ds,{process:'heat_treat',batch:'HT-101'});
  assert.equal(trace.suspectQty,14000);
  assert.equal(trace.unknownQty,500);
});
test('Explicit mapping of previously unknown layout',()=>{
  const f={fileName:'export.csv',text:'A,B,C,D,E\nBOX-1,P-1,Client,123,BK-1'};
  assert.equal(readMesFiles([f]).ok,false);
  const r=readMesFiles([f],{'export.csv':{kind:'shipments',columns:{box:'A',lot:'B',customer:'C',qty:'D',sub_batch:'E'}}});
  assert.equal(r.ok,true);assert.equal(r.mes.shipments[0].qty,'123');
});
test('Ambiguous aliases require explicit choice',()=>{
  const f={fileName:'shipments.csv',text:'box,box id,lot,customer,qty,sub_batch\nB1,B2,L1,C,5,S1'};
  assert.equal(readMesFiles([f]).ok,false);
  assert.equal(readMesFiles([f],{'shipments.csv':{kind:'shipments',columns:{box:'box id'}}}).mes.shipments[0].box,'B2');
});
test('Required sub-batch/lot/qty missing: block',()=>{
  assert.equal(readMesFiles([{fileName:'shipments.csv',text:'box,lot,customer,qty\nB,L,C,5'}]).ok,false);
});
test('Duplicate type and duplicate attachment name: block',()=>{
  assert.equal(readMesFiles([...files,{...files[0],fileName:'another.csv'}]).ok,false);
  assert.equal(readMesFiles([...files,files[0]]).ok,false);
});
test('Unknown unrelated CSV deliberately excluded',()=>{
  const f={fileName:'notes.csv',text:'notes\nExample'};
  assert.equal(readMesFiles([...files,f]).ok,false);
  assert.equal(readMesFiles([...files,f],{'notes.csv':{kind:'ignore'}}).ok,true);
});
test('Reject duplicate columns, malformed quote, row width and invalid encoding',()=>{
  for (const t of ['a,A\n1,2','a,b\n"x,y','a,b\n1,2,3','a,b\n1','a,b\n1,\uFFFD']) assert.throws(()=>parseStrictCsv(t));
  assert.deepEqual(parseStrictCsv('a,b\r\n"a,b","c""d"').rows,[{a:'a,b',b:'c"d'}]);
});
test('Reject negative, exponential, decimal and unsafe piece counts',()=>{
  for(const q of ['-1','1e9','1.5','1,2','9007199254740992','']) assert.equal(validQty(q),false,q);
  for(const q of ['0','100','1,234','12.0']) assert.equal(validQty(q),true,q);
});
test('Column cannot be reused across multiple meanings',()=>{
  const f={fileName:'export.csv',text:'A,B,C,D\nBOX,P,C,5'};
  assert.equal(readMesFiles([f],{'export.csv':{kind:'shipments',columns:{box:'A',lot:'B',customer:'C',qty:'D',sub_batch:'A'}}}).ok,false);
});
test('Process names may be normalized without guessing unknown codes',()=>{
 const r=readMesFiles([{fileName:'outsource.csv',text:'lot,process,vendor,qty_out,qty_in\nL1,열처리,V,10,10'}]);
 assert.equal(r.mes.outsourcing[0].process,'heat_treat');
});
console.log(`PASS all ${tests} MES mapping tests`);
