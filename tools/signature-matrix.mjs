// tools/signature-matrix.mjs
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {moves,venues} from '../src/league.js';
import {owners,targets,tests,signatureSequence} from './signature-sequence.js';
import {gripActionGuide} from '../src/grip-action-guide.js';
import {guidance} from '../src/controls.js';

export function verifySignature(opts){
 const {owner,target,slot,test}=opts;
 const id='signature_'+owner,held=['front','rear'].includes(test);
 const rejected=['short','spent','range'].includes(test);
 const expected=({guard:'block',evade:'short',reverse:'reverse',interrupt:'interrupt'})[test]??(rejected?'denied':'hit');
 let landing,queued=false,guide=false,chase=false;
 const run=signatureSequence({...opts,observe(m,f,p){
  if(m.tick===29&&held){
   const keys={KeyQ:'action'};
   const line=gripActionGuide(m,f,venues.dome,keys);
   const touch=gripActionGuide(m,f,venues.dome,keys,true);
   guide=line.includes('Q / Y · '+moves[id].displayName)&&touch.includes('Finish · '+moves[id].displayName);
  }
  if(test==='rear'&&m.tick===30)queued=gripActionGuide(m,f,venues.dome,{},true).includes('QUEUED · '+moves[id].displayName);
  if(test==='pursuit'&&m.tick===12)chase=f.stepIn?.drive?.pressId===12&&f.actionPressId===1;
  if(p.mode==='thrown'){
   const cue=guidance(m,p,{}, {},f);
   assert.equal(!!cue.counter,p.duration>=55&&p.age>=4&&p.age<=11);
  }
  const e=m.events.find(e=>e.t===m.tick&&e.type==='signature');
  if(!e)return;
  assert.equal(p.mode,'down');
  assert.equal(p.falls,1);
  assert.ok(p.landed&&p.damageMap?.t===m.tick&&e.loss>0&&p.fabric>0);
  assert.ok(e.slamPower>0&&e.landingForce>0&&e.airTicks>0);
  assert.equal(!!e.pursued,test==='pursuit');
  assert.equal(!!e.rear,test==='rear');
  const body=p.damageMap.body;
  assert.equal(body.filter(x=>x>0).length,1);
  landing={force:+e.landingForce.toFixed(4),power:+e.slamPower.toFixed(4),body:+Math.max(...body).toFixed(4),side:body[0]?'left':'right'};
 }});
 const label=JSON.stringify(run);
 assert.equal(run.id,id);
 assert.equal(run.ids[slot],owner);
 assert.equal(run.ids[1-slot],target);
 assert.ok(run.done>=run.ready&&run.ready>run.launch,label);
 assert.equal(run.choice,rejected?test==='spent'?'Recover':'Action':'Finish',label);
 const results=run.events.filter(e=>e.outcome||e.type==='reversal');
 assert.equal(results.length,rejected?0:1,label);
 assert.equal(run.outcome??'denied',expected,label);
 assert.equal(run.events.filter(e=>e.type==='signature').length,Number(expected==='hit'),label);
 assert.equal(run.events.filter(e=>e.type==='lift').length,Number(['hit','reverse'].includes(expected)),label);
 if(rejected){
  assert.ok(!run.start&&!run.lift&&!run.damage&&!run.self,label);
 }else{
  assert.ok(run.start?.instance&&run.start.press===run.launch&&run.start.hype===0,label);
  assert.equal(run.start.mode,held?'throw':'attack');
  assert.equal(run.start.t,test==='rear'?44:run.launch,label);
  if(held)assert.ok(guide&&run.start.stamina===0&&run.lift.rear===(test==='rear'),label);
  if(test==='rear')assert.ok(queued,label);
  if(test==='pursuit')assert.ok(chase,label);
  if(run.lift)assert.equal(run.lift.id,id);
  const [e]=results;
  assert.equal(e.t,run.impact);
  if(test!=='reverse'){
   const attacker=test==='interrupt'?1-slot:slot;
   assert.equal(e.attacker,attacker);
   assert.equal(e.defender,1-attacker);
   if(attacker===slot)assert.equal(e.id,id);
  }
  if(expected==='hit'){
   assert.ok(landing&&run.impact===run.lift.t+run.lift.duration&&run.heat>0&&run.rate<1,label);
   const outside=['floor','opposite'].includes(test);
   const rail=outside && slot===Number(test==='floor');
   const breaks=run.events.filter(x=>x.type==='break');
   assert.equal(breaks.length,Number(rail),label);
   if(rail){
    assert.equal(breaks[0].prop,'rail');
    assert.equal(breaks[0].id,'env_rail_crash');
    assert.equal(breaks[0].t,e.t);
   }
   assert.equal(e.surface,rail?undefined:outside?'concrete':'canvas',label);
   landing.surface=rail?'rail':e.surface;
  }
  assert.equal(run.damage>0,['hit','block'].includes(expected),label);
  assert.equal(run.self>0,test==='interrupt',label);
 }
 return {id,test,slot,target,start:run.start?.t,lift:run.lift?.t,impact:run.impact,ready:run.ready,done:run.done,
  result:expected,damage:run.damage,self:run.self,heat:run.heat,rate:run.rate,...landing};
}

export function signatureMatrix(){
 const rows=[];
 for(const owner of owners)for(const target of targets(owner))for(const slot of [0,1])for(const test of tests)
  rows.push(verifySignature({owner,target,slot,test}));
 return rows;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const rows=signatureMatrix(),dir='docs/evidence/rendered/signatures';
 mkdirSync(dir,{recursive:true});
 writeFileSync(dir+'/matrix.json',JSON.stringify(rows)+'\n');
 console.log(rows.length,'trials',rows.filter(x=>x.start).length,'starts',rows.filter(x=>x.result==='hit').length,'landings');
}
