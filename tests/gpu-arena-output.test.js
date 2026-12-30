import test from "node:test";
import assert from "node:assert/strict";
import {ACESFilmicToneMapping,HalfFloatType,SRGBColorSpace,LinearSRGBColorSpace} from "three";
import {balancedOutput} from "../src/gpu-arena-output.js";

function device({hdr=true,samples=[4]}={}){
 let active=null;
 const target={capabilities:{maxSamples:4},width:960,outputColorSpace:SRGBColorSpace,
  toneMapping:ACESFilmicToneMapping,toneMappingExposure:1.03,calls:[],
  extensions:{has:name=>hdr&&name==="EXT_color_buffer_float"},
  getContext:()=>({getInternalformatParameter:()=>samples}),
  getDrawingBufferSize:v=>v.set(target.width,540),
  getRenderTarget:()=>active,setRenderTarget:x=>{active=x;},
  render:scene=>target.calls.push([scene,active])};
 return target;
}

test("Balanced composites into the real HDR target before one ACES output pass",()=>{
 const gpu=device(),draw=balancedOutput(gpu),scene={};
 draw({scene});
 const [[first,buffer],[screen,output]]=gpu.calls;
 assert.equal(first,scene);assert.equal(output,null);
 assert.equal(buffer.samples,4);assert.equal(buffer.texture.type,HalfFloatType);
 assert.equal(buffer.texture.colorSpace,LinearSRGBColorSpace);
 assert.equal(screen.material.uniforms.tDiffuse.value,buffer.texture);
 assert.equal(screen.material.uniforms.toneMappingExposure.value,gpu.toneMappingExposure);
 assert.ok("ACES_FILMIC_TONE_MAPPING" in screen.material.defines);
 assert.ok("SRGB_TRANSFER" in screen.material.defines);
 let free=0;buffer.addEventListener("dispose",()=>free++);
 draw({scene});assert.equal(buffer,gpu.calls[2][1]);
 gpu.width=1280;draw({scene});assert.equal(free,1);
 assert.equal(gpu.calls[4][1].width,1280);
 assert.equal(gpu.getRenderTarget(),null);
 draw.dispose();draw.dispose();
 assert.equal(screen.material.uniforms.tDiffuse.value,null);
 assert.throws(()=>draw({scene}),/Retired/);
});
test("unsupported precision keeps direct WebGL and a render failure always restores the canvas",()=>{
 for(const options of [{hdr:false},{samples:[2]},{samples:null}])assert.equal(balancedOutput(device(options)),null);
 const gpu=device(),draw=balancedOutput(gpu);
 gpu.render=()=>{throw Error("lost");};
 assert.throws(()=>draw({}),/lost/);assert.equal(gpu.getRenderTarget(),null);
 draw.dispose();
});
