// Calculate only after the authored contact envelope has admitted the strike.
// No random draw, clock outside the simulation, or client-supplied outcome.
const clamp=(x,lo=0,hi=1)=>Math.min(hi,Math.max(lo,x));
const num=(x,fallback=0)=>Number.isFinite(x)?x:fallback;
const smooth=(x)=>{x=clamp(x);return x*x*(3-2*x);};
const postures=["ready","attack","stun","taunt"];
export const floorStrikePolicy="situational-v2";
export function usesSituationalStrikes(m,f,p,move,venue,policy=m.options?.strikeContact,strikeFalls=m.options?.strikeFalls) {
  const surface=policy===floorStrikePolicy ? f.outside===p.outside : policy==="situational-v1" && venue.ring && !f.outside && !p.outside;
  return surface && m.options.mode==="singles" &&
    strikeFalls && !f.flight && !f.airFrom &&
    f.action!=="spear" && postures.includes(p.mode) && ["quick","heavy"].includes(move.category);
}
export function describeStrikeContact(f,p,move,{dx,dz,range,lateral,reach},zone,tick) {
  const length=Math.max(.001,range), x=dx/length,z=dz/length;
  const vx=num(p.vx),vz=num(p.vz);
  const incoming=clamp(-(vx*x+vz*z)/4.8);
  const retreat=clamp((vx*x+vz*z)/4.8);
  const crossing=clamp(Math.abs(vx*z-vz*x)/4.8);
  const committed=clamp((num(f.vx)*x+num(f.vz)*z)/5+num(f.stepIn?.travel)*.6);
  const stretched=smooth((range/Math.max(.16,reach)-.72)/.28);
  const clipped=smooth((lateral/.62-.40)/.60);
  const jammed=smooth((num(move.minimumRange)+.07-range)/.22);
  const quality=clamp(1-.30*stretched-.30*clipped-.19*jammed,.48,1);
  const facing=num(p.angle);
  const rear=clamp(x*Math.sin(facing)+z*Math.cos(facing));
  const damage=p.damageMap;
  const matchSide=zone==="leg"?(/^inside_/.test(move.id)?1:0):
    x*Math.cos(facing)-z*Math.sin(facing)>0?0:1;
  const region=damage?.[zone]??[];
  const wear=clamp(num(region[matchSide])*.75+num(region[1-matchSide])*.25);
  const wholeWear=Math.max(num(damage?.head?.[0]),num(damage?.head?.[1]),
    num(damage?.body?.[0]),num(damage?.body?.[1]),num(damage?.leg?.[0]),num(damage?.leg?.[1]));
  const recentAge=tick-num(p.reaction?.t,-1000);
  const recent=recentAge>=0 ? clamp(1-recentAge/75)*clamp(num(p.reaction?.impulse)/1.15) : 0;
  const hurt=clamp(1-num(p.hp,100)/100), tired=clamp(1-num(p.stamina,100)/100);
  const unstable=clamp(.54*crossing+.32*retreat+.40*incoming+.20*rear+.16*tired);
  const fresh=wholeWear<.10 && hurt<=.08 && num(p.poise,100)>=78 && recent===0 && !p.legHit;
  // A fresh wrestler can still be caught badly off balance, but only on a
  // clean heavyweight head blow into significant opposing momentum.
  const exceptional=zone==="head" && move.damage>=19 && move.knockdownStrength>=.86 &&
    quality>=.88 && incoming>=.70 && (crossing>=.36 || rear>=.64) && committed>=.24;
  const damageScale=clamp(.70+.30*quality+.16*incoming+.07*committed+.06*rear+.06*wear-.09*retreat,.70,1.23);
  const balanceScale=clamp(.65+.36*quality+.16*committed+.20*unstable+.15*recent+.18*wear+.12*hurt,.68,1.50);
  const impactScale=clamp(.62+.37*quality+.15*incoming+.12*committed-.08*retreat,.60,1.27);
  // Tangential motion can turn the path into a side fall, but cannot
  // reverse the delivered impulse. Leg cuts still remove support first.
  const carry=zone==="leg"?.075:.12;
  return {quality,damageScale,balanceScale,impactScale,unstable,hurt,wear,recent,
    fresh,exceptional,driven:incoming>=.56 && quality>=.79,
    pathX:x+vx*carry,pathZ:z+vz*carry};
}
