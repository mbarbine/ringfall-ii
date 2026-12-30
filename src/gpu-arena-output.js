import {HalfFloatType,LinearSRGBColorSpace,Vector2,WebGLRenderTarget} from "three";
import {OutputPass} from "three/addons/postprocessing/OutputPass.js";

// The native renderer composites transparent surfaces into a linear half
// float target and maps to display colour once. WebGL normally applies
// that transform per material, before blending. Use the same output order
// on Balanced where full-resolution HDR and 4x MSAA are both available.
export function balancedOutput(renderer){
 if(!renderer.extensions.has("EXT_color_buffer_float"))return null;
 const gl=renderer.getContext();
 const samples=gl.getInternalformatParameter(gl.RENDERBUFFER,gl.RGBA16F,gl.SAMPLES);
 if(!Array.from(samples??[]).includes(4)||renderer.capabilities.maxSamples<4)return null;
 const pass=new OutputPass(),size=new Vector2();
 pass.renderToScreen=true;
 let target=null,disposed=false;
 function releaseTarget(){
  pass.uniforms.tDiffuse.value=null;
  target?.dispose();target=null;
 }
 function draw({scene,camera}){
  if(disposed)throw Error("Retired colour transform");
  const previous=renderer.getRenderTarget();
  if(previous)throw Error("Expected the Arena canvas");
  renderer.getDrawingBufferSize(size);
  if(!target||target.width!==size.x||target.height!==size.y){
   releaseTarget();
   target=new WebGLRenderTarget(size.x,size.y,{type:HalfFloatType,samples:4,
    colorSpace:LinearSRGBColorSpace,resolveDepthBuffer:false});
   target.texture.name="FRWF linear Arena colour";
  }
  try{
   renderer.setRenderTarget(target);
   renderer.render(scene,camera);
   pass.render(renderer,null,target);
  }finally{
   renderer.setRenderTarget(previous);
  }
 }
 draw.releaseTarget=releaseTarget;
 draw.dispose=()=>{
  if(disposed)return;
  disposed=true;releaseTarget();pass.dispose();
 };
 return draw;
}
