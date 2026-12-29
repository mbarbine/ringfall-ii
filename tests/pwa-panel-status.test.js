// tests/pwa-panel-status.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

// Exercise the actual panel renderer with a controlled controller state source.
// No service-worker, storage or browser lifecycle qualification is implied.
const source=readFileSync(new URL('../src/pwa.js',import.meta.url),'utf8');
const format=source.slice(source.indexOf('export const formatStorage='),source.indexOf(';',source.indexOf('export const formatStorage='))+1);
const panel=source.slice(source.indexOf('const appMarkup='));
assert.ok(format.startsWith('export const formatStorage='));
assert.ok(panel.startsWith('const appMarkup='));
const readyPack={ready:true,downloading:false,completed:4,total:4,bytes:100,totalBytes:100,removable:true};
const base={supported:true,registered:true,online:true,busy:false,updateLocked:false,capabilities:{},offline:readyPack};
function fixture(state){
  const nodes=new Map();let render;
  const mount={classList:{add(){}},setAttribute(){},querySelector(selector){
    if(!nodes.has(selector))nodes.set(selector,{addEventListener(){},removeEventListener(){}});
    return nodes.get(selector);
  }};
  const get=name=>mount.querySelector(`[data-pwa-${name}]`);
  const createPwaController=({onState})=>{render=onState;onState(state);return {snapshot:()=>state,dispose(){}};};
  const attach=vm.runInNewContext(`${format.replace('export ','')}\n${panel.replace('export function attachPwa','function attachPwa')}\nattachPwa`,{createPwaController});
  attach({mount});return {get,render};
}
test('active removal does not present stale readiness on either control',()=>{
  const f=fixture({...base,busy:true});
  assert.equal(f.get('offline-label').textContent,'Offline storage operation is finishing');
  assert.equal(f.get('download').textContent,'Offline storage operation is finishing');
  assert.equal(f.get('download').disabled,true);assert.equal(f.get('clear').disabled,true);
  f.render({...base,offline:null});
  assert.equal(f.get('offline-label').textContent,'Download the game for offline play');
  assert.equal(f.get('download').disabled,false);
});
test('operation awaiting the first progress report is not idle',()=>{
  const f=fixture({...base,busy:true,offline:null});
  assert.equal(f.get('offline-label').textContent,'Offline storage operation is finishing');
  assert.equal(f.get('download').textContent,'Offline storage operation is finishing');
  assert.equal(f.get('progress').hidden,true);
});
test('active progress outranks a stale ready flag and retains pause access',()=>{
  const f=fixture({...base,busy:true,offline:{...readyPack,downloading:true}});
  assert.equal(f.get('offline-label').textContent,'Downloading game files…');
  assert.equal(f.get('download').textContent,'Downloading game files…');
  assert.equal(f.get('download').disabled,true);assert.equal(f.get('progress').hidden,false);
  assert.equal(f.get('cancel').hidden,false);assert.equal(f.get('progress').value,100);
});
test('completed and partial packs preserve their ordinary controls',()=>{
  const f=fixture(base);
  assert.equal(f.get('offline-label').textContent,'Ready for offline local play');
  assert.equal(f.get('download').textContent,'Offline game ready');
  assert.equal(f.get('download').disabled,true);assert.equal(f.get('clear').disabled,false);
  f.render({...base,offline:{...readyPack,ready:false,completed:1,bytes:25}});
  assert.equal(f.get('offline-label').textContent,'Offline download incomplete');
  assert.equal(f.get('download').textContent,'Resume offline download');
  assert.equal(f.get('download').disabled,false);
});
test('recovery, update and error affordances remain visible during maintenance',()=>{
  const f=fixture({...base,busy:true,recoveryAvailable:true,update:'available',error:'Storage error'});
  assert.equal(f.get('recover').hidden,false);assert.equal(f.get('update').hidden,false);
  assert.equal(f.get('update').disabled,true);assert.equal(f.get('error').hidden,false);
  assert.equal(f.get('error').textContent,'Storage error');
});
