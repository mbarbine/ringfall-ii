// tests/presentation-ots-finite.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {otsFrame} from '../src/match-cinema.js';

const finiteFrame = frame => {
  for (const vector of [frame.position, frame.target, frame.forward]) {
    assert.ok(Object.values(vector).every(Number.isFinite), JSON.stringify(vector));
  }
  assert.ok(Math.abs(Math.hypot(frame.forward.x, frame.forward.z)-1)<1e-12);
};

test('missing featured position anchors the shot at the available opponent', () => {
  const b=Object.freeze({x:2,z:-3});
  for (const a of [null, undefined, {x:NaN,z:Infinity}]) {
    const frame=otsFrame(a,b);
    finiteFrame(frame);
    assert.deepEqual(frame,otsFrame(b,b));
  }
});

test('missing opponent position anchors the shot at the available featured actor', () => {
  const a=Object.freeze({x:-2,z:4});
  for (const b of [null, undefined, {x:-Infinity,z:NaN}]) {
    const frame=otsFrame(a,b);
    finiteFrame(frame);
    assert.deepEqual(frame,otsFrame(a,a));
  }
});

test('partial actor positions retain finite coordinates without coercion', () => {
  const a=Object.freeze({x:3,z:NaN}),b=Object.freeze({x:'8',z:7});
  assert.deepEqual(otsFrame(a,b),otsFrame({x:3,z:7},{x:3,z:7}));
  finiteFrame(otsFrame(a,b));
});

test('missing positions and malformed lens options have deterministic finite defaults', () => {
  const origin={x:0,z:0};
  assert.deepEqual(otsFrame(null,null,null),otsFrame(origin,origin));
  assert.deepEqual(otsFrame(origin,origin,{back:NaN,side:Infinity,height:'2'}),otsFrame(origin,origin));
  assert.deepEqual(otsFrame(origin,origin,{back:2,side:NaN,height:3}),otsFrame(origin,origin,{back:2,height:3}));
});

test('overflowing finite inputs cannot poison the camera and later valid shots recover', () => {
  const max=Number.MAX_VALUE;
  finiteFrame(otsFrame({x:-max,z:max},{x:max,z:-max}));
  finiteFrame(otsFrame({x:-max,z:0},{x:0,z:0},{back:max,side:max,height:1}));
  const a={x:1,z:2},b={x:-3,z:4};
  assert.deepEqual(otsFrame(a,b),otsFrame(a,b,{back:1.55,side:.62,height:1.52}));
});
