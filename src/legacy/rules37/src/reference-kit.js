// src/reference-kit.js
// Match the archive portraits without modifying the source meshes or UVs.
import {Color, Float32BufferAttribute, Mesh, MeshStandardMaterial, SphereGeometry, Vector3} from "three";

// A single cloth shell with gathered seams and a striped fold over the brow.
// The fitted eye line anchors the wrap, including during inverted releases.
export function fitMondoWrap(root,head,surface,gear) {
  const cloth=new SphereGeometry(1,64,40,0,Math.PI*2,0,1.84);
  const p=cloth.attributes.position,colors=new Float32Array(p.count*3);
  const dye=["#ffd448","#f28d21","#ad232b","#0c6754","#f5ecce","#f8c532","#f8e9ca","#e15327","#0c6c61"].map(c=>new Color(c));
  const color=new Color();
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const t=1-y+.105*x+.047*Math.sin(5*z+3*x);
    const fold=Math.sin(t*39+3*x)*.0023+Math.cos(t*72-2*z)*.0009;
    const hem=Math.max(0,1-Math.abs(y+.18)*15);
    const radius=fold+hem*.004;
    p.setXYZ(i,x*(.109+radius),.052+y*.087+.008*x+.004*x*z,.045+z*(.13+radius));
    const index=Math.min(dye.length-1,Math.max(0,Math.floor(t*6.7)));
    color.copy(dye[index]).multiplyScalar(.89+53*fold).toArray(colors,i*3);
  }
  cloth.setAttribute("color",new Float32BufferAttribute(colors,3));
  cloth.computeVertexNormals();
  const cap=new Mesh(cloth,new MeshStandardMaterial({vertexColors:true,roughness:.94}));
  cap.name="Mondo · folded head wrap";
  cap.castShadow=cap.receiveShadow=true;
  const eye=surface.eyeCenter;
  cap.position.copy(surface.mesh.localToWorld(new Vector3(0,eye.y,0)));
  cap.scale.copy(surface.mesh.getWorldScale(new Vector3()));
  root.add(cap);
  head.attach(cap);
  gear.push(cap);
}

// The leather follows the face, not a rigid plane in front of it. Leave the
// eye sockets, mouth and beard open and bind the edge stitching to the cut.
export const maskLayer=`
  if(frMask.x>.66 && frMask.x<1.45 && frLocal.z>.01) {
    vec2 q=vec2(abs(frLocal.x),frLocal.y-frEyeCenter.y);
    float hole=length(vec2((q.x-.032)/.026,(q.y-.17*(q.x-.032))/.015));
    float mouth=length(vec2(q.x/.044,(q.y+.079)/.038));
    float cutout=min(hole,mouth);
    float hem=min(q.y+.11-.55*q.x,.058-q.y);
    float leather=smoothstep(.94,1.08,cutout)*smoothstep(-.002,.002,hem);
    float piping=1.-smoothstep(.055,.21,abs(cutout-1.13));
    float lace=step(.13,sin(q.x*1300.+q.y*940.));
    vec3 green=vec3(.006,.102,.062)*(.84+.22*grain);
    vec3 trim=vec3(.91,.67,.30)*(.72+.25*lace);
    float crest=1.-smoothstep(.002,.004,abs(q.y-.013-.31*q.x));
    diffuseColor.rgb=mix(diffuseColor.rgb,mix(green,trim,max(piping,crest)),leather);
    skin*=1.-leather;
  }
`;

// Use the original mushroom artwork. Expand the dye around it over the
// shoulders and sleeves. Bright yellows must never be classified as skin.
export const mondoKit=`
  float topMask=smoothstep(.493,.55,panel.y)*(1.-smoothstep(.85,.876,panel.y))
    *smoothstep(.18,.71,frKit);
  float neckGap=smoothstep(.754,.851,panel.y)*(1.-smoothstep(.044,.071,abs(panel.x)));
  topMask*=1.-neckGap;
  float dyeX=abs(panel.x)+.43*(.77-panel.y)+.009*sin(panel.y*86.+panel.x*62.)
     +.005*sin(panel.z*140.+panel.y*210.)+.004*(grain-.5);
  vec3 dye=mix(vec3(.017,.025,.012),vec3(.97,.71,.018),smoothstep(.103,.115,dyeX));
  dye=mix(dye,vec3(.92,.21,.013),smoothstep(.142,.158,dyeX));
  dye=mix(dye,vec3(.68,.025,.065),smoothstep(.164,.18,dyeX));
  dye=mix(dye,vec3(.036,.45,.43),smoothstep(.191,.213,dyeX));
  float emblem=smoothstep(.02,.05,panel.z)*(1.-smoothstep(.055,.081,abs(panel.x)))
    *smoothstep(.554,.59,panel.y)*(1.-smoothstep(.755,.799,panel.y));
  diffuseColor.rgb=mix(diffuseColor.rgb,mix(dye,atlas,emblem),topMask);
  skin*=1.-topMask;
`;

export const chadKit=`
  float shirtMask=smoothstep(.50,.563,panel.y)*(1.-smoothstep(.84,.87,panel.y))
    *smoothstep(.26,.81,frKit);
  float sleeve=1.-smoothstep(.104,.125,abs(panel.x));
  vec3 bare=mix(atlas,vec3(.49,.23,.133),.29);
  vec3 vest=mix(vec3(.79,.75,.66),atlas,1.-smoothstep(.03,.18,warm));
  float neck=smoothstep(.777,.834,panel.y)*(1.-smoothstep(.023,.056,abs(panel.x)));
  vest=mix(vest,atlas,neck);
  diffuseColor.rgb=mix(diffuseColor.rgb,mix(bare,vest,sleeve),shirtMask);
  skin=mix(skin,1.-sleeve,shirtMask);
`;

// The photo's left and right pupils, nose and mouth define a small central
// projection. Feather before the jaw, ears, eyes and hairline. Keep the
// live eye meshes, eyelids and the separate match wear layer.
export const chadFace=`
  if(frMask.x>.72 && frMask.x<1.45 && frLocal.z>.102) {
    vec2 d=vec2(frLocal.x,frEyeCenter.y-frLocal.y);
    vec2 photo=vec2(.499+d.x*1.86,1.-(.078+d.y*2.30));
    vec3 portrait=texture2D(frReference,clamp(photo,vec2(.01),vec2(.99))).rgb;
    vec2 faceOval=vec2(d.x/.073,(d.y-.037)/.097);
    float fade=(1.-smoothstep(.61,1.,dot(faceOval,faceOval)))*smoothstep(-.034,-.014,d.y);
    fade*=smoothstep(.102,.139,frLocal.z);
    float socket=length(vec2((abs(d.x)-frEyeCenter.x)/.018,d.y/.008));
    fade*=smoothstep(.78,1.37,socket);
    vec3 tone=pow(max(portrait,vec3(.001)),vec3(.72))*vec3(.84,.9,.96);
    diffuseColor.rgb=mix(diffuseColor.rgb,tone,.77*fade);
  }
`;
