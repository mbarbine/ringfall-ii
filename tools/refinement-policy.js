// Shared by the offline native evaluator and the local browser shadow.
// No network, match authority, executable model formats or persistent state.
export const FEATURES=Object.freeze([
  'bias','distance','closing','stamina','rush','retreat','shell','pace',
  'last-strike','failed-strikes','grip-share','opponent-strikes',
  'quiet','preferred-strike','patience','risk'
]);
export const ACTIONS=Object.freeze(['punch','kick','grapple']);
export const WEIGHT_SCALE=32;
export const FEATURE_SCALE=127;
export const MODEL_SIZE=FEATURES.length*ACTIONS.length;
export const MODEL_BYTES=4096;
export const DEADLINE_MS=1;
export const POLICY_VERSION='1.0.0';
const width=FEATURES.length;
const exactInteger=(x,limit)=>Number.isInteger(x)&&Math.abs(x)<=limit;
const clip=(v,cap)=>Math.max(-cap,Math.min(cap,Math.round(v)))||0;

function integers(values,n){
  if(!Array.isArray(values)||values.length!==n)return false;
  for(let i=0;i<n;i++)if(!exactInteger(values[i],127))return false;
  return true;
}

export function validObservation(values){
  return integers(values,width)&&values[0]===FEATURE_SCALE;
}

// A 16-element dot product is bounded by 258064. Each operation is exact
// within integer precision. Quantization is identical in Node and the Worker.
export function compilePolicy(coefficients){
  if(!integers(coefficients,MODEL_SIZE))throw Error('Invalid quantized policy');
  const weights=Int8Array.from(coefficients);
  let disabled=false;
  function infer(x){
    if(disabled||!validObservation(x))return null;
    let hand=0,leg=0,tie=0;
    for(let i=0;i<width;i++){
      hand+=x[i]*weights[i];
      leg+=x[i]*weights[width+i];
      tie+=x[i]*weights[2*width+i];
    }
    const units=WEIGHT_SCALE*FEATURE_SCALE;
    return [clip(20*(leg-hand)/units,32),clip(9*(2*tie-hand-leg)/units,24)];
  }
  return Object.freeze({infer,close(){disabled=true;weights.fill(0);}});
}

const hash=value=>typeof value==='string'&&/^[0-9a-f]{64}$/.test(value);
const commit=value=>typeof value==='string'&&/^[0-9a-f]{40}$/.test(value);
const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');

export function compatiblePin(pin){
  return pin?.rules===39&&commit(pin.revision)&&hash(pin.sha256)&&
    pin.version===POLICY_VERSION&&pin.scope==='offline-shadow';
}

// Canonical fields in fixed order. Models trained with restricted assets
// stay in the private native process and do not use this export format.
export function syntheticModelBytes({revision,datasetSha256,configurationSha256,seed,weights}){
  if(!commit(revision)||!hash(datasetSha256)||!hash(configurationSha256)||
     !Number.isSafeInteger(seed)||seed<0||seed>0xffffffff||!integers(weights,MODEL_SIZE))
    throw Error('Invalid model identity or weights');
  const artifact={
    schema:'frwf2.refinement.linear.v1',version:POLICY_VERSION,rules:39,
    source:'synthetic-only',scope:'offline-shadow',promotionAuthorized:false,
    revision,datasetSha256,configurationSha256,seed,features:FEATURES,actions:ACTIONS,
    featureScale:FEATURE_SCALE,weightScale:WEIGHT_SCALE,deadlineMs:DEADLINE_MS,weights
  };
  const bytes=new TextEncoder().encode(JSON.stringify(artifact));
  if(bytes.length>MODEL_BYTES)throw Error('Model size budget exceeded');
  return bytes;
}

function unavailable(reason){
  return Object.freeze({ready:false,reason,infer:()=>null,close(){}});
}

// The SHA comes from a separately held manifest. Digest equality is a byte
// check, not authorization. Rejection and deadline fallback mean no tilt.
export async function openShadowPolicy(bytes,pin,clock=()=>globalThis.performance.now()){
  if(!(bytes instanceof Uint8Array)||bytes.byteLength===0||bytes.byteLength>MODEL_BYTES||
     !compatiblePin(pin))return unavailable('incompatible');
  if(!globalThis.crypto?.subtle||typeof clock!=='function')return unavailable('unavailable');
  let model;
  try{
    const {sha256,revision}=pin;
    const snapshot=new Uint8Array(bytes);
    const digest=hex(await globalThis.crypto.subtle.digest('SHA-256',snapshot));
    if(digest!==sha256)return unavailable('integrity');
    const value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(snapshot));
    const canonical=syntheticModelBytes(value);
    if(revision!==value.revision||snapshot.length!==canonical.length||
       canonical.some((v,i)=>v!==snapshot[i]))return unavailable('schema');
    model=compilePolicy(value.weights);
    const neutral=FEATURES.map((_,i)=>i===0?FEATURE_SCALE:0);
    for(let i=0;i<32;i++)model.infer(neutral);
    let misses=0;
    return Object.freeze({ready:true,sha256:digest,
      infer(x){
        try{
          const start=clock(),bias=model.infer(x),elapsed=clock()-start;
          if(bias&&Number.isFinite(elapsed)&&elapsed>=0&&elapsed<=DEADLINE_MS)return bias;
        }catch{}
        misses++;
        return null;
      },
      get fallbacks(){return misses;},
      close:model.close
    });
  }catch{
    model?.close();
    return unavailable('schema');
  }
}
