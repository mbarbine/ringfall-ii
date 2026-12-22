// tools/arena-life-native.mjs
// Record real seeded CPU bouts for the arena presentation lab. The lab may
// choose a camera, but it must not invent a combat event or its outcome.
import {mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {createMatch,step} from '../src/simulation.js';

const bookings=[['dome',17],['dome',89],['turkey_dome',29],['yard',31],['underground',71],['backstage',103]];
const bouts=[];
for(const [venue,seed] of bookings){
  const m=createMatch({ids:['chad','dale'],venue,seed,difficulty:'hard'});
  const picks={},counts={},seen=new Set();
  while(!m.result&&m.tick<12000){
    step(m);
    for(const event of m.events){
      if(seen.has(event.n))continue;
      seen.add(event.n);
      picks[event.type]??=structuredClone(event);
      const key=event.type+(event.outcome?':'+event.outcome:'');
      counts[key]=(counts[key]??0)+1;
    }
  }
  assert.ok(m.result,'Seeded bout did not reach a native result: '+venue+'/'+seed);
  const authoritySha256=createHash('sha256').update(JSON.stringify(m)).digest('hex');
  bouts.push({options:m.options,tick:m.tick,result:m.result,picks,counts,authoritySha256});
  console.log(venue,seed,m.tick,m.result.method,'winner',m.result.winner,'events',seen.size);
}
await mkdir('test-results/arena-life',{recursive:true});
await writeFile('test-results/arena-life/native-bouts.json',JSON.stringify(bouts,null,2)+'\n');
