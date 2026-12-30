// Native equivalents of sportswear, fight-kit, reference-kit, regalia and
// ringside-detail. The cut is a live value for each actor. Only the fitted
// roster features select shader fragments. All coordinates stay in bind space.

export const base = `
  let warm = smoothstep(.04,.22,(atlas.r-atlas.b)/max(.045,atlas.r)) *
    smoothstep(.025,.13,(atlas.r-atlas.g)/max(.045,atlas.r));
  var skin = clamp(frMask.x+frMask.y*warm,0.,1.);
  let cell = floor(frLocal*195.);
  let grain = fract(dot(fract(cell*.1031),fract(cell.yzx*.0973)+vec3f(19.19)));
  let detail = 1.-smoothstep(.55,1.8,length(fwidth(frLocal))*195.);
  let drop = fract(frLocal*195.)-vec3f(.5);
  let bead = smoothstep(.66,.95,grain)*detail*(1.-smoothstep(.08,.29,dot(drop,drop)));
`;

export const sportswear = `

  let panel = frLocal/frHeight;
  let shell = smoothstep(.025,.27,frKit)*(1.-smoothstep(.832,.859,panel.y));
  let fabricTop = smoothstep(.511,.532,panel.y);
  let shoulder = abs(panel.x)+.20*abs(panel.z);
  let sideBand = smoothstep(.086,.104,shoulder+.013*sin(25.*panel.y));
  let edge = abs(shoulder+.013*sin(25.*panel.y)-.093);
  let teamAA = max(.0007,fwidth(edge));
  let piping = 1.-smoothstep(.0012,.002+teamAA,edge);
  let chestLine = abs(panel.y-.713-.32*abs(panel.x));
  let teamStripe = 1.-smoothstep(.003,.005+teamAA,min(chestLine,abs(chestLine-.014)));
  let ink = vec3f(.012,.017,.026);
  var jersey = mix(ink,frTeam,.28+.62*fabricTop);
  jersey=mix(jersey,ink,sideBand*.77);
  jersey=mix(jersey,frTrim,.78*max(piping,.84*teamStripe));
  let belt = 1.-smoothstep(.009,.011+teamAA,abs(panel.y-.525));
  jersey=mix(jersey,ink,belt);
  let printLight = clamp(dot(atlas,vec3f(.25,.60,.15)),0.,1.);
  let lining = max(smoothstep(.19,.64,warm),smoothstep(.18,.52,printLight)*.17);
  // The bind-pose panel controls coverage even on very dark skin and under
  // venue colour casts. Preserve archival prints with a separate blend.
  let solidPanel = smoothstep(.52,.85,frKit)*(1.-smoothstep(.786,.813,panel.y));
  let hem = 1.-smoothstep(.002,.005+teamAA,abs(panel.y-.523));
  let seam = 1.-smoothstep(.0005,.0016+teamAA,abs(edge-.004));
  let damp = smoothstep(.16,.85,frWet)*(.36+.64*exp(-6.*shoulder));
  let woven = mix(jersey,frTrim,.24*max(hem,seam))*(1.-damp*.19);
  color=mix(atlas,woven,shell*max(lining,.25*solidPanel));
  skin*=1.-shell;
`;

export const embroidery = `

  var frInk = 0.;
  var frTrimMask = 0.;
  if(frFirstBell>.5) {
    // Sew in the trim around the hips and outside leg, leaving the central
    // archival shirt print legible. The style is constant across one mesh.
    let frTights = shell*smoothstep(.19,.24,panel.y)*(1.-smoothstep(.50,.535,panel.y));
    let frFlank = abs(panel.x)+.015*cos(24.*panel.y+.4*frLayout);
    let frSide = smoothstep(.066,.101,frFlank);
    let frAngle = select(abs(panel.x),panel.x,frLayout % 2. <1.)*(.23+.095*(frLayout % 4.));
    let frBand = abs(panel.y-.414-frAngle);
    let frLadder = 1.-smoothstep(.003,.006+teamAA,min(frBand,abs(frBand-.022)));
    let frFlash = 1.-smoothstep(.003,.006+teamAA,abs(frFlank-.092));
    frTrimMask=frTights*max(frLadder,frFlash);
    let frDeep = mix(vec3f(.008,.011,.023),frTeam,.18+.24*frSide);
    color=mix(color,frDeep,frTights*(.43+.38*frSide));
    color=mix(color,frTrim,.78*frTrimMask);
    let frSash = abs(panel.y-.684-frAngle);
    let frEdge = 1.-smoothstep(.006,.011+teamAA,abs(frSash-.039));
    let frShoulder = smoothstep(.103,.147,abs(panel.x));
    let frStripe = smoothstep(.5,.63,panel.y)*(1.-smoothstep(.76,.805,panel.y))*shell;
    color=mix(color,frTrim,.59*frShoulder*frStripe*frEdge);
    frInk=frThread.a*shell;
    color=mix(color,frThread.rgb*(.87+.12*grain),frInk*.93);
  }
`;

export const mondoKit = `

  var topMask = smoothstep(.493,.55,panel.y)*(1.-smoothstep(.85,.876,panel.y))
    *smoothstep(.18,.71,frKit);
  let neckGap = smoothstep(.754,.851,panel.y)*(1.-smoothstep(.044,.071,abs(panel.x)));
  topMask*=1.-neckGap;
  let dyeX = abs(panel.x)+.43*(.77-panel.y)+.009*sin(panel.y*86.+panel.x*62.)
     +.005*sin(panel.z*140.+panel.y*210.)+.004*(grain-.5);
  var dye = mix(vec3f(.017,.025,.012),vec3f(.97,.71,.018),smoothstep(.103,.115,dyeX));
  dye=mix(dye,vec3f(.92,.21,.013),smoothstep(.142,.158,dyeX));
  dye=mix(dye,vec3f(.68,.025,.065),smoothstep(.164,.18,dyeX));
  dye=mix(dye,vec3f(.036,.45,.43),smoothstep(.191,.213,dyeX));
  let emblem = smoothstep(.02,.05,panel.z)*(1.-smoothstep(.055,.081,abs(panel.x)))
    *smoothstep(.554,.59,panel.y)*(1.-smoothstep(.755,.799,panel.y));
  color=mix(color,mix(dye,atlas,emblem),topMask);
  skin*=1.-topMask;
`;

export const chadKit = `

  let shirtMask = smoothstep(.50,.563,panel.y)*(1.-smoothstep(.84,.87,panel.y))
    *smoothstep(.26,.81,frKit);
  let sleeve = 1.-smoothstep(.104,.125,abs(panel.x));
  let bare = mix(atlas,vec3f(.49,.23,.133),.29);
  var vest = mix(vec3f(.79,.75,.66),atlas,1.-smoothstep(.03,.18,warm));
  let neck = smoothstep(.777,.834,panel.y)*(1.-smoothstep(.023,.056,abs(panel.x)));
  vest=mix(vest,atlas,neck);
  color=mix(color,mix(bare,vest,sleeve),shirtMask);
  skin=mix(skin,1.-sleeve,shirtMask);
`;

export const dalePortrait = `

  {
    if(frMask.x>.75 && frMask.x<1.4 && frLocal.z>.066){
      let d = frEyeCenter.y-frLocal.y;
      let tone = frPortrait.r;
      let beardZone = smoothstep(.029,.052,d)*(1.-smoothstep(.115,.136,d))*
        (1.-smoothstep(.056,.080,abs(frLocal.x)))*smoothstep(.066,.127,frLocal.z);
      color*=mix(1.,.25+1.04*sqrt(tone),.81*beardZone);
    }
    let reg = frKit*smoothstep(.532,.565,panel.y)*(1.-smoothstep(.788,.82,panel.y));
    let camo = sin(panel.y*63.+sin(panel.x*83.)*2.)+.47*sin(134.*panel.x+panel.y*121.);
    var pattern = mix(vec3f(.038,.043,.031),vec3f(.126,.138,.094),smoothstep(.18,.26,camo));
    pattern=mix(pattern,vec3f(.014,.018,.015),1.-smoothstep(-.74,-.69,camo));
    let printY = frStamp;
    let stamp = (1.-smoothstep(.042,.053,abs(panel.x)))*(1.-smoothstep(.071,.083,abs(panel.y-.684)))*
      smoothstep(.019,.059,panel.z);
    pattern=mix(pattern,vec3f(.91,.85,.72)*(.02+sqrt(printY)),stamp);
    color=mix(color,pattern,reg*.91);
    skin*=1.-reg;
  }
`;

export const royalKit = `

  if(frRegalia>.5){
    let y = panel.y;
    let x = abs(panel.x);
    let top = smoothstep(.52,.55,y);
    let field = frKit*smoothstep(.275,.29,y)*(1.-smoothstep(.799,.837,y));
    let queen = step(1.5,frRegalia);
    let diagonal = abs(y-.695-panel.x*mix(.56,-.65,queen));
    let doubleLine = 1.-smoothstep(.001,.0025,abs(diagonal-.026));
    let sash = (1.-smoothstep(.016,.021,diagonal))*.74;
    let stitch = sin(1463.*y)*sin(1396.*x);
    let seam = abs(x-.085-.012*cos(24.*y));
    let braid = 1.-smoothstep(.001,.0035,abs(seam-.007));
    let points = abs(fract(x*43.)-.5);
    let chevron = abs(y-.531-.031*points);
    let waist = 1.-smoothstep(.005,.007,chevron);
    let velvet = frTeam*(.62+.52*top+.18*cos(114.*x)+.08*grain);
    let piping = frTrim*(.94+.05*stitch);
    var crown = 1.-smoothstep(.001,.002,abs(y-.654-.038*points));
    crown*=(1.-smoothstep(.036,.04,x))*smoothstep(.035,.066,panel.z);
    let gold = max(max(doubleLine,sash)*top,max(waist,max(crown,braid)));
    color=mix(color,mix(velvet,piping,gold),field);
    skin*=1.-field;
    frTrimMask=mix(frTrimMask,gold,field);
  }
`;

export const tailoring = `

  var reliefGain = 0.;
  {
    let x = abs(panel.x);
    let y = panel.y;
    let cut = frFinish.z;
    let jerseyArea = smoothstep(.54,.58,y)*(1.-smoothstep(.78,.82,y))*frLimb.w;
    let lower = smoothstep(.254,.306,y)*(1.-smoothstep(.53,.54,y))*frKit;
    let brass = vec3f(.78,.46,.13);
    let plum = vec3f(.135,.013,.025);
    let blue = vec3f(.009,.019,.048);
    let selvedge = x+.10*abs(panel.z)+.009*cos(y*27.);
    let aa = max(.0007,fwidth(selvedge));
    let border = abs(selvedge-.103);
    let pinAA = fwidth(y)*78.;
    if(cut>1.5){
      let vintage = cut>2.5;
      let baseTone = select(blue,mix(plum,frTeam,.36),vintage);
      let bandTone = select(mix(vec3f(.61,.69,.72),frTrim,.35),brass,vintage);
      let pin = abs(fract((y-.12*x)*78.)-.5);
      let pinstripe = (1.-smoothstep(.018,.11+pinAA,pin))*.17;
      let inset = smoothstep(.001,.003+aa,border)*(1.-smoothstep(.011,.014+aa,border));
      let sideTape = 1.-smoothstep(.001,.002+aa,abs(border-.006));
      let twill = max(sideTape,.52*inset);
      let chevron = abs(y-.367-x*.38);
      let stripe = 1.-smoothstep(.002,.003+aa,min(chevron,abs(chevron-.019)));
      let tights = mix(baseTone,bandTone,max(twill,stripe)*.90);
      color=mix(color,tights,lower);
      frTrimMask=mix(frTrimMask,twill,lower);
      // Preserve the screen print and original embroidery under the dye.
      let cling = (1.-skin)*jerseyArea*(1.-frInk);
      let dyeTone = mix(baseTone,bandTone,max(twill,pinstripe));
      color=mix(color,dyeTone,cling*select(.78,.49,vintage));
    }
    if(frGroom.w>.5 && cut>.5 && cut<1.5){
      let hemY = .426+.056*smoothstep(.026,.104,x);
      let tights = (1.-smoothstep(.54,.547,y))*smoothstep(.26,.298,y)*frKit;
      let covered = smoothstep(hemY-.001,hemY+.001,y);
      // The centre and seat are opaque from every angle, even inverted.
      let welt = min(abs(hemY+.006-y),abs(.531-y));
      let trim = 1.-smoothstep(.0015,.0025+aa,welt);
      let panelStripe = 1.-smoothstep(.002,.004+aa,abs(x-.092-.31*(y-.5)));
      let trunks = mix(plum,brass,max(trim,panelStripe)*.89);
      let taper = smoothstep(.275,.45,y);
      let thighTone = vec3f(.594,.322,.202)*(.87+.13*taper+.04*grain);
      color=mix(color,mix(thighTone,trunks,covered),tights);
      skin=mix(skin,1.-covered,tights);
      frTrimMask=mix(frTrimMask,trim*covered,tights);
    }
    if(cut>.5 && cut<1.5 && frGroom.w<.5){
      let waist = 1.-smoothstep(.007,.011,abs(y-.51));
      let braid = 1.-smoothstep(.002,.003+aa,abs(y-.398-.22*x));
      let baseTone = mix(frTeam,blue,.53);
      color=mix(color,mix(baseTone,brass,max(waist,braid)),lower);
      frTrimMask=mix(frTrimMask,braid,lower);
    }
    // Soft underlighting and micro-relief for loaded biceps, quads and forearms.
    let t = clamp((.802-y)*7.51,0.,1.);
    let biceps = sin(t*3.14159)*frLimb.x;
    let fore = clamp((x-.195)*10.1,0.,1.);
    let forearm = frLimb.y*sin(fore*3.14159);
    let quad = frLimb.z*sin(clamp((y-.286)*4.23,0.,1.)*3.14159);
    let arch = abs(x-.077-.013*sin(18.*y));
    let furrow = exp(-pow(arch*156.,2.))*quad;
    let contourLine = abs(x-.113-.089*t-.008*sin(5.*t));
    let triceps = exp(-pow(contourLine*153.,2.))*biceps;
    let flex = frFinish.x*(.52+.48*frGroom.z);
    // The pectoral shelf turns up into the anterior deltoid. Use a broad
    // ramp under fabric so the print stays continuous over the body.
    let pecMask = frLimb.w*smoothstep(.007,.043,panel.z)*(1.-smoothstep(.087,.129,x));
    let pecY = y-.702-.025*smoothstep(.039,.109,x)-.009*(1.-smoothstep(.0,.031,x));
    let pec = (smoothstep(-.012,.018,pecY)*(1.-smoothstep(.041,.089,pecY))
      -.75*(1.-smoothstep(.0,.017,abs(pecY))))*pecMask;
    let sternum = (1.-smoothstep(.001,.013,x))*pecMask*smoothstep(.69,.74,y)*(1.-smoothstep(.77,.82,y));
    let deltoid = frLimb.x*(1.-smoothstep(.012,.052,length(vec2f(x-.129,y-.793))));
    let relief = (.084*biceps+.074*quad+.067*forearm-.148*furrow-.112*triceps+
      .085*pec-.087*sternum+.104*deltoid)*flex;
    color*=1.+relief;
    reliefGain+=.019*relief;
    let vessel = panel.z-.018-.137*fore+.006*sin(fore*7.3)+.002*sin(x*320.);
    let fade = forearm*skin*frFinish.y;
    let branch = abs(vessel+.033*(fore-.46)+.002*cos(x*205.));
    let line = min(abs(vessel),branch+.00065);
    let tube = (1.-smoothstep(.00023,.0019+aa,line))*fade;
    let soft = (1.-smoothstep(.0002,.0034+aa,line))*fade;
    let upperLine = abs(x-.139-t*.077+.004*sin(10.*t)+.0011*sin(39.*t));
    let cephalic = biceps*skin*frFinish.y*smoothstep(-.006,.022,panel.z);
    color*=vec3f(1.)-vec3f(.20,.046,.028)*(soft+.67*cephalic*(1.-smoothstep(.0003,.0038+aa,upperLine)));
    reliefGain+=.0011*tube+.00087*cephalic*(1.-smoothstep(.0002,.0021+aa,upperLine));
    if(frFinish.w>.5 && frLimb.y>.25 && frLocal.x<0.){
      // Faded compass rose on the inner forearm. Coverage follows the sleeve.
      let p = vec2f(fore-.49,vessel*8.2);
      let r = length(p);
      let theta = atan2(p.y,p.x+.00001);
      let tip = pow(abs(cos(theta*4.)),5.)*(.75+.25*cos(theta*4.));
      let rays = 1.-smoothstep(.055,.069,r-.126*tip);
      let edgeLine = 1.-smoothstep(.004,.012,abs(r-.155));
      let inkMark = max(edgeLine,max(rays,1.-smoothstep(.002,.008,abs(r-.199))));
      color=mix(color,vec3f(.028,.042,.045),inkMark*skin*frLimb.y*(.54+.15*grain));
    }
    // Folds gather at the belt and underarm and flatten over the chest.
    let warp = y+.004*sin(panel.x*62.+panel.z*35.)+.075*panel.x;
    let folds = vec3f(warp-.555-.15*x,warp-.613+.231*x,warp-.656-.51*x);
    let tension = vec3f(1.-smoothstep(.04,.09,abs(panel.x+.016)),
      smoothstep(.018,.086,x),smoothstep(.051,.114,x));
    let width = vec3f(.005,.007,.011)+vec3f(aa);
    let valleys = vec3f(1.)-smoothstep(vec3f(0.),width,abs(folds));
    let ridges = vec3f(1.)-smoothstep(vec3f(0.),1.8*width,abs(folds-width));
    let crease = dot(tension,valleys-.48*ridges)*jerseyArea*(1.-skin);
    reliefGain-=crease*.0018;
    color*=1.-crease*.128;
  }
`;

export const clawInk = `

  let tricep = smoothstep(.134,.16,abs(suit.x))*(1.-smoothstep(.211,.228,abs(suit.x)));
  let ring = abs(suit.y-.728+.015*sin(suit.z*96.)+.12*(abs(suit.x)-.17));
  let band = 1.-smoothstep(.001,.003,abs(ring-.012));
  let hatching = step(.25,sin(461.*suit.x+310.*suit.z))*step(ring,.011);
  color*=vec3f(1.)-vec3f(.84,.71,.57)*warm*tricep*max(band,hatching*.83);
  let slash = abs(suit.y-.508-.31*abs(suit.x));
  let stripe = 1.-smoothstep(.004,.006,min(slash,abs(slash-.016)));
  color=mix(color,vec3f(.31,.017,.02),stripe*upper*clothCover*.88);
`;

export const official = `
  {
    let w = abs(suit.x);
    let h = suit.y;
    let refInk = vec3f(.010,.013,.021);
    let torso = 1.-smoothstep(.126,.154,w);
    let cuff = mix(.733,.556,torso);
    if(h<cuff && w<.143) {
      let seam = smoothstep(.108,.12,w);
      color=mix(vec3f(.026,.033,.047),refInk,seam);
      if(h<.098||h>.532){color=refInk;}
      if(h>.535 && h<.551 && w<.021 && suit.z>.02){color=vec3f(.21,.24,.26);}
    } else if(h>=cuff && h<.88 && (h<.853||w>.054)) {
      let stripe = smoothstep(.21,.26,abs(fract(suit.x*31.+.5)-.5));
      let collar = length(vec2f(suit.x,(h-.867)*1.48));
      var fabric = mix(vec3f(.80,.81,.79),refInk,stripe);
      if(collar<.062 || (w>.133 && h<.747)){fabric=refInk;}
      if(h>.768 && h<.794 && suit.x<-.033 && suit.x>-.077 && suit.z>0.){
        fabric=select(refInk,vec3f(.85,.116,.04),h>.786);
      }
      color=fabric*(.95+.05*cos(510.*h));
    } else if(h<.7 && w>.14 && h>.571 && h<.613){color=refInk;}
    else {color*=vec3f(.68,.54,.46);}
  }
`;
