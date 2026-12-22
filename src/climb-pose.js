// src/climb-pose.js
import {surfaceAt} from './mesh-surface.js';
import {clearance} from './landing-response.js';
import {Quaternion,Vector3} from 'three';
import {plantBoot,solveChain} from './contact.js';
import {climbFraction,riseAt,pullAt} from './climb.js';
import {smooth} from './motion.js';

const goal=new Vector3(),elbow=new Vector3(),hand=new Vector3();
const up=new Vector3(0,1,0),normal=new Vector3(),slope=new Quaternion();

// Share the load across a tread change. The support under each foot is
// discrete, while the hips travel through a stance-width neighbourhood.
function stanceHeight(s,h){
  if(s.mesh!=='steps'&&s.mesh!=='cases')return h;
  let total=h,n=1;
  for(let j=-6;j<=6;j++){
    if(!j)continue;
    const contact=surfaceAt(s,s.x+j*.022,s.z,h);
    if(contact){total+=contact.height;n++;}
  }
  return total/n;
}
export function climbPose(a,f,reduced,players,free=false){
  if(free && f.mode==='down' && f.dropHeight!=null){
    a.pivot.position.y+=clearance(f.dropHeight,f.age);
    return;
  }
  if(f.climb?.flight || f.climb?.top)return balancePose(a,f,reduced);
  if(f.mode==='unseat'){
    const p=players[f.target],u=Math.max(0,(f.age-pullAt)/(f.duration-pullAt));
    const reach=smooth(f.age/pullAt)*(1-smooth((u-.26)/.64));
    const pull=Math.sin(Math.PI*smooth(u/.78));
    a.pivot.position.y-=.1*reach;
    // Counter-translate the pivot as the spine leans. Otherwise the pelvis
    // rotates through the table edge before the hands reach the ankles.
    a.pivot.position.z-=.13*reach;
    a.pivot.rotation.x+=.22*reach-.14*pull;
    a.pivot.updateWorldMatrix(true,true);
    for(const c of a.contacts){
      const dir=a.root.quaternion;
      goal.set(c.side*.19,c.ankle.y,c.side===a.motion.lead?.23:-.17).applyQuaternion(dir).add(a.root.position);
      c.placed.lerp(goal,reach);c.yaw=0;
      plantBoot(c,dir,0,{tip:a.root.position.y+.065,bend:a.root.position.y+.095},reach);
      c.arm.tip.getWorldPosition(goal);
      const y=a.root.position.y+Math.min(1.62,(p.climb?riseAt(p):p.dropHeight??0)+.22);
      hand.set(p.x+.17*c.side*Math.cos(f.angle),y,p.z-.17*c.side*Math.sin(f.angle));
      hand.x-=.46*pull*Math.sin(f.angle);hand.z-=.46*pull*Math.cos(f.angle);
      goal.lerp(hand,reach);
      elbow.set(c.side*.74,-.65,-.45).applyQuaternion(dir);
      solveChain(c.arm,goal,elbow);
    }
    return;
  }
  if(f.dropHeight>0 && f.mode==='down' && f.age<23){
    const spring=f.cornerLanding?.clearBy?Math.sin(Math.PI*f.age/f.cornerLanding.clearBy):0;
    a.pivot.position.y+=f.dropHeight*(1-(f.age/23)**2)+.11*spring;
    return;
  }
  const s=f.climb;
  if(!s)return;
  const u=climbFraction(f),floor=a.root.position.y,h=riseAt(f),table=s.kind==='table'||s.progress!=null&&!s.front;
  const load=Math.sin(Math.PI*u),setup=smooth(u/.14),release=smooth((u-.56)/.31);
  const reach=setup*(1-release),lead=a.motion.lead;
  const wave=reduced?0:Math.sin(Math.PI*u*(table?2:4))*load;
  a.pivot.position.set(.045*wave*lead,h-.13*load-.055*setup,.047*load);
  a.pivot.rotation.set(.08+.22*load,0,.04*wave*lead);
  a.pivot.updateWorldMatrix(true,true);
  for(const c of a.contacts){
    const side=c.side,first=side===lead;
    // Alternating footholds. The lead foot finds the next rung first.
    const steps=s.progress!=null?s.height<1?1:2:table?1:2,phase=Math.max(0,Math.min(steps,(u-(first?.04:.19))*steps/.68));
    const t=phase%1,progress=(Math.floor(phase)+smooth(t))/steps;
    const plant=smooth((u-.65)/.25);
    goal.set(side*.176,0,.04+side*.074*plant).applyQuaternion(a.root.quaternion);
    goal.x+=f.x;goal.z+=f.z;
    if(!table)goal.z+=(s.z+.43-goal.z)*(1-plant)*setup;
    else {
      const lift=smooth((u-(first?.17:.32))/.32)*(1-plant);
      goal.x+=.38*Math.sin(s.face)*lift;goal.z+=.38*Math.cos(s.face)*lift;
    }
    goal.y=floor+c.ankle.y+s.height*progress+.10*Math.sin(t*Math.PI);
    c.placed.copy(goal);c.yaw=0;
    plantBoot(c,a.root.quaternion,0,{tip:floor+.065,bend:floor+.095});
    const lift=(first?1:-1)*wave;
    goal.set(side*.31,1.22+h,.27).applyQuaternion(a.root.quaternion).add(a.root.position);
    if(table){
      const dir=s.face;
      const y=s.progress!=null?Math.min(s.height+.05,1.14+h+.13*lift):s.height+.05;
      hand.set(s.edgeX+.4*Math.sin(dir)+.22*side*Math.cos(dir),floor+y,
        s.edgeZ+.4*Math.cos(dir)-side*.22*Math.sin(dir));
    }else{
      hand.set(s.x-side*.28,floor+Math.min(s.height,1.19+.99*u+.14*lift),s.z+.35);
    }
    goal.lerp(hand,reach);
    elbow.set(side*.8,-.66,-.43).applyQuaternion(a.root.quaternion);
    solveChain(c.arm,goal,elbow);
  }
}

// Keep the feet relative to the moving centre of mass in flight. Bring
// them back under the hips before contact, then load the forward knee.
function balancePose(a,f,reduced){
  const s=f.climb,q=s.flight,h=riseAt(f),turn=a.root.quaternion;
  const u=q?Math.min(1,f.age/q.ticks):0;
  const air=Math.sin(Math.PI*u),lift=air*(reduced?.46:1);
  const phase=q?0:Math.sin(11*s.stride)*Math.min(1,s.travel/.026);
  const ready=s.brace!=null?1:0;
  const land=s.landed!=null&&!reduced?Math.sin(Math.PI*Math.min(1,f.age/14)):0;
  const drive=q?.check?smooth((u-.66)/.3):s.arrival?1-smooth(f.age/10):0;
  const load=.15*land+.095*ready+.045*lift;
  const lead=a.motion.lead,base=a.root.position.y;
  // Rotation is about the boot origin. Shift back under load to keep
  // the two sets of ribs apart while the leading arm reaches across.
  const brace=ready*.24;
  const check=(q?.check?smooth((u-.33)/.38):s.arrival?1-smooth(f.age/12):0);
  const shift=brace+check*(.20+.19*lift+.16*land);
  const hips=q?h:stanceHeight(s,h);
  a.pivot.position.set(.035*phase,hips-.063-load,.04*load-shift);
  a.pivot.rotation.set(.09+.26*lift+.12*ready+.24*land+.067*drive,.09*lead*lift-.21*lead*drive,.046*phase);
  a.pivot.updateWorldMatrix(true,true);
  for(const c of a.contacts){
    const side=c.side,first=side===lead;
    const step=Math.max(0,phase*side);
    const fore=(first?.075:-.075)+(first?.32:-.4)*lift+.09*phase*side;
    goal.set(side*(.162+.033*ready),h+c.ankle.y+(first?.42:.24)*lift+.091*step,fore);
    c.placed.copy(goal).applyQuaternion(turn).add(a.root.position);
    const contact=!q&&s.mesh&&surfaceAt(s,c.placed.x,c.placed.z,h);
    if(contact)c.placed.y+=contact.height-h;
    const sole=base+(contact?.height??h);
    c.yaw=0;
    const orientation=contact?slope.setFromUnitVectors(up,normal.fromArray(contact.normal)).multiply(turn):turn;
    plantBoot(c,orientation,(first?-.11:.41)*lift,{tip:sole+.057,bend:sole+.09});
    const reach=first?-.33:.42;
    goal.set(side*(.36+.25*lift-.17*ready),h+1.39+.17*ready+.13*lift-.12*land,
      .24+reach*lift+.14*ready).applyQuaternion(turn).add(a.root.position);
    if(drive){
      hand.set(side*.17,h+(first?1.37:1.28),first?.615:.38).applyQuaternion(turn).add(a.root.position);
      goal.lerp(hand,drive);
    }
    elbow.set(side*.46,-.93,-.25).applyQuaternion(turn);
    solveChain(c.arm,goal,elbow);
  }
}
