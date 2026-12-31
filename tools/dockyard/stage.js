import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {loadActor} from '../../src/actors.js';
import {Arena} from '../../src/arena.js';
import {venues} from '../../src/league.js';
import {dressCorners,ropeWrap} from '../../src/arena-dress.js';
import {contactShadows} from '../../src/contact-shadows.js';
import {cinemaLens} from '../../src/cinema.js';
import {cameraPath,detailView,overview} from './shots.js';
import {dressPose,links,joints} from './fit.js';

const v=(...x)=>new T.Vector3(...x);
const colors=[0x66d9ff,0xff9367];
// Reuse the game ring kit while keeping the match director, crowds,
// preferences and deck response out of this flat-mat measurement scene.
async function studio(scene,venue){
  scene.background=new T.Color(0x0c1420);
  scene.fog=new T.FogExp2(0x111c29,.044);
  const floor=new T.Group(),grid=new T.GridHelper(8,16,0x88ccd7,0xc0dfef);
  scene.add(floor);floor.add(grid);
  grid.position.y=.004;grid.material.transparent=true;grid.material.opacity=.26;
  const {mesh,bar,box,ringRope}=Arena.prototype;
  const kit={mesh,bar,box,ringRope,venue:floor,ropes:[],quality:'cinematic',
    touchDisplay:matchMedia('(pointer:coarse)')};
  const canvas=await new T.TextureLoader().loadAsync('/kit/canvas-worn-ivory.webp');
  canvas.colorSpace=T.SRGBColorSpace;canvas.anisotropy=8;
  canvas.wrapS=canvas.wrapT=T.RepeatWrapping;canvas.repeat.set(5.75,4.25);
  const cloth=new T.MeshStandardMaterial({color:venue.ring?0x8799ac:venue.color,map:canvas,bumpMap:canvas,bumpScale:.012,roughness:.87});
  kit.mesh(new T.PlaneGeometry(venue.x*2,venue.z*2),cloth).rotation.x=-Math.PI/2;
  const badge=document.createElement('canvas');badge.width=badge.height=1024;
  const g=badge.getContext('2d');g.textAlign='center';
  g.strokeStyle='#e2edff';g.fillStyle='#e2edff';g.lineWidth=5;
  for(const r of [375,398]){g.beginPath();g.arc(512,512,r,0,Math.PI*2);g.stroke();}
  g.font='italic 1000 175px Arial';g.fillText('FRWF',505,568);
  g.font='bold 29px Arial';g.fillText('F R O N T   R O Y A L   /   V A',512,630);
  const print=new T.CanvasTexture(badge);print.colorSpace=T.SRGBColorSpace;print.anisotropy=8;
  kit.mesh(new T.PlaneGeometry(5,5),new T.MeshBasicMaterial({
    map:print,transparent:true,opacity:.21,depthWrite:false}),0,.002,0).rotation.x=-Math.PI/2;
  const ink=new T.MeshStandardMaterial({color:0x1a2231});
  kit.box(0,-.32,0,2*venue.x,.62,2*venue.z,ink);
  if(venue.ring)dressCorners(kit,venue,new T.MeshStandardMaterial({color:0x63718b,metalness:.72,roughness:.35}),ink);
  const wrap=ropeWrap(kit);
  if(venue.ring)for(const h of [.48,.9,1.33]){
    const material=wrap(h===1.33?0xd04741:h===.9?0xf2e6d4:0x314b74);
    for(const sign of [-1,1]){
      kit.ringRope(2*venue.x,true,0,h,sign*venue.z,material);
      kit.ringRope(2*venue.z,false,sign*venue.x,h,0,material);
    }
  }
  // A single wraparound bank of distant practice lights, fixed per seek.
  const strip=document.createElement('canvas');strip.width=2048;strip.height=512;
  const wall=strip.getContext('2d');
  const wash=wall.createLinearGradient(0,0,0,512);
  wash.addColorStop(0,'#0b101f');wash.addColorStop(.65,'#1c3042');wash.addColorStop(1,'#070e15');
  wall.fillStyle=wash;wall.fillRect(0,0,2048,512);
  for(let j=0;j<8;j++){
    const x=j*256;
    wall.fillStyle='#101925';wall.fillRect(x+5,42,246,424);
    const beam=wall.createRadialGradient(x+128,124,2,x+128,124,185);
    const tint=j%2?'#647fb6':'#d6a271';
    beam.addColorStop(0,tint+'b0');beam.addColorStop(1,tint+'00');
    wall.fillStyle=beam;wall.fillRect(x-30,0,316,345);
    wall.fillStyle='#e9f1ff';
    for(let col=0;col<7;col++)for(let k=0;k<3;k++)wall.fillRect(x+88+col*12,92+k*12,8,7);
    wall.fillStyle=tint;wall.fillRect(x+9,370,238,3);wall.fillRect(x+9,379,238,1);
    wall.font='italic 900 30px Arial';wall.textAlign='center';wall.fillText('FRWF',x+128,317);
  }
  const lights=new T.CanvasTexture(strip);lights.colorSpace=T.SRGBColorSpace;
  lights.wrapS=T.RepeatWrapping;lights.repeat.x=-4;
  kit.mesh(new T.CylinderGeometry(10.8,10.8,7.8,72,1,true),
    new T.MeshBasicMaterial({map:lights,side:T.BackSide}),0,2.85,0);
  scene.add(new T.HemisphereLight(0xe3efff,0xd0b199,1.1));
  const key=new T.DirectionalLight(0xffe0c9,2.7);
  key.position.set(2.5,6,3);key.castShadow=true;
  key.shadow.mapSize.set(2048,2048);
  Object.assign(key.shadow.camera,{left:-3.7,right:3.7,top:3.7,bottom:-3.7,near:.2,far:14});
  key.shadow.normalBias=.006;key.shadow.bias=-.0002;
  const rim=new T.DirectionalLight(0xb7dbff,2.98);rim.position.set(-3,3,-4);
  scene.add(key,rim);
  return {floor,grid,ropes:kit.ropes,shadows:contactShadows(floor)};
}

export async function createStage(canvas,ids=['chad','dale'],venue=venues.dome){
  const renderer=new T.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFShadowMap;
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.1;
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(35,1,.03,48);
  const {floor,grid,ropes,shadows}=await studio(scene,venue);
  const controls=new OrbitControls(camera,canvas);
  controls.maxPolarAngle=Math.PI*.499;controls.minDistance=.28;controls.maxDistance=24;
  const actors=await Promise.all(ids.map(id=>loadActor(id)));
  actors.forEach(a=>{scene.add(a.root);a.qualification={};});
  // Use the existing iris calibration in bind space. The head bone alone
  // can sit well above eye level. Recompute in world space on every seek.
  const portraits=actors.map(a=>{
    const s=a.surfaces.find(s=>s.face?.fit&&s.eyeCenter);
    if(!s)return null;
    const mid=s.eyeCenter.clone();
    mid.set(0,mid.y-.028,mid.z-.02);
    return a.bones.head.worldToLocal(s.mesh.localToWorld(mid));
  });
  // Reuse geometry for all overlays and scrubs.
  function line(color,n,segments=false){
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.BufferAttribute(new Float32Array(n*3),3));
    const o=new (segments?T.LineSegments:T.Line)(geo,new T.LineBasicMaterial({color,depthTest:false,depthWrite:false}));
    o.frustumCulled=false;o.renderOrder=5;scene.add(o);
    return pts=>{
      if(pts.length>geo.attributes.position.count)
        geo.setAttribute('position',new T.BufferAttribute(new Float32Array(pts.length*3),3));
      o.visible=pts.length>0;
      pts.forEach((p,i)=>geo.attributes.position.setXYZ(i,...p));
      geo.attributes.position.needsUpdate=true;geo.setDrawRange(0,pts.length);
    };
  }
  const sphere=new T.SphereGeometry(.019,12,8);
  function marker(color,radius){
    const obj=new T.Mesh(sphere,new T.MeshBasicMaterial({color,depthTest:false,depthWrite:false}));
    obj.scale.setScalar(radius);obj.renderOrder=7;scene.add(obj);
    return p=>{obj.visible=!!p;if(p)obj.position.fromArray(p);};
  }
  const layers=colors.map(c=>({bones:line(c,links.length*2,true),dots:joints.map(()=>marker(c,.8)),
    crossing:[marker(0xff5037,1.25),marker(0xff5037,1.25)],
    loaded:[marker(0xffbd4a,1.3),marker(0xffbd4a,1.3)],surface:line(0xffbd4a,8,true),
    outline:line(c,384),stance:[marker(c,1),marker(c,1)],feet:line(c,4,true),center:line(0xd8ff68,2),
    balance:marker(0xd8ff68,1.3),grip:[marker(0xffc244,1.85),marker(0xffc244,1.85)],sole:marker(0xceff49,2),
    alternative:line(0xbd9bff,links.length*2,true),trail:[line(c,31),line(c,31)],guide:line(0xd3ff44,28,true)}));
  const lens=cinemaLens(renderer);
  const arena={camera,actors,scene,quality:'cinema',immersiveLook:true};
  let distance=1,mode='',lastAspect=0,shots=null,film=false,rendering=false;
  const redraw=()=>{
    for(const r of ropes)r.visible=camera.position.dot(r.position.clone().setY(0))<2;
    if(rendering)return;
    if(film)lens(arena,true);
    else renderer.render(scene,camera);
  };
  controls.addEventListener('change',redraw);
  function frameView(row,ep,view,players,geometry){
    const aspect=canvas.clientWidth/Math.max(1,canvas.clientHeight);
    if(lastAspect!==aspect || renderer.domElement.width!==Math.floor(canvas.clientWidth*renderer.getPixelRatio())){
      lastAspect=aspect;mode='';shots=null;
      renderer.setSize(canvas.clientWidth,canvas.clientHeight,false);
      camera.aspect=aspect;camera.updateProjectionMatrix();
    }
    if(view.angle==='fit'){
      if(mode!=='fit'){
        mode='fit';film=false;
        controls.target.set(0,1.32,.35);
        camera.position.set(0,1.58,.35+Math.max(5.65,5.15/aspect)*distance);
        controls.update();
      }
      return;
    }
    const angle=view.angle==='cinema'&&view.reduced?'ringside':view.angle;
    film=angle==='cinema';
    if(mode===angle && !['face','hands','boots','cinema'].includes(angle))return;
    mode=angle;
    const target=v(0,1.07,-.1);
    const dirs={ringside:[.38,.22,1],side:[0,.07,1],reverse:[-.28,.19,-1],front:[1,.18,.04],
      low:[.4,-.13,1],overhead:[0,1,.005]};
    let dir=v(...(dirs[angle]??dirs.ringside)),d=5.05*Math.max(1,1.45/aspect);
    if(['face','hands','boots'].includes(angle)){
      const detail=detailView(angle,ep,row.match.tick,players,geometry,view.actor,view.handOwner);
      if(angle==='face'&&portraits[view.actor]){
        const head=actors[view.actor].bones.head;
        detail.target.copy(head.localToWorld(portraits[view.actor].clone()));
        detail.direction.set(.11,.055,1).applyQuaternion(head.getWorldQuaternion(new T.Quaternion()));
        detail.distance=.60;
      }
      target.copy(detail.target);dir.copy(detail.direction);d=detail.distance*Math.max(1,.85/aspect);
    }else if(angle==='cinema'){
      shots??=cameraPath(ep,aspect,camera.fov);
      const shot=shots[row.match.tick];
      target.copy(shot.target);dir.copy(shot.direction);d=shot.distance;
    }else if(ep.live){
      // One camera during a decision. No knowledge of a future winner,
      // future poses or impending strike is available to this view.
      d=5.2*Math.max(1,1.56/aspect);
    }else if(ep.frames.every(r=>r.players)){
      const fixed=overview(ep.envelope??ep,dir,aspect,camera.fov);
      target.copy(fixed.target);d=fixed.distance;
      if(angle==='low')dir.y=Math.max(dir.y,(.09-target.y)/d);
    }
    controls.target.copy(target);
    camera.position.copy(target).addScaledVector(dir.normalize(),d*distance);
    controls.update();
  }
  function draw(row,ep,view,players,trail,reference,geometry,contacts=[]){
    rendering=true;
    frameView(row,ep,view,players,geometry);
    grid.visible=view.support;
    shadows(view.mesh?actors:[],row.match,venue);
    floor.visible=view.floor;
    dressPose(actors,row.match,view.reduced);
    for(const [i,p] of players.entries()){
      actors[i].root.visible=view.mesh;
      const layer=layers[i],proof=geometry?.[i];
      layer.bones(view.bones?links.flatMap(([a,b])=>[p.bones[a],p.bones[b]]):[]);
      layer.dots.forEach((dot,k)=>dot(view.bones&&p.bones[joints[k]]));
      for(const [k,side] of ['left','right'].entries()){
        const hand=side+'Hand';
        const patch=proof?.hands.find(h=>h.side===2*k-1);
        layer.grip[k](view.contact&&(patch||p.grip.some(g=>g.side===2*k-1))&&p.bones[hand]);
        const exact=contacts.find(h=>h.slot===i&&h.side===2*k-1);
        layer.crossing[k]((view.inspect||view.contact)&&exact?.intersection&&exact.from);
        layer.loaded[k](view.inspect?exact&&!exact.intersection&&exact.to:
          view.contact&&!exact?.intersection&&(exact?.to??patch?.to));
        const boot=proof?.boots[k];
        layer.stance[k](view.support&&boot&&Math.abs(boot.y)<=.006&&boot.lowest);
        layer.trail[k](view.trails?trail.map(r=>r[i].bones[hand]):[]);
      }
      const projected=proof&&[proof.balance[0],.013,proof.balance[2]];
      layer.surface(view.contact&&proof?proof.hands.slice(0,2).flatMap(h=>[h.palm,h.from,h.from,h.to]):[]);
      layer.feet(view.support&&proof?proof.boots.flatMap(b=>[b.heel,b.toe]):[]);
      const outline=proof?.supportArea?.outline;
      layer.outline(view.support&&outline?.length?[...outline,outline[0]].map(([x,z])=>[x,.011,z]):[]);
      layer.balance(view.support&&outline?.length&&projected);
      layer.center(view.support&&outline?.length?[proof.balance,projected]:[]);
      const foot=p.support===0?'leftFoot':'rightFoot';
      layer.sole(view.support&&!proof&&p.support!==null&&p.bones[foot]);
      const echo=view.alternative?.[i]?.bones;
      layer.alternative(echo?links.flatMap(([a,b])=>[echo[a],echo[b]]):[]);
      const guide=reference?.actors[i];
      layer.guide(view.points&&guide?reference.links.filter(pair=>pair.every(k=>guide.points[k]))
        .flatMap(pair=>pair.map(k=>v(...(guide.fittedXYZ??guide.xyz)[k]).applyAxisAngle(v(0,1,0),reference.yaw??0).toArray())):[]);
    }
    rendering=false;
    redraw();
  }
  function zoom(factor){
    distance=T.MathUtils.clamp(distance*factor,.32,2);
    camera.position.sub(controls.target).multiplyScalar(factor).add(controls.target);controls.update();
  }
  return {actors,camera,draw,zoom,reset(){mode='';distance=1;shots=null;},
    release(){
      controls.dispose();lens.dispose();
      for(const a of actors){scene.remove(a.root);a.release();}
      const resources=new Set();
      scene.traverse(node=>{
        if(node.geometry)resources.add(node.geometry);
        if(node.material){
          resources.add(node.material);
          if(node.material.map)resources.add(node.material.map);
        }
        if(node.shadow)resources.add(node.shadow);
        if(node.isInstancedMesh)resources.add(node);
      });
      resources.forEach(o=>o.dispose());scene.clear();renderer.dispose();
    }};
}
