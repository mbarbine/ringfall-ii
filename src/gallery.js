// src/gallery.js
import {ringsideImpact,recoilFromSeat} from "./front-row.js";
import {tourShirts} from "./band-shirts.js";
import {blocksView} from "./audience.js";
import {studio} from "./ultra.js";
import {crowdAttention,fanResponse} from "./crowd.js";
import {crowdIdentity,applyFanEmotion} from "./crowd-personality.js";
import * as T from "three";
import anchors from "./data/crowd-anchors.json" with {type:"json"};
import {dressStand,seatShadows,terracePose,showInstance,reactToPlay} from "./terrace.js";
import {attachCrowdDeformation} from "./heritage/fan-gestures.js";

const dummy=new T.Object3D(), gesture={};
// The original meshes fit a 2.623 m radius about the seat's pelvis even
// after articulated reach, the widest possible kit, crouch and recoil.
// Keep additional clearance at the viewport edge and for projection jitter.
export const terraceRadius=2.8;
const colors=[0x303b57,0xa43d2e,0xf0c058,0x4c7983,0xddd3bf,0x702b4e,0x265440,0x36313d,0x9b7042,0x455a94,0xb94d51,0x834631].map(c=>new T.Color(c));
function elbow({shoulder,elbow,hand}) {
  const upper=new T.Vector3(...shoulder),joint=new T.Vector3(...elbow);
  const axis=upper.clone().sub(joint).cross(new T.Vector3(...hand).sub(joint)).normalize();
  return {shoulder:upper,elbow:joint,axis};
}

// One draw per body variant. Handheld signs stay on fully rigged people.
// Wider sections sit on their own stepped platform outside the play area.
export function buildGallery(group,scene,v,id,native=false) {
  const seats=[],batches=[];
  const platform=new T.BoxGeometry(), timber=id==="yard" || id==="turkey_dome";
  const base=new T.MeshStandardMaterial({color:timber?0x734939:0x20232c,roughness:.82});
  const trim=new T.MeshBasicMaterial({color:v.color});
  function slab(x,y,z,w,h,d,material) {
    const mesh=new T.Mesh(platform,material);
    mesh.userData.sightline=true;
    mesh.scale.set(w,h,d);mesh.position.set(x,y,z);
    group.add(mesh);
  }
  const rows=v.ring?3:id==="yard"?1:2;
  for(let row=0;row<rows;row++)for(const sign of [-1,1]) {
    const x=sign*(v.x+(v.ring?5.52:3.42)+row*.86),level=-.36+.41*row;
    const depth=v.z*2+3;
    slab(x,(level-.69)/2,0,.84,.69+level,depth,base);
    slab(x-sign*.42,level-.09,0,.045,.053,depth,trim);
    const count=Math.floor(depth/.76);
    for(let j=0;j<count;j++)seats.push({x,z:(j-(count-1)*.5)*.76+.15*(row%2),
      level,yaw:-sign*1.57,row});
  }
  // Close the rear riser and fill its openings. The LED skirt masks
  // the undersides of the bleachers at eye height and lights the aisle.
  const rear=-v.z-(v.ring?6.75:4.5);
  slab(0,-.213,rear+1.78,13.16,.96,.14,base);
  slab(0,.25,rear+1.85,13.2,.055,.044,trim);
  for(let i=0;i<9;i++) {
    if(i!==0 && i!==4 && i!==8)
      seats.push({x:(i-4)*1.39+.21,z:rear+.46,level:-.08,yaw:0,row:0});
    seats.push({x:(i-4)*1.39-.57,z:rear+.88,level:-.27,yaw:0,row:0});
  }
  if(id!=="yard") {
    slab(0,-.21,rear-.35,12.97,.98,.71,base);
    for(let i=0;i<16;i++)
      seats.push({x:(i-7.5)*.772,z:rear-.38,level:.28,yaw:-.035*(i-7.5),row:1});
  }
  // Fill the open rear wings while keeping an aisle by the entrance.
  for(const side of [-1,1]) {
    const x=side*7.69,z=rear+.52;
    slab(x,-.43,z,2.66,.52,.93,base);
    for(let j=-1;j<=1;j++)seats.push({x:x+j*.78,z,level:-.17,yaw:-side*.47,row:0});
  }
  // Reverse shots look into the home end. Keep the centre aisle and
  // two side aisles open, even when a wrestler leaves the ring.
  if(v.ring)for(let row=0;row<3;row++){
    const level=-.35+.43*row,z=v.z+5.54+row*.88;
    for(const side of [-1,1]){
      slab(side*4.41,(level-.69)/2,z,6.78,level+.69,.88,base);
      slab(side*4.41,level-.09,z-.44,6.78,.05,.035,trim);
      for(let j=0;j<8;j++){
        const x=side*(1.45+j*.835+(row%2)*.19);
        seats.push({x,z,level,row,yaw:Math.PI+Math.atan2(x,z)*.70});
      }
    }
  }
  seats.forEach((seat,index)=>seat.index=index);
  let lastSeed,lastCount;
  const attentionFrame={},fanCue={},frame={};
  const review={tick:0,activeInstances:0,reacting:0,compact:false,reduced:false,moods:{},samples:[]};
  const sampleSeats=new Set(Array.from({length:8},(_,i)=>Math.floor(i*seats.length/8)));
  const samplePool=Array.from({length:8},()=>({}));
  const merch=tourShirts();
  const washLight={value:new T.Vector3()};
  const shadows=seatShadows(group,seats);
  const view=new T.Frustum(),projection=new T.Matrix4(),seat=new T.Sphere(new T.Vector3(),terraceRadius);
  const variants=[];
  scene.traverse(c=>{if(c.isMesh && Object.hasOwn(anchors.variants,c.name))variants.push(c);});
  if(!variants.length)throw Error("Missing crowd anchors");
  for(const [i,source] of variants.entries()) {
    const members=seats.filter((s,k)=>k*7%variants.length===i);
    if(!members.length)continue;
    members.sort((a,b)=>a.row-b.row);
    const data=anchors.variants[source.name];
    const geometry=source.geometry.clone(),material=source.material.clone();
    geometry.computeBoundingBox();
    const {min,max}=geometry.boundingBox;
    const scale=1.74/(max.y-min.y);
    // The three moving streams share an update cadence. Pack them into a
    // single vertex-buffer binding on adapters with WebGPU's minimum limits.
    const stream=native?new T.InstancedInterleavedBuffer(new Float32Array(members.length*12),12):null;
    const motion=offset=>stream?new T.InterleavedBufferAttribute(stream,4,offset):
      new T.InstancedBufferAttribute(new Float32Array(members.length*4),4);
    const angles=motion(0),forward=motion(4),body=motion(8);
    const kit=new T.InstancedBufferAttribute(new Float32Array(members.length*4),4);
    geometry.setAttribute("fanBody",body);geometry.setAttribute("fanKit",kit);
    geometry.setAttribute("fanAngles",angles);geometry.setAttribute("fanForward",forward);
    const arms={left:elbow(data.left),right:elbow(data.right)};
    attachCrowdDeformation(material,arms);
    dressStand(geometry,material,data.head,merch,washLight);
    const mesh=new T.InstancedMesh(geometry,material,members.length);
    if(native)mesh.userData.galleryRig={...arms,head:data.head,height:max.y-min.y};
    mesh.frustumCulled=false;
    group.add(mesh);
    const moving=stream?[stream,mesh.instanceMatrix]:[angles,forward,body,mesh.instanceMatrix];
    batches.push({members,angles,forward,body,mesh,kit,moving,scale,y:min.y,pivot:.51*(max.y-min.y),
      sourceSeat:new Int32Array(members.length).fill(-1)});
  }
  return {
    draw(m,heat,reduced,event,compact,defer=false) {
      // The camera still has to follow the action and apply recoil. Save the
      // cue now and pose only the spectators visible in the final view.
      frame.match=m;
      frame.heat=heat;
      frame.reduced=reduced;
      frame.event=event;
      frame.compact=compact;
      frame.singleView=false;
      if(lastSeed!==m.options.seed || lastCount!==m.players.length){
        lastSeed=m.options.seed;lastCount=m.players.length;
        for(const {members,sourceSeat,scale,y,pivot} of batches){
          sourceSeat.fill(-1);
          for(const s of members){
            const fan=s.fan=crowdIdentity(lastSeed,s.index,lastCount,s);
            s.width=scale*fan.width;
            s.height=scale*fan.stature;
            s.renderY=s.level-y*s.height;
            s.centerY=s.renderY+pivot*s.height;
            const dye=colors[Math.floor(fan.tint*colors.length)];
            // Old tour shirts vary from charcoal to washed burgundy.
            const wash=fan.outfit<.67?.13+.29*fan.look:1;
            s.shirt=[.018+dye.r*wash,.017+dye.g*wash,.023+dye.b*wash,fan.outfit];
          }
        }
      }
      // Standalone draws have no camera pass to finish the frame.
      if(!defer)this.clear(null);
    },
    // The ordinary shadowed view can omit off-screen non-casters. Leave
    // the independently animated front row, signs and light pass untouched.
    singleView(camera){
      camera.updateMatrixWorld();
      group.updateWorldMatrix(true,false);
      projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(group.matrixWorld);
      view.setFromProjectionMatrix(projection,camera.coordinateSystem,camera.reversedDepth);
      frame.singleView=true;
    },
    clear(eye,targets,inView){
      const {match:m,heat,reduced,event,compact}=frame;
      if(!m)return;
      const who=event && (m.players[event.target]??m.players[event.slot]);
      // Sample the shared observed-event timeline once for this gallery.
      const directed=m.version>=39&&studio.crowd>0;
      if(directed)crowdAttention(m,attentionFrame);
      const impact=directed && !reduced && ringsideImpact(m);
      review.retreating=0;
      review.tick=m.tick;review.seed=m.options.seed;review.activeInstances=review.reacting=0;
      review.compact=!!compact;review.reduced=!!reduced;review.samples.length=0;
      for(const kind of Object.keys(review.moods))review.moods[kind]=0;
      const t=m.tick/60;
      const pulse=event?.slamPower?event.slamPower*Math.exp(-Math.max(0,m.tick-event.t)/24):0;
      washLight.value.set(reduced?0:t,reduced?0:heat,reduced?0:pulse);
      const flight=m.version>=26 && !reduced && m.players.find(p=>p.mode==="perched" || p.airFrom || p.flight);
      const watchLift=m.version>=30 && !reduced && m.players.find(p=>
        p.mode==="throw" || p.mode==="carrier" || p.inside || p.stepIn?.drive);
      const attention=m.players[m.result?.winner]??(flight||watchLift||who||m.players[0]);
      const count=m.pin?1-(m.pin.age%60)/60:0;
      const cheer=!reduced?(directed?attentionFrame.celebrate:m.result?Math.min(1,Math.max(0,(m.tick-m.result.tick)/23)):0):0;
      for(const {members,angles,forward,body,mesh,kit,moving,sourceSeat} of batches) {
        const project=frame.singleView&&!mesh.castShadow&&!mesh.receiveShadow;
        let visible=0,recolor=false;
        for(let n=0;n<members.length;n++) {
          const s=members[n];
          const distant=compact && s.row>0;
          const cut=distant || (inView && !inView(s)) || (eye && blocksView(s,eye,targets));
          showInstance(shadows.pool,s.index,s.level+.004,!cut);
          if(distant || (inView && cut))continue;
          if(project){
            seat.center.set(s.x,s.centerY,s.z);
            if(!view.intersectsSphere(seat))continue;
          }
          // Use the original seat for every timing offset. Only the output
          // index changes on a cut. Shadow and multi-view passes keep order.
          const slot=visible++;
          if(sourceSeat[slot]!==n){
            kit.array.set(s.shirt,slot*4);
            sourceSeat[slot]=n;
            recolor=true;
          }
          const fan=s.fan,phase=fan.phase;
          const read=directed ? fanResponse(attentionFrame,s,phase,fanCue) : undefined;
          const cue=read ? read.cue : event;
          const support=read?read.support:cue && (cue.attacker??cue.slot)===fan.favorite && cue.kind!=="miss";
          const energy=fan.energy*studio.crowd;
          const near=attention?Math.max(0,1-Math.hypot(s.x-attention.x,s.z-attention.z)/3.8):0;
          const dt=who?t-event.t/60-.029*Math.hypot(s.x-who.x,s.z-who.z)-.071*s.row-fan.delay:-1;
          const reaction=read ? Math.min(1,read.strength*1.65) : dt>0?Math.min(1,dt*7)*Math.exp(-Math.max(0,dt-.42)*2):0;
          const ahead=flight?Math.min(1,Math.max(0,(flight.age-s.row*3-(n%6))/11)):0;
          const wave=!read && event?.type==="surface" && dt>0?Math.max(0,1-dt*1.45)*near:0;
          const cheerFor=directed?(read.support?1:.12):m.result?.winner===fan.favorite?1:.12;
          const enthusiasm=fan.quiet?.52:1;
          const settle=reduced || studio.crowd===0;
          // Keep the selected cue, allegiance and reaction from main; scale only the added terrace envelope.
          if(read){const gain=Math.min(1,Math.max(0,energy*enthusiasm));read.strength*=gain;read.anticipation*=gain;}
          terracePose(t*fan.tempo,phase,Math.min(1,(heat*(read?.engagement??1)+ahead*.34)*energy*enthusiasm),
            Math.min(1,Math.max(reaction,wave)*energy*(support?1.2:.55)),near,
            cheer*cheerFor,settle?0:read?(read.kind==="count"?read.strength*(support?1:.3):0):count,settle,gesture,read);
          if(!settle){
            // Anticipation is personal. The different timing offsets keep
            // adjacent rows from accidentally forming a synchronized wave.
            const idle=Math.max(0,Math.sin(t*fan.habitSpeed+phase))**8*(1-reaction)*(1-heat*.72);
            const habit=idle*energy;
            if(fan.habit===0){
              gesture.leftElbow+=.59*habit;
              gesture.rightElbow+=.63*habit;
              gesture.leftYaw+=.33*habit;
              gesture.rightYaw-=.31*habit;
            }else if(fan.habit===1){
              gesture.lean+=.22*habit;
              gesture.crouch+=.068*habit;
            }else if(fan.habit===2){
              gesture.rightElbow+=.75*habit;
              gesture.rightForward+=.74*habit;
            }else if(fan.habit===3){
              gesture.rock+=.092*habit;
              gesture.leftForward-=.27*habit;
            }else{
              gesture.leftElbow+=.39*habit;
              gesture.rightElbow+=.37*habit;
              gesture.lean-=.09*habit;
            }
            const startle=Math.min(1,reaction*(near*1.65+(support?0:.41))*energy);
            gesture.lean-=.35*startle;
            gesture.leftForward+=.41*startle;
            gesture.rightForward+=.53*startle;
            gesture.crouch+=.094*startle;
            if(support && !fan.quiet){
              gesture.right+=Math.min(1.24,reaction*energy);
              gesture.left-=Math.min(.94,reaction*energy*fan.look);
            }
            // Listen to a neighbour, then turn back to the ring.
            gesture.rock+=.052*Math.sin(phase+t*fan.tempo)*energy;
          }
          if(m.version>=30 && !settle) {
            const lead=watchLift?Math.min(1,Math.max(0,(watchLift.age-s.row*4-n%7)/15)):0;
            const lift=lead*(.65+.35*Math.cos(phase));
            const flinch=cue?.type==="clash" || cue?.type==="gear-stop";
            gesture.lean+=.16*lift-.21*reaction*Number(flinch);
            gesture.crouch+=.035*lift;
            // The event-specific terrace envelope already owns the modern reaction.
            if(read){
              // A favourite taking a hit draws hands to the face.
              if(cue?.target===fan.favorite && ["strike","impact","gear"].includes(cue.kind)){
                const worry=reaction*energy*(fan.quiet?.85:.63);
                gesture.leftElbow+=worry;
                gesture.rightElbow+=worry*(.7+.3*fan.look);
                gesture.leftForward+=.62*worry;
                gesture.rightForward+=.68*worry;
                gesture.lean-=.17*worry;
              }
            }
            else reactToPlay(gesture,cue?.type,Math.min(1,reaction*energy*enthusiasm),
              near,support,t*fan.tempo+phase);
          }
          applyFanEmotion(gesture,read,1,settle);
          if(directed) {
            review.activeInstances++;if(read.strength>.08)review.reacting++;
            review.moods[read.mood]=(review.moods[read.mood]??0)+1;
            if(sampleSeats.has(s.index)) {
              const sample=samplePool[review.samples.length];
              Object.assign(sample,{seat:s.index,section:fan.section,favorite:fan.favorite,
                x:s.x,z:s.z,mood:read.mood,kind:read.kind,strength:read.strength,event:read.event,
                novelty:cue?.novelty??1,comeback:read.comeback});
              review.samples.push(sample);
            }
          }
          angles.setXYZW(slot,gesture.left,gesture.right,-gesture.leftElbow,-gesture.rightElbow);
          forward.setXYZW(slot,gesture.leftForward,gesture.rightForward,gesture.leftYaw,gesture.rightYaw);
          const observed=directed && read.strength>.08?(read.cue??attentionFrame):attentionFrame;
          const watch=(m.version>=26 && n%4===0 && attention?.target!=null?
            m.players[attention.target]:null)??(directed && !flight && !watchLift ? observed : attention);
          let look=watch?Math.atan2(watch.x-s.x,watch.z-s.z)-s.yaw:0;
          if(!settle && !watchLift && !flight)
            look+=Math.sign(fan.look-.5)*.88*(1-reaction)*Math.max(0,Math.sin(t*.83+phase))**12;
          const scatter=recoilFromSeat(s,impact,m.tick);
          if(!cut && scatter>.04)review.retreating++;
          body.setXYZW(slot,gesture.lean-.23*scatter,gesture.rock,.49*Math.sin(look),gesture.crouch);
          const yaw=s.yaw+.31*Math.sin(look)+.11*Math.sin(phase);
          // Stay on the riser. Split laterally away from the impact as
          // the front fans draw back. Adjacent seats keep their ordering.
          const retreat=settle?0:Math.max(.27*near*Math.max(reaction,watchLift?.64:0),.32*scatter);
          const side=scatter?.28*scatter*Math.tanh((s.x-impact.x)*Math.cos(s.yaw)-(s.z-impact.z)*Math.sin(s.yaw)):0;
          const stepX=-Math.sin(s.yaw)*retreat+Math.cos(s.yaw)*side;
          const stepZ=-Math.cos(s.yaw)*retreat-Math.sin(s.yaw)*side;
          dummy.position.set(s.x+stepX,s.renderY,s.z+stepZ);
          dummy.rotation.set(0,yaw,0,"YXZ");
          dummy.scale.set(s.width,s.height,s.width);dummy.updateMatrix();
          mesh.setMatrixAt(slot,dummy.matrix);
          if(cut)showInstance(mesh,slot,s.renderY,false);
        }
        mesh.count=visible;
        if(recolor)kit.needsUpdate=true;
        // All moving channels are rewritten as a dense prefix. WebGPU
        // interleaves three of them in one buffer, so notify it only once.
        if(visible)for(const buffer of moving){
          buffer.clearUpdateRanges();
          if(visible<buffer.count)buffer.addUpdateRange(0,visible*(buffer.stride??buffer.itemSize));
          buffer.needsUpdate=true;
        }
      }
    },
    review(){
      const snapshot=structuredClone(review);
      for(const [mood,count] of Object.entries(snapshot.moods))if(!count)delete snapshot.moods[mood];
      return snapshot;
    },
    release(){
      merch?.dispose();shadows.release();platform.dispose();base.dispose();trim.dispose();
      for(const {mesh} of batches){mesh.dispose();mesh.geometry.dispose();mesh.material.dispose();}
    }
  };
}
