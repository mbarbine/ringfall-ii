// tests/pwa-install-admission.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const source=readFileSync(new URL("../src/pwa.js",import.meta.url),"utf8");
const start=source.indexOf("  async function install() {");
const end=source.indexOf("  async function storageInfo(",start);
assert.ok(start>=0,"install implementation must exist");
const excerpt=source.slice(start,end<0?undefined:end);
function setup({native,legacy,observe}={}) {
  return new Function("native","legacy","observe",`let disposed=false,nativeInstallFailed=false,deferredInstall=legacy;
    let reads=0,calls=0; const state={install:"idle",installed:false,installMessage:"",capabilities:{legacyInstall:!!legacy}};
    const nav=native?{install:()=>{calls++;return native(api);}}:{};
    const installGuidance=()=>"guidance",readInstalled=()=>{reads++;};
    const notify=()=>{if(!disposed)observe?.(api);};
    ${excerpt}
    const api={install,state,dispose:()=>{disposed=true;},installed:()=>{state.installed=true;state.install="installed";state.installMessage="confirmed";},calls:()=>calls,reads:()=>reads};return api;
  `)(native,legacy,observe);
}
test("disposal during prompting publication prevents the browser call",async()=>{
  const x=setup({native:async()=>{},observe:a=>a.dispose()});await x.install();assert.equal(x.calls(),0);
});
test("installation confirmed by a synchronous observer wins",async()=>{
  const x=setup({native:async()=>{},observe:a=>a.installed()});await x.install();assert.equal(x.calls(),0);assert.equal(x.state.install,"installed");
});
test("native completion cannot overwrite an installed event",async()=>{
  const x=setup({native:async a=>a.installed()});await x.install();assert.equal(x.state.install,"installed");assert.equal(x.state.installMessage,"confirmed");
});
test("native rejection cannot overwrite an installed event",async()=>{
  const x=setup({native:async a=>{a.installed();throw new Error("late rejection");}});await x.install();assert.equal(x.state.install,"installed");
});
test("legacy completion cannot overwrite an installed event",async()=>{
  let x;const legacy={prompt:async()=>x.installed(),userChoice:Promise.resolve({outcome:"dismissed"})};x=setup({legacy});await x.install();assert.equal(x.state.install,"installed");
});
test("disposed completion cannot mutate stale controller state",async()=>{
  const x=setup({native:async a=>a.dispose()});await x.install();assert.equal(x.state.install,"prompting");assert.equal(x.reads(),0);
});
test("ordinary native completion preserves requested status",async()=>{
  const x=setup({native:async()=>{}});await x.install();assert.equal(x.calls(),1);assert.equal(x.state.install,"requested");
});
test("ordinary legacy dismissal preserves dismissed status",async()=>{
  const x=setup({legacy:{prompt:async()=>{},userChoice:Promise.resolve({outcome:"dismissed"})}});await x.install();assert.equal(x.state.install,"dismissed");
});
