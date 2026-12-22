// tools/rig-sweeps.mjs
// Parallel bone-contact measurements. Full garment checks stay in rig-contact.test.js.
import assert from 'node:assert/strict';
import {Worker,isMainThread,parentPort} from 'node:worker_threads';
import {availableParallelism} from 'node:os';
import {createHash} from 'node:crypto';
import {existsSync,mkdirSync,readFileSync,readdirSync,renameSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {roster} from '../src/league.js';
import {meshPolicy} from '../src/support-map.js';
import art from '../src/data/visuals.json' with {type:'json'};
import {geometryStrikes,measurePair,poseGeometry} from './rig-geometry.mjs';

const ids=roster.map(f=>f.id);
const sweeps=[{range:.74,moves:geometryStrikes(true)},{range:1.1,moves:geometryStrikes(false)}];

if(!isMainThread){
  const {preload,fittedActor}=await import('./grip-continuity.mjs');
  parentPort.on('message',async task=>{
    if(!task)return parentPort.close();
    const {pair,index}=task,{range,moves}=sweeps[index];
    await preload(pair);
    const actors=pair.map(fittedActor);
    try{
      for(const a of actors)a.ringwear=null;
      const distances=measurePair(pair,actors,moves,[range],poseGeometry,meshPolicy);
      assert.equal(distances.length,moves.length);
      parentPort.postMessage({distances});
    }catch(error){
      parentPort.postMessage({error:error.stack});
    }finally{for(const a of actors)a.release()}
  });
}else{
  assert.deepEqual(sweeps.map(s=>s.moves.length),[39,252],'Review strike coverage when the registry changes');
  assert.equal(ids.length,new Set(ids).size);
  assert.equal(ids.length,23,'Review the roster before changing exhaustive coverage');
  const threads=Number(process.env.FRWF_SWEEP_WORKERS??Math.max(1,Math.min(8,availableParallelism()-1)));
  assert.ok(Number.isSafeInteger(threads)&&threads>0&&threads<=32);
  // Never combine results across source, runtime, roster or original mesh changes.
  function identity(){
    const hash=createHash('sha256').update(JSON.stringify([process.version,process.arch,process.platform]));
    const inputs=['package-lock.json','tools/rig-sweeps.mjs','tools/rig-geometry.mjs','tools/grip-continuity.mjs','tools/grip-sequence.mjs',
      ...ids.map(id=>'public'+art.fighters[id].model),
      ...readdirSync('src',{recursive:true}).filter(f=>/\.(m?js|json)$/.test(f)).map(f=>join('src',f))];
    for(const path of inputs.sort()){
      hash.update(path).update(createHash('sha256').update(readFileSync(path)).digest());
    }
    return hash.digest('hex');
  }
  const digest=identity(),dir=join('test-results','rig-sweeps',digest);
  mkdirSync(dir,{recursive:true});
  const tasks=[],totals=sweeps.map(()=>({pairs:0,distances:[]}));
  const pairs=ids.flatMap(a=>ids.filter(b=>a!==b).map(b=>[a,b]));
  for(let i=0;i<pairs.length;i++)for(let index=0;index<sweeps.length;index++)
    tasks.push({index,row:i,pair:pairs[i],file:join(dir,index+'-'+i+'.json')});
  const failures=[];
  let position=0;
  function record(task,data){
    const {pair,index}=task,{moves,range}=sweeps[index];
    const {distances}=data;
    assert.deepEqual(data.pair,pair);
    assert.equal(data.index,index);
    assert.equal(data.digest,digest);
    assert.ok(Array.isArray(distances));
    assert.equal(distances.length,moves.length);
    assert.ok(distances.every((v,i)=>Number.isFinite(v)&&v>=0&&(moves[i].id==='headbutt'?v>.18&&v<.255:v<.225)));
    const result=totals[index];
    // Place every sample in roster order, independent of worker completion.
    for(let i=0;i<moves.length;i++)result.distances[task.row*moves.length+i]=distances[i];
    result.pairs++;
    if(result.pairs===1||result.pairs%10===0||result.pairs===pairs.length)
      console.log(range,result.pairs,'/',pairs.length,'pairs',result.pairs*moves.length,'contacts');
  }
  function run(){
    return new Promise((resolve,reject)=>{
      const worker=new Worker(new URL(import.meta.url));
      let task;
      function next(){
        while(position<tasks.length){
          task=tasks[position++];
          if(!existsSync(task.file))return worker.postMessage(task);
          record(task,JSON.parse(readFileSync(task.file,'utf8')));
        }
        worker.postMessage(null);
      }
      worker.on('message',response=>{
        if(response.error){
          failures.push(response.error);
          console.error(response.error);
        }else{
          const data={pair:task.pair,index:task.index,digest,distances:response.distances};
          record(task,data);
          const temp=task.file+'.'+process.pid+'.tmp';
          writeFileSync(temp,JSON.stringify(data));
          renameSync(temp,task.file);
        }
        next();
      });
      worker.on('error',reject);
      worker.on('exit',code=>code===0?resolve():reject(Error('Worker exit '+code)));
      next();
    });
  }
  console.log({digest,threads,pairs:pairs.length,strikes:sweeps.map(s=>s.moves.length)});
  await Promise.all(Array.from({length:threads},run));
  assert.equal(identity(),digest,'Sources changed during sweep');
  assert.equal(failures.length,0,'Failed pairings must be resolved');
  const results=totals.map(({pairs:count,distances},index)=>{
    const {range,moves}=sweeps[index];
    assert.equal(count,pairs.length);
    assert.equal(distances.length,count*moves.length);
    const worst=distances.reduce((i,d,j)=>d>distances[i]?j:i,0);
    const receipt=JSON.stringify([range,pairs,moves.map(m=>m.id),distances.map(m=>Math.round(m*1e6))]);
    const sha256=createHash('sha256').update(receipt).digest('hex');
    distances.sort((a,b)=>a-b);
    return {range,pairs:count,strikes:moves.length,contacts:distances.length,
      sha256,worst:[...pairs[Math.floor(worst/moves.length)],moves[worst%moves.length].id],
      p95:distances[Math.ceil(.95*distances.length)-1],max:distances.at(-1)};
  });
  writeFileSync(join(dir,'summary.json'),JSON.stringify({digest,results},null,2)+'\n');
  console.log(results);
}
