// tests/gameplay-impact-contact-integrity.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createImpactEvidence} from '../src/impact-evidence.js';
import {stampContact} from '../src/contact-record.js';

const event=(n=1,slot=0,outcome='hit',loss=4.25)=>stampContact(
 {n,t:12,type:'kick',slot,target:1-slot,attacker:slot,defender:1-slot,outcome,loss},
 {kind:'strike',surface:'body',x:1.2,z:-.7,outcome});
for(const [key,value] of Object.entries({t:13,slot:1,target:0,kind:'rope',surface:'mat',x:2.4,z:.7,outcome:'miss'})){
 test(`canonical contact ${key} mutation remains visible without recounting damage`,()=>{
  const audit=createImpactEvidence(),e=event();audit.observe([e]);
  e.contact[key]=value;audit.observe([e]);audit.observe([e]);
  const r=audit.report();assert.equal(r.mutations,1);assert.equal(r.observed,1);
  assert.equal(r.hitLoss,4.25);assert.equal(r.otherLoss,0);assert.equal(r.lossOnMiss,0);
 });
}
for(const mode of ['added','removed'])test(`canonical contact ${mode} after observation is a mutation`,()=>{
 const audit=createImpactEvidence(),e=event();
 if(mode==='added')delete e.contact;
 audit.observe([e]);
 if(mode==='added')e.contact=event().contact;else delete e.contact;
 audit.observe([e]);assert.equal(audit.report().mutations,1);assert.equal(audit.report().hitLoss,4.25);
});
test('identical copied stamps and ordinary reciprocal hit/block/miss preserve original accounting',()=>{
 const audit=createImpactEvidence(),page=[event(1,0),event(2,1,'block',.25),event(3,0,'miss',0)];
 audit.observe(page);audit.observe(JSON.parse(JSON.stringify(page)));
 for(const e of page)e.contact=Object.fromEntries(Object.entries(e.contact).reverse());
 audit.observe(page);
 const r=audit.report();assert.equal(r.mutations,0);assert.equal(r.observed,3);
 assert.equal(r.hitLoss,4.25);assert.equal(r.blockLoss,.25);assert.equal(r.otherLoss,0);
});
test('same-page altered contact is both duplicate and mutation, counted once across repeated pages',()=>{
 const audit=createImpactEvidence(),e=event(),changed=event();changed.contact.x+=1;
 audit.observe([e,changed]);audit.observe([e,changed]);
 const r=audit.report();assert.equal(r.duplicates,1);assert.equal(r.mutations,1);assert.equal(r.observed,1);
});
test('absent and explicit null contacts both mean no stamped record',()=>{
 const audit=createImpactEvidence(),e=event();delete e.contact;audit.observe([e]);
 audit.observe([{...e,contact:null}]);assert.equal(audit.report().mutations,0);
});
test('bounded stamp retention and rematch reset preserve existing accounting',()=>{
 const audit=createImpactEvidence();for(let i=1;i<=100;i++)audit.observe([event(i)]);
 const old=event(1);old.contact.x=9;const recent=event(99);recent.contact.z=9;
 audit.observe([old,recent]);assert.equal(audit.report().mutations,1);
 assert.equal(audit.report().observed,100);audit.reset();audit.observe([recent]);
 assert.equal(audit.report().mutations,0);assert.equal(audit.report().observed,1);
});
