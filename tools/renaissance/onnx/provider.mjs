// The benchmark creates a new module Worker for each execution provider.
// No simulator, persistence, authority adapter or remote origin is imported.
import {compatiblePin,compilePolicy,syntheticModelBytes,validObservation,MODEL_BYTES} from '../../refinement-policy.js';
import {runtime,samples,warmup,probes,providers,decodeScores,isTacticalProfile,timings} from './policy.mjs';

const clock=()=>performance.now();
const sha=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),
  b=>b.toString(16).padStart(2,'0')).join('');
const label=v=>typeof v==='string'?v.slice(0,96):null;

async function measure({name,bytes,expected,pin,observations}){
  const began=clock(),evidence={};
  let stage='admission',native,session,ort,adapter,device;
  const gpu=name==='webgpu',profile=[];
  const stop=(status,reason)=>({status,reason,evidence});
  try{
    if(!providers.includes(name)||!compatiblePin(pin)||!(bytes instanceof Uint8Array)||
       !bytes.length||bytes.length>MODEL_BYTES||!Array.isArray(observations)||!observations.length||
       observations.length>samples||!observations.every(validObservation)||await sha(bytes)!==expected)
      throw Error();
    if(name==='javascript'){
      const source=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
      const canonical=syntheticModelBytes(source);
      if(source.revision!==pin.revision||pin.sha256!==expected||bytes.length!==canonical.length||
        !canonical.every((v,i)=>v===bytes[i]))throw Error();
      native=compilePolicy(source.weights);
      evidence.modelVerified=true;
    }else{
      stage='adapter';
      if(typeof WebAssembly==='undefined')return stop('unavailable','WebAssembly missing');
      if(gpu){
        evidence.adapter={available:false};
        if(!navigator.gpu)return stop('unavailable','WebGPU API missing');
        adapter=await navigator.gpu.requestAdapter({powerPreference:'high-performance'});
        if(!adapter)return stop('unavailable','WebGPU adapter unavailable');
        const info=adapter.info??await adapter.requestAdapterInfo?.();
        evidence.adapter={available:true,vendor:label(info?.vendor),architecture:label(info?.architecture),
          description:label(info?.description),fallback:info?.isFallbackAdapter??adapter.isFallbackAdapter??null,
          timestampQuery:adapter.features.has('timestamp-query')};
      }
      stage='runtime load';
      // The pinned full bundle contains the JS WebGPU provider with per-kernel
      // callbacks. The separate WASM-only bundle cannot select WebGPU.
      ort=await import(gpu?'/ort/ort.min.mjs':'/ort/ort.wasm.min.mjs');
      evidence.runtime=ort.env.versions.web;
      if(evidence.runtime!==runtime)throw Error();
      ort.env.wasm.numThreads=1;
      ort.env.wasm.proxy=false;
      ort.env.wasm.wasmPaths=location.origin+'/ort/';
      const options={executionProviders:[name],graphOptimizationLevel:'disabled'};
      if(gpu){
        ort.env.webgpu.adapter=adapter;
        ort.env.webgpu.profiling={mode:'default',ondata(event){
          if(isTacticalProfile(event))profile.push(event.endTime-event.startTime);
        }};
        options.preferredOutputLocation='gpu-buffer';
        options.extra={session:{disable_cpu_ep_fallback:'1'}};
      }
      stage='session creation';
      session=await ort.InferenceSession.create(bytes,options);
      if(session.inputNames.join(',')!=='observation'||session.outputNames.join(',')!=='scores')throw Error();
      evidence.cpuResults=0;
      if(gpu){
        device=await ort.env.webgpu.device;
        evidence.sameAdapter=ort.env.webgpu.adapter===adapter;
        evidence.gpuReadbacks=0;
        evidence.deviceLost=false;
        evidence.deviceErrors=0;
        device.addEventListener('uncapturederror',()=>evidence.deviceErrors++);
        void device.lost.then(()=>{evidence.deviceLost=true;});
      }
    }
    const loadMs=clock()-began;
    async function runOrt(x){
      let observation,scores;
      try{
        observation=new ort.Tensor('float32',Float32Array.from(x),[1,16]);
        ({scores}=await session.run({observation}));
        if(scores.type!=='float32'||scores.dims.join(',')!=='1,3')throw Error();
        const onDevice=scores.location==='gpu-buffer';
        if(gpu&&onDevice&&scores.gpuBuffer?.size>=12)evidence.gpuReadbacks++;
        if(scores.location==='cpu')evidence.cpuResults++;
        const value=Array.from(onDevice?await scores.getData():scores.data);
        return {scores:value,bias:decodeScores(value)};
      }finally{scores?.dispose();observation?.dispose();}
    }
    stage='warmup';
    for(let i=0;i<warmup;i++){
      const x=observations[i%observations.length];
      if(native)native.infer(x);
      else await runOrt(x);
      if(gpu&&i+1===probes){
        await device.queue.onSubmittedWorkDone();
        ort.env.webgpu.profiling.mode='off';
      }
    }
    stage='measurement';
    const rows=[],start=clock();
    for(let i=0;i<samples;i++){
      const x=observations[i%observations.length],at=clock();
      const result=native?{bias:native.infer(x)}:await runOrt(x);
      rows.push({...result,elapsed:clock()-at});
    }
    const batchMs=clock()-start;
    if(gpu){
      await device.queue.onSubmittedWorkDone();
      evidence.profiledMatMuls=profile.length;
      evidence.profileTimestampDeltasNs=profile.length?timings(profile):null;
    }
    // Snapshot any device faults before intentional session teardown.
    return {status:'completed',rows,loadMs,batchMs,evidence:structuredClone(evidence)};
  }catch{return stop('failed',stage);}
  finally{
    native?.close();
    await session?.release();
    bytes?.fill(0);
  }
}

self.onmessage=async({data})=>{
  self.onmessage=null;
  try{self.postMessage(await measure(data));}
  catch{self.postMessage({status:'failed',reason:'provider teardown'});}
};
