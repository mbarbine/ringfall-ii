import * as T from "three";
import {deckGeometry, deckResponse} from "./deck.js";
import {federationPrint} from "./canvas-print.js";
import {venues} from "./league.js";
import {addFightFixture} from "./render-lab-fighters.js";
import {qualifyWebGPU,runRenderSample,renderLabProfiles,compareRenderResults} from "./render-lab-benchmark.js";
const preview = document.querySelector("#preview");
const output = document.querySelector("#results");
const start = document.querySelector("#start");
const stop = document.querySelector("#stop");
const reverse = document.querySelector("#reverse");
const profileSelect=document.querySelector("#profile");
const targetSelect=document.querySelector("#target");
const fixtureSelect=document.querySelector("#fixture");
const download=document.querySelector("#download");
let lastReport;
const venue = venues.dome;

function fixture(width,height) {
  const scene = new T.Scene();
  scene.background = new T.Color(0x191922);
  scene.add(new T.HemisphereLight(0xfff0e1,0x42495c,1.32));
  const key = new T.DirectionalLight(0xffe7d1,3.1);
  key.position.set(-4,10,6);
  scene.add(key);
  const rim = new T.DirectionalLight(0x88b5ed,2.8);
  rim.position.set(2,4,-5);
  scene.add(rim);
  const root = new T.Group();
  scene.add(root);
  const cloth = new T.MeshStandardMaterial({color:0xbfb3a1,roughness:.92});
  const print = federationPrint(venue,false);
  const ink = new T.MeshStandardMaterial({map:print,transparent:true,roughness:.94,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  const surface = deckGeometry(new T.PlaneGeometry(2*venue.x,2*venue.z,48,36),venue);
  const mat = new T.Mesh(surface,cloth);
  const mark = new T.Mesh(surface,ink);
  for (const deck of [mat,mark]) {
    deck.rotation.x=-Math.PI/2;
    root.add(deck);
  }
  mark.position.y = .002;
  const posts = new T.BoxGeometry(.2,1.8,.2), postMat = new T.MeshStandardMaterial({
    color:0x717681,roughness:.43,metalness:.65});
  const braid = new T.MeshStandardMaterial({color:venue.color,roughness:.45});
  const ropeX = new T.CylinderGeometry(.037,.037,2*venue.x,12);
  const ropeZ = new T.CylinderGeometry(.037,.037,2*venue.z,12);
  for (const x of [-venue.x,venue.x]) for(const z of [-venue.z,venue.z]){
    const post = new T.Mesh(posts,postMat);
    post.position.set(x,.78,z);
    root.add(post);
  }
  for(const y of [.48,.91,1.36]) for(const side of [-1,1]){
    const alongX = new T.Mesh(ropeX,braid);
    alongX.rotation.z=Math.PI/2;
    alongX.position.set(0,y,side*venue.z);
    const alongZ = new T.Mesh(ropeZ,braid);
    alongZ.rotation.x=Math.PI/2;
    alongZ.position.set(side*venue.x,y,0);
    root.add(alongX,alongZ);
  }
  const camera = new T.PerspectiveCamera(34,width/height,.05,100);
  const cue = [{t:0,deck:[.7,-.6,1.3]}];
  return {
    scene,camera,
    advance(frame) {
      const yaw = frame*.012;
      camera.position.set(Math.sin(yaw)*15,7.1,Math.cos(yaw)*15);
      camera.lookAt(0,.45,0);
      const response=deckResponse(venue,cue,frame%88,false);
      for(const plane of [mat,mark]) for(let i=0;i<response.length;i++)
        plane.morphTargetInfluences[i]=response[i];
    },
    close() {
      for(const asset of [cloth,print,ink,surface,posts,postMat,braid,ropeX,ropeZ])asset.dispose();
    }
  };
}

async function measure(renderer,controller,width,height,targetHz,kind) {
  preview.append(renderer.domElement);
  renderer.setPixelRatio(1);
  renderer.setSize(width,height,false);
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.03;
  const {scene,camera,advance,close}=fixture(width,height);
  let fight;
  try {
    if(kind==="fighters")fight=await addFightFixture(scene);
    advance(0);fight?.advance(0);
    await renderer.compileAsync(scene,camera);
    const timing=await runRenderSample({
      render:frame=>{advance(frame);fight?.advance(frame); renderer.render(scene,camera);},
      nextFrame:()=>new Promise(r=>requestAnimationFrame(r)),now:()=>performance.now(),
      targetHz,interrupted:()=>controller.signal.aborted || document.hidden,
    });
    const drawCalls = renderer.info.render.drawCalls ?? renderer.info.render.calls;
    const triangles = renderer.info.render.triangles;
    if (!(drawCalls > 0 && triangles > 0)) throw new Error("The fixture did not report any submitted geometry");
    return {...timing,drawCalls,triangles};
  } finally {
    fight?.close();close();
  }
}

download.addEventListener("click",()=>{
  if(!lastReport)return;
  const file=new Blob([JSON.stringify(lastReport,null,2)+"\n"],{type:"application/json"});
  const link=document.createElement("a"),url=URL.createObjectURL(file);
  link.href=url;link.download="ringfall-render-"+lastReport.profile+".json";
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
});

start.addEventListener("click",async()=>{
  start.disabled=reverse.disabled=profileSelect.disabled=targetSelect.disabled=fixtureSelect.disabled=download.disabled=true;
  stop.disabled=false;
  const controller=new AbortController();
  const cancel=()=>controller.abort();
  const visibility=()=>{if(document.hidden)cancel();};
  stop.addEventListener("click",cancel);
  document.addEventListener("visibilitychange",visibility);
  const profile=profileSelect.value;
  const [width,height]=renderLabProfiles[profile]??renderLabProfiles.standard;
  const targetHz=Number(targetSelect.value);
  const kind=fixtureSelect.value==="fighters"?"fighters":"deck";
  const report={schema:1,fixture:kind==="fighters"?"dome-fighters-stock-v1":"dome-deck-v1",
    productionShaderParity:false,profile,viewport:[width,height],pixelRatio:1,targetHz,
    order:reverse.checked?["WebGPU","WebGL"]:["WebGL","WebGPU"]};
  try {
    for(const backend of report.order) {
      if(controller.signal.aborted || document.hidden)break;
      output.textContent="Measuring "+backend+"…";
      let renderer;
      try {
        if(backend==="WebGL")renderer=new T.WebGLRenderer({antialias:true});
        else {
          const attempt=await qualifyWebGPU({
            supported:Boolean(navigator.gpu),
            create:async()=>{
              const {WebGPURenderer}=await import("three/webgpu");
              return new WebGPURenderer({antialias:true});
            },
            initialize:r=>r.init(),native:r=>r.backend?.isWebGPUBackend===true,
            dispose:r=>r.dispose(),
          });
          if(attempt.status!=="ready"){report[backend]=attempt;continue;}
          renderer=attempt.renderer;
        }
        const result=await measure(renderer,controller,width,height,targetHz,kind);
        report[backend]={status:"measured",...result};
      } catch(error) {
        report[backend]={status:controller.signal.aborted?"cancelled":"failed",
          reason:String(error?.message ?? error)};
      } finally {
        if(renderer) {
          renderer.domElement.remove();
          renderer.dispose();
        }
      }
    }
    if(controller.signal.aborted) report.partial=true;
    report.comparison=compareRenderResults(report.WebGL,report.WebGPU);
  } finally {
    lastReport=report;
    output.textContent=JSON.stringify(report,null,2);
    stop.removeEventListener("click",cancel);
    document.removeEventListener("visibilitychange",visibility);
    start.disabled=reverse.disabled=profileSelect.disabled=targetSelect.disabled=fixtureSelect.disabled=download.disabled=false;
    stop.disabled=true;
  }
});
