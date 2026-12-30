// Local dedicated Playwright host. Separate from the product Worker
// entry. Only parse whitelisted numeric records from the development CLI.
import {spawn} from 'node:child_process';
import {openSync,closeSync,writeSync} from 'node:fs';
import {createInterface} from 'node:readline';
import {join} from 'node:path';
import {fresh,json} from '../dockyard/workspace.mjs';
import {readPulse,readBooking,gapMs} from './room-cadence.mjs';
import {readDispatch} from './room-dispatch.mjs';

const out=await fresh(process.env.FRWF_ROOM_CLOCK_OUT);
const fd=openSync(join(out,'clock.ndjson'),'wx',0o600);
const shows=openSync(join(out,'shows.ndjson'),'wx',0o600);
const sends=process.env.FRWF_ROOM_DISPATCH==='1'?
  openSync(join(out,'dispatch.ndjson'),'wx',0o600):null;
let count=0,bookings=0,sent=0;
let spectate=process.env.FRWF_ROOM_WATCH==='1';
function publish(row){
  if(++count>2048)return;
  writeSync(fd,json(row));
}
const child=spawn(process.execPath,['node_modules/wrangler/bin/wrangler.js','dev',
  'tools/renaissance/room-clock-worker.mjs','--env','local','--local','--ip','127.0.0.1',
  ...(sends!==null?['--var','FRWF_LOCAL_DISPATCH:1']:[]),
  '--port','4197','--inspector-port','0'],{stdio:['ignore','pipe','pipe'],env:{...process.env,
    NO_COLOR:'1',FORCE_COLOR:'0',WRANGLER_SEND_METRICS:'false'}});
for(const stream of [child.stdout,child.stderr]){
  const lines=createInterface({input:stream,crlfDelay:Infinity});
  lines.on('line',line=>{
    const row=readPulse(line);
    if(row){
      publish({kind:'worker',at:Date.now(),...row});
      if(spectate){
        spectate=false;
        // One ordinary reader repairs a cold or missing local alarm.
        // The channel itself must supply proof of completed bookings.
        fetch('http://127.0.0.1:4197/api/show',{redirect:'error',signal:AbortSignal.timeout(15000)})
          .then(r=>r.body?.cancel()).catch(()=>{});
      }
    }else{
      const batch=sends!==null&&readDispatch(line);
      if(batch&&++sent<=2048)writeSync(sends,json(batch));
      const show=readBooking(line);
      if(show&&++bookings<=128)writeSync(shows,json({at:Date.now(),...show}));
    }
  });
}
let previous=performance.now(),beat=previous;
const watch=setInterval(()=>{
  const now=performance.now(),dt=Math.round(now-previous);
  if(dt>=gapMs||now-beat>=5000){
    publish({kind:'host',at:Date.now(),dt});beat=now;
  }
  previous=now;
},100);
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>child.kill(signal));
child.once('close',code=>{
  clearInterval(watch);closeSync(fd);closeSync(shows);
  if(sends!==null)closeSync(sends);
  process.exitCode=code??0;
});
