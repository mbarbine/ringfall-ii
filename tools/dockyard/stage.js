import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {loadActor} from '../../src/actors.js';
import {shadeContact} from '../../src/athlete.js';
import {highlightFrame} from '../../src/highlight-desk.js';
import {links,joints} from './fit.js';

const v=(...x)=>new T.Vector3(...x);
const colors=[0x66d9ff,0xff9367];
function studio(scene){
  scene.background=new T.Color(0x111c29);
  scene.fog=new T.FogExp2(0x111c29,.055);
  const floor=new T.Group();
  scene.add(floor);
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=2048;
  const g=canvas.getContext('2d');
  g.fillStyle='#627080';g.fillRect(0,0,2048,2048);
  g.strokeStyle='#748192';g.lineWidth=1;
  for(let i=0;i<=2048;i+=128){
    g.beginPath();g.moveTo(i,0);g.lineTo(i,2048);g.moveTo(0,i);g.lineTo(2048,i);g.stroke();
  }
  g.strokeStyle='#96a1aa';g.lineWidth=6;g.strokeRect(64,64,1920,1920);
  for(const r of [550,580]){g.beginPath();g.arc(1024,1024,r,0,Math.PI*2);g.stroke();}
  g.fillStyle='#8c97a2';g.font='italic 900 250px Arial';g.textAlign='center';g.fillText('FRWF',1024,1110);
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
  const mat=new T.Mesh(new T.PlaneGeometry(8,8),new T.MeshStandardMaterial({map,roughness:.94}));
  mat.rotation.x=-Math.PI/2;mat.receiveShadow=true;floor.add(mat);
  const postMat=new T.MeshStandardMaterial({color:0x262e3f});
  for(const x of [-3.8,3.8])for(const z of [-3.8,3.8]){
    const post=new T.Mesh(new T.CylinderGeometry(.105,.105,1.6,16),postMat);
    post.position.set(x,.8,z);floor.add(post);
  }
  const ropes=[];
  for(let axis=0;axis<2;axis++)for(const side of [-1,1])for(const y of [.44,.88,1.32]){
    const rope=new T.Mesh(new T.CylinderGeometry(.026,.026,7.6,12),
      new T.MeshStandardMaterial({color:y===1.32?0xe16048:0x9caebf}));
    rope.rotation[axis?'x':'z']=Math.PI/2;
    rope.position.set(axis?3.8*side:0,y,axis?0:3.8*side);
    ropes.push(rope);floor.add(rope);
  }
  for(let i=0;i<32;i++){
    const a=i*Math.PI/16;
    const glow=new T.Mesh(new T.BoxGeometry(1.65,.08,.11),new T.MeshBasicMaterial({color:i%4?0x34485d:0x9ba79d}));
    glow.position.set(Math.sin(a)*9,1.45,Math.cos(a)*9);glow.rotation.y=a;floor.add(glow);
  }
  scene.add(new T.HemisphereLight(0xe3efff,0xeac9b1,1.17));
  const key=new T.DirectionalLight(0xffe3ce,2.35);
  key.position.set(2.5,6,3);key.castShadow=true;
  key.shadow.mapSize.set(2048,2048);
  Object.assign(key.shadow.camera,{left:-3.7,right:3.7,top:3.7,bottom:-3.7,near:.2,far:14});
  key.shadow.normalBias=.009;key.shadow.bias=-.0002;
  const rim=new T.DirectionalLight(0xadddff,2.45);rim.position.set(-3,3,-4);
  scene.add(key,rim);
  return {floor,ropes};
}

export async function createStage(canvas){
  const renderer=new T.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFShadowMap;
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.1;
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(35,1,.03,48);
  const {floor,ropes}=studio(scene);
  const controls=new OrbitControls(camera,canvas);
  controls.maxPolarAngle=Math.PI*.499;controls.minDistance=.28;controls.maxDistance=12;
  const actors=await Promise.all(['chad','dale'].map(id=>loadActor(id)));
  actors.forEach(a=>{scene.add(a.root);a.qualification={};});
  // Reuse geometry for all overlays and scrubs.
  function line(color,n,segments=false){
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.BufferAttribute(new Float32Array(n*3),3));
    const o=new (segments?T.LineSegments:T.Line)(geo,new T.LineBasicMaterial({color,depthTest:false,depthWrite:false}));
    o.frustumCulled=false;o.renderOrder=5;scene.add(o);
    return pts=>{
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
    grip:[marker(0xffc244,1.85),marker(0xffc244,1.85)],sole:marker(0xceff49,2),
    trail:[line(c,31),line(c,31)],guide:line(0xd3ff44,28,true)}));
  let distance=1,mode='',lastAspect=0;
  const redraw=()=>{
    for(const r of ropes)r.visible=camera.position.dot(r.position.clone().setY(0))<2;
    renderer.render(scene,camera);
  };
  controls.addEventListener('change',redraw);
  function frameView(row,ep,view,players){
    const aspect=canvas.clientWidth/Math.max(1,canvas.clientHeight);
    if(lastAspect!==aspect || renderer.domElement.width!==Math.floor(canvas.clientWidth*renderer.getPixelRatio())){
      lastAspect=aspect;mode='';
      renderer.setSize(canvas.clientWidth,canvas.clientHeight,false);
      camera.aspect=aspect;camera.updateProjectionMatrix();
    }
    const angle=view.angle==='cinema'&&view.reduced?'ringside':view.angle;
    if(mode===angle && !['face','cinema'].includes(angle))return;
    mode=angle;
    const target=v(0,1.07,-.1);
    const dirs={ringside:[.38,.22,1],side:[0,.07,1],reverse:[-.28,.19,-1],front:[1,.18,.04],
      low:[.4,-.15,1],overhead:[0,1,.005]};
    let dir=v(...(dirs[angle]??dirs.ringside)),d=5.05*Math.max(1,1.45/aspect);
    if(angle==='face'){
      const p=players[ep.seat];
      target.fromArray(p.bones.head);dir.set(Math.sin(p.angle),.1,Math.cos(p.angle));d=.85;
    }else if(angle==='cinema'){
      const t=row.match.tick,focus=highlightFrame(ep.clip,t,true);
      const ramp=T.MathUtils.smoothstep(t,0,ep.beat);
      const after=T.MathUtils.smoothstep(t,ep.beat,ep.beat+36);
      dir.set((ep.seat?-1:1)*(.52-.39*ramp+.24*after),.26-.17*ramp+.21*after,1);
      const box=new T.Box3();
      for(const p of players)for(const point of Object.values(p.bones))box.expandByPoint(v(...point));
      const center=box.getCenter(v()),size=box.getSize(v());
      target.lerp(center,.78);
      const extent=Math.max(size.y+.56,(Math.hypot(size.x,size.z)+.62)/aspect);
      d=Math.max(extent/(2*Math.tan(camera.fov*Math.PI/360))+.5,d*(focus?.phase==='contact'?.86:.94));
    }
    controls.target.copy(target);
    camera.position.copy(target).addScaledVector(dir.normalize(),d*distance);
    controls.update();
  }
  function draw(row,ep,view,players,trail,reference){
    frameView(row,ep,view,players);
    floor.visible=view.floor;
    shadeContact(actors,row.match);
    for(const [i,p] of players.entries()){
      actors[i].root.visible=view.mesh;
      const layer=layers[i];
      layer.bones(view.bones?links.flatMap(([a,b])=>[p.bones[a],p.bones[b]]):[]);
      layer.dots.forEach((dot,k)=>dot(view.bones&&p.bones[joints[k]]));
      for(const [k,side] of ['left','right'].entries()){
        const hand=side+'Hand';
        layer.grip[k](view.contact&&p.grip.some(g=>g.side===(k?1:-1))&&p.bones[hand]);
        layer.trail[k](view.trails?trail.map(r=>r[i].bones[hand]):[]);
      }
      const foot=p.support===0?'leftFoot':'rightFoot';
      layer.sole(view.support&&p.support!==null&&p.bones[foot]);
      const guide=reference?.actors[i];
      layer.guide(view.points&&guide?reference.links.flatMap(pair=>pair.map(k=>guide.xyz[k])):[]);
    }
    redraw();
  }
  function zoom(factor){
    distance=T.MathUtils.clamp(distance*factor,.32,2);
    camera.position.sub(controls.target).multiplyScalar(factor).add(controls.target);controls.update();
  }
  return {actors,draw,zoom,reset(){mode='';distance=1;},
    release(){controls.dispose();actors.forEach(a=>a.release());renderer.dispose();}};
}
