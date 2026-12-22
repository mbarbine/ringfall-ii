// src/closeup.js
import {arcs} from "./infighting.js";
import {facePerformance} from "./face-performance.js";
import {applyFace} from "./face-rig.js";
import {facialEffort} from "./athletic-motion.js";
import {fighterCondition} from "./condition-presentation.js";
import {hairContacts,strandFields,strandContact} from "./filaments.js";
import { Color, Vector2, MeshDepthMaterial } from "three";
import { fighterVisual } from "./heritage/fighterVisuals.js";

// All archive body maps use the same face island, rotated a quarter turn.
// Work in texel units, without baking over tattoos, facial hair or skin tone.
export const faceLayer = `
  float wetEye = 0.;
  #ifdef USE_MAP
    if (frMask.x > .65 && vMapUv.x > .758) {
      vec2 face = vec2((1.-vMapUv.y)*1024.-528.7, vMapUv.x*1024.-857.6);
      float side = sign(face.x);
      vec2 e = vec2(abs(face.x)-36.3, face.y);
      float wear = side < 0. ? frWear.x : frWear.y;
      float headDamage = side < 0. ? frHeadInjury.x : frHeadInjury.y;
      float flow=min(1.29,wear*frGroom.y);
      float fresh = side < 0. ? frFresh.x : frFresh.y;
      float pixel = max(.53, length(fwidth(face))*.40);
      float pores = fract(sin(dot(floor(face*1.9), vec2(24.3,71.5)))*438.32);
      float broken = sin(face.x*.53 + sin(face.y*.57))*sin(face.y*.77+face.x*.18);
      float rim = length((e-vec2(3.,6.))/vec2(21.,13.));
      // Cheek compression and the outer eye crease follow the same lift
      // as the actual skin. Let the injury pass cover them afterwards.
      float joy=max(frMouth.x,0.)*frMouth.y;
      float cheekPad=1.-smoothstep(.14,1.,length((e-vec2(3.,22.))/vec2(26.,21.)));
      float crease=abs(e.y-3.-(e.x-14.)*.25);
      float crinkle=(1.-smoothstep(.1,1.4+pixel,crease))*smoothstep(11.,17.,e.x)
        *(1.-smoothstep(17.,30.,e.x));
      diffuseColor.rgb*=1.+joy*(cheekPad*vec3(.102,.025,.015)-.14*crinkle);
      float bruise = (1.-smoothstep(.25,1.35,rim+.094*broken)) * smoothstep(.09,.76,max(wear,frModern*headDamage));
      float temple=length((e-vec2(16.,5.))/vec2(17.,22.));
      float contusion=frModern*smoothstep(.32,.94,headDamage)*(1.-smoothstep(.24,1.13,temple+.08*broken));
      diffuseColor.rgb*=mix(vec3(1.),vec3(.65,.30,.43),contusion*.76);
      diffuseColor.rgb *= mix(vec3(1.),vec3(.69,.27,.39),bruise);
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.08,.028,.04),
        bruise*.33*(.96+.04*broken));
      float rel = side < 0. ? frBrow.x : frBrow.y;
      float arch = length((e-vec2(0.,-10.))/vec2(18.,3.9));
      float brow = (1.-smoothstep(.67,1.28,arch+.105*broken+.07*pores));
      diffuseColor.rgb *= 1.-.35*brow;
      vec2 cutAt = e-vec2(10.+7.*rel,-12.+4.*rel);
      float jag = sin(e.x*1.2)*.26 + sin(e.x*.45)*.49;
      float line = abs(cutAt.y+(.1+.34*rel)*cutAt.x+jag);
      float cut = (1.-smoothstep(.32,1.25+pixel,line)) *
        (1.-smoothstep(5.,10.,abs(cutAt.x))) * smoothstep(.46,.60,flow);
      float trail = abs(cutAt.x - 2. - (2.+rel)*sin(.092*cutAt.y) - (.10+.10*rel)*cutAt.y - broken*.44);
      float run = (1.-smoothstep(.34,2.21+pixel,trail)) * smoothstep(-.9,1.,cutAt.y)
        * (1.-smoothstep(0.,1.,cutAt.y-82.*max(0.,flow-.5))) * smoothstep(.5,.68,flow);
      float split=abs(cutAt.x+3.+1.48*sin(cutAt.y*.18)-.17*cutAt.y+broken*.64);
      float rivulet=(1.-smoothstep(.42,2.38+pixel,split))*smoothstep(1.,7.,cutAt.y)
        *(1.-smoothstep(0.,5.,cutAt.y-90.*max(0.,flow-.62)))*smoothstep(.61,.84,flow);
      float cheekMark=abs(e.y-15.+.39*e.x+.47*jag);
      float scrape=(1.-smoothstep(.49,1.73+pixel,cheekMark))*
        (1.-smoothstep(4.,13.,abs(e.x-11.)))*smoothstep(.58,.88,flow);
      float rimLight=(1.-smoothstep(.12,1.2+pixel,abs(line-2.4)))*
        (1.-smoothstep(3.,11.,abs(cutAt.x)))*smoothstep(.31,.68,flow);
      diffuseColor.rgb+=vec3(.088,.033,.022)*rimLight*(.64+.36*fresh);
      // Split the running cut into small beads. The leading drop advances
      // on the match clock and gradually darkens as the cut dries.
      float progress=clamp((1.-fresh)*4.,0.,1.);
      float endY=(13.+34.*progress)*smoothstep(.44,.83,flow);
      float dropAt=length(vec2(trail,(cutAt.y-endY)*.66));
      float beadEnd=(1.-smoothstep(.84,2.08+pixel,dropAt))*smoothstep(.51,.78,flow)*fresh;
      float fleckCell=floor((e.x+e.y)*.56);
      float fleckNoise=fract(sin(fleckCell*392.05)*2189.32);
      float spray=smoothstep(.86,.99,fleckNoise)*smoothstep(.59,.92,flow)
        *(1.-smoothstep(1.5,6.,trail))*smoothstep(2.,12.,cutAt.y)
        *(1.-smoothstep(19.,42.,cutAt.y))*(1.-smoothstep(1.,3.,pixel));
      run*=mix(1.,1.-smoothstep(endY,endY+2.,cutAt.y),frFirstBell);
      float stain = max(max(cut,run),max(rivulet,.77*scrape));
      stain=max(stain,max(beadEnd,.78*spray)*frFirstBell);
      // Abrasions develop in separate patches along the cheekbone. The
      // trail from the mouth corner follows only the struck side.
      vec2 lip=vec2(e.x+16.-3.*rel,e.y-58.);
      float splitLip=length(vec2(lip.x*.74,lip.y+.27*lip.x+.73*broken));
      float lipWear=smoothstep(.53,.91,flow);
      float lipRun=abs(lip.x-1.3*sin(.25*lip.y)-.21*lip.y-.64*broken);
      float drip=(1.-smoothstep(.37,1.6+pixel,lipRun))*smoothstep(.2,2.,lip.y)
        *(1.-smoothstep(7.,11.+16.*progress,lip.y));
      stain=max(stain,frFirstBell*lipWear*max(.84*drip,1.-smoothstep(.62,3.5+pixel,splitLip)));
      float graze=length((e-vec2(9.-rel*3.,21.))/vec2(14.,6.));
      stain=max(stain,frFirstBell*.62*smoothstep(.29,.76,flow)*smoothstep(.41,.86,pores)
        *(1.-smoothstep(.38,1.04,graze+broken*.26)));
      stain=max(stain,(1.-smoothstep(.38,1.,length((cutAt-vec2(1.,1.))/vec2(9.,3.))+broken*.18))
        *smoothstep(.51,.91,flow));
      float stream=abs(cutAt.x-1.9*sin(.14*cutAt.y)-.09*cutAt.y+.65*broken);
      float reach=clamp((flow-.54)*1.53,0.,1.);
      float runoff=(1.-smoothstep(.84,3.4+pixel,stream))*smoothstep(.2,1.8,cutAt.y)*
        (1.-smoothstep(2.,7.,cutAt.y-82.*reach*(.6+.4*progress)))*reach;
      float wick=(1.-smoothstep(.5,7.5+pixel,trail+pores*1.3))*reach*smoothstep(-2.,5.,cutAt.y)
        *(1.-smoothstep(11.,48.,cutAt.y));
      stain=max(stain,max(.58*wick,runoff));
      reliefGain+=stain*(.00015+.00051*fresh);
      float bloom = smoothstep(.42,.94,flow)*(1.-smoothstep(0.,6.,line))*(1.-smoothstep(6.,13.,abs(cutAt.x)));
      diffuseColor.rgb *= mix(vec3(1.),vec3(.88,.34,.29),bloom);
      float cheek = length((e-vec2(8.,20.))/vec2(26.,16.));
      diffuseColor.rgb *= mix(vec3(1.),vec3(.93,.65,.66),
        smoothstep(.18,.9,wear)*(1.-smoothstep(.1,1.2,cheek+.085*broken)));
      vec3 bloodTone=mix(vec3(.087,.005,.010),vec3(.305,.004,.006),fresh);
      diffuseColor.rgb = mix(diffuseColor.rgb,bloodTone*(.94+.12*pores),stain);
      // A wet lower lid catches the key light before a tear runs down
      // the cheek. The darker trail follows the cut on the outside.
      float salt=abs(e.x+7.5+2.75*sin(e.y*.084+rel)+.33*broken);
      float track=(1.-smoothstep(.28,1.18+pixel,salt))*smoothstep(1.6,5.,e.y)
        *(1.-smoothstep(9.,18.+27.*frWet,e.y))*smoothstep(.16,.54,wear);
      float lens=length((e-vec2(-6.,13.+frWet*16.))*vec2(1.,.61));
      float tear=max(track,(1.-smoothstep(.58,1.93,lens))*smoothstep(.23,.63,wear));
      diffuseColor.rgb+=vec3(.19,.21,.25)*tear*(.48+.52*pores);
      wetEye = max((.16+.71*fresh)*stain,tear);
    }
    if (frMask.x > 1.5) {
      vec2 eye = vec2(frLocal.x-sign(frLocal.x)*frEyeCenter.x,frLocal.y-frEyeCenter.y) * 1000.;
      eye*=1.72/max(1.15,frEyeCenter.y);
      vec2 q = eye - vec2(frLook.x*1.85,.15);
      float r = length(q);
      float aa = clamp(fwidth(r),.32,2.);
      // Average the fine radial texture when the iris spans only a few pixels.
      float irisDetail = 1.-smoothstep(.32,1.15,aa);
      float radial = .85+.15*irisDetail*sin(29.*atan(q.y,q.x+.00001)+1.2*r);
      vec3 iris = frIris * (.49+.57*smoothstep(-3.,3.,-q.y)) * radial;
      iris *= 1.-.82*smoothstep(4.1,5.7,r);
      iris = mix(vec3(.003,.004,.006),iris,smoothstep(2.24,2.52+aa,r));
      vec3 globe = mix(iris,vec3(.35,.32,.29),smoothstep(5.4-aa*.4,5.7+aa*.4,r));
      globe *= 1.-.47*smoothstep(1.,5.,eye.y);
      vec2 glint = q-vec2(1.5,1.6);
      globe += vec3(mix(1.2,.28,frModern))*exp(-mix(1.21,1.67,frModern)*dot(glint,glint));
      float closed = smoothstep(.13,.53,frLook.y + clamp(eye.y*.052,-.4,.4)) * smoothstep(0.,.3,frLook.y);
      vec3 lid = texture2D(map,vec2(.855,.485)).rgb * .82;
      float arch=1.-clamp(eye.x*eye.x/240.,0.,1.);
      float lidLine=(3.45*arch-.26+.045*eye.x*sign(frLocal.x))*(1.-closed)-4.*closed;
      // During a held wince the lash must meet the lower lid in one arc.
      // Match the skin around the socket instead of leaving a pale globe.
      float shut=smoothstep(.16,.52,frLook.y)*smoothstep(.0,.05,frMouth.y);
      float injury=frLocal.x<0.?max(frWear.x,frHeadInjury.x):max(frWear.y,frHeadInjury.y);
      lid*=mix(vec3(1.),vec3(.45,.18,.25),shut*smoothstep(.10,.70,injury));
      lid*=1.-shut*(.22+.23*smoothstep(.0,4.,eye.y));
      lidLine=mix(lidLine,-.42-1.57*arch+.045*eye.x*sign(frLocal.x),shut);
      closed=max(closed,shut);
      float top=smoothstep(lidLine-.6,lidLine+.35,eye.y);
      float lowerLid=-4.25*arch-.92+arch*(1.-closed)*(1.62*frMouth.y+2.65*frEyes.y);
      float bottom=1.-smoothstep(lowerLid,lowerLid+.53*arch+.71,eye.y);
      // Keep the lower wet line inside the eyelids as they close. The
      // corners are warmer and sit in the shadow of the socket.
      float corner=smoothstep(6.,14.,abs(eye.x));
      float meniscus=1.-smoothstep(.11,.34+aa*.34,abs(eye.y-lowerLid-.91));
      globe*=1.-frModern*corner*vec3(.14,.28,.30);
      globe+=frModern*arch*meniscus*(1.-closed)*vec3(.052,.059,.066);
      float lash=1.-smoothstep(.2,1.05,abs(eye.y-lidLine));
      float skinCover=max(closed,max(top,bottom));
      diffuseColor.rgb=mix(globe,lid,skinCover)*(1.-lash*.58);
      wetEye = 1.-skinCover;
    }
  #endif
`;

export function faceUniforms(id = "chad") {
  const visual = fighterVisual(id);
  const iris = new Color(id==="mondo" || id==="chad"?0x503429:visual.eyeColor);
  // Keep the fighter palette, including coloured contacts, under the
  // same exposure as the surrounding skin.
  const peak = Math.max(iris.r,iris.g,iris.b);
  if (peak > .24) iris.multiplyScalar(.24 / peak);
  let seed = 17;
  for (const letter of id) seed = (Math.imul(seed,31) + letter.charCodeAt(0)) >>> 0;
  const brow = new Vector2((seed%97)/49-1, ((seed>>>8)%89)/45-1);
  return { iris: {value:iris}, look:{value:new Vector2()}, brow:{value:brow} };
}
export function expression(surface, f, tick, partner, rules=0, card=null, reduced=false) {
  const t = (tick + 37*f.slot + f.id.length*11) % 221;
  const blink = Math.exp(-((t - 60)**2)/6);
  const since = f.reaction?.zone === "head" ? tick - f.reaction.t : Infinity;
  const wince = since>=0 && since<20 ? Math.sin(Math.PI * (since/20)**.58)**2 : 0;
  const pain=tick-(f.reaction?.t??-100);
  const strain=pain>=0 && pain<29?Math.sin(Math.PI*Math.sqrt(pain/29))**2*(f.reaction?.impulse??0):0;
  const fatigue = f.mode==="out" ? 1 : ["down","covered","grounded"].includes(f.mode) ? .53 : 0;
  const firstBell=surface.firstBell?.value??0;
  const landAge=f.mode==="down"?f.age-(f.landed?0:24):
    f.mode==="grounded" && f.matPlay?.landed?f.age-f.matPlay.impact:-1;
  const gasp=firstBell && landAge>=0 && landAge<33?Math.sin(Math.PI*Math.sqrt(landAge/33))**2:0;
  const brace=firstBell && f.mode==="attack" && f.action==="headbutt"?Math.sin(Math.PI*f.age/Math.max(1,f.duration))**2:0;
  const beat=f.mode==="held"?partner?.inside:f.inside;
  const contact=arcs[beat?.id]?.contact??0;
  const lag=beat?tick-beat.t-contact:-1;
  const tied=rules>=33 && beat?.outcome==="hit" && lag>=0 && lag<12?
    Math.sin(Math.PI*Math.sqrt(lag/12))*(f.mode==="held"?1:.46):0;
  const angle = partner ? Math.atan2(partner.x-f.x,partner.z-f.z)-f.angle : 0;
  const look = Math.sin(angle)*.88+.19*Math.sin(tick*.039+f.slot);
  surface.look.value.set(look,Math.max(blink,wince,fatigue,.57*strain,.93*gasp,.68*brace,tied));
  const breath = (.5 + .5*Math.sin(tick*.123+f.slot))*(1 - f.hp/100);
  surface.jaw.value = .22*breath + Math.max(.78*wince,.56*strain,.75*gasp,.84*tied) + (f.mode==="taunt" ? .64*Math.sin(Math.PI*f.age/f.duration)**2 : 0);
  if(rules>=39 && !f.exploring){
    const condition=fighterCondition(f),effort=facialEffort(f,tick,condition.reserve);
    const cue=facePerformance(card,f,condition,reduced);
    applyFace(surface.face,cue);
    if(f.salute&&cue)surface.look.value.x*=1-.82*f.salute.amount;
    const soreness=.23*Math.max(0,(condition.regions.head??0)-.28)/.72;
    surface.look.value.y=Math.max(surface.look.value.y,effort.eyes,soreness);
    surface.jaw.value=Math.min(1,Math.max(surface.jaw.value,effort.jaw));
  }else applyFace(surface.face,null);
}

export function groom(mesh, id) {
  const visual = fighterVisual(id);
  // Smooth lighting across UV seams without collapsing texture coordinates
  // or losing the original bone weights at coincident strand vertices.
  const {position,normal}=mesh.geometry.attributes;
  if(normal){
    const groups=new Map(),links=[];
    for(let i=0;i<position.count;i++){
      const key=[position.getX(i),position.getY(i),position.getZ(i)].map(n=>Math.round(n*1e4)).join("/");
      if(!groups.has(key))groups.set(key,[0,0,0]);
      const sum=groups.get(key);
      sum[0]+=normal.getX(i);sum[1]+=normal.getY(i);sum[2]+=normal.getZ(i);links.push(sum);
    }
    for(const [i,v] of links.entries()){
      const r=Math.hypot(...v);
      if(r>.1)normal.setXYZ(i,v[0]/r,v[1]/r,v[2]/r);
    }
    normal.needsUpdate=true;
  }
  mesh.material.color.set(visual.hairColor).lerp(new Color(0x90847b), .30);
  mesh.material.roughness = .64;
  mesh.material.alphaTest=.29;
  mesh.material.alphaToCoverage=true;
  if(id==="mondo")mesh.material.color.set(0x61442b);
  mesh.geometry.computeBoundingBox();
  const {max,min} = mesh.geometry.boundingBox;
  const sway = {
    value:new Vector2(),clock:{value:0},amplitude:{value:1},mesh,
    long:max.y-min.y>.37,contacts:hairContacts(),gravity:{value:0},modern:{value:0},
    legacy:new Color(visual.hairColor).lerp(new Color(0xa69c91),.65),
    color:mesh.material.color.clone()
  };
  // Feed the directional light the same fitted vertices as the camera.
  // Otherwise a raised lock leaves its shadow behind on the shirt or mat.
  function compileGroom(shader,depth){
    Object.assign(shader.uniforms, {
      frSway:sway,frClock:sway.clock,frAmplitude:sway.amplitude,...sway.contacts,
      frCrown:{value:max.y},frLength:{value:max.y-min.y},
      frHairGravity:sway.gravity,frHairContact:sway.modern
    });
    const hairFields="varying vec3 frStrandView; varying vec2 frLock;\n";
    if(depth)shader.vertexShader=shader.vertexShader.replace("#include <begin_vertex>",`
      #ifndef USE_DISPLACEMENTMAP
        #include <beginnormal_vertex>
        #include <morphnormal_vertex>
        #include <skinnormal_vertex>
      #endif
      #include <begin_vertex>`);
    shader.vertexShader = hairFields+strandFields+"uniform vec2 frSway; uniform float frCrown,frLength,frClock,frAmplitude,frHairGravity,frHairContact;\n" +
      shader.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
        float freeEnd = smoothstep(.16,.56,frCrown-position.y);
        float locks = sin(position.x*82.+position.z*29.+position.y*6.);
        float tips = freeEnd * min(1.,frLength*2.);
        float lag=(frCrown-position.y)*8.;
        float shift=sin(frClock*4.2+locks*1.6+position.x*31.-lag);
        transformed.xz += frSway * tips * (.88+.21*locks+.19*shift);
        transformed.xz += frAmplitude*tips*vec2(.013*shift,.009*cos(lag-frClock*4.+locks));
        transformed.x += tips * (.011*locks+.005*sin(position.x*148.-position.y*12.));
        // Use rest-space coordinates for the cut. The hem follows the
        // animated head even during a fully inverted throw.
        float depthAlong=(frCrown-position.y)/max(.001,frLength);
        float parting=position.x+.28*position.z+.005*sin(15.*position.y+locks);
        frLock=vec2(parting,depthAlong*step(.4,frLength));
        float feather=smoothstep(.67,.98,frLock.y);
        transformed.y += tips*.012*sin(position.x*58.+position.z*12.)
          +feather*(.026+.023*sin(parting*82.)+.016*sin(parting*264.)+.24*abs(position.x));
        transformed.x+=feather*(.015*sin(parting*61.+shift)+.012*locks);
        vec3 frGrowth=vec3(.09*locks,-1.,-.13+.15*shift*tips);
      `).replace("#include <skinning_vertex>",`#include <skinning_vertex>
        #ifdef USE_SKINNING
          // Long ends lag behind the skull during a turnover. Keep roots
          // pinned and ease towards world gravity as the head tilts.
          frGrowth=mat3(skinMatrix)*frGrowth;
          vec3 hanging=normalize(transpose(mat3(modelMatrix))*vec3(0.,-1.,0.));
          vec3 strandDown=mat3(skinMatrix)*vec3(0.,-1.,0.);
          float fall=clamp(frCrown-position.y-.17,0.,.45);
          float pitch=1.-clamp(dot(hanging,strandDown),0.,1.);
          vec3 sag=frHairGravity*(hanging-strandDown)*freeEnd*(.31+.19*pitch);
          transformed+=sag*fall;
          // Tilt the specular grain with the lock as it falls away from
          // the head. Keep a small root component even when inverted.
          frGrowth+=.86*sag;
          transformed+=frHairGravity*mat3(skinMatrix)*vec3(.021*sign(position.x),0.,-.025)*freeEnd*pitch;
        #endif
        if(frHairContact>.5 && frLength>.37 && freeEnd>.03){
          float bend=smoothstep(.12,.68,depthAlong);
          ${strandContact}
        }
        frStrandView=normalize(mat3(modelViewMatrix)*frGrowth);
      `);
    const fringe=`#include <map_fragment>
      float lockPixel=fwidth(frLock.x);
      float lockWave=sin(frLock.x*319.+1.1*sin(92.*frLock.x))*(1.-smoothstep(.003,.012,lockPixel));
      float wisp=sin(frLock.x*1103.+1.4*lockWave)*(1.-smoothstep(.001,.004,lockPixel));
      float hem=.943+.035*lockWave+.024*wisp;
      diffuseColor.a*=1.-smoothstep(hem-.024,hem+.014,frLock.y);`;
    if(depth){
      shader.fragmentShader=hairFields+shader.fragmentShader.replace("#include <map_fragment>",fringe);
      return;
    }
    shader.fragmentShader = hairFields+shader.fragmentShader.replace("#include <map_fragment>", fringe+`
      diffuseColor.rgb*=.86+.27*smoothstep(.08,.77,frLock.y)+.057*lockWave+.041*wisp;
      #ifdef USE_MAP
        float ridgePhase=vMapUv.x*184.+sin(vMapUv.y*19.)*.78;
        float ridge=sin(ridgePhase)*(1.-smoothstep(.9,3.1,fwidth(ridgePhase)));
        float ribbon = smoothstep(.50,1.,ridge)*.082;
        diffuseColor.rgb *= 1.04+1.8*ribbon+.087*ridge;
        float frHairEdge=pow(max(0.,1.-abs(dot(normalize(vViewPosition),normalize(vNormal)))),2.8);
        diffuseColor.rgb+=vec3(.043,.037,.030)*frHairEdge*(.75+.24*ridge);
        float comb = vMapUv.x*1050.+2.2*sin(vMapUv.y*28.+vMapUv.x*31.);
        float strand = sin(comb)*.11+sin(comb*2.21)*.08;
        diffuseColor.rgb *= 1.+strand*(1.-smoothstep(.7,3.,fwidth(comb)));
      #endif`).replace("#include <opaque_fragment>",`
      // Two offset specular lobes follow the grain of the locks instead of
      // reflecting like a smooth helmet. The first directional key drives both.
      #if NUM_DIR_LIGHTS > 0
        vec3 hairLight=directionalLights[0].direction;
        vec3 hairHalf=normalize(normalize(vViewPosition)+hairLight);
        vec3 hairAxis=normalize(frStrandView);
        float grainShift=.035*lockWave+.016*wisp;
        float primaryDot=dot(normalize(hairAxis+(.09+grainShift)*normal),hairHalf);
        float secondDot=dot(normalize(hairAxis+(-.19+grainShift)*normal),hairHalf);
        float primaryLobe=pow(max(0.,1.-primaryDot*primaryDot),58.);
        float secondLobe=pow(max(0.,1.-secondDot*secondDot),24.);
        outgoingLight+=directionalLights[0].color*max(0.,dot(normal,hairLight))
          *(.86+.12*lockWave+.08*wisp)*(.024*primaryLobe+vec3(.013,.008,.005)*secondLobe);
      #endif
      #include <opaque_fragment>`);
  }
  mesh.material.onBeforeCompile=shader=>compileGroom(shader,false);
  mesh.material.customProgramCacheKey=()=>"frwf-strands-10";
  if(sway.long){
    mesh.customDepthMaterial=new MeshDepthMaterial();
    mesh.customDepthMaterial.onBeforeCompile=shader=>compileGroom(shader,true);
    mesh.customDepthMaterial.customProgramCacheKey=()=>"frwf-strands-depth-2";
  }
  return sway;
}

// The shared strand capsules are updated by shadeContact after both actors
// finish posing and deck deflection has set the final floor height.
export function fitGroom(actor) {
  const g=actor.hairMotion;
  if(!g)return;
  g.gravity.value=actor.rules>=31?1:0;
  g.modern.value=actor.rules>=39?1:0;
  g.mesh.material.color.copy(g.gravity.value?g.color:g.legacy);
  g.mesh.material.roughness=actor.rules>=38?.64:actor.rules>=37?.77:actor.rules>=33?.56:.61;
}
