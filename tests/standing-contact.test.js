import assert from "node:assert/strict";
import test from "node:test";
import * as T from "three";
import {ContactLight} from "../src/contact-light.js";
import {standingContactCue,standingMarkedScale} from "../src/impact-spray.js";

const punch={type:"punch",outcome:"hit",side:1,n:7,impulse:1};
const kick={...punch,type:"kick"};
const guard={...kick,outcome:"block"};
const glow=new ContactLight(new T.Scene());
const pos=new T.Vector3(1,2,3);

test("confirmed punch is a brighter compact pop; kick has wider sweep and longer finish",()=>{
  const p=standingContactCue(39,punch,false), k=standingContactCue(39,kick,false);
  glow.draw(pos,punch,1/60,true,p);
  const [px,py]=glow.sprite.scale.toArray(), pa=glow.sprite.material.opacity;
  glow.draw(pos,kick,1/60,true,k);
  const [kx,ky]=glow.sprite.scale.toArray();
  assert.ok(kx/ky>px/py*1.5);
  assert.ok(glow.sprite.material.opacity<pa);
  assert.deepEqual(glow.sprite.position.toArray(),[1,2,3]);
  assert.ok(k.pace>p.pace && k.lift<p.lift);
  glow.draw(pos,punch,7/60,true,p);
  assert.equal(glow.sprite.visible,false);
  glow.draw(pos,kick,7/60,true,k);
  assert.equal(glow.sprite.visible,true);
});

test("old matches, guard, misses and ground contacts preserve their existing path",()=>{
  for (const [version,event,mat] of [[38,kick,false],[39,guard,false],[39,{...kick,outcome:"miss"},false],
    [39,{...punch,mat:true},false],[39,kick,true]]) {
    assert.equal(standingContactCue(version,event,mat),null);
  }
  glow.draw(pos,guard,.07,true);
  assert.equal(glow.sprite.visible,true);
  assert.equal(glow.sprite.material.map,glow.deflect);
  assert.equal(glow.sprite.scale.x,glow.sprite.scale.y);
  glow.draw(pos,{...kick,outcome:"miss"},0,true);
  assert.equal(glow.sprite.visible,false);
  glow.draw(pos,kick,0,false,standingContactCue(39,kick,false));
  assert.equal(glow.sprite.visible,false);
});

test("sprite has no frame-history dependency and reuses geometry and texture",()=>{
  const k=standingContactCue(39,kick,false);
  const state=()=>[...glow.sprite.scale.toArray(),glow.sprite.material.rotation,glow.sprite.material.opacity];
  glow.draw(pos,kick,3/60,true,k);
  const before=state(), sprite=glow.sprite, texture=glow.sprite.material.map;
  glow.draw(pos,punch,2/60,true,standingContactCue(39,punch,false));
  glow.draw(pos,kick,7/60,true,k);
  glow.draw(pos,kick,3/60,true,k);
  assert.deepEqual(state(),before);
  assert.equal(glow.sprite,sprite);
  assert.equal(glow.sprite.material.map,texture);
});

test("only a stronger already-marked standing accent grows, with a hard size cap",()=>{
  const p=standingContactCue(39,punch,false);
  assert.equal(standingMarkedScale(p,true,1,1),1);
  assert.equal(standingMarkedScale(p,false,1.6,1),1);
  assert.equal(standingMarkedScale(null,true,1.6,1),1);
  assert.equal(standingMarkedScale(p,true,1.6,0),1);
  assert.ok(standingMarkedScale(p,true,1.18,.5)>1);
  assert.equal(standingMarkedScale(p,true,9,1),1.18);
});
