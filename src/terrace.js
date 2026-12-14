// src/terrace.js
import * as T from "three";
import {smooth} from "./motion.js";

// Match-clock gestures. A spectator follows a nearby fall before reacting
// to the rest of the stand. The same seek always reaches the same pose.
export function terracePose(t,phase,heat,shock,near,celebrate,count,reduced,out={}) {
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
  const rhythm=gather?Math.min(1,.42+.4*heat+.29*cycle+count):0;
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
  out.lean=lean+.13*count+.11*rhythm-.34*flinch-.10*lift;
  out.crouch=.035+.022*Math.sin(phase)+.065*count+.078*flinch-.025*lift;
  out.rock=sway+side*.043*call;
  return out;
}

// Extend the original two-arm shader with a bend about the pelvis and an
// independent neck turn. All transforms below leave the soles in place.
export function dressStand(geometry,material,head) {
  const {min,max}=geometry.boundingBox, height=max.y-min.y;
  const pos=geometry.attributes.position;
  for(let i=0;i<pos.count;i++) {
    const y=(pos.getY(i)-min.y)/height,x=pos.getX(i);
    const shoe=1-smooth((y-.056)/.04);
    const ankle=Math.sign(x)*.098*height;
    const calf=1-smooth((y-.14)/.16);
    pos.setX(i,ankle+(x-ankle)*(1+.20*calf-.5*shoe));
    pos.setZ(i,pos.getZ(i)*(1-.27*shoe));
  }
  pos.needsUpdate=true;
  const original=material.onBeforeCompile;
  material.roughness=.83;
  // Keep an attached hairline and an unbroken ankle where the low-detail
  // source has separate cap and shoe islands.
  const neckTop=head[1];
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
    if(y>neckTop+.027*height)pos.setY(i,y-.014*height);
    const ankle=1-smooth((y-min.y)/height/.095);
    pos.setY(i,pos.getY(i)+.014*height*ankle);
    if(y>neckTop-.069*height && Math.abs(x)<.073*height){
      const depth=Math.hypot(x,z-head[2]);
      if(depth>0){
        const r=.048*height;
        const k=1+.18*(r/depth-1)*smooth((depth-r*.52)/(.38*r));
        pos.setX(i,x*k);pos.setZ(i,head[2]+(z-head[2])*k);
      }
    }
  }
  geometry.computeVertexNormals();
  material.onBeforeCompile=(shader,renderer)=>{
    original.call(material,shader,renderer);
    shader.uniforms.fanHeight={value:height};
    shader.uniforms.fanNeck={value:new T.Vector3(head[0],head[1]-.07*height,head[2])};
    shader.vertexShader=`attribute vec4 fanBody;
      attribute vec4 fanKit; varying vec4 fanStyle;
      uniform float fanHeight;
      uniform vec3 fanNeck;
      varying vec3 fanCloth,fanShade;
    `+shader.vertexShader.replace("#include <project_vertex>",`
      fanCloth=position/fanHeight;
      fanShade=fanKit.rgb; fanStyle=vec4((position-fanNeck)/fanHeight,fanKit.w);
      float h=fanCloth.y;
      float hips=smoothstep(.25,.53,h);
      float neck=smoothstep(.83,.922,h)*(1.-min(1.,uv.x+uv.y));
      vec3 pivot=vec3(0.,fanHeight*.51,0.);
      transformed=mix(transformed,fanNeck+fanYaw(fanBody.z)*(transformed-fanNeck),neck);
      transformed=mix(transformed,pivot+fanTurn(fanBody.y)*fanCurl(fanBody.x)*(transformed-pivot),hips);
      transformed.y-=fanBody.w*smoothstep(.08,.53,h);
      transformed.z+=fanBody.w*(1.12*smoothstep(.08,.24,h)-1.68*smoothstep(.24,.51,h));
      #include <project_vertex>`);
    shader.fragmentShader="varying vec4 fanStyle; varying vec3 fanCloth,fanShade;\n"+shader.fragmentShader.replace(
      "#include <color_fragment>",`#include <color_fragment>
      float h=fanCloth.y;
      float w=abs(fanCloth.x);
      float cuff=mix(.525,.679,smoothstep(.068,.109,w));
      float yoke=.844-.031*(1.-smoothstep(.013,.068,w));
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
        diffuseColor.rgb=mix(tee,vec3(.66,.56,.44),max(printMark,max(crest*.5,max(.37*band,.26*trim))));
      } else if(h<.51) {
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.021,.036,.064),.38);
        if(h<.07 && h>.052)diffuseColor.rgb+=.06;
      } else if(h>.85 && diffuseColor.r<.14) {
        diffuseColor.rgb+=vec3(.033,.015,.009);
      }
      // Head-relative sockets, brows, lips and temples on each variant.
      vec3 face=fanStyle.xyz;
      float variant=fanStyle.w;
      if(h>.83 && w<.079 && face.z>.01){
        vec2 d=vec2(abs(face.x),face.y);
        float front=smoothstep(.016,.039,face.z);
        float orbit=length((d-vec2(.018,.071))/vec2(.014,.008));
        float brow=length((d-vec2(.019,.078-.22*d.x))/vec2(.014,.0028));
        float eye=length((d-vec2(.018,.071))/vec2(.006,.0024));
        float lips=length((d-vec2(0.,.036))/vec2(.013,.003));
        float stubble=smoothstep(.57,.63,variant)*(1.-smoothstep(.018,.042,face.y-.32*d.x));
        vec3 tone=mix(diffuseColor.rgb,vec3(.38,.192,.102),.13);
        tone*=1.-.25*(1.-smoothstep(.51,1.27,orbit))-.4*stubble;
        tone=mix(tone,vec3(.032,.015,.011),.66*(1.-smoothstep(.64,1.4,min(brow,eye))));
        tone=mix(tone,vec3(.087,.016,.012),.67*(1.-smoothstep(.41,1.18,lips)));
        diffuseColor.rgb=mix(diffuseColor.rgb,tone,front);
      }
      // The bank of seats is lit by reflected arena light and cool spill.
      diffuseColor.rgb*=vec3(.57,.61,.73)*(1.-.19*variant);
      `);
  };
  material.customProgramCacheKey=()=>"ringfall-terrace-26";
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
  return ()=>{geo.dispose();mat.dispose();pool.dispose();};
}
