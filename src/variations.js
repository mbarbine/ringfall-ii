// src/variations.js
// Curves are relative to the contact clock, not the render frame. Direction
// at take-off is latched. No pose, title or camera result changes damage.
// Format: name, entry, chest yaw, bank, shoulder, free-leg fold, landing.
const rows={
  run:{
    vault_high_cross:["Vault and Post","post",-.4,.13,.32,.7,"snap"],
    comet_hook:["Inside Comet","wheel",.71,-.26,.54,.34,"turn"],
    switch_air_kick:["Scissor Switch","split",-.29,.19,.68,.77,"push"],
    orbit_high_kick:["Blind Orbit","wheel",-.62,.31,.53,.47,"turn"],
    meteor_high_punch:["Meteor Drive","tuck",.45,.2,.31,.87,"lift"],
    jetstream_kick:["Jetstream Split","split",.58,-.19,.63,.56,"push"],
    canyon_press:["Canyon Spread","spread",-.24,.25,.89,.38,"crash"],
    runway_kick:["Runway Tuck","tuck",.31,-.26,.76,.86,"push"],
    pendulum_sweep:["Crosswind","wheel",-.48,.32,.66,-.15,"trip"],
    running_uppercut:["Flying Switch","dip",-.58,.24,.42,.12,"lift"],
    diving_forearm:["Reaching Line","post",.52,-.32,.63,.24,"turn"],
    rebound:["Inside Lariat","spread",.64,.17,.52,.09,"crash"]
  },
  defense:{
    return_high_cross:["Catch and Send","post",-.34,.16,.31,0,"snap"],
    return_sweep_kick:["Outside Sweep","dip",.53,-.21,.44,0,"trip"],
    corkscrew_uppercut:["Coil Return","wheel",-.56,.24,.33,0,"lift"],
    wheel_kick:["Stepping Crescent","split",.49,.18,.56,0,"turn"],
    check_hook:["Shoulder Check","draw",.46,.23,.32,0,"turn"],
    step_kick:["Push Through","post",-.32,-.16,.61,0,"push"],
    shovel_hook:["Short Shovel","dip",-.26,-.28,.32,0,"fold"],
    arm_drag:["Slip and Turn","draw",.33,.24,.16,0,"trip"]
  },
  post:{
    punch:["High Point Elbow","post",-.51,.21,.56,.61,"fold"],
    kick:["Missile Split","split",.41,.14,.69,.47,"push"],
    jump:["Flying Cross","spread",-.22,-.14,.84,.19,"crash"],
    grapple:["Knees In","tuck",.23,.14,.32,.9,"crash"],
    punch_turn:["Turning Elbow","wheel",.74,-.23,.49,.51,"turn"],
    kick_turn:["Spiral Missile","wheel",-.64,.29,.61,.62,"turn"],
    jump_turn:["Half Twist","split",.49,.27,.76,.72,"lift"],
    grapple_turn:["Folding Press","tuck",-.46,-.32,.35,.93,"fold"]
  },
  mat:{
    elbow_drop:["Falling Elbow","post",-.47,.25,.41,.26,"fold"],
    leg_drop:["Long Leg Drop","split",.33,-.15,.55,.46,"crash"],
    head_plunge:["Rising Plunge","tuck",-.22,.16,.39,.57,"crash"],
    mount:["Post and Pounce","post",.26,.12,.38,.32,"push"],
    hair_drag:["Shoulder Haul","draw",-.29,.15,.3,0,"lift"],
    pull_out:["Slide to Floor","dip",.21,.13,.32,0,"trip"],
    elbow_drop_turn:["Folding Elbow","tuck",.45,-.31,.27,.51,"turn"],
    leg_drop_turn:["Cross Leg Drop","wheel",-.47,.26,.56,.33,"turn"],
    head_plunge_turn:["Wide Plunge","spread",.32,-.24,.74,.31,"push"],
    mount_turn:["Knee Pass","split",-.39,.23,.33,.51,"fold"],
    hair_drag_turn:["Pivot Haul","wheel",.43,-.2,.23,0,"turn"],
    pull_out_turn:["Step-back Pull","draw",-.39,.19,.28,0,"trip"]
  }
};
export const variations={};
for(const [family,actions] of Object.entries(rows))for(const [key,row] of Object.entries(actions)){
  const [name,entry,yaw,bank,reach,fold,sell]=row,id=family+"/"+key;
  variations[id]={id,key,family,name,entry,yaw,bank,reach,fold,sell};
}

export function variation(f) {
  if(f.mode==="mat")return variations["mat/"+f.action+(f.matPlay?.flank?"_turn":"")];
  if(f.returning && (f.mode==="attack" || f.mode==="throw"))return variations["defense/"+f.action];
  if(f.mode!=="attack")return;
  if(f.airFrom?.call && ["aerial","aerial_elbow","aerial_kick","frog_splash"].includes(f.action))
    return variations["post/"+f.airFrom.call+(f.spring?"_turn":"")];
  return variations["run/"+f.action];
}
