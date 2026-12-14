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
  material.onBeforeCompile=(shader,renderer)=>{
    original.call(material,shader,renderer);
    shader.uniforms.fanHeight={value:height};
    shader.uniforms.fanNeck={value:new T.Vector3(head[0],head[1]-.07*height,head[2])};
    shader.vertexShader=`attribute vec4 fanBody;
      attribute vec3 fanKit;
      uniform float fanHeight;
      uniform vec3 fanNeck;
      varying vec3 fanCloth,fanShade;
    `+shader.vertexShader.replace("#include <project_vertex>",`
      fanCloth=position/fanHeight;
      fanShade=fanKit;
      float h=fanCloth.y;
      float hips=smoothstep(.25,.53,h);
      float neck=smoothstep(.83,.922,h)*(1.-min(1.,uv.x+uv.y));
      vec3 pivot=vec3(0.,fanHeight*.51,0.);
      transformed=mix(transformed,fanNeck+fanYaw(fanBody.z)*(transformed-fanNeck),neck);
      transformed=mix(transformed,pivot+fanTurn(fanBody.y)*fanCurl(fanBody.x)*(transformed-pivot),hips);
      transformed.y-=fanBody.w*smoothstep(.08,.53,h);
      transformed.z+=fanBody.w*(1.12*smoothstep(.08,.24,h)-1.68*smoothstep(.24,.51,h));
      #include <project_vertex>`);
    shader.fragmentShader="varying vec3 fanCloth,fanShade;\n"+shader.fragmentShader.replace(
      "#include <color_fragment>",`#include <color_fragment>
      float h=fanCloth.y;
      float w=abs(fanCloth.x);
      float cuff=mix(.525,.679,smoothstep(.068,.109,w));
      float yoke=.844-.031*(1.-smoothstep(.013,.068,w));
      if(h>cuff && h<yoke && (w<.109 || h<.8)) {
        float trim=1.-smoothstep(.004,.009,min(h-cuff,yoke-h));
        float band=step(.29,fanShade.r)*(1.-smoothstep(.007,.011,abs(h-.696)));
        float crest=(1.-smoothstep(.012,.016,length(fanCloth.xy-vec2(.041,.743))))*step(.04,fanCloth.z);
        float fold=.043*sin(h*173.+sin(fanCloth.x*54.)*1.65);
        diffuseColor.rgb=mix(fanShade*(.93+fold),vec3(.82,.73,.57),max(crest,max(.48*band,.3*trim)));
      } else if(h<.51) {
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.021,.036,.064),.38);
        if(h<.07 && h>.052)diffuseColor.rgb+=.06;
      } else if(h>.85 && diffuseColor.r<.14) {
        diffuseColor.rgb+=vec3(.033,.015,.009);
      }`);
  };
  material.customProgramCacheKey=()=>"ringfall-terrace-25";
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
