// src/terrace.js
import * as T from "three";
import {tourPrint} from "./band-shirts.js";
import {smooth} from "./motion.js";

// Match-clock gestures. A spectator follows a nearby fall before reacting
// to the rest of the stand. The same seek always reaches the same pose.
export function terracePose(t,phase,heat,shock,near,celebrate,count,reduced,out={},cue) {
  // A count receipt makes the covered wrestler's section anxious. Keep the
  // counting stroke with the fans whose observed response is to count along.
  const countAlong=cue?.mood==null || cue.mood==="count";
  const countBeat=countAlong?count:0;
  const tribe=Math.floor(phase*5.17)%7;
  const side=Math.sin(phase)>.1?1:-1;
  const clock=reduced?0:t;
  const breath=Math.sin(clock*2.36+phase);
  const cycle=Math.max(0,Math.sin(clock*(.74+.26*Math.sin(phase))+phase))**5;
  const flinch=reduced?0:near*shock;
  const roar=reduced?0:Math.max(celebrate,.8*shock,heat*cycle);
  const clap=reduced?0:Math.max(0,Math.sin(clock*14+phase))**2;
  const sway=Math.sin(clock*1.6+phase)*.034;
  const lean=.045+.062*Math.cos(phase)+breath*.022;
  const tense=tribe===0 || tribe===4;
  const pump=tribe===2 || tribe===5;
  const gather=tribe===1 || tribe===6;
  const lift=roar*(.69+.31*Math.cos(phase));
  const shout=tense?.24+.65*cycle+.11*heat:0;
  const rhythm=gather?Math.min(1,.42+.4*heat+.29*cycle+countBeat):0;
  const brace=Math.max(shout,flinch);
  const up=tribe===3?lift*.94:0;
  const call=pump?Math.max(lift,cycle*.61):0;
  const common=Math.max(brace,rhythm);
  const fold=.14+.12*(1+breath)+common*.96;
  const swing=.035+.43*rhythm+.38*brace;
  const inward=.12+rhythm*(.38+.37*clap)+.18*brace;
  out.left=-.01-up*.59-(side<0?call*.56:0);
  out.right=.02+up*.58+(side>0?call*.57:0);
  out.leftElbow=fold+.11+.26*up+(side<0?.39*call:0);
  out.rightElbow=fold+.18*up+(side>0?.48*call:0);
  out.leftForward=swing+.08+sway+up*2.46+(side<0?call*2.08:0);
  out.rightForward=swing+.04-sway+up*2.42+(side>0?call*2.13:0);
  out.leftYaw=inward-.18*up;
  out.rightYaw=-inward+.18*up;
  out.lean=lean+.13*countBeat+.11*rhythm-.34*flinch-.10*lift;
  out.crouch=.035+.022*Math.sin(phase)+.065*countBeat+.078*flinch-.025*lift;
  out.rock=sway+side*.043*call;
  if(cue && !reduced) {
    const amount=cue.strength,anticipation=cue.anticipation;
    out.lean+=anticipation*.09;
    out.crouch+=anticipation*.025;
    if(cue.kind==="gear" || cue.kind==="impact") {
      const recoil=amount*(.18+.82*cue.near);
      out.lean-=recoil*.23;
      out.crouch+=recoil*.07;
      out.leftForward+=recoil*.75;out.rightForward+=recoil*.68;
      out.leftElbow+=recoil*.45;out.rightElbow+=recoil*.42;
    } else if((cue.kind==="nearfall" || cue.kind==="miss") && cue.mood==="relief") {
      // The escaping wrestler's own section exhales and applauds while the
      // pinning wrestler's supporters retain the hands-to-head reaction.
      out.leftForward+=amount*.38;out.rightForward+=amount*.42;
      out.leftYaw+=amount*.19;out.rightYaw-=amount*.19;
      out.leftElbow+=amount*.22;out.rightElbow+=amount*.25;
      out.lean+=amount*.07;
    } else if(cue.kind==="nearfall" || cue.kind==="miss") {
      // Disbelief brings hands toward the face; it is visibly distinct from
      // a successful slam or an automatic arm raise on every contact.
      out.leftForward+=amount*1.1;out.rightForward+=amount*1.07;
      out.leftElbow+=amount*.65;out.rightElbow+=amount*.62;
      out.leftYaw+=amount*.14;out.rightYaw-=amount*.14;
      out.lean-=amount*.15;out.rock+=side*amount*.05;
    } else if(cue.kind==="count" && countAlong) {
      out.rightForward+=amount*1.15;out.rightElbow+=amount*.36;
      out.lean+=amount*.12;out.crouch+=amount*.035;
    } else if(cue.kind==="rally") {
      const applause=amount*(.5+.5*Math.sin(t*15+phase)**2);
      out.leftForward+=amount*.65;out.rightForward+=amount*.65;
      out.leftYaw+=applause*.4;out.rightYaw-=applause*.4;
      out.leftElbow+=amount*.28;out.rightElbow+=amount*.28;
    } else if(cue.kind==="flight") {
      out.lean-=amount*.08;out.rightForward+=amount*.42;
    }
    out.leftForward=Math.max(0,Math.min(2.6,out.leftForward));
    out.rightForward=Math.max(0,Math.min(2.6,out.rightForward));
    out.leftElbow=Math.min(1.85,out.leftElbow);out.rightElbow=Math.min(1.85,out.rightElbow);
    out.leftYaw=Math.min(1.05,out.leftYaw);out.rightYaw=Math.max(-1.05,out.rightYaw);
    out.lean=Math.max(-.42,Math.min(.4,out.lean));
  }
  return out;
}

// The wrestler who got out of a pin owns the near-fall event. Their section
// applauds the escape while fans of the pinning wrestler hold their heads.
export function reactToPlay(out,type,amount,near,support,phase){
  if(amount>0){
    if(type==="near-fall" || type==="reversal" || type==="rope-save"){
      const inward=support ? .25+.2*Math.sin(phase*14) : .16;
      out.leftYaw+=inward*amount;
      out.rightYaw-=inward*amount;
      out.leftElbow+=(support ? .28 : .75)*amount;
      out.rightElbow+=(support ? .31 : .72)*amount;
      out.leftForward+=(support ? .58 : 1.08)*amount;
      out.rightForward+=(support ? .65 : 1.1)*amount;
      out.lean+=(support ? .08 : -.15)*amount;
    }else if(type==="count"){
      out.rightForward+=(support ? 1.18 : .37)*amount;
      out.rightElbow+=.36*amount;
      out.lean+=.13*amount;
    }else if(type==="surface" || type==="break" || type==="dive-hit" || type==="throw"){
      const recoil=amount*(.19+.81*near);
      out.crouch+=.064*recoil;
      out.leftElbow+=.48*recoil;
      out.rightElbow+=.46*recoil;
      out.rock+=Math.cos(phase)*.09*recoil;
    }
  }
  // Idle habits, crowd gain and impact can all peak at the same instant.
  out.left=Math.max(-1.45,out.left);
  out.right=Math.min(1.45,out.right);
  out.leftForward=Math.min(2.94,out.leftForward);
  out.rightForward=Math.min(2.94,out.rightForward);
  out.leftElbow=Math.min(2.13,out.leftElbow);
  out.rightElbow=Math.min(2.13,out.rightElbow);
  out.lean=Math.max(-.51,Math.min(.49,out.lean));
  out.crouch=Math.min(.25,out.crouch);
  return out;
}

// Extend the original two-arm shader with a bend about the pelvis and an
// independent neck turn. All transforms below leave the soles in place.
export function dressStand(geometry,material,head,merch=null,washLight={value:new T.Vector3()}) {
  const {min,max}=geometry.boundingBox, height=max.y-min.y;
  const pos=geometry.attributes.position,colour=geometry.attributes.color;
  // Eye whites are an independent island on every body. Use them to fit
  // brows and the moving neck on short and tall bodies individually.
  let eyeY=0,eyeX=0,n=0,top=0;
  for(let i=0;i<pos.count;i++){
    if(pos.getY(i)>pos.getY(top))top=i;
    if(pos.getY(i)<.82*height || !colour || colour.getY(i)<.69)continue;
    eyeX+=Math.abs(pos.getX(i));eyeY+=pos.getY(i);n++;
  }
  eyeY=n?eyeY/n:head[1]-.019*height;
  eyeX=n?eyeX/n:.017*height;
  const capped=pos.getY(top)-eyeY>.135 && colour;
  const original=material.onBeforeCompile;
  material.roughness=.83;
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
    const h=(y-min.y)/height;
    // Squeeze the oversized shoes toward the ankle while keeping the
    // leg's lower section broad enough to meet the tongue. Soles stay put.
    const shoeWeight=1-smooth((h-.055)/.045);
    const ankle=Math.sign(x)*.096*height;
    const calf=1-smooth((h-.14)/.16);
    pos.setX(i,ankle+(x-ankle)*(1+.28*calf-.61*shoeWeight));
    pos.setZ(i,z*(1.-.25*shoeWeight));
    if(h<.12)pos.setY(i,y-(y-min.y)*.11*shoeWeight);
    if(y<eyeY-.11 || Math.abs(x)>.077*height)continue;
    // Pull the detached hair cap down to the temples. The source colours
    // distinguish hair from skin, even where the two surfaces intersect.
    const cap=capped && Math.abs(colour.getX(i)-colour.getX(top))<.017 &&
      Math.abs(colour.getY(i)-colour.getY(top))<.017 && y>eyeY+.015;
    if(cap){
      pos.setY(i,y-.043);
      pos.setX(i,x*1.05);
      pos.setZ(i,head[2]+(z-head[2])*1.06);
    }
  }
  pos.needsUpdate=true;
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  material.onBeforeCompile=(shader,renderer)=>{
    original.call(material,shader,renderer);
    shader.uniforms.fanHeight={value:height};
    shader.uniforms.fanNeck={value:new T.Vector3(head[0],eyeY-.105,head[2])};
    shader.uniforms.fanEye={value:new T.Vector2(eyeX/height,.105/height)};
    shader.uniforms.fanMerch={value:merch};
    shader.uniforms.fanWash=washLight;
    shader.vertexShader=`attribute vec4 fanBody;
      attribute vec4 fanKit; varying vec4 fanStyle;
      uniform float fanHeight;
      uniform vec3 fanNeck;
      uniform vec3 fanWash;
      varying vec3 fanCloth,fanShade,fanBounce;
    `+shader.vertexShader.replace("#include <project_vertex>",`
      fanCloth=position/fanHeight;
      fanShade=fanKit.rgb; fanStyle=vec4((position-fanNeck)/fanHeight,fanKit.w);
      float h=fanCloth.y;
      float hips=smoothstep(.25,.53,h);
      float neck=smoothstep(-.036,.009,fanStyle.y)*(1.-min(1.,uv.x+uv.y));
      vec3 pivot=vec3(0.,fanHeight*.51,0.);
      transformed=mix(transformed,fanNeck+fanYaw(fanBody.z)*(transformed-fanNeck),neck);
      transformed=mix(transformed,pivot+fanTurn(fanBody.y)*fanCurl(fanBody.x)*(transformed-pivot),hips);
      transformed.y-=fanBody.w*smoothstep(.08,.53,h);
      transformed.z+=fanBody.w*(1.12*smoothstep(.08,.24,h)-1.68*smoothstep(.24,.51,h));
      // Sweep the two banks independently across seats, without new lights
      // or extra draw calls on the mobile renderer.
      vec2 seatXZ=instanceMatrix[3].xz;
      float west=dot(seatXZ,vec2(.49,.63))-fanWash.x*.57;
      float east=dot(seatXZ,vec2(-.56,.44))+fanWash.x*.48;
      vec3 spill=vec3(.085,.105,.135)
        +vec3(.086,.255,.51)*smoothstep(.38,1.,cos(west))
        +vec3(.47,.172,.075)*smoothstep(.48,1.,sin(east));
      fanBounce=spill*(.62+.38*hips)*(1.+.45*fanWash.y+.42*fanWash.z);
      #include <project_vertex>`);
    shader.fragmentShader="uniform sampler2D fanMerch; uniform vec2 fanEye; varying vec4 fanStyle; varying vec3 fanCloth,fanShade,fanBounce;\n"+shader.fragmentShader.replace(
      "#include <color_fragment>",`#include <color_fragment>
      float h=fanCloth.y;
      float w=abs(fanCloth.x);
      float variant=fanStyle.w;
      float cuff=mix(.525,.679,smoothstep(.068,.109,w));
      float yoke=min(.844-.031*(1.-smoothstep(.013,.068,w)),h-fanStyle.y-.013);
      float sleeveEnd=.04*smoothstep(.12,.17,w);
      cuff+=sleeveEnd;
      if(h>cuff && h<yoke && (w<.109 || h<.8)) {
        float trim=1.-smoothstep(.004,.009,min(h-cuff,yoke-h));
        float band=step(.58,fanStyle.w)*(1.-smoothstep(.007,.011,abs(h-.696)));
        float crest=(1.-smoothstep(.012,.016,length(fanCloth.xy-vec2(.041,.743))))*step(.04,fanCloth.z);
        float fold=.043*sin(h*173.+sin(fanCloth.x*54.)*1.65);
        float rib=sin(h*527.+w*34.);
        float collar=smoothstep(.738,.812,h)*smoothstep(.021,.044,w);
        float stripe=step(.79,fanStyle.w)*smoothstep(.2,.65,sin(203.*w+fold));
        float printMark=step(fanStyle.w,.32)*smoothstep(.041,.054,fanCloth.z)*
          (1.-smoothstep(.006,.011,abs(length(vec2(w,h-.696))-.036)));
        vec3 tee=fanShade*(.63+fold+.022*rib+.12*collar-.16*stripe);
        diffuseColor.rgb=mix(tee,vec3(.66,.56,.44),max(variant>.67?max(printMark,max(.5*crest,.37*band)):0.,.26*trim));
        ${merch?tourPrint:""}
      } else if(h<.51) {
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.021,.036,.064),.38);
        vec3 denim=mix(vec3(.011,.018,.027),vec3(.071,.101,.155),fract(variant*12.39));
        float fade=.16*sin(83.*h+12.*w)+.12*sin(123.*w);
        float knee=exp(-pow(abs(h-.28)*16.,2.));
        float grain=sin(h*315.+w*95.)*sin(w*210.);
        diffuseColor.rgb=mix(diffuseColor.rgb,denim*(.84+fade+knee*(.22+.14*grain)),.57);
        if(h<.09){
          float sole=1.-smoothstep(.01,.018,h);
          float sock=smoothstep(.044,.056,h)*(1.-smoothstep(.064,.074,h));
          float lace=smoothstep(.009,.026,fanCloth.z)*smoothstep(.73,.91,sin(h*689.+w*28.));
          diffuseColor.rgb=mix(vec3(.017,.021,.03),vec3(.28,.27,.22),max(.44*sole,sock*(.27+.46*lace)));
        }
      } else if(h>.85 && diffuseColor.r<.14) {
        diffuseColor.rgb+=vec3(.033,.015,.009);
      }
      // Head-relative sockets, brows, lips and temples on each variant.
      vec3 face=fanStyle.xyz;
      if(face.y>-.01 && w<.073){
        vec2 d=vec2(abs(face.x),face.y-fanEye.y);
        float front=smoothstep(.016,.039,face.z);
        float orbit=length((d-vec2(fanEye.x,0.))/vec2(.014,.009));
        float brow=length((d-vec2(fanEye.x,.009-.19*d.x))/vec2(.013,.0026));
        float eye=length((d-vec2(fanEye.x,0.))/vec2(.006,.0022));
        float lips=length(vec2(d.x,d.y+1.96*fanEye.x-.08*d.x)/vec2(.012,.0029));
        float stubble=smoothstep(.55,.61,fract(variant*6.7))*(1.-smoothstep(-.044,-.021,d.y-.28*d.x));
        vec3 tone=mix(diffuseColor.rgb,vec3(.38,.192,.102),.10);
        tone*=1.-.25*(1.-smoothstep(.5,1.27,orbit))-.42*stubble;
        tone=mix(tone,vec3(.023,.012,.009),.74*(1.-smoothstep(.64,1.4,min(brow,eye))));
        tone=mix(tone,vec3(.087,.016,.012),.68*(1.-smoothstep(.41,1.18,lips)));
        diffuseColor.rgb=mix(diffuseColor.rgb,tone,front);
        float crop=fract(variant*4.38);
        float roots=.015+crop*.013+.0023*sin(face.x*188.+variant*12.);
        float hairline=mix(-.021,roots,smoothstep(-.021,.049,face.z));
        float sideburn=smoothstep(.032,.047,d.x)*(1.-smoothstep(.028,.048,face.z));
        float hairMask=smoothstep(hairline-.002,hairline+.002,d.y+.024*sideburn);
        vec3 hair=mix(vec3(.018,.011,.009),vec3(.167,.087,.034),fract(variant*7.13));
        hair*=.83+.12*sin(378.*face.x+sin(131.*face.y))+.04*sin(639.*face.z);
        diffuseColor.rgb=mix(diffuseColor.rgb,hair,hairMask*.91);
      }
      // The bank of seats is lit by reflected arena light and cool spill.
      diffuseColor.rgb*=vec3(.63,.66,.76)*(1.-.17*variant);
      `).replace("#include <opaque_fragment>",`
        vec3 houseDir=mat3(viewMatrix)*normalize(vec3(-.55,.59,.44));
        outgoingLight+=fanBounce*(diffuseColor.rgb*.75+vec3(.011))*(.23+.77*abs(dot(normal,houseDir)));
        #include <opaque_fragment>`);
  };
  material.customProgramCacheKey=()=>"ringfall-terrace-28-"+Number(!!merch);
}

// A cutaway moves only the instance's vertical translation beyond the far
// plane. Reversing the camera restores the exact pose and matching shadow
// without a singular normal matrix, extra materials or alpha sorting.
export function showInstance(mesh,instance,y,visible){
  const matrix=mesh.instanceMatrix;
  const index=instance*matrix.itemSize+13;
  const level=visible?Math.fround(y):-200;
  if(matrix.array[index]===level)return;
  matrix.array[index]=level;
  matrix.needsUpdate=true;
}

export function seatShadows(group,seats) {
  const geo=new T.PlaneGeometry(.69,.5).rotateX(-Math.PI/2);
  const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,
    vertexShader:`varying vec2 p;void main(){p=uv*2.-1.;
      gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 p;void main(){gl_FragColor=vec4(.01,.008,.019,.68*max(0.,1.-dot(p,p)));}`});
  const pool=new T.InstancedMesh(geo,mat,seats.length),place=new T.Object3D();
  seats.forEach((s,i)=>{
    place.rotation.y=s.yaw;place.position.set(s.x,s.level+.004,s.z);
    place.updateMatrix();pool.setMatrixAt(i,place.matrix);
  });
  group.add(pool);
  return {
    pool,
    release(){geo.dispose();mat.dispose();pool.dispose();}
  };
}
