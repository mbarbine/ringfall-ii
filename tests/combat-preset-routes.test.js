// tests/combat-preset-routes.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createMatch,step} from '../src/simulation.js';
import {venues} from '../src/league.js';
import {heldPiece,loosePiece,setPieces} from '../src/environment.js';
import {objectContext} from '../src/object-context-calls.js';
import {sceneryImpact} from '../src/scenery-impact.js';

const family=kind=>kind.replace(/(Left|Right)$/,'');
for(const venue of Object.keys(venues))for(const seat of [0,1]){
 const fresh=()=>createMatch({mode:'singles',venue,ids:['chad','dale'],seed:17});
 const pieces=setPieces(venue).filter(o=>!o.kind.startsWith('lamp'));
 test(venue+' P'+(seat+1)+' can only pick up a real portable piece',()=>{
  const inventory=new Set(fresh().objects.map(o=>family(o.kind)));
  for(const kind of ['ladder','case','door'])assert.ok(!inventory.has(kind));
  const picked=[];
  for(const {kind,x,z,outside} of pieces){
   const m=fresh(),f=m.players[seat],p=m.players[1-seat];
   Object.assign(f,{x,z:z-.36,outside,angle:0});
   Object.assign(p,{x:0,z:1,outside:false});
   const portable=['chair','bin'].includes(kind);
   const offer=objectContext(m,f,p)?.calls?.find(c=>c.id==='pickup:'+kind);
   assert.equal(loosePiece(m,f)?.kind===kind,portable,kind);
   assert.equal(!!offer,portable,kind);
   step(m,{[seat]:offer?.command??{act:'prop'},[1-seat]:{}});
   for(let i=0;i<20;i++)step(m,{0:{},1:{}});
   const held=heldPiece(m,seat);
   if(held)picked.push(held.kind);
   assert.equal(held?.kind===kind,portable,kind);
  }
  assert.deepEqual(picked.sort(),['bin','chair']);
 });

 test(venue+' P'+(seat+1)+' intact scenery distinguishes fixed obstacles from break-only comparisons',()=>{
  const tagged=[];
  // Isolate the scenery callback at a known impulse. The synthetic stagger
  // checks eligibility only and never contributes a hit to the motion archive.
  for(const {kind,x,z,outside} of [...pieces,{...fresh().table,kind:'table',outside:venues[venue].ring}]){
   const m=fresh(),p=m.players[1-seat];
   assert.ok(Number.isFinite(x)&&Number.isFinite(z),kind);
   Object.assign(p,{mode:'stun',outside,x,z:z-.25,reaction:{t:m.tick,angle:0,impulse:.95}});
   m.events.push({outcome:'hit',attacker:seat,defender:p.slot,t:m.tick});
   const events=[],hp=p.hp;
   sceneryImpact(m,p,(_,type,a,b)=>{
    const event={type,slot:a.slot,target:b.slot};
    events.push(event);
    return event;
   });
   if(['chair','bin','pallet','table'].includes(kind)){
    assert.deepEqual(events,[],kind);
    assert.equal(p.hp,hp,kind);
   }else{
    assert.equal(events.length,1,kind);
    const e=events[0];
    assert.deepEqual([e.type,e.prop,e.moveId,e.slot,e.target],
      ['scenery-hit',kind,'env_'+family(kind)+'_slam',seat,1-seat]);
    tagged.push(kind);
   }
  }
  assert.deepEqual(tagged.sort(),['rail','speakerLeft','speakerRight',...(venues[venue].ring?['steps']:[])]);
 });
}
