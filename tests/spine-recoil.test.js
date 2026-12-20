// tests/spine-recoil.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {spineRecoil,applySpineRecoil} from '../src/spine-recoil.js';
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-12);
test('distributed recoil retains the authored angular budget and mirrors the impact side',()=>{
  for(const zone of ['head','body','leg',undefined])for(const sign of [-1,1])for(let i=0;i<=100;i++){
    const s={chestX:.105*Math.sin(i/10),chestZ:sign*.09*Math.sin(i/10),headX:.135*Math.sin(i/10),headY:sign*.10*Math.sin(i/10)};
    const r=spineRecoil(s,zone),mirror=spineRecoil({...s,chestZ:-s.chestZ,headY:-s.headY},zone);
    close(r.abdomenX+r.chestX,s.chestX);close(r.abdomenZ+r.chestZ,s.chestZ);
    close(r.abdomenZ,-mirror.abdomenZ);close(r.chestZ,-mirror.chestZ);
    assert.equal(r.headX,s.headX);assert.equal(r.headY,s.headY);
    assert.ok(Object.values(r).every(Number.isFinite));
    assert.ok(Math.abs(r.abdomenX)<=Math.abs(s.chestX));
  }
});
test('body contact engages more abdomen than head contact and invalid input cannot contaminate a pose',()=>{
  const s={chestX:.1,chestZ:.08,headX:.03,headY:.02};
  assert.ok(spineRecoil(s,'body').abdomenX>spineRecoil(s,'head').abdomenX);
  assert.ok(Object.values(spineRecoil({chestX:NaN,chestZ:Infinity,headX:undefined,headY:null})).every(x=>x===0));
});
const bone=()=>({x:0,y:0,z:0,rotateX(n){this.x+=n;},rotateY(n){this.y+=n;},rotateZ(n){this.z+=n;}});
test('application preserves pelvis and feet, refreshes matrices once and supports rigs without an abdomen',()=>{
  for(const abdomen of [true,false]){
    let updates=0;
    const pelvis=bone(),leftFoot=bone(),rightFoot=bone(),chest=bone(),head=bone();
    const actor={bones:{pelvis,leftFoot,rightFoot,chest,head,...(abdomen?{abdomen:bone()}:{})},root:{updateMatrixWorld(force){assert.equal(force,true);updates++;}}};
    assert.equal(applySpineRecoil(actor,{},'body'),false);assert.equal(updates,0);
    const s={chestX:.1,chestZ:-.08,headX:.03,headY:-.02};
    assert.equal(applySpineRecoil(actor,s,'body'),true);assert.equal(updates,1);
    close(chest.x+(actor.bones.abdomen?.x??0),s.chestX);
    close(chest.z+(actor.bones.abdomen?.z??0),s.chestZ);
    assert.equal(head.x,s.headX);assert.equal(head.y,s.headY);
    for(const b of [pelvis,leftFoot,rightFoot])assert.deepEqual([b.x,b.y,b.z],[0,0,0]);
  }
});
