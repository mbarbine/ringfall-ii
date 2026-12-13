// src/sportswear.js
// Rig weights keep the opaque underlayer attached through twists, holds
// and falls. Preserve the original cool prints, sponsor marks and wraps.
export const sportswear=`
  vec3 panel=frLocal/frHeight;
  float shell=smoothstep(.025,.27,frKit)*(1.-smoothstep(.832,.859,panel.y));
  float fabricTop=smoothstep(.511,.532,panel.y);
  float shoulder=abs(panel.x)+.20*abs(panel.z);
  float sideBand=smoothstep(.086,.104,shoulder+.013*sin(25.*panel.y));
  float edge=abs(shoulder+.013*sin(25.*panel.y)-.093);
  float teamAA=max(.0007,fwidth(edge));
  float piping=1.-smoothstep(.0012,.002+teamAA,edge);
  float chestLine=abs(panel.y-.713-.32*abs(panel.x));
  float teamStripe=1.-smoothstep(.003,.005+teamAA,min(chestLine,abs(chestLine-.014)));
  vec3 ink=vec3(.012,.017,.026);
  vec3 jersey=mix(ink,frTeam,.28+.62*fabricTop);
  jersey=mix(jersey,ink,sideBand*.77);
  jersey=mix(jersey,frTrim,.78*max(piping,.84*teamStripe));
  float belt=1.-smoothstep(.009,.011+teamAA,abs(panel.y-.525));
  jersey=mix(jersey,ink,belt);
  float printLight=clamp(dot(atlas,vec3(.25,.60,.15)),0.,1.);
  float lining=max(smoothstep(.19,.64,warm),smoothstep(.18,.52,printLight)*.17);
  // The bind-pose panel controls coverage even on very dark skin and under
  // venue colour casts. Preserve archival prints with a separate blend.
  float solidPanel=smoothstep(.52,.85,frKit)*(1.-smoothstep(.786,.813,panel.y));
  float hem=1.-smoothstep(.002,.005+teamAA,abs(panel.y-.523));
  float seam=1.-smoothstep(.0005,.0016+teamAA,abs(edge-.004));
  float damp=smoothstep(.16,.85,frWet)*(.36+.64*exp(-6.*shoulder));
  vec3 woven=mix(jersey,frTrim,.24*max(hem,seam))*(1.-damp*.19);
  diffuseColor.rgb=mix(atlas,woven,shell*max(lining,.25*solidPanel));
  skin*=1.-shell;
`;

// Stable grain on the bind mesh. The broad wet sheen survives minification.
// Close shots resolve individual trails and glints, moving on replay time.
export const perspiration=`
  float film=0.;
  vec2 uvSkin=vec2(frLocal.x+.33*frLocal.z,frLocal.y);
  float lane=floor(uvSkin.x*55.);
  float scatter=fract(sin(lane*71.57+1.19)*4313.87);
  float cycle=fract(frTime*(.13+.32*scatter)+scatter);
  vec2 stream=vec2(fract(uvSkin.x*55.)-.5,fract(uvSkin.y*10.+cycle+scatter)-.5);
  stream.x+=.17*sin(uvSkin.y*69.+lane);
  float trail=(1.-smoothstep(.023,.105,abs(stream.x)))*smoothstep(-.05,.02,stream.y)*
    (1.-smoothstep(.04,.31,stream.y));
  float pearl=1.-smoothstep(.032,.116,length(stream*vec2(1.,3.3)));
  float closeWet=1.-smoothstep(.13,.42,length(fwidth(uvSkin))*55.);
  float moisture=skin*smoothstep(.14,.75,frWet)*smoothstep(.15,.65,scatter)*closeWet;
  film=moisture*max(trail*.45,pearl);
  diffuseColor.rgb+=vec3(.8,.89,1.)*(film*.135+moisture*pearl*.24);
`;
