// Native closeup.js, reference-kit and skin finish layers. Use the same
// island, wearer-specific brow and match-driven controls for both views.
// Texture samples and screen derivatives precede nonuniform face masks.

export const perspiration = `

  var film = 0.;
  let uvSkin = vec2f(frLocal.x+.33*frLocal.z,frLocal.y);
  let lane = floor(uvSkin.x*55.);
  let scatter = fract(sin(lane*71.57+1.19)*4313.87);
  let cycle = fract(frTime*(.13+.32*scatter)+scatter);
  var stream = vec2f(fract(uvSkin.x*55.)-.5,fract(uvSkin.y*10.+cycle+scatter)-.5);
  stream.x+=.17*sin(uvSkin.y*69.+lane);
  let trail = (1.-smoothstep(.023,.105,abs(stream.x)))*smoothstep(-.05,.02,stream.y)*
    (1.-smoothstep(.04,.31,stream.y));
  let pearl = 1.-smoothstep(.032,.116,length(stream*vec2f(1.,3.3)));
  let closeWet = 1.-smoothstep(.13,.42,length(fwidth(uvSkin))*55.);
  let moisture = skin*smoothstep(.14,.75,frWet)*smoothstep(.15,.65,scatter)*closeWet;
  film=moisture*max(trail*.45,pearl);
  color+=vec3f(.8,.89,1.)*(film*.135+moisture*pearl*.24);
`;

export const sweat = `
  // Fine sweat beads break up highlights while distant pixels use smooth skin.
  let frSkinEdge = pow(max(0.,1.-abs(frFacing)),3.);
  color += skin*frSkinEdge*(.011+.031*frWet)*vec3f(1.,.72,.53);
  color *= 1.+skin*(grain-.5)*.049*detail;
  // Fine and broad skin variation with independent frequency filtering.
  // Local coordinates keep it attached to the deforming mesh.
  let dermisFade = 1.-smoothstep(.38,1.35,length(fwidth(frLocal))*86.);
  let dermisCell = floor(frLocal*86.);
  let dermisGrain = fract(dot(fract(dermisCell*.1217),fract(dermisCell.zxy*.0913)+vec3f(11.73)));
  let dermisMix = frModern*skin*dermisFade*(dermisGrain-.5);
  color*=vec3f(1.)+dermisMix*vec3f(.062,.041,.033);
  let toneFade = 1.-smoothstep(.50,1.75,length(fwidth(frLocal))*24.);
  let skinTone = sin(frLocal.x*24.+sin(frLocal.y*18.))*sin(frLocal.z*21.-frLocal.y*13.);
  color*=vec3f(1.)+frModern*skin*toneFade*skinTone*vec3f(.035,.022,.018);
`;

export const chadFace = `

  if(frMask.x>.72 && frMask.x<1.45 && frLocal.z>.102) {
    let d = vec2f(frLocal.x,frEyeCenter.y-frLocal.y);
    let portrait = frPortrait;
    let faceOval = vec2f(d.x/.073,(d.y-.037)/.097);
    var fade = (1.-smoothstep(.61,1.,dot(faceOval,faceOval)))*smoothstep(-.034,-.014,d.y);
    fade*=smoothstep(.102,.139,frLocal.z);
    let socket = length(vec2f((abs(d.x)-frEyeCenter.x)/.018,d.y/.008));
    fade*=smoothstep(.78,1.37,socket);
    // The publicity still contains teeth. Let the fitted lips and arch
    // take over locally as the mouth opens, leaving the moustache intact.
    let mouthUV = vec2f((1.-vMapUv.y)*1024.-528.7,vMapUv.x*1024.-857.6);
    let lips = 1.-smoothstep(.74,1.15,length((mouthUV-vec2f(0.,78.))/vec2f(26.,21.)));
    fade*=1.-lips*smoothstep(.0,.15,frMouth.z);
    let tone = pow(max(portrait,vec3f(.001)),vec3f(.72))*vec3f(.84,.9,.96);
    color=mix(color,tone,.77*fade);
  }
`;

export const complexion = `

  var frOil = 0.;
  {
    let dermis = skin*(1.-smoothstep(1.25,1.56,frMask.x));
    let patchUV = frLocal.xy+vec2f(.53,-.32)*frLocal.z;
    let fleck = sin(153.*patchUV.x+sin(191.*patchUV.y))*sin(97.*patchUV.y-52.*patchUV.x);
    let tiny = patchUV*624.;
    let nearSkin = 1.-smoothstep(.51,1.35,length(fwidth(tiny)));
    let jitter = fract(floor(tiny)*vec2f(.431,.319)+floor(tiny.yx)*vec2f(.578,.462));
    let porePoint = fract(tiny)-vec2f(.28)-.44*jitter;
    let pit = (1.-smoothstep(.001,.083,dot(porePoint,porePoint)))*nearSkin;
    let faceXY = vec2f(abs(frLocal.x),frEyeCenter.y-frLocal.y)*(1.72/max(.1,frEyeCenter.y));
    let faceGate = smoothstep(-.054,-.026,frLocal.z-frEyeCenter.z)*smoothstep(-.10,-.03,faceXY.y)
      *(1.-smoothstep(.105,.144,faceXY.y))*frMask.x;
    let socket = (1.-smoothstep(.48,1.29,length((faceXY-vec2f(.032,.002))*vec2f(38.,55.))));
    let cheek = (1.-smoothstep(.24,1.04,length((faceXY-vec2f(.049,.027))*vec2f(33.,42.))));
    let nose = 1.-smoothstep(.006,.028,faceXY.x);
    let smile = abs(faceXY.x-.017-.018*smoothstep(.032,.088,faceXY.y));
    let fold = (1.-smoothstep(.0004,.0046,smile))*smoothstep(.032,.047,faceXY.y)
      *(1.-smoothstep(.059,.087,faceXY.y));
    let warmTone = (.31*fleck+faceGate*(cheek+.44*nose))*(.76+.24*frWet);
    color*=vec3f(1.)+dermis*(vec3f(.054,-.052,-.063)*warmTone-vec3f(.051*pit
      +faceGate*(.164*socket+.091*fold)));
    reliefGain+=dermis*(.000052*fleck-.000037*pit-.00037*faceGate*fold);
    frOil=dermis*(.033*fleck-.031*(grain-.5)*detail-.059*pit+
      faceGate*(.079*nose+.034*cheek+.046*(1.-smoothstep(-.031,-.015,faceXY.y))));
  }
`;

export const beard = `

  if(frGroom.x>.0 && frMask.x>.6 && frMask.x<1.4){
    var p = vec3f(abs(frLocal.x),frEyeCenter.y-frLocal.y,frLocal.z);
    let sideburn = smoothstep(.052,.079,p.x)*smoothstep(.008,.039,p.y);
    p*=vec3f(vec2f(1.72/max(.1,frEyeCenter.y)),1.);
    let jawline = smoothstep(.083,.102,p.y+p.x*.56+.004*grain);
    let whisker = length(vec2f(p.x/.044,(p.y-.058-.34*p.x)/.009));
    let lips = 1.-smoothstep(.77,1.14,length(vec2f(p.x/.030,(p.y-.074)/.012)));
    var grow = max(sideburn,max(jawline,1.-smoothstep(.69,1.19,whisker)))*(1.-lips);
    grow*=smoothstep(.029,.095,p.z)*(1.-smoothstep(.119,.153,p.y))*frGroom.x;
    let comb = sin(frLocal.x*1850.+sin(90.*p.y)+p.y*344.*sign(frLocal.x));
    let clump = sin(p.x*412.+p.y*97.+sin(p.y*127.));
    let fibre = clamp(.79+.10*clump+.17*comb*detail+.12*grain,.1,1.);
    frOil-=.17*grow;
    color=mix(color,vec3f(.024,.014,.009),grow*fibre);
    reliefGain+=grow*fibre*.00054;
  }
`;

export const faceLayer = `

var wetEye = 0.;
  let pixel = max(.53,length(fwidth(vMapUv))*409.6);
  if (frMask.x > .65 && vMapUv.x > .758) {
    let face = vec2f((1.-vMapUv.y)*1024.-528.7, vMapUv.x*1024.-857.6);
    let side = sign(face.x);
    let e = vec2f(abs(face.x)-36.3, face.y);
    let wear = select(frWear.y,frWear.x,side<0.);
    let headDamage = select(frHeadInjury.y,frHeadInjury.x,side<0.);
    let flow = min(1.29,wear*frGroom.y);
    let fresh = select(frFresh.y,frFresh.x,side<0.);
    let pores = fract(sin(dot(floor(face*1.9), vec2f(24.3,71.5)))*438.32);
    let broken = sin(face.x*.53 + sin(face.y*.57))*sin(face.y*.77+face.x*.18);
    let rim = length((e-vec2f(3.,6.))/vec2f(21.,13.));
    // Cheek compression and the outer eye crease follow the same lift
    // as the actual skin. Let the injury pass cover them afterwards.
    let joy = max(frMouth.x,0.)*frMouth.y;
    let cheekPad = 1.-smoothstep(.14,1.,length((e-vec2f(3.,22.))/vec2f(26.,21.)));
    let crease = abs(e.y-3.-(e.x-14.)*.25);
    let crinkle = (1.-smoothstep(.1,1.4+pixel,crease))*smoothstep(11.,17.,e.x)
      *(1.-smoothstep(17.,30.,e.x));
    color*=vec3f(1.)+joy*(cheekPad*vec3f(.102,.025,.015)-vec3f(.14*crinkle));
    let bruise = (1.-smoothstep(.25,1.35,rim+.094*broken)) * smoothstep(.09,.76,max(wear,frModern*headDamage));
    let temple = length((e-vec2f(16.,5.))/vec2f(17.,22.));
    let contusion = frModern*smoothstep(.32,.94,headDamage)*(1.-smoothstep(.24,1.13,temple+.08*broken));
    color*=mix(vec3f(1.),vec3f(.65,.30,.43),contusion*.76);
    color *= mix(vec3f(1.),vec3f(.69,.27,.39),bruise);
    color = mix(color,vec3f(.08,.028,.04),
      bruise*.33*(.96+.04*broken));
    let rel = select(frBrow.y,frBrow.x,side<0.);
    let arch = length((e-vec2f(0.,-10.))/vec2f(18.,3.9));
    let brow = (1.-smoothstep(.67,1.28,arch+.105*broken+.07*pores));
    color *= 1.-.35*brow;
    let cutAt = e-vec2f(10.+7.*rel,-12.+4.*rel);
    let jag = sin(e.x*1.2)*.26 + sin(e.x*.45)*.49;
    let line = abs(cutAt.y+(.1+.34*rel)*cutAt.x+jag);
    let cut = (1.-smoothstep(.32,1.25+pixel,line)) *
      (1.-smoothstep(5.,10.,abs(cutAt.x))) * smoothstep(.46,.60,flow);
    let trail = abs(cutAt.x - 2. - (2.+rel)*sin(.092*cutAt.y) - (.10+.10*rel)*cutAt.y - broken*.44);
    var run = (1.-smoothstep(.34,2.21+pixel,trail)) * smoothstep(-.9,1.,cutAt.y)
      * (1.-smoothstep(0.,1.,cutAt.y-82.*max(0.,flow-.5))) * smoothstep(.5,.68,flow);
    let split = abs(cutAt.x+3.+1.48*sin(cutAt.y*.18)-.17*cutAt.y+broken*.64);
    let rivulet = (1.-smoothstep(.42,2.38+pixel,split))*smoothstep(1.,7.,cutAt.y)
      *(1.-smoothstep(0.,5.,cutAt.y-90.*max(0.,flow-.62)))*smoothstep(.61,.84,flow);
    let cheekMark = abs(e.y-15.+.39*e.x+.47*jag);
    let scrape = (1.-smoothstep(.49,1.73+pixel,cheekMark))*
      (1.-smoothstep(4.,13.,abs(e.x-11.)))*smoothstep(.58,.88,flow);
    let rimLight = (1.-smoothstep(.12,1.2+pixel,abs(line-2.4)))*
      (1.-smoothstep(3.,11.,abs(cutAt.x)))*smoothstep(.31,.68,flow);
    color+=vec3f(.088,.033,.022)*rimLight*(.64+.36*fresh);
    // Split the running cut into small beads. The leading drop advances
    // on the match clock and gradually darkens as the cut dries.
    let progress = clamp((1.-fresh)*4.,0.,1.);
    let endY = (13.+34.*progress)*smoothstep(.44,.83,flow);
    let dropAt = length(vec2f(trail,(cutAt.y-endY)*.66));
    let beadEnd = (1.-smoothstep(.84,2.08+pixel,dropAt))*smoothstep(.51,.78,flow)*fresh;
    let fleckCell = floor((e.x+e.y)*.56);
    let fleckNoise = fract(sin(fleckCell*392.05)*2189.32);
    let spray = smoothstep(.86,.99,fleckNoise)*smoothstep(.59,.92,flow)
      *(1.-smoothstep(1.5,6.,trail))*smoothstep(2.,12.,cutAt.y)
      *(1.-smoothstep(19.,42.,cutAt.y))*(1.-smoothstep(1.,3.,pixel));
    run*=mix(1.,1.-smoothstep(endY,endY+2.,cutAt.y),frFirstBell);
    var stain = max(max(cut,run),max(rivulet,.77*scrape));
    stain=max(stain,max(beadEnd,.78*spray)*frFirstBell);
    // Abrasions develop in separate patches along the cheekbone. The
    // trail from the mouth corner follows only the struck side.
    let lip = vec2f(e.x+16.-3.*rel,e.y-58.);
    let splitLip = length(vec2f(lip.x*.74,lip.y+.27*lip.x+.73*broken));
    let lipWear = smoothstep(.53,.91,flow);
    let lipRun = abs(lip.x-1.3*sin(.25*lip.y)-.21*lip.y-.64*broken);
    let drip = (1.-smoothstep(.37,1.6+pixel,lipRun))*smoothstep(.2,2.,lip.y)
      *(1.-smoothstep(7.,11.+16.*progress,lip.y));
    stain=max(stain,frFirstBell*lipWear*max(.84*drip,1.-smoothstep(.62,3.5+pixel,splitLip)));
    let graze = length((e-vec2f(9.-rel*3.,21.))/vec2f(14.,6.));
    stain=max(stain,frFirstBell*.62*smoothstep(.29,.76,flow)*smoothstep(.41,.86,pores)
      *(1.-smoothstep(.38,1.04,graze+broken*.26)));
    stain=max(stain,(1.-smoothstep(.38,1.,length((cutAt-vec2f(1.,1.))/vec2f(9.,3.))+broken*.18))
      *smoothstep(.51,.91,flow));
    let stream = abs(cutAt.x-1.9*sin(.14*cutAt.y)-.09*cutAt.y+.65*broken);
    let reach = clamp((flow-.54)*1.53,0.,1.);
    let runoff = (1.-smoothstep(.84,3.4+pixel,stream))*smoothstep(.2,1.8,cutAt.y)*
      (1.-smoothstep(2.,7.,cutAt.y-82.*reach*(.6+.4*progress)))*reach;
    let wick = (1.-smoothstep(.5,7.5+pixel,trail+pores*1.3))*reach*smoothstep(-2.,5.,cutAt.y)
      *(1.-smoothstep(11.,48.,cutAt.y));
    stain=max(stain,max(.58*wick,runoff));
    reliefGain+=stain*(.00015+.00051*fresh);
    let bloom = smoothstep(.42,.94,flow)*(1.-smoothstep(0.,6.,line))*(1.-smoothstep(6.,13.,abs(cutAt.x)));
    color *= mix(vec3f(1.),vec3f(.88,.34,.29),bloom);
    let cheek = length((e-vec2f(8.,20.))/vec2f(26.,16.));
    color *= mix(vec3f(1.),vec3f(.93,.65,.66),
      smoothstep(.18,.9,wear)*(1.-smoothstep(.1,1.2,cheek+.085*broken)));
    let bloodTone = mix(vec3f(.087,.005,.010),vec3f(.305,.004,.006),fresh);
    color = mix(color,bloodTone*(.94+.12*pores),stain);
    // A wet lower lid catches the key light before a tear runs down
    // the cheek. The darker trail follows the cut on the outside.
    let salt = abs(e.x+7.5+2.75*sin(e.y*.084+rel)+.33*broken);
    let track = (1.-smoothstep(.28,1.18+pixel,salt))*smoothstep(1.6,5.,e.y)
      *(1.-smoothstep(9.,18.+27.*frWet,e.y))*smoothstep(.16,.54,wear);
    let lens = length((e-vec2f(-6.,13.+frWet*16.))*vec2f(1.,.61));
    let tear = max(track,(1.-smoothstep(.58,1.93,lens))*smoothstep(.23,.63,wear));
    color+=vec3f(.19,.21,.25)*tear*(.48+.52*pores);
    wetEye = max((.16+.71*fresh)*stain,tear);
  }
    var eye = vec2f(frLocal.x-sign(frLocal.x)*frEyeCenter.x,frLocal.y-frEyeCenter.y) * 1000.;
    eye*=1.72/max(1.15,frEyeCenter.y);
    let q = eye - vec2f(frLook.x*1.85,.15);
    let r = length(q);
    let aa = clamp(fwidth(r),.32,2.);
  if (frMask.x > 1.5) {
    // Average the fine radial texture when the iris spans only a few pixels.
    let irisDetail = 1.-smoothstep(.32,1.15,aa);
    let radial = .85+.15*irisDetail*sin(29.*atan2(q.y,q.x+.00001)+1.2*r);
    var iris = frIris * (.49+.57*smoothstep(-3.,3.,-q.y)) * radial;
    iris *= 1.-.82*smoothstep(4.1,5.7,r);
    iris = mix(vec3f(.003,.004,.006),iris,smoothstep(2.24,2.52+aa,r));
    var globe = mix(iris,vec3f(.35,.32,.29),smoothstep(5.4-aa*.4,5.7+aa*.4,r));
    globe *= 1.-.47*smoothstep(1.,5.,eye.y);
    let glint = q-vec2f(1.5,1.6);
    globe += vec3f(mix(1.2,.28,frModern))*exp(-mix(1.21,1.67,frModern)*dot(glint,glint));
    var closed = smoothstep(.13,.53,frLook.y + clamp(eye.y*.052,-.4,.4)) * smoothstep(0.,.3,frLook.y);
    var lid = frLid * .82;
    let arch = 1.-clamp(eye.x*eye.x/240.,0.,1.);
    var lidLine = (3.45*arch-.26+.045*eye.x*sign(frLocal.x))*(1.-closed)-4.*closed;
    // During a held wince the lash must meet the lower lid in one arc.
    // Match the skin around the socket instead of leaving a pale globe.
    let shut = smoothstep(.16,.52,frLook.y)*smoothstep(.0,.05,frMouth.y);
    let injury = select(max(frWear.y,frHeadInjury.y),max(frWear.x,frHeadInjury.x),frLocal.x<0.);
    lid*=mix(vec3f(1.),vec3f(.45,.18,.25),shut*smoothstep(.10,.70,injury));
    lid*=1.-shut*(.22+.23*smoothstep(.0,4.,eye.y));
    lidLine=mix(lidLine,-.42-1.57*arch+.045*eye.x*sign(frLocal.x),shut);
    closed=max(closed,shut);
    let top = smoothstep(lidLine-.6,lidLine+.35,eye.y);
    let lowerLid = -4.25*arch-.92+arch*(1.-closed)*(1.62*frMouth.y+2.65*frEyes.y);
    let bottom = 1.-smoothstep(lowerLid,lowerLid+.53*arch+.71,eye.y);
    // Keep the lower wet line inside the eyelids as they close. The
    // corners are warmer and sit in the shadow of the socket.
    let corner = smoothstep(6.,14.,abs(eye.x));
    let meniscus = 1.-smoothstep(.11,.34+aa*.34,abs(eye.y-lowerLid-.91));
    globe*=vec3f(1.)-frModern*corner*vec3f(.14,.28,.30);
    globe+=frModern*arch*meniscus*(1.-closed)*vec3f(.052,.059,.066);
    let lash = 1.-smoothstep(.2,1.05,abs(eye.y-lidLine));
    let skinCover = max(closed,max(top,bottom));
    color=mix(globe,lid,skinCover)*(1.-lash*.58);
    wetEye = 1.-skinCover;
  }
`;

export const maskLayer = `

  if(frMask.x>.66 && frMask.x<1.45 && frLocal.z>.01) {
    let q = vec2f(abs(frLocal.x),frLocal.y-frEyeCenter.y);
    let hole = length(vec2f((q.x-.032)/.026,(q.y-.17*(q.x-.032))/.015));
    let mouth = length(vec2f(q.x/.044,(q.y+.079)/.038));
    let cutout = min(hole,mouth);
    let hem = min(q.y+.11-.55*q.x,.058-q.y);
    let leather = smoothstep(.94,1.08,cutout)*smoothstep(-.002,.002,hem);
    let piping = 1.-smoothstep(.055,.21,abs(cutout-1.13));
    let lace = step(.13,sin(q.x*1300.+q.y*940.));
    let green = vec3f(.006,.102,.062)*(.84+.22*grain);
    let trim = vec3f(.91,.67,.30)*(.72+.25*lace);
    let crest = 1.-smoothstep(.002,.004,abs(q.y-.013-.31*q.x));
    color=mix(color,mix(green,trim,max(piping,crest)),leather);
    skin*=1.-leather;
  }
`;

export const rough = `
  let seamDetail = 1.-smoothstep(.4,1.55,length(fwidth(frLocal))*118.);
  let clothGrain = sin(frLocal.x*118.)*sin(frLocal.y*122.+frLocal.z*36.);
  roughnessFactor=mix(roughnessFactor,.87-.16*frWet+.045*frModern*seamDetail*clothGrain,clothCover);
  roughnessFactor=mix(roughnessFactor,clamp(.68-frOil-frWet*(.21+.22*bead),.27,.86),skin);
  // Filter skin microfacet breakup by the existing screen-space detail mask.
  roughnessFactor=clamp(roughnessFactor+frModern*skin*detail*(grain-.5)*.055+dermisMix*.038,.12,1.);
  roughnessFactor=mix(roughnessFactor,.18,max(film,max(wetEye,.69*stainWet)));
`;
