// src/drive-pose.js
import { smooth } from "./motion.js";
import { contactZone } from "./impact.js";

const turns = {
  turbine_crescent_kick:.79,armada_roundhouse:.78,
  spinning_back_kick: .50, spin_side_kick: .59, spinning_heel_kick: .68,
  spinning_hook_kick: .72, spinning_roundhouse: .78, heel_hook_kick: .64,
};

export const turningKick = id => Object.hasOwn(turns,id);
export const runningLine = id => id==="rebound" || id==="stiff_arm";
export const risingKnee = id => id==="jumping_knee" || id==="flying_knee_strike";
export const flyingPunch = id => id==="running_uppercut" || id==="diving_forearm";

const clamp = (x,min,max) => Math.max(min,Math.min(max,x));

// Fraction of one turn at impact depends on the surface of the boot
// that leads the arc. The support boot pivots underneath the rotating hip.
export function turnPose(id,side,phase,out,range,rules=0) {
  const at=turns[id];
  const high=contactZone(id)==="head";
  const drive=smooth((phase-.35)/.65)*(1-smooth((out-.04)/.27));
  const chamber=Math.sin(Math.PI*smooth(phase));
  const finish=smooth((out-(at===.5?.05:.006))/(at===.5?.403:.31));
  const arc=at*smooth(phase)+(1-at)*finish;
  const yaw=side*Math.PI*2*arc;
  // Rules 39 follow-through: the turning body swells past the arc and
  // settles back. The bump is exactly zero at both ends of the finish,
  // so the contact pose and the rest pose are unchanged; only the
  // travel between them gains weight. Older rules keep the released pose.
  const bump=finish<=0||finish>=1?0:Math.sin(Math.PI*finish);
  const sway=side*(rules>=39 ? bump : 0);
  const shoulder=side*(.39*chamber-.21*drive+.18*Math.sin(Math.PI*finish));
  return {
    yaw:yaw+sway*.07, shoulder, sight:side*(.78*chamber-.40*drive+.58*Math.sin(Math.PI*finish))+sway*.05,
    pitch:-(high?.43:.29)*drive-.093*chamber,
    roll:side*(.085*chamber+(high?.25:.15)*drive),
    across:-side*(.058*drive+.058*chamber),
    forward:clamp(range-(high?.846:.84),-.155,.18)*drive-.052*chamber,
    lift:(high?.10:.036)*drive-.04*chamber-.06*Math.sin(Math.PI*finish),
    supportYaw:yaw-side*.30*drive, load:chamber, send:drive, follow:finish, reach:drive,
  };
}

// Match the existing arc and its slope at both arc joins, so the feet
// leave and replant without the velocity jump of a clipped parabola.
function forearmFlight(out,flight) {
  if(out<=-.16 || out>=.285)return 0;
  if(out>=-.115 && out<=.155)return flight;
  const takeoff=out<-.115;
  const seam=takeoff?-.115:.155;
  const duration=takeoff ? .045 : .13;
  const t=clamp((out-(takeoff?-.16:seam))/duration,0,1);
  const q=(seam+.16)/.43;
  const value=4*q*(1-q);
  const slope=4*(1-2*q)/.43*duration;
  const h=smooth(t);
  return takeoff ? value*h+slope*(t-1)*t*t
    : value*(1-h)+slope*t*(1-t)**2;
}

// The last running step is already in the simulation. These are offsets
// relative to the belt, in metres, through takeoff, braking and recovery.
export function runPose(id,side,phase,out,range,height,hit,rules=0) {
  const load=Math.sin(Math.PI*smooth(phase/.86));
  const release=smooth((out-.035)/.32);
  const follow=Math.sin(Math.PI*smooth(out/.34));
  const send=smooth((phase-.15)/.85)*(1-release);
  const lead=side*send;
  let pitch,roll,forward,across,lift,yaw,shoulder,sight,flight=0;
  if(flyingPunch(id)) {
    const upper=id==="running_uppercut";
    const t=clamp((out+.16)/.43,0,1);
    flight=4*t*(1-t);
    const land=Math.sin(Math.PI*smooth((out-.23)/.19));
    pitch=(upper?-.19:.54)*send+.12*load+.10*land;
    roll=side*(upper?-.12:.29)*send;
    yaw=side*(.30*load-(upper?.58:.39)*send-.18*follow);
    shoulder=side*(.38*load-(upper?.58:.31)*send);
    sight=-(yaw+shoulder)*.68;
    lift=(upper?.28:.33)*flight-.065*load-.09*land;
    across=-side*.07*send;
    forward=clamp((range-.82)*.35,-.07,upper?.17:.06)*send;
    if (!upper && rules>=39) {
      // Stage the torso over the stride: load upright, commit into contact,
      // then bring the belt back over the boots instead of pitching twice.
      const recenter=smooth((out-.07)/.18);
      const catchWeight=Math.sin(Math.PI*smooth((out-.285)/.15));
      const approach=smooth((phase-.18)/.68);
      flight=forearmFlight(out,flight);
      pitch=.54*send*approach*(1-.84*recenter)+.07*load-.045*catchWeight;
      lift=.33*flight-.065*load-.06*catchWeight;
      forward*=1-.85*recenter;
      roll*=1-.60*recenter;
    }
  } else if (risingKnee(id)) {
    // A short airborne phase peaking at contact, then absorb the landing.
    const t=clamp((out+.192)/.405,0,1);
    flight=4*t*(1-t);
    const catchStep=Math.sin(Math.PI*smooth((out-.197)/.17));
    forward=clamp(range-.724,-.15,.29)*send-.048*load-.092*Math.sin(Math.PI*smooth((phase-.51)/.49));
    pitch=-.23*send+.061*load+.106*catchStep;
    roll=lead*.092;
    lift=.215*flight-.048*load-.094*catchStep;
    across=-lead*.044;
    yaw=-lead*.32;
    shoulder=lead*.51;
    sight=-lead*.15;
  } else if (id==="spear") {
    const dive=smooth(phase)*(1-smooth((out-.10)/.37));
    const land=follow*(hit?.30:.115);
    pitch=.92*dive+.31*follow;
    roll=side*.265*dive;
    lift=-.048*load-(.044-.4*height)*dive-land;
    yaw=-side*.38*dive;
    forward=clamp(range-.655,-.08,.315)*dive+.116*follow;
    across=-side*.132*dive;
    shoulder=-side*.13*dive;
    sight=-side*.09*dive;
  } else {
    const sweep=smooth((phase-.14)/.86)*(1-smooth((out-.095)/.29));
    yaw=side*(.18*load-.33*sweep-.28*follow);
    shoulder=side*(.22*load-.32*sweep-.21*follow);
    sight=-(yaw+shoulder)*.77;
    pitch=.08*load+.053*send+.04*follow;
    roll=-side*(.08*send+.14*follow);
    lift=-.047*load+.12*height*send-.069*follow;
    across=-side*(.06*send+.09*follow);
    forward=clamp((range-.80)*.48,-.045,.134)*send+.061*follow;
  }
  return {pitch,roll,forward,across,lift,yaw,shoulder,sight,flight,
    supportYaw:0,load,send,follow,reach:send};
}
