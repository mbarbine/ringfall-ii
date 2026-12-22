// tests/primary-touch.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {primaryTouchPoint,tapPrimary} from './browser/native-touch-observer.mjs';

test('a native tap needs a visible, enabled and unobstructed primary control',t=>{
  const rect={x:15,y:70,width:51,height:30};
  const button={getBoundingClientRect:()=>rect,contains:el=>el===button,
    matches:()=>false,closest:()=>null,checkVisibility:()=>true};
  const saved=Object.getOwnPropertyDescriptor(globalThis,'document');
  t.after(()=>{
    if(saved)Object.defineProperty(globalThis,'document',saved);
    else delete globalThis.document;
  });
  const dom={querySelectorAll:()=>[button],elementFromPoint:()=>button};
  Object.defineProperty(globalThis,'document',{configurable:true,value:dom});
  assert.deepEqual(primaryTouchPoint('kick'),{x:41,y:85});
  dom.elementFromPoint=()=>({});
  assert.throws(()=>primaryTouchPoint('kick'),/Obstructed/);
  dom.elementFromPoint=()=>button;
  button.matches=()=>true;
  assert.throws(()=>primaryTouchPoint('kick'),/Unavailable/);
  button.matches=()=>false;
  button.checkVisibility=()=>false;
  assert.throws(()=>primaryTouchPoint('kick'),/Unavailable/);
  dom.querySelectorAll=()=>[];
  assert.throws(()=>primaryTouchPoint('kick'),/Expected one/);
});

test('a late target read cannot inject a delayed tap or trigger a retry',async()=>{
  let resolvePoint,taps=0;
  const pending=new Promise(resolve=>{resolvePoint=resolve});
  const page={evaluate:()=>pending,touchscreen:{tap:()=>taps++}};
  await assert.rejects(tapPrimary(page,'kick',5),/exceeded/);
  resolvePoint({x:41,y:85});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(taps,0);
});
