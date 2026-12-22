// src/climb-fixtures.js
import {loadingRamp} from './loading-ramp.js';
import {deckSite} from './mesh-surface.js';
import {stageProp} from './stage-props.js';
import {stageSites} from './stage-platforms.js';
import {extended,inUse,meshClimb} from './support-map.js';
import * as T from 'three';
import {fixtures,traversal} from './climb.js';

// One instanced batch per support. Rungs, platform and tape use the same
// metres as the authority. The oak borrows the existing Showground asset.
export function stageClimbs(id,v,group,oak){
  const fixtures3D=[],box=new T.BoxGeometry(),matrix=new T.Matrix4(),tint=new T.Color();
  const metal=new T.MeshStandardMaterial({roughness:.65,metalness:.28});
  for(const s of fixtures(id)){
    const root=new T.Group(),parts=[];
    const {height:h,size:w,kind}=s;
    const wood=kind==='tree',mesh=kind==='cage';
    const beam=(x,y,z,width,height,depth,color,roll=0)=>{
      matrix.makeRotationZ(roll);
      matrix.scale(new T.Vector3(width,height,depth));
      matrix.setPosition(x,y,z);
      parts.push([matrix.clone(),color]);
    };
    const dark=wood?0x543a28:0x252c34,rail=wood?0xb57840:0x81909c;
    if(wood){
      oak.position.set(0,-.04,-.87);root.add(oak);
      beam(0,h*.5,-.54,.38,h,.33,0x654832);
      for(const side of [-1,1])beam(side*.23,h-.38,-.47,.11,.91,.15,dark,-side*.57);
    }else if(mesh){
      // Clipped diagonals form an open diamond mesh with two short returns.
      for(const sign of [-1,1])for(let i=-28;i<=28;i++){
        const x=.18*i,a=Math.max(-w,x-h/2),b=Math.min(w,x+h/2);
        if(b<=a)continue;
        beam((a+b)/2,h/2+sign*((a+b)/2-x),-.44,(b-a)*Math.SQRT2,.014,.014,0x88949b,sign*Math.PI/4);
      }
      for(const side of [-1,1]){
        beam(side*w,h/2,-.88,.09,h,1.1,dark);
        beam(side*(w+.05),h/2,-1.4,.12,h,.12,rail);
      }
    }else{
      beam(0,h/2,-.62,2*w,h,.3,0x544d4a);
      const brick=[0x94523c,0x7c4035,0x965745,0x884f3e,0x783933];
      for(let j=0;j<9;j++)for(let i=0;i<8;i++){
        const a=Math.max(-w,-w+(i-(j%2)*.5)*2*w/7),b=Math.min(w,-w+(i+1-(j%2)*.5)*2*w/7);
        if(b>a)beam((a+b)/2,(j+.5)*h/9,-.48,b-a-.013,h/9-.012,.17,brick[(3*i+j*j)%brick.length]);
      }
    }
    for(const sign of [-1,1]){
      const post=sign*(w-.055);
      beam(post,h/2,.253,.098,h,.102,dark);
      for(const u of [.08,.69,.87])beam(post,h*u,.253,.105,.078,.114,0xe9af54);
    }
    for(let step=1;step<4;step++)
      beam(0,step*h/4-.03,.281,2*w-.12,.062,.17,rail);
    for(let i=0;i<4;i++)beam(0,h-.055,-.31+i*.194,2*w,.11,.19,wood?(i%2?0x845635:0x976744):dark);
    beam(0,h-.075,.363,2*w,.13,.026,0x202323);
    for(let sign of [-1,1])for(let j=0;j<3;j++)
      beam(sign*(.18+.12*j),h-.075,.382,.049,.132,.014,0xf5b642,-sign*.55);
    const batch=new T.InstancedMesh(box,metal,parts.length);
    parts.forEach(([mat,c],i)=>{batch.setMatrixAt(i,mat);batch.setColorAt(i,tint.setHex(c));});
    batch.castShadow=true;batch.receiveShadow=true;
    root.add(batch);root.name='climb-'+kind;
    root.position.set(s.x,v.ring?-.67:0,s.z);
    root.visible=false;group.add(root);
    fixtures3D.push({root,batch,kind});
  }
  const stage=stageSites(id).map(site=>{
    const item=stageProp(site,box,metal);
    item.root.position.set(site.cx,v.ring?-.67:0,site.cz);
    group.add(item.root);
    return item;
  });
  const site=deckSite(id),ramp=site&&loadingRamp();
  if(ramp){
    ramp.position.set(site.cx,0,site.cz);
    group.add(ramp);
  }
  return {
    models:Object.fromEntries(stage.map(o=>[o.kind,o.root])),
    update(m,eye){
      for(const item of stage)item.root.visible=extended(m)&&!m.showground;
      if(ramp)ramp.visible=meshClimb(m)&&!m.showground&&
        (inUse(m,'ramp')||eye.z>site.cz||Math.abs(eye.x-site.cx)>3);
      for(const {root,kind} of fixtures3D){
        // Avoid an opaque wall between the reverse camera and the action.
        root.visible=traversal(m)&&!m.showground&&
          (inUse(m,kind)||eye.z>=root.position.z-.1||Math.abs(eye.x-root.position.x)>Math.abs(eye.z-root.position.z)+2.5);
      }
    },
    dispose(){
      for(const item of stage)item.dispose();
      for(const {batch} of fixtures3D)batch.dispose();
      if(ramp){ramp.geometry.dispose();ramp.material.dispose();}
      box.dispose();metal.dispose();
    }
  };
}
