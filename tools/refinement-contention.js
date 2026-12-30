// Bundled only by the isolated learning benchmark. Use the game's existing
// WebGL ring, skinned actors and native CPU loop without mounting a live game.
import {WebGLRenderer} from 'three';
import {addFightFixture} from '../src/render-lab-fighters.js';
import {fixture} from '../src/render-lab-scene.js';
import {summarizeFrames,frameBudget} from '../src/render-lab-benchmark.js';
import {step} from '../src/simulation.js';

const width=640,height=360,warmup=12,samples=60;
const input={ids:['chad','dale'],seed:418001,difficulty:'hard',blood:false,reduced:true};
const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
const frame=()=>new Promise((resolve,reject)=>{
  const id=requestAnimationFrame(()=>{
    clearTimeout(timer);
    resolve(performance.now());
  });
  const timer=setTimeout(()=>{
    cancelAnimationFrame(id);
    reject(Error('Render Lab frame unavailable'));
  },2000);
});

export async function profileContention(policy,examples){
  const canvas=document.createElement('canvas');
  if(!canvas.getContext('webgl2'))return {passed:false,reason:'WebGL2 unavailable'};
  const renderer=new WebGLRenderer({canvas}),ring=fixture(width,height);
  const runs=[];
  renderer.setPixelRatio(1);
  renderer.setSize(width,height,false);
  document.body.append(canvas);
  try{
    // Reverse the order on the second pair to expose drift after warm-up.
    for(const enabled of [false,true,true,false]){
      const fight=await addFightFixture(ring.scene,input);
      try{
        const {match}=fight;
        fight.draw();
        ring.advance(0);
        await renderer.compileAsync(ring.scene,ring.camera);
        let last=await frame(),fallbacks=0,mismatches=0;
        const intervals=[],simulation=[],render=[],messages=[],latency=[];
        for(let i=0;i<samples+warmup;i++){
          const now=await frame(),timed=i>=warmup;
          if(document.hidden||match.tick!==i||match.result)throw Error('Contention workload changed');
          if(timed)intervals.push(now-last);
          last=now;
          // Post a delayed development observation and immediately advance.
          // No prediction or promise can gate a simulation step or render.
          if(timed&&enabled){
            const row=examples[(i-warmup)%examples.length],sent=performance.now();
            messages.push(policy.infer(row.x).then(reply=>{
              latency.push(performance.now()-sent);
              if(reply===null)fallbacks++;
              else if(reply[0]!==row.expected[0]||reply[1]!==row.expected[1])mismatches++;
            }));
          }
          const begin=performance.now();
          step(match);
          const posed=performance.now();
          fight.draw();
          ring.advance(match.tick,true,match.events,true);
          renderer.render(ring.scene,ring.camera);
          if(timed){
            simulation.push(posed-begin);
            render.push(performance.now()-posed);
          }
        }
        await Promise.all(messages);
        const state=new TextEncoder().encode(JSON.stringify(match));
        runs.push({enabled,frames:summarizeFrames(intervals),frameBudget:frameBudget(intervals,60),
          simulationCpuMs:summarizeFrames(simulation),poseAndRenderCpuMs:summarizeFrames(render),
          deliveryMs:latency.length?summarizeFrames(latency):null,mismatches,fallbacks,
          ticks:match.tick,drawCalls:renderer.info.render.drawCalls??renderer.info.render.calls,
          triangles:renderer.info.render.triangles,
          stateSha256:hex(await crypto.subtle.digest('SHA-256',state))});
      }finally{fight.close();}
    }
    const equalState=runs.every(r=>r.stateSha256===runs[0].stateSha256);
    const equalSubmissions=runs.every(r=>r.drawCalls>0&&r.triangles>0&&
      r.drawCalls===runs[0].drawCalls&&r.triangles===runs[0].triangles);
    const passed=equalState&&equalSubmissions&&runs.every(r=>!r.fallbacks&&!r.mismatches&&
      (!r.enabled||r.deliveryMs?.count===samples));
    return {backend:'WebGL2',width,height,input,warmup,samples,runs,equalState,equalSubmissions,passed,
      comparison:'One fixed step per frame. Shadow requests use recorded development observations.',
      frameP95ChangeMs:[runs[1].frames.p95-runs[0].frames.p95,runs[2].frames.p95-runs[3].frames.p95]};
  }finally{
    ring.close();
    renderer.dispose();
    canvas.remove();
  }
}
