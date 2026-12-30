// src/venue-probe.js
// Own the PMREM target independently from the venue and actor meshes.
import * as T from "three";
import {venueRadiance} from "./venue-radiance.js";

export function venueProbe(renderer,scene,Generator=T.PMREMGenerator) {
  let target=null,venue=null,intensity=0,failed=false,disposed=false;
  let previousEnvironment=null,previousIntensity=1,attached=false;
  function detach(){
    if(!attached)return;
    if(scene.environment===target?.texture){
      scene.environment=previousEnvironment;
      scene.environmentIntensity=previousIntensity;
    }
    attached=false;previousEnvironment=null;
  }
  function release(){
    detach();target?.dispose();target=null;venue=null;
  }
  function update(id,enabled){
    if(disposed)return;
    if(!enabled){detach();return;}
    const native=renderer.backend?.isWebGPUBackend===true;
    if(failed||(!native&&!renderer.extensions.has("EXT_color_buffer_float")))return;
    // An external environment may replace or clear our texture between draws.
    // Relinquish the old attachment without restoring stale scene intensity.
    if(attached && scene.environment!==target?.texture)detach();
    if(scene.environment && scene.environment!==target?.texture)return;
    // A missing venue id may still resolve to default radiance. The target,
    // not the initial null venue sentinel, determines whether a probe exists.
    if(!target || id!==venue){
      release();
      let source,generator;
      try{
        const radiance=venueRadiance(id);
        // RGBA16F is filterable on the native path without requesting the
        // optional float32-filterable device feature. Keep WebGL bytes intact.
        const data=native?Uint16Array.from(radiance.data,T.DataUtils.toHalfFloat):radiance.data;
        source=new T.DataTexture(data,radiance.width,radiance.height,T.RGBAFormat,native?T.HalfFloatType:T.FloatType);
        source.mapping=T.EquirectangularReflectionMapping;
        source.colorSpace=T.LinearSRGBColorSpace;
        source.minFilter=source.magFilter=T.NearestFilter;
        source.needsUpdate=true;
        generator=new Generator(renderer);
        target=generator.fromEquirectangular(source);
        venue=id;intensity=radiance.intensity;
      }catch{
        release();failed=true;return;
      }finally{source?.dispose();generator?.dispose();}
    }
    if(!attached){
      previousEnvironment=scene.environment;previousIntensity=scene.environmentIntensity;
      scene.environment=target.texture;
      attached=true;
    }
    scene.environmentIntensity=intensity;
  }
  update.dispose=()=>{if(!disposed){release();disposed=true;}};
  return update;
}
