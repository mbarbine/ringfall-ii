// tests/actor-sources.test.js
// Prove speculative and foreground loads use identical cache identities and retry failures.
import test from "node:test";
import assert from "node:assert/strict";
import {createActorSourceCache} from "../src/actor-sources.js";
import {AssetScheduler} from "../src/asset-scheduler.js";

const specs={
  chad:{model:"chad.glb",skin:"chad.webp",hair:"hair.webp"},
  dale:{model:"dale.glb",skin:"dale.webp",hair:"hair.webp"},
  atlas:{model:"shared.glb",skin:"atlas.webp",hair:"atlas.webp"},
};
function deferred() {
  let resolve,reject;
  const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});
  return {promise,resolve,reject};
}
const turn=()=>new Promise(resolve=>setImmediate(resolve));
function fixture(overrides={}) {
  const calls=[],priorities=[];
  const cache=createActorSourceCache({specs,
    loadModel:async url=>{calls.push(["model",url]);return {url};},
    loadTexture:async(url,body)=>{calls.push(["texture",url,body]);return {url,body};},
    schedule:(load,priority)=>{priorities.push(priority);return Promise.resolve().then(load);},
    ...overrides,
  });
  return {cache,calls,priorities};
}

test("simultaneous warm and real loads share every original source without cloning actors",async()=>{
  const {cache,calls,priorities}=fixture();
  const [warm,real]=await Promise.all([cache.warm("chad"),cache.load("chad")]);
  for(const name of ["gltf","skin","hair","reference"])assert.equal(warm[name],real[name]);
  assert.deepEqual(calls,[["model","chad.glb"],["texture","chad.webp",true],
    ["texture","hair.webp",false],["texture","/portraits/chad.png",false]]);
  assert.deepEqual(priorities,[12,10,6,6],"foreground adoption before scheduling uses normal priorities");
  await cache.load("chad");
  assert.equal(calls.length,4);
});

test("foreground loads retain the existing model, body and hair priorities",async()=>{
  const {cache,priorities}=fixture();
  await cache.load("chad");
  assert.deepEqual(priorities,[12,10,6,6]);
});

test("Start promotes its already-queued model and body ahead of medium-priority venue work",async()=>{
  const scheduler=new AssetScheduler(1),gate=deferred(),started=[];
  const active=scheduler.run(()=>gate.promise,20);
  const {cache}=fixture({
    loadModel:async url=>{started.push("model");return {url};},
    loadTexture:async(url,body)=>{started.push("body");return {url,body};},
    schedule:(work,priority)=>scheduler.run(work,priority),
    promote:(request,priority)=>scheduler.promote(request,priority),
  });
  const warm=cache.warm("atlas");
  await turn();
  const venue=scheduler.run(()=>started.push("venue"),6);
  assert.equal(scheduler.stats().queued,3);
  const real=cache.load("atlas");
  assert.equal(scheduler.stats().queued,3,"adoption does not schedule duplicate downloads");
  gate.resolve();
  const [warmed,loaded]=await Promise.all([warm,real,active,venue]);
  assert.deepEqual(started,["model","body","venue"]);
  assert.equal(warmed.gltf,loaded.gltf);
  assert.equal(warmed.skin,loaded.skin);
  assert.equal(loaded.skin,loaded.hair);
  assert.equal(scheduler.stats().peak,1);
});

test("a saturated six-slot scheduler promotes the selected cast without adding downloads",async()=>{
  const scheduler=new AssetScheduler(6),gates=Array.from({length:6},deferred),started=[];
  const blockers=gates.map(gate=>scheduler.run(()=>gate.promise,20));
  const {cache}=fixture({
    loadModel:async url=>{started.push(url);return {url};},
    loadTexture:async(url,body)=>{started.push(url);return {url,body};},
    schedule:(work,priority)=>scheduler.run(work,priority),
    promote:(request,priority)=>scheduler.promote(request,priority),
  });
  const warm=cache.warm("chad");
  await turn();
  const venues=Array.from({length:3},(_,i)=>scheduler.run(()=>started.push("venue"+i),4));
  assert.equal(scheduler.stats().active,6);
  assert.equal(scheduler.stats().queued,7);
  const first=cache.load("chad"),second=cache.load("chad");
  assert.equal(scheduler.stats().queued,7);
  // Release one occupied slot first: all adopted jobs must outrank the venue queue.
  gates[0].resolve();
  const [warmed,one,two]=await Promise.all([warm,first,second]);
  for(const gate of gates.slice(1))gate.resolve();
  await Promise.all([...blockers,...venues]);
  assert.deepEqual(started,["chad.glb","chad.webp","hair.webp","/portraits/chad.png","venue0","venue1","venue2"]);
  for(const name of ["gltf","skin","hair","reference"]){
    assert.equal(warmed[name],one[name]);assert.equal(one[name],two[name]);
  }
  assert.equal(scheduler.stats().peak,6);
});

test("foreground joiners share one retry when an in-flight speculative model fails",async()=>{
  const pending=deferred();let models=0;
  const {cache,calls,priorities}=fixture({loadModel:async url=>{
    if(++models===1)return pending.promise;
    return {url};
  }});
  const warm=cache.warm("chad");
  await turn();
  assert.equal(models,1);
  const first=cache.load("chad"),second=cache.load("chad");
  pending.reject(Error("Background transfer interrupted"));
  const [warmed,one,two]=await Promise.all([warm,first,second]);
  assert.equal(models,2);
  assert.equal(warmed.gltf,one.gltf);
  assert.equal(one.gltf,two.gltf);
  assert.equal(one.gltf.url,"chad.glb");
  assert.equal(calls.filter(call=>call[0]==="texture").length,3);
  assert.deepEqual(priorities,[-1,-1,-1,-1,12]);
});

test("an in-flight speculative body failure gets one shared foreground retry",async()=>{
  const pending=deferred(),seen=[];let bodies=0;
  const {cache,priorities}=fixture({loadTexture:async(url,body)=>{
    seen.push(url);
    if(url==="chad.webp"&&++bodies===1)return pending.promise;
    return {url,body};
  }});
  const warm=cache.warm("chad");
  await turn();
  const first=cache.load("chad"),second=cache.load("chad");
  pending.reject(Error("Background image interrupted"));
  const [warmed,one,two]=await Promise.all([warm,first,second]);
  assert.equal(bodies,2);
  assert.equal(warmed.skin,one.skin);
  assert.equal(one.skin,two.skin);
  assert.equal(seen.filter(url=>url==="hair.webp").length,1);
  assert.deepEqual(priorities,[-1,-1,-1,-1,10]);
});

test("a failed foreground retry is evicted and does not trigger a third automatic attempt",async()=>{
  const pending=deferred();let models=0;
  const retryFailure=Error("Foreground retry failed");
  const {cache}=fixture({loadModel:async url=>{
    models++;
    if(models===1)return pending.promise;
    if(models===2)throw retryFailure;
    return {url};
  }});
  const warm=cache.warm("atlas");
  await turn();
  const first=cache.load("atlas"),second=cache.load("atlas");
  const settled=Promise.allSettled([warm,first,second]);
  pending.reject(Error("Background failed"));
  const results=await settled;
  assert.equal(models,2);
  for(const result of results){assert.equal(result.status,"rejected");assert.equal(result.reason,retryFailure);}
  assert.equal((await cache.load("atlas")).gltf.url,"shared.glb");
  assert.equal(models,3,"a subsequent explicit load may retry the evicted source");
});

test("ordinary foreground failures are preserved even if a warm caller joins",async()=>{
  const pending=deferred();let models=0;
  const failure=Error("Ordinary download failed");
  const {cache}=fixture({loadModel:async url=>++models===1?pending.promise:{url}});
  const first=cache.load("atlas");
  await turn();
  const second=cache.load("atlas"),warm=cache.warm("atlas");
  const settled=Promise.allSettled([first,second,warm]);
  pending.reject(failure);
  for(const result of await settled){assert.equal(result.status,"rejected");assert.equal(result.reason,failure);}
  assert.equal(models,1,"foreground failures do not acquire an automatic retry policy");
  assert.equal((await cache.load("atlas")).gltf.url,"shared.glb");
  assert.equal(models,2);
});

test("a shared body and hair atlas is prepared once and custom designs do not request likeness portraits",async()=>{
  const {cache,calls}=fixture();
  const atlas=await cache.warm("atlas",{base:"atlas",name:"King of England"});
  assert.equal(atlas.skin,atlas.hair);
  assert.equal(atlas.reference,null);
  assert.deepEqual(calls,[["model","shared.glb"],["texture","atlas.webp",true]]);
  await cache.warm("chad",{base:"chad"});
  assert.ok(!calls.some(call=>call[1]==="/portraits/chad.png"));
  await cache.load("chad");
  assert.equal(calls.filter(call=>call[1]==="chad.glb").length,1);
  assert.equal(calls.filter(call=>call[1]==="/portraits/chad.png").length,1);
});

test("a failed speculative model is retried by the real load without repeating successful textures",async()=>{
  let models=0;
  const {cache,calls}=fixture({loadModel:async url=>{
    if(++models===1)throw Error("Download interrupted");
    return {url};
  }});
  await assert.rejects(cache.warm("chad"),/interrupted/);
  const loaded=await cache.load("chad");
  assert.equal(loaded.gltf.url,"chad.glb");
  assert.equal(models,2);
  assert.equal(calls.filter(call=>call[0]==="texture").length,3);
});

test("a failed speculative texture retries and cannot leave a cached rejected promise",async()=>{
  const seen=[];
  let failed=false;
  const {cache}=fixture({loadTexture:async(url,body)=>{
    seen.push(url);
    if(url==="chad.webp"&&!failed){failed=true;throw Error("Image failed");}
    return {url,body};
  }});
  await assert.rejects(cache.warm("chad"),/Image failed/);
  const loaded=await cache.load("chad");
  assert.equal(loaded.skin.url,"chad.webp");
  assert.equal(seen.filter(url=>url==="chad.webp").length,2);
  assert.equal(seen.filter(url=>url==="hair.webp").length,1);
});

test("an unavailable optional portrait does not fail core assets and may recover on Start",async()=>{
  let portraits=0;
  const {cache}=fixture({loadTexture:async(url,body)=>{
    if(url.startsWith("/portraits/")&&++portraits===1)throw Error("Portrait offline");
    return {url,body};
  }});
  assert.equal((await cache.warm("chad")).reference,null);
  assert.equal((await cache.load("chad")).reference.url,"/portraits/chad.png");
  assert.equal(portraits,2);
});

test("the existing asset scheduler bounds mixed foreground and speculative requests",async()=>{
  const scheduler=new AssetScheduler(2);
  let active=0,peak=0;
  const load=async url=>{
    active++;peak=Math.max(peak,active);
    await new Promise(resolve=>setImmediate(resolve));
    active--;return {url};
  };
  const {cache}=fixture({loadModel:load,loadTexture:load,schedule:(work,priority)=>scheduler.run(work,priority)});
  await Promise.all([cache.warm("chad"),cache.load("dale"),cache.warm("atlas")]);
  assert.equal(peak,2);
  assert.ok(scheduler.stats().peak<=2);
});

test("unknown actor IDs fail before any request is scheduled",async()=>{
  const {cache,priorities}=fixture();
  await assert.rejects(cache.warm("not-a-wrestler"),/Unknown actor/);
  await assert.rejects(cache.warm("constructor"),/Unknown actor/);
  assert.deepEqual(priorities,[]);
});
