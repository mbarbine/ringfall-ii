// tests/pwa-launch-publication.test.js
// Isolate the exact controller launch functions with controlled browser callbacks.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const controllerSource=readFileSync(new URL('../src/pwa.js',import.meta.url),'utf8');
const start=controllerSource.indexOf('  function acceptLaunch(params) {');
const end=controllerSource.indexOf('  function refresh() {',start);
assert(start>=0&&end>start,'launch controller boundaries must exist');
const source=controllerSource.slice(start,end);
function harness(){
  let disposed=false,admitted=true,idle=true,lease=null,maintenance=null,firstLaunch=true;
  const origin='https://frwf2.ja1.io',win={location:{origin}},initialLaunch=origin+'/';
  const pendingLaunchMessage='A new FRWF2 link is waiting. Return to the match desk to open it.';
  const state={pendingLaunch:null,message:''},launches=[];
  const safeIdle=()=>!disposed&&idle;
  const safeLaunchURL=(value,origin)=>typeof value==='string'&&value.startsWith(origin+'/?')?value:null;
  const launchIdentity=value=>value;
  let observer=()=>{},launchObserver=()=>{};
  const notify=()=>{if(!disposed)observer();};
  const onLaunch=url=>{launches.push(url);launchObserver(url);};
  const actions=eval(`(()=>{${source}\nreturn {acceptLaunch,openPendingLaunch,dismissPendingLaunch};})()`);
  return {state,launches,receive:q=>actions.acceptLaunch({targetURL:origin+'/?'+q}),open:actions.openPendingLaunch,dismiss:actions.dismissPendingLaunch,
    idle:v=>idle=v,admit:v=>admitted=v,lock:v=>lease=v,dispose:()=>disposed=true,observe:fn=>observer=fn,onLaunch:fn=>launchObserver=fn};
}
const url=q=>'https://frwf2.ja1.io/?'+q;
test('fresh admitted launch supersedes a previously queued link',()=>{const h=harness();h.idle(false);h.receive('quick=1');h.idle(true);h.receive('film=1');assert.equal(h.state.pendingLaunch,null);h.open();assert.deepEqual(h.launches,[url('film=1')]);});
test('opening a queued link commits before observers can reenter',()=>{const h=harness();h.idle(false);h.receive('quick=1');h.idle(true);h.observe(()=>{h.observe(()=>{});h.receive('film=1');});h.open();assert.deepEqual(h.launches,[url('quick=1'),url('film=1')]);});
test('queued route does not auto-open when idle and stays blocked by lease',()=>{const h=harness();h.idle(false);h.receive('quick=1');h.idle(true);h.lock({});h.open();assert.deepEqual(h.launches,[]);h.lock(null);h.open();assert.deepEqual(h.launches,[url('quick=1')]);assert.equal(h.state.pendingLaunch,null);});
test('busy newer link replaces old queued link',()=>{const h=harness();h.idle(false);h.receive('quick=1');h.receive('film=1');h.idle(true);h.open();assert.deepEqual(h.launches,[url('film=1')]);});
test('unrelated status message survives dispatch',()=>{const h=harness();h.idle(false);h.receive('quick=1');h.state.message='Maintenance notice';h.idle(true);h.open();assert.equal(h.state.message,'Maintenance notice');});
test('dismiss and invalid request preserve admission boundaries',()=>{const h=harness();h.admit(false);h.receive('quick=1');h.open();assert.deepEqual(h.launches,[]);h.dismiss();h.admit(true);h.open();assert.deepEqual(h.launches,[]);});
test('a launch callback may queue a newer link without losing it',()=>{const h=harness();h.idle(false);h.receive('quick=1');h.idle(true);h.onLaunch(()=>{h.idle(false);h.receive('film=1');});h.open();assert.equal(h.state.pendingLaunch,url('film=1'));assert.deepEqual(h.launches,[url('quick=1')]);});
