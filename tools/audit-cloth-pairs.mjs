// tools/audit-cloth-pairs.mjs
// Measure the actual skinned triangles on both wrestlers. The three-tick
// stride stresses missed draws independently of the half-tick shell audit.
import assert from 'node:assert/strict';
import {poseCard} from '../src/ensemble.js';
import {meshPolicy} from '../src/support-map.js';
import {measureCloth} from './cloth-intersections.mjs';
import {preload,fittedActor} from './grip-continuity.mjs';
import {gripSequence} from './grip-sequence.mjs';

const roster=[
  ['wrecking_ball','chelsea'],['chelsea','atlas'],['chad','dale'],['holly_claw','mondo'],
  ['thomas','beer_bandit_bill'],['atlas','chad_young'],['britt','justin'],['gil','vex'],
  ['mondo','chelsea'],['chad','holly_claw']
];
const moves=['Powerbomb','Side toss','Olympic slam','Rear hold','Slam','Gorilla press',
  'Running powerslam','Bridge','Guard + Action','Throw','Death Valley driver','Jackhammer','Switch → Slam'];
const stride=process.argv.includes('--all')?1:3;
const shard=Number(process.env.SHARD??0),shards=Number(process.env.SHARDS??1);
assert.ok(Number.isInteger(shard)&&Number.isInteger(shards)&&shard>=0&&shard<shards&&shards<=40);
let bad=0;
for(let index=shard;index<4*roster.length;index+=shards){
  const row=index%roster.length,round=Math.floor(index/roster.length);
  const ids=roster[row],move=moves[row+round],slot=(Math.floor(row/2)+round)%2;
  await preload(ids);
  const actors=ids.map(fittedActor);
  for(const actor of actors)actor.lightRig=process.argv.includes('--performance');
  const stats={self:0,waist:0,pair:0},issues=[];
  let total=0,contacts=0,travel=0;
  try{
    gripSequence(move,{ids,slot,until:119,observe(i,m){
      if(i%stride)return;
      poseCard(actors,{...m,options:{...m.options,traversal:meshPolicy}});
      const counts=measureCloth(actors);
      if(counts.self+counts.waist+counts.pair)issues.push([m.tick,counts.self,counts.waist,counts.pair]);
      for(const key of Object.keys(stats))stats[key]+=counts[key];
      for(const actor of actors){
        const {world,start}=actor.ringwear.contact;
        for(let k=0;k<world.length;k+=3)
          travel=Math.max(travel,(world[k]-start[k])**2+(world[k+1]-start[k+1])**2+(world[k+2]-start[k+2])**2);
      }
      if(actors[0].ringwear.contact.pairContacts)contacts++;
      total++;
    }});
    console.log(JSON.stringify({index,ids,move,slot,total,contacts,maxMetres:Math.sqrt(travel),stats,issues}));
    assert.equal(total,120/stride);
    assert.ok(Number.isFinite(travel));
    bad+=issues.length;
  }finally{for(const actor of actors)actor.release();}
}
if(bad)console.error(bad+' sampled poses with crossings');
if(process.argv.includes('--strict'))assert.equal(bad,0);
