// tests/module-start-recovery.test.js
// Exercise the exact match-start failure handler, without constructing an arena.
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const main=readFileSync(new URL("../src/main.js",import.meta.url),"utf8");
const start=main.indexOf("function problem(e, token)"),end=main.indexOf("async function play(",start);
assert.ok(start>=0&&end>start);
const source=main.slice(start,end);
function fixture({online=true,supported=true}={}){
  const overlays=[],calls=[],retirements=[];
  const get=Function("overlay","leave","pwa","revealDeskSection","document","navigator","location",
    "retireCombatLearning",
    "let epoch=7;\n"+source+"\nreturn {handler:problem,advance:()=>epoch++};");
  const api=get((...args)=>overlays.push(args),()=>{api.advance();calls.push("leave");},
    {snapshot:()=>({supported}),checkUpdate:()=>{calls.push("check");return Promise.resolve();}},
    (_doc,section,options)=>calls.push([section,options]),{}, {onLine:online},
    {assign:path=>calls.push(["navigate",path])},()=>retirements.push("retired"));
  return {...api,overlays,calls,retirements};
}
for(const message of ["Importing a module script failed.","Failed to fetch dynamically imported module: /assets/arena.js","error loading dynamically imported module"]){
  test("module start failure offers the existing safe update flow: "+message,()=>{
    const f=fixture();f.handler(new TypeError(message),7);
    assert.deepEqual(f.retirements,["retired"],"the failed current card must retire local learning");
    const [,title,description,actions]=f.overlays[0];
    assert.equal(title,"Game files could not load");
    assert.match(description,/saved progress/);
    assert.deepEqual(actions.map(a=>a[0]),["Check for game update","Return to desk"]);
    assert.deepEqual(f.calls,[]);
    actions[0][1]();
    assert.deepEqual(f.calls,["leave",["offline-play",{focus:true,scroll:true}],"check"]);
    actions[0][1]();
    assert.equal(f.calls.length,3);
  });
}
test("without service worker support the explicit reload goes to the desk, not a deep link",()=>{
  const f=fixture({supported:false});f.handler(Error("Importing a module script failed."),7);
  assert.deepEqual(f.retirements,["retired"]);
  const actions=f.overlays[0][3];assert.equal(actions[0][0],"Reload match desk");
  assert.deepEqual(f.calls,[]);actions[0][1]();
  assert.deepEqual(f.calls,["leave",["navigate","/"]]);
});
test("offline and outdated match callbacks cannot start network or reload work",()=>{
  const f=fixture({online:false});f.handler(Error("Importing a module script failed."),7);
  assert.deepEqual(f.retirements,["retired"]);
  assert.match(f.overlays[0][2],/Reconnect/);assert.equal(f.overlays[0][3].length,1);
  f.advance();f.handler(Error("Importing a module script failed."),7);
  assert.equal(f.overlays.length,1);assert.deepEqual(f.calls,[]);
  assert.deepEqual(f.retirements,["retired"],"a superseded failure cannot retire the next card's learning");
});
test("unrelated match errors keep the original error and return action",()=>{
  const f=fixture();f.handler(Error("WebGL context unavailable"),7);
  assert.deepEqual(f.retirements,["retired"]);
  assert.deepEqual(f.overlays[0].slice(0,3),["Match desk","Unable to start","WebGL context unavailable"]);
  assert.deepEqual(f.overlays[0][3].map(a=>a[0]),["Return to desk"]);
});
