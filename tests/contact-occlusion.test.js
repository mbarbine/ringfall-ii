import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import {ContactLight} from "../src/contact-light.js";

test("current impact bloom takes a bounded camera-facing depth bias without sliding in screen space",()=>{
  const fx=new ContactLight(new T.Scene());
  const cam=new T.PerspectiveCamera(34,16/9,.05,100);
  const origin=new T.Vector3(.9,1.1,-.2);
  const hit={type:"punch",outcome:"hit",n:5,impulse:1.2};
  cam.position.set(2,2,8);cam.lookAt(0,1,0);cam.updateMatrixWorld();
  fx.draw(origin,hit,.02,true,null,true);
  fx.sprite.onBeforeRender(null,null,cam);
  const first=fx.sprite.position.clone();
  const delta=first.distanceTo(origin);
  const a=first.clone().project(cam), b=origin.clone().project(cam);
  assert.ok(delta>.14 && delta<=.150001);
  assert.ok(Math.abs(a.x-b.x)<1e-8 && Math.abs(a.y-b.y)<1e-8);
  assert.equal(fx.sprite.material.depthTest,true);
  assert.equal(fx.sprite.material.depthWrite,false);
  fx.sprite.onBeforeRender(null,null,cam);
  assert.deepEqual(fx.sprite.position.toArray(),first.toArray());
  fx.draw(origin,hit,.02,true); // compatibility presentation path
  fx.sprite.onBeforeRender(null,null,cam);
  assert.equal(fx.sprite.material.depthTest,false);
  assert.deepEqual(fx.sprite.position.toArray(),origin.toArray());
  fx.draw(origin,hit,.02,false,null,true);
  assert.equal(fx.sprite.visible,false);
  fx.draw(origin,{...hit,outcome:"miss"},.02,true,null,true);
  assert.equal(fx.sprite.visible,false);
});
