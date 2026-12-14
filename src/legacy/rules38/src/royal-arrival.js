// src/royal-arrival.js
// Two spirals lift off the mat. Drive the entire effect from presentation
// time so skipping the entrance leaves both the match RNG and pose intact.
import * as T from "three";

const smooth=(t,lo,hi)=>T.MathUtils.smoothstep(t,lo,hi);
function spring(scene,color) {
  const group=new T.Group(), count=336;
  group.visible=false;
  scene.add(group);
  const geometry=new T.BufferGeometry();
  const points=new T.BufferAttribute(new Float32Array(count*3),3);
  points.setUsage(T.DynamicDrawUsage);
  geometry.setAttribute("position",points);
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    uniforms:{tint:{value:new T.Color(color)},weight:{value:0}},
    vertexShader:`
      varying float hot;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        hot=clamp(1.-position.y*.35,.1,1.);
        gl_PointSize=clamp((8.+hot*15.)/max(.1,-p.z),1.,8.);
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      uniform vec3 tint;
      uniform float weight;
      varying float hot;
      void main(){
        float d=length(gl_PointCoord-.5)*2.;
        float glow=1.-smoothstep(.05,1.,d);
        gl_FragColor=vec4(tint+vec3(pow(glow,6.)*.45),glow*hot*weight);
      }`
  });
  const spray=new T.Points(geometry,material);
  spray.frustumCulled=false;
  const ripple=new T.Mesh(new T.PlaneGeometry(2.45,2.45),new T.ShaderMaterial({
    uniforms:{tint:material.uniforms.tint,weight:material.uniforms.weight,time:{value:0}},
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`varying vec2 v;void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 v;uniform vec3 tint;uniform float weight,time;
    void main(){
      float d=length(v)+.013*sin(v.x*24.+time)*sin(v.y*20.-time);
      float crest=pow(.5+.5*sin(35.*d-time),7.);
      gl_FragColor=vec4(tint,weight*(1.-smoothstep(.25,.97,d))*(.42+.5*crest));
    }`
  }));
  ripple.rotation.x=-Math.PI/2;
  group.add(ripple,spray);
  return {group,material,points,ripple};
}
export function royalArrival(scene){
  const springs=[spring(scene,0x3fffd1),spring(scene,0x68dcff)];
  let active=false;
  return (actors,players,time,reduced)=>{
    if(time==null||reduced){
      if(active){
        for(const s of springs)s.group.visible=false;
        for(const a of actors)a.root.scale.setScalar(1);
        active=false;
      }
      return;
    }
    active=true;
    for(const [i,s] of springs.entries()){
      const actor=actors[i],p=players[i];
      if(!actor||!p)continue;
      const u=time-i*.047;
      const growing=smooth(u,.06,.63),weight=smooth(u,0,.14)*(1-smooth(u,.48,.89));
      actor.root.scale.setScalar(.785+.215*growing);
      s.group.visible=weight>.002;
      s.group.position.set(p.x,.016,p.z);
      s.material.uniforms.weight.value=weight;
      s.ripple.material.uniforms.time.value=39*u;
      if(!s.group.visible)continue;
      for(let k=0;k<s.points.count;k++){
        const v=(u*1.45+k*.754877666)%1;
        const y=v*(.55+2.13*growing);
        const angle=(i?-1:1)*(v*7.6+u*8.6+Math.PI*(k%3)*2/3+.45*Math.sin(44*k));
        const radius=.315+.149*Math.sin(123*k)+.21*(1-v)**4+.086*Math.sin(4*y);
        s.points.setXYZ(k,radius*Math.cos(angle),y,radius*Math.sin(angle));
      }
      s.points.needsUpdate=true;
    }
  };
}
