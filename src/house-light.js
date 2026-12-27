// src/house-light.js
import {directLights} from "./arena-light.js";
import * as T from "three";
import {crowdHeat} from "./crowd.js";
import {sustainedAtmosphere} from "./crowd-life.js";
import {selectImpactWash} from "./impact-presentation.js";

// Two tapered haze volumes and a single shared field of moving dust.
// Both use the match clock, so pausing and scrubbing preserve the lighting.
export function houseLight(scene){
  const group=new T.Group(), cones=[];
  const down=new T.Vector3(0,-1,0), delta=new T.Vector3();
  const shape=new T.CylinderGeometry(.09,1.42,1,32,1,true);
  shape.translate(0,-.5,0);
  for(const side of [-1,1]){
    const material=new T.ShaderMaterial({
      transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      uniforms:{tint:{value:new T.Color()},glow:{value:.08}},
      vertexShader:`varying vec2 v;
        varying vec3 viewNormal,eye;
        void main(){
          v=uv;
          vec4 p=modelViewMatrix*vec4(position,1.);
          eye=-p.xyz;
          viewNormal=normalMatrix*normal;
          gl_Position=projectionMatrix*p;
        }`,
      fragmentShader:`varying vec2 v; varying vec3 viewNormal,eye;
        uniform vec3 tint; uniform float glow;
        void main(){
          // Scattered light falls off with the chord through the haze.
          // Feather tangent views so the beam has no hard silhouette.
          float chord=max(0.,dot(normalize(viewNormal),normalize(eye)));
          float fade=smoothstep(.0,.8,v.y)*(.25+.75*v.y);
          float ray=.86+.09*sin(v.x*87.9646)+.05*sin(v.x*144.513);
          gl_FragColor=vec4(tint,glow*fade*ray*chord*chord);
        }`
    });
    const cone=new T.Mesh(shape,material);
    cones.push({cone,side});group.add(cone);
  }
  const dust=new T.BufferGeometry(), points=[];
  for(let i=0;i<480;i++){
    const n=k=>Math.abs(Math.sin(k*134.1+i*87.63)*43758.55)%1;
    points.push((n(1)-.5)*17,n(2)*5.6,n(3)*10-8);
  }
  dust.setAttribute("position",new T.Float32BufferAttribute(points,3));
  const haze=new T.Points(dust,new T.PointsMaterial({color:0xffe0ac,size:.016,transparent:true,
    blending:T.AdditiveBlending,opacity:.32,depthWrite:false}));
  group.add(haze);scene.add(group);
  const fill=new T.PointLight(0xffdbb2,0,8,2);
  group.add(fill);
  // A pair of moving practicals washes the terraces independently of
  // the neutral ring key. No additional shadow maps or strobing.
  const banks=[new T.PointLight(0x358ccc,0,8),new T.PointLight(0xff663a,0,8)];
  group.add(...banks);
  return (arena,m,venue,tabletop)=>{
    group.visible=!tabletop && arena.quality!=="performance" && arena.renderer.shadowMap.enabled;

    const time=arena.minimizeMotion.matches?0:m.tick/60;
    const heat=arena.minimizeMotion.matches?0:crowdHeat(m.events,m.tick)/100;
    const wash=m.version>=39 && group.visible && arena.quality!=="performance" && !arena.minimizeMotion.matches
      ?selectImpactWash(m.events,m.tick,m.players):null;
    const beat=m.version<39 && time>0
      ?m.events.findLast(e=>e.t<=m.tick && (e.deck || e.type==="break" || e.type==="throw" || e.type==="dive-hit")):null;
    const lift=wash?.surface?wash.amount*.67:beat?Math.exp(-Math.max(0,m.tick-beat.t)/25):0;
    if(!tabletop)directLights(arena,m,venue,fill,heat,lift,wash);
    if(!group.visible)return;
    const tension=sustainedAtmosphere(m,arena.minimizeMotion.matches);
    // The existing practicals carry quiet tension without pulsing the key.
    // A resolved impact takes priority over this small sustained fill bias.
    const sustained=(tension?.amount??0)*(1-Math.min(1,Math.max(0,wash?.amount??0)));
    if(tension && sustained>0){
      fill.position.lerp(delta.set(tension.x,fill.position.y,tension.z+1.2),.22*sustained);
      fill.intensity+=1.2*sustained;
    }
    for(const [i,bank] of banks.entries()){
      const side=i?1:-1;
      bank.position.set(side*(venue.x+3.65),3.4,4.6*Math.sin(time*.39+side));
      bank.intensity=11+5*Math.sin(time*.77+side)+heat*8+lift*6+2.1*sustained;
    }
    for(const {cone,side} of cones){
      cone.position.set(side*3.96,4.05,-venue.z-5.92);
      delta.set(side*(1.7+1.14*Math.sin(time*.31+side)),.15,-.8+Math.cos(time*.27)).sub(cone.position);
      cone.scale.y=delta.length();
      cone.quaternion.setFromUnitVectors(down,delta.normalize());
      const u=cone.material.uniforms;
      u.tint.value.copy(side<0?arena.key.color:arena.rim.color);
      u.glow.value=.085+.045*heat+.025*lift+.012*sustained;
    }
    haze.position.set(.24*Math.sin(time*.35),.19*Math.sin(time*.6),.4*Math.cos(time*.18));

  };
}
