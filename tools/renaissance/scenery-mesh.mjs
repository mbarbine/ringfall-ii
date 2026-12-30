// Geometry-only view of a single local fixture. Keep the authored fit,
// placement, fold and debris response separate from the collision envelope.
import {readFile} from 'node:fs/promises';
import {Box3,BoxGeometry,Group,InstancedMesh,MeshBasicMaterial,PlaneGeometry,Triangle,Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {drawEquipment} from '../../src/environment-render.js';
import {fitVenueAsset} from '../../src/scenery.js';
import {sectionMesh} from '../../src/section-mesh.js';
import {sections} from '../../src/ringside-kit.js';
import {equipment} from '../../src/environment.js';
import {splitTop,tableSize} from '../../src/table.js';
import {digestFile,hash} from '../dockyard/workspace.mjs';

// These stand and table dimensions match stageVenue. The other GLBs
// take their fit axis and dimensions directly from the equipment registry.
const fixed={
  table:['/venue/completion/table-1d9a25f276bf.glb',tableSize.width,'x',0],
  steps:['/kit/ring-entry-steps.glb',.68,'y',Math.PI/2],
  speakerLeft:['/venue/completion/speakers-818f1c6cb2ee.glb',1.65,'y',.3]
};
async function load(piece){
  if(Object.hasOwn(sections,piece)){
    const path='src/section-mesh.js',spec=sections[piece];
    return {model:sectionMesh(spec),asset:{path,sha256:await digestFile(path),spec}};
  }
  const s=equipment[piece];
  if(!Object.hasOwn(fixed,piece)&&!s?.asset)throw Error('No authored scenery geometry.');
  const [path,extent,axis,yaw]=fixed[piece]??['/kit/'+s.asset+'.glb',s.width??s.height,s.width?'x':'y',0];
  const data=await readFile('public'+path);
  const loader=new GLTFLoader().register(parser=>({
    name:'local-fixture-geometry',
    beforeRoot(){
      if(parser.json.buffers?.some(b=>b.uri))throw Error('Expected a self-contained local mesh.');
      // Texture decoding needs a DOM. Retain mesh material names because
      // the table uses them to select the leaves and supporting legs.
      if(parser.json.materials)parser.json.materials=parser.json.materials.map(({name})=>({name}));
    }
  }));
  const {scene}=await loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.length),'');
  const model=fitVenueAsset(scene,extent,axis);
  model.userData.supportBounds=new Box3().setFromObject(model,true);
  model.userData.baseAngle=yaw;
  return {model,asset:{path,sha256:hash(data),extent,axis,yaw}};
}

export async function sceneryMesh(piece){
  const {model,asset}=await load(piece);
  const group=new Group();
  group.add(model);
  const fold=piece==='table'?splitTop(model,group):null;
  const instances=(g,count)=>new InstancedMesh(g,new MeshBasicMaterial(),count);
  const fragments=instances(new BoxGeometry(),72),scars=instances(new PlaneGeometry(),12);
  const stage={models:{[piece]:model},scars,fragments};
  fragments.count=scars.count=0;
  function draw(m,actors){
    if(fold){
      const o=m.table,age=m.tick-o.struck;
      model.position.set(o.x,0,o.z);
      model.rotation.set(0,0,0);
      if(age>=0&&age<27){
        const tilt=.054*Math.sin(age*.47)*Math.exp(-age*.13);
        model.rotateX(tilt*Math.cos(o.bend));
        model.rotateZ(-tilt*Math.sin(o.bend));
      }
      model.visible=!o.broken;
      fold(o.broken,Math.max(0,Math.min(1.2,(m.tick-(o.brokeAt??m.tick))/60)));
    }else drawEquipment(stage,m,actors);
    group.updateMatrixWorld(true);
    // Keep the visible supports and leaves separate. A fragment can never
    // stand in for a missing intact surface in the distance measurement.
    const roots=group.children.flatMap((node,index)=>node.visible?
      [{index,matrix:node.matrixWorld.elements.map(v=>+v.toFixed(6))}]:[]);
    if(roots.some(r=>!r.matrix.every(Number.isFinite)))throw Error('Nonfinite scenery matrix.');
    return {roots,debris:fragments.count};
  }
  function dispose(){
    const geometries=new Set(),materials=new Set();
    for(const mesh of [fragments,scars]){
      mesh.dispose();
      geometries.add(mesh.geometry);
      materials.add(mesh.material);
    }
    group.traverse(node=>{
      if(!node.isMesh)return;
      geometries.add(node.geometry);
      for(const material of [node.material].flat())materials.add(material);
    });
    for(const resource of [...geometries,...materials])resource.dispose();
  }
  return {draw,dispose,group,asset};
}

function triangles(group){
  const faces=[];
  let node=0;
  group.traverseVisible(mesh=>{
    if(!mesh.isMesh)return;
    const {index,attributes:{position}}=mesh.geometry;
    const points=Array.from({length:position.count},(_,i)=>
      new Vector3().fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld));
    if(points.some(p=>!p.toArray().every(Number.isFinite)))throw Error('Nonfinite fixture coordinates.');
    const at=i=>points[index?index.getX(i):i];
    for(let i=0;i<(index?.count??position.count);i+=3){
      const tri=new Triangle(at(i),at(i+1),at(i+2));
      if(tri.getArea()>0)faces.push({node,face:i/3,tri,center:tri.getMidpoint(new Vector3())});
    }
    node++;
  });
  return faces;
}

// Only skip a branch when even its enclosing box cannot improve the
// current witness. The final distance is always to an actual triangle.
function indexFaces(faces){
  const box=new Box3();
  for(const {tri} of faces)box.expandByPoint(tri.a).expandByPoint(tri.b).expandByPoint(tri.c);
  if(faces.length<=12)return {box,faces};
  const size=box.getSize(new Vector3());
  const axis=size.x>size.y&&size.x>size.z?'x':size.y>size.z?'y':'z';
  faces.sort((a,b)=>a.center[axis]-b.center[axis]);
  const mid=Math.floor(faces.length/2);
  return {box,left:indexFaces(faces.slice(0,mid)),right:indexFaces(faces.slice(mid))};
}

export function skinToFixture(receiver,group){
  const faces=triangles(group);
  if(!faces.length)return null;
  const mesh=receiver.surfaces[0]?.mesh;
  if(!mesh?.isSkinnedMesh)throw Error('Missing primary fitted skin.');
  mesh.skeleton.update();
  const tree=indexFaces(faces),p=new Vector3(),q=new Vector3();
  const count=mesh.geometry.attributes.position.count;
  let nearest,gap=Infinity;
  function search(node,vertex){
    if(node.box.distanceToPoint(p)>gap)return;
    if(node.faces){
      for(const f of node.faces){
        f.tri.closestPointToPoint(p,q);
        const d=p.distanceTo(q);
        if(d<gap){
          gap=d;
          nearest={vertex,node:f.node,face:f.face,worldM:[p.toArray(),q.toArray()]};
        }
      }
    }else{
      const first=node.left.box.distanceToPoint(p)<=node.right.box.distanceToPoint(p);
      search(first?node.left:node.right,vertex);
      search(first?node.right:node.left,vertex);
    }
  }
  for(let i=0;i<count;i++){
    mesh.getVertexPosition(i,p).applyMatrix4(mesh.matrixWorld);
    if(!Number.isFinite(p.x)||!Number.isFinite(p.y)||!Number.isFinite(p.z))throw Error('Nonfinite skin coordinates.');
    search(tree,i);
  }
  if(!nearest||!Number.isFinite(gap))throw Error('Missing fixture distance.');
  const {skinWeight,skinIndex}=mesh.geometry.attributes;
  const strongest=[0,1,2,3].sort((a,b)=>
    skinWeight.getComponent(nearest.vertex,b)-skinWeight.getComponent(nearest.vertex,a))[0];
  const joint=mesh.skeleton.bones[skinIndex.getComponent(nearest.vertex,strongest)]?.name;
  return {gapM:gap,vertices:count,triangles:faces.length,dominantJoint:joint,...nearest};
}
