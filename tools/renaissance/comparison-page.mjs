// Browser entry for comparison.mjs only. The bundler resolves every src/
// import against the selected revision. No patch, render adapter or game UI.
import {DefaultLoadingManager,REVISION} from "three";
import {Arena} from "../../src/arena.js";
import {studio} from "../../src/ultra.js";
import {angles,authorityRow,comparisonAction} from "./comparison-action.mjs";

const check=(ok,reason)=>{if(!ok)throw Error(reason);};
const nextFrame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
async function digest(text){
  const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,"0")).join("");
}
const matrix=m=>m.toArray();
function pose(arena){
  return arena.actors.map((actor,slot)=>{
    check(actor.id===["chad","dale"][slot]&&actor.root.visible&&
      ["head","pelvis","leftFoot","rightFoot","leftHand","rightHand"].every(name=>actor.bones[name]),
      "Missing visible original rig.");
    return {id:actor.id,root:matrix(actor.root.matrixWorld),bones:Object.keys(actor.bones).sort()
      .map(name=>[name,matrix(actor.bones[name].matrixWorld)])};
  });
}
function lighting({scene,renderer}){
  const lights=[];
  scene.traverse(o=>{
    if(!o.isLight)return;
    lights.push({type:o.type,visible:o.visible,position:matrix(o.matrixWorld),target:o.target&&matrix(o.target.matrixWorld),
      color:o.color.toArray(),ground:o.groundColor?.toArray(),intensity:o.intensity,shadow:o.castShadow,
      shadowSize:o.shadow?.mapSize.toArray(),distance:o.distance,angle:o.angle,decay:o.decay,penumbra:o.penumbra});
  });
  check(lights.length>=3&&renderer.shadowMap.enabled,"Missing arena lighting.");
  return {lights,exposure:renderer.toneMappingExposure,toneMapping:renderer.toneMapping,
    colorSpace:renderer.outputColorSpace,shadows:renderer.shadowMap.type,environment:scene.environmentIntensity,
    fog:scene.fog&&[scene.fog.color.toArray(),scene.fog.near,scene.fog.far],studio:{...studio}};
}
function validateImage(canvas){
  // Inspect a separate tiny copy for blank frames. The retained PNG always
  // comes directly from the original, full drawing buffer in this task.
  const sample=document.createElement("canvas");
  sample.width=96;sample.height=60;
  const ctx=sample.getContext("2d");
  ctx.drawImage(canvas,0,0,96,60);
  const pixels=ctx.getImageData(0,0,96,60).data;
  let lo=765,hi=0,lit=0;
  for(let i=0;i<pixels.length;i+=4){
    const value=pixels[i]+pixels[i+1]+pixels[i+2];
    lo=Math.min(lo,value);hi=Math.max(hi,value);
    if(value>45)lit++;
  }
  check(hi-lo>90&&lit>128,"Blank or unreadable arena.");
}

let arena,action,angle,gl;
let pending=false,failed=false,nextTick=0,index=0;
DefaultLoadingManager.onStart=()=>{pending=true;};
DefaultLoadingManager.onLoad=()=>{pending=false;};
DefaultLoadingManager.onError=()=>{failed=true;};

window.prepareComparison=async ({view,tape})=>{
  check(!arena&&angles.includes(view)&&devicePixelRatio===1&&innerWidth===1280&&innerHeight===800,
    "Invalid comparison viewport or camera.");
  angle=view;
  action=comparisonAction(tape);
  const {options,commands,rows,plan}=action;
  const canvas=document.querySelector("canvas");
  arena=new Arena(canvas,false,"cinema");
  arena.angle=angle;
  arena.configure("cinema",false);
  gl=arena.renderer.getContext();
  check(gl instanceof WebGL2RenderingContext&&arena.renderer.isWebGLRenderer&&arena.quality==="cinema"&&
    !arena.minimizeMotion.matches&&arena.blood,"Original WebGL2 Cinema renderer required.");
  await arena.setCard(options.ids,options.venue);
  await document.fonts.ready;
  do{await nextFrame();}while(pending&&!failed);
  check(!failed&&arena.actors.length===2&&arena.decoration&&arena.venueId==="dome"&&arena.textures.size&&
    [...arena.textures.values()].every(tex=>tex.image?.width>0),"Incomplete arena assets.");
  const info=gl.getExtension("WEBGL_debug_renderer_info");
  return {options,commands,plan,through:rows.at(-1).match.tick,three:REVISION,
    renderer:info?gl.getParameter(info.UNMASKED_RENDERER_WEBGL):"unreported",
    antialias:gl.getContextAttributes().antialias,
    authoritySha256:await digest(JSON.stringify(rows.map(row=>row.state)))};
};

window.nextComparison=async ()=>{
  const shot=action.plan[index++];
  check(shot&&nextTick<=shot.tick,"Invalid frame request.");
  for(;nextTick<=shot.tick;nextTick++){
    await nextFrame();
    const row=action.rows[nextTick];
    arena.draw(row.match,1/60);
    const {visible, presented}=arena.cinemaEvidence;
    check(!pending&&!failed&&presented&&visible.current&&visible.owner==="arena"&&visible.angle===angle&&
      visible.tick===nextTick&&visible.poseTick===nextTick&&visible.renderFrame>visible.renderBefore&&
      arena.quality==="cinema"&&arena.canvas.width===1600&&arena.canvas.height===1000&&
      !gl.isContextLost()&&gl.getError()===gl.NO_ERROR,"Incomplete WebGL presentation.");
    check(authorityRow(row.match)===row.state,"Presentation changed the recorded authority.");
  }
  const {match,state,events}=action.rows[shot.tick],{camera,canvas}=arena;
  // WebGL's default framebuffer may be discarded after returning control.
  // Read the actual submission synchronously, before the first await.
  const png=canvas.toDataURL("image/png");
  validateImage(canvas);
  return {...shot,angle,png,pose:pose(arena),lighting:lighting(arena),
    camera:{world:matrix(camera.matrixWorld),projection:matrix(camera.projectionMatrix),fov:camera.fov,aspect:camera.aspect},
    modes:match.players.map(p=>p.mode),events:events.map(e=>({type:e.type,serial:e.n})),
    authoritySha256:await digest(state)};
};
