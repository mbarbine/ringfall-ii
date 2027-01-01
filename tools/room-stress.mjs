// tools/room-stress.mjs
// Exercise the match, packet and display code without a renderer or sockets.
import assert from 'node:assert/strict';
import {createMatch,step,nearest} from '../src/simulation.js';
import {venues} from '../src/league.js';
import {equipmentPolicy} from '../src/held-combat.js';
import {meshPolicy} from '../src/climb.js';
import {roomSampleProjector,readFrame,publicFrame,validRoomPose,sampleFrame} from '../src/broadcast.js';
import {expandRoomRows} from '../src/room-rows.js';
import {roomFormats} from '../src/room-formats.js';

const roster=['chad','dale','sonny','mondo','steve','nova'];
const actions=['punch','kick','grapple','action','slam','dodge','jump','action','punch','kick','throw'];
const totals={matches:0,ticks:0,hits:0,viewerUpdates:0};
function intent(m,f){
  const p=nearest(m,f);
  if(!p||f.eliminated)return {};
  const d=Math.hypot(p.x-f.x,p.z-f.z);
  const move=d>1.1?{x:(p.x-f.x)/d,z:(p.z-f.z)/d,run:d>2.5}:{};
  if((m.tick+f.slot*3)%23)return move;
  return {...move,act:actions[(Math.floor(m.tick/23)+f.slot)%actions.length],pressId:m.tick+1};
}
for(const {size,mode} of roomFormats)for(const venue of Object.keys(venues)){
  const m=createMatch({ids:roster.slice(0,size),mode,venue,equipmentPolicy,traversal:meshPolicy,seed:2253});
  const views=m.players.map(f=>structuredClone(publicFrame(m,f.slot)));
  let base={tick:0,event:0};
  while(m.tick<3600&&m.phase==='live'){
    const tick=m.tick;
    step(m,m.players.map(f=>intent(m,f)));
    assert.equal(m.tick,tick+1);
    totals.ticks++;
    if(m.tick%4&&!m.result)continue;
    const project=roomSampleProjector(m,base);
    for(let i=0;i<size;i++){
      const packet=expandRoomRows(JSON.parse(JSON.stringify(project(i,true))));
      assert.equal(packet.p.length,size);
      assert.ok(packet.p.every((row,j)=>validRoomPose(row,false,j,m.tick)));
      const prior=views[i],snap=views[i]=readFrame(prior,packet);
      assert.equal(snap.tick,m.tick);
      assert.equal(snap.viewer,i);
      assert.deepEqual(snap.result,m.result);
      const half=sampleFrame(prior,snap,(prior.tick+snap.tick)/2);
      for(const f of m.players){
        const current=snap.players[f.slot],pose=half.players[f.slot];
        assert.equal(current.hp,f.hp);
        assert.equal(current.mode,f.mode);
        assert.equal(current.slot,f.slot);
        assert.ok(Number.isFinite(pose.x)&&Number.isFinite(pose.z)&&Number.isFinite(pose.angle));
      }
      totals.viewerUpdates++;
    }
    for(const e of m.events)if(e.n>base.event&&e.outcome==='hit')totals.hits++;
    base={tick:m.tick,event:m.serial,objects:m.objects,marks:m.marks};
  }
  totals.matches++;
  console.log(size,venue,m.tick,m.result?.method??'live');
}
assert.ok(totals.hits>0);
console.log(totals);
