// src/prop-presentation.js
// Render-only support and docking from recorded object state and fitted rig contacts.
const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v));
export function settlePresentation(obj,tick,ground,reduced=false){
 const s=obj.settle,rest=obj.restTilt??0;
 if(!s||!Number.isFinite(s.t))return {rx:rest,ry:obj.restAngle??0,rz:0,lift:0};
 const age=clamp((tick-s.t)/60,0,.65),u=age/.65;
 const smooth=u*u*(3-2*u);
 const moving=!reduced;
 // Interpolate tilt into the recorded resting angle, not a permanent airborne tilt.
 const rx=rest+(moving?-.24*Math.sin(Math.PI*u)*(1-u):0);
 const ry=(s.angle??obj.restAngle??0)+(s.spin??0)*(reduced?.65:age);
 const rz=moving?.13*Math.sin(18*age)*(1-u)**2:0;
 const lift=moving?Math.max(0,(s.y-ground)*(1-smooth))+Math.max(0,(s.vy??0)*age-4.9*age*age)*(1-u):0;
 // Canonicalize signed zero: at the settled tick the rz term is a negative
 // value times (1-u)**2 === 0, which is -0 in IEEE 754, while the reduced
 // path returns literal 0. Strict equality (and deepStrictEqual) tells
 // them apart, so the module returns +0 for any zero it produces.
 const z=v=>v===0?0:v;
 return {rx:z(rx),ry:z(ry),rz:z(rz),lift:z(lift)};
}
export function gripYaw(left,right,facing){
 const x=right.x-left.x,z=right.z-left.z;
 if(!Number.isFinite(x)||!Number.isFinite(z)||Math.hypot(x,z)<.025)return facing;
 const yaw=Math.atan2(-z,x);
 // Keep the fitted handle aligned with the wrestler's facing hemisphere.
 const diff=Math.atan2(Math.sin(yaw-facing),Math.cos(yaw-facing));
 return facing+(Math.abs(diff)>Math.PI/2?Math.atan2(Math.sin(diff+Math.PI),Math.cos(diff+Math.PI)):diff);
}
export function supportHeight(bounds,rx,ry,rz){
 // YXZ Euler: vertical row of the rotation matrix is independent of yaw.
 const a=Math.cos(rx)*Math.sin(rz),b=Math.cos(rx)*Math.cos(rz),c=-Math.sin(rx);
 return -((a>=0?bounds.min.x:bounds.max.x)*a+(b>=0?bounds.min.y:bounds.max.y)*b+(c>=0?bounds.min.z:bounds.max.z)*c);
}


// Pull the handles in before driving both hands through the body lane.
// Keep full extension across the active window, including late contacts.
export function thrustPresentation(f,move,rules=f?.rules){
 if(!(rules>=39)||f?.mode!=="attack"||move?.environment?.verb!=="thrust"||
    move.id!==f.action||!Number.isFinite(f.age))return null;
 const contact=Math.ceil(move.anticipationDuration*60);
 const end=Math.ceil((move.anticipationDuration+move.activeDuration)*60);
 const ease=t=>{const u=clamp(t);return u*u*(3-2*u);};
 const draw=ease(f.age/(contact*.31));
 const drive=ease((f.age/contact-.31)/.69);
 const release=ease((f.age-end)/(move.recoveryDuration*60-1));
 const load=draw*(1-drive),reach=drive*(1-release);
 // Lock the stroke length at admission. Shorten the arms and stand the
 // prop upright in tight quarters instead of tracking a retreating opponent.
 const extension=clamp(((f.objectMove?.range??1.5)-.8)/.7);
 const pitch=.15-(move.environment.kind==="bin"?.26+1.22*extension:.19+.32*extension)*(.35*load+reach);
 return {load,reach,pitch,extension};
}

// Named overheads share one render-only envelope across hand IK and the mesh.
// Use the authority's startup, not a generic 19.2-tick swing. The recorded
// style is intentionally unchanged so archived state and receipts are stable.
export function overheadPresentation(f,move,rules=f?.rules){
 if(!(rules>=39)||f?.mode!=="attack"||move?.environment?.verb!=="overhead"||
    move.id!==f.action||!Number.isFinite(f.age)||!Number.isFinite(move.anticipationDuration)||
    move.anticipationDuration<=0)return null;
 const contact=Math.ceil(move.anticipationDuration*60);
 const coil=contact*.64;
 const age=Math.max(0,f.age);
 const ease=t=>{const u=clamp(t);return u*u*(3-2*u);};
 const load=ease(age/coil);
 const strike=ease((age-coil)/(contact-coil));
 const recover=ease((age-contact)/Math.max(1,(move.recoveryDuration??.4)*60));
 const active=1-recover;
 return {contact,load,strike,active,pitch:.15+(-1.02*load+1.54*strike)*active};
}

// The recorded negative sweep direction has a qualified low-contact curve.
// Keep the positive direction's existing final-use break handoff unchanged.
// Sample one bounded envelope for body transfer and the two-wrist dock.
export function binSweepReach(f,move,rules=f?.rules){
 if(!(rules>=39)||f?.mode!=="attack"||!move||move.id!==f.action||
    move.environment?.kind!=="bin"||move.environment?.verb!=="sweep"||
     f.objectMove?.side!==-1||
    !Number.isFinite(f.age)||!Number.isFinite(move.anticipationDuration)||!Number.isFinite(move.recoveryDuration)||
    !(move.anticipationDuration>0)||!(move.recoveryDuration>0))return 0;
 const contact=Math.ceil(move.anticipationDuration*60);
 const ease=t=>{const u=clamp(t);return u*u*(3-2*u);};
 return ease(f.age/contact)*(1-ease((f.age-contact-3)/(move.recoveryDuration*60)));
}
