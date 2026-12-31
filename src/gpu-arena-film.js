// Linear-light, optional WebGPU pass. No synchronous readback and no
// dependence on the display clock. One bounded graph per renderer.
import {RenderPipeline,Vector2,Vector3,HalfFloatType} from "three/webgpu";
import {dot,float,fract,int,length,mix,mrt,output,pass,sin,smoothstep,uniform,uv,vec2,vec3,vec4,velocity} from "three/tsl";
import {traa} from "three/addons/tsl/display/TRAANode.js";
import {ao} from "three/addons/tsl/display/GTAONode.js";
import {motionBlur} from "three/addons/tsl/display/MotionBlur.js";
import {filmicGrade} from "./cinematic-quality.js";

const anchors=["head","chest","pelvis","leftHand","rightHand","leftFoot","rightFoot"];
const point=new Vector3();
function sharpThrough(arena){
 const camera=arena.camera;
 camera.updateMatrixWorld(true);
 let end=0;
 for(const actor of arena.actors)for(const name of anchors){
  actor.bones[name].getWorldPosition(point).applyMatrix4(camera.matrixWorldInverse);
  end=Math.max(end,-point.z);
 }
 return end+.45;
}

function graph(renderer,arena,temporal,ambient,shutter){
 const film=pass(arena.scene,arena.camera,{type:HalfFloatType,samples:temporal||shutter?0:renderer.samples});
 const resources=[film];
 function dispose(){for(const item of resources.reverse())item.dispose();resources.length=0;}
 try{
  if(temporal||shutter)film.setMRT(mrt({output,velocity}));
  const source=film.getTextureNode(),depth=film.getTextureNode("depth");
  const grade=uniform(0),grain=uniform(0),focus=uniform(0),highlight=uniform(0),edge=uniform(0);
  const frame=uniform(0),far=uniform(0),iris=uniform(0),smear=uniform(0),px=uniform(new Vector2());
  const at=uv(),luma=vec3(.2126,.7152,.0722);
  let colour=source.rgb;
  if(temporal){
   const history=traa(source,depth,film.getTextureNode("velocity"),arena.camera);
   resources.push(history);colour=history.rgb;
  }else if(shutter){
   const vectors=film.getTextureNode("velocity").xy.mul(smear).clamp(-.006,.006);
   colour=motionBlur(source,vectors,int(5)).rgb;
  }
  if(ambient){
   const ambientPass=ao(depth,null,arena.camera);
   ambientPass.samples.value=8;
   ambientPass.resolutionScale=.5;
   ambientPass.radius.value=.38;
   ambientPass.thickness.value=.22;
   resources.push(ambientPass);
   colour=colour.mul(ambientPass.getTextureNode().r.mul(.31).add(.69));
  }
  // Only the background past the farthest fitted hand/foot can defocus.
  // Reuse the same eight taps for a restrained highlight bloom.
  const blur=smoothstep(far,far.add(5.4),film.getViewZNode().negate()).mul(focus);
  let halo=vec3(0),background=vec3(0);
  for(let i=0;i<8;i++){
   const angle=i*Math.PI*.75,radius=1.2+.46*i;
   const offset=vec2(Math.cos(angle)*radius,Math.sin(angle)*radius);
   const sample=source.sample(at.add(px.mul(offset))).rgb;
   background=background.add(sample);
   halo=halo.add(sample.sub(1.25).max(0).min(3));
  }
  colour=mix(colour,background.mul(.125),blur).add(halo.mul(highlight.mul(.125)));
  // A shared centre-weighted meter. Every output pixel observes the same
  // scene exposure, including both subjects at opposite ends of a throw.
  let meter=float(0);
  for(const x of [.28,.5,.72])meter=meter.add(dot(source.sample(vec2(x,.46)).rgb,luma));
  colour=colour.mul(mix(float(1),float(1.105).sub(meter.mul(.137)).clamp(.89,1.075),iris));
  const light=dot(colour,luma),vignette=smoothstep(.29,.73,length(at.sub(.5)));
  const graded=colour.mul(vec3(1.047,1,.946)).add(vec3(.016,.007,.003).mul(smoothstep(.05,.8,light)));
  const seed=dot(at.div(px).add(vec2(frame.mul(61.7),frame.mul(37.3))),vec2(12.9898,78.233));
  const noise=fract(sin(seed).mul(43758.5453)).sub(.5).mul(grain);
  const result=mix(colour,graded,grade).mul(vignette.mul(edge).oneMinus()).add(noise).max(0);
  const pipeline=new RenderPipeline(renderer,vec4(result,1));resources.push(pipeline);
  return {
   dispose,draw(review,continuous){
    const effects=arena.presentation.effects,reduced=arena.minimizeMotion.matches;
    const treatment=filmicGrade(arena.quality);
    const w=arena.canvas.width,h=arena.canvas.height;
    const scale=Math.min(1,Math.sqrt(treatment.targetCap/(w*h)));
    film.setResolutionScale(scale);px.value.set(1/(w*scale),1/(h*scale));
    grain.value=effects.grain&&!reduced?treatment.grain:0;
    grade.value=effects.grade?Math.min(1,.42+treatment.sun):0;
    edge.value=effects.vignette?treatment.vignette:0;
    iris.value=effects.exposure&&!reduced?1:0;
    frame.value=(arena.presentationFrame.tick%5820)/60;
    focus.value=review&&effects.focus&&!reduced?.72:0;
    far.value=focus.value?sharpThrough(arena):100;
    highlight.value=effects.bloom&&!reduced?.105*treatment.glare:0;
    smear.value=shutter&&continuous?.22:0;
    pipeline.render();
   }
  };
 }catch(error){dispose();throw error;}
}

export function nativeFilm(renderer){
 let active,key,previous=null;
 const resetHistory=()=>{previous=null;};
 const release=()=>{active?.dispose();active=null;resetHistory();key=null;};
 const expose=(arena,review)=>{
  const effects=arena.presentation.effects,steady=arena.minimizeMotion.matches;
  const temporal=!!effects.temporal&&!steady&&!review;
  const shutter=!!effects.shutter&&!steady&&review&&arena.presentation.playing;
  const ambient=!!effects.ambient;
  const next=[temporal,shutter,ambient].join("-");
  if(next!==key){
   release();active=graph(renderer,arena,temporal,ambient,shutter);key=next;
  }
  const tick=arena.presentationFrame.tick;
  active.draw(review,previous!==null&&tick===previous+1);
  previous=tick;
 };
 expose.releaseTarget=expose.dispose=release;
 expose.resetHistory=resetHistory;
 return expose;
}
