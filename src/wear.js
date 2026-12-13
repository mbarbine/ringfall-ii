// src/wear.js
// A fighter carries a bounded list of real impacts. Rewind, mirror and room
// snapshots can share old lists because each write replaces the array.
export function leaveMark(m,p,side,strength) {
  const dx=Math.sin(p.angle),dz=Math.cos(p.angle);
  const dab={t:m.tick,x:p.x+.13*dx+.09*dz*side,z:p.z+.13*dz-.09*dx*side,
    angle:p.angle+side*.56, load:strength, outside:p.outside};
  if(m.version>=22) {
    dab.delay=p.mode==="grounded"?12:34;
    dab.angle=p.angle+Math.PI+side*.64;
    dab.x=p.x+Math.sin(dab.angle)*.43;
    dab.z=p.z+Math.cos(dab.angle)*.43;
  }
  m.spots=[...(m.spots??[]).slice(-11),dab];
}
export function stressKit(f,amount) {
  f.fabric=Math.min(1,(f.fabric??0)+amount);
}
