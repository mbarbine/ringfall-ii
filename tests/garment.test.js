// tests/garment.test.js
import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { settleCollar } from "../src/garment.js";
import { buildActor } from "../src/actors.js";
import { updateAthlete } from "../src/athlete.js";
import { createMatch } from "../src/simulation.js";
import art from "../src/data/visuals.json" with {type:"json"};

test("collar cleanup preserves all face pixels, costume graphics, source alpha and pixels outside the seam",()=>{
  const width=1024,height=1024,pixels=new Uint8ClampedArray(width*height*4);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const cloth=x>=220 && x<580 && y>=83+(x%11<3?7:0);
    pixels.set(cloth?[43,48,54,255]:[237,187,151,255],(y*width+x)*4);
  }
  const before=pixels.slice();
  assert.ok(settleCollar(pixels,width,height)>0);
  let changed=0;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const i=(y*width+x)*4;
    assert.equal(pixels[i+3],before[i+3]);
    if(pixels[i]===before[i] && pixels[i+1]===before[i+1] && pixels[i+2]===before[i+2])continue;
    changed++;
    assert.ok(x>=220 && x<=580 && y>=70 && y<=105,"paint change escaped the existing collar seam");
  }
  assert.ok(changed>100 && changed<4000);
  assert.equal(settleCollar(new Uint8ClampedArray(40),20,20),0);
});

test("fresh blood follows a real head impact, dries without losing the stain and respects the blood toggle",async()=>{
  const bytes=await readFile(new URL("../public"+art.fighters.chad.model,import.meta.url));
  const {scene}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),"");
  const actor=buildActor("chad",scene),surface=actor.surfaces[0];
  try {
    const f=createMatch({ids:["chad","dale"]}).players[0];
    f.wear=[.82,.56];f.reaction={t:100,zone:"head",side:-1};
    updateAthlete(surface,f,0,true,100);
    assert.deepEqual(surface.fresh.value.toArray(),[1,0]);
    updateAthlete(surface,f,0,true,1800);
    assert.ok(surface.fresh.value.x<.01);
    assert.deepEqual(surface.wear.value.toArray(),[.82,.56]);
    updateAthlete(surface,f,0,false,100);
    assert.deepEqual(surface.fresh.value.toArray(),[0,0]);
    assert.deepEqual(surface.wear.value.toArray(),[0,0]);
    updateAthlete(surface,f,0,true,99);
    assert.deepEqual(surface.fresh.value.toArray(),[0,0],"seeking before an impact must not show future freshness");
  } finally {actor.release();}
});
