// src/athlete.js
import {royalRole} from "./royal-card.js";
import {royalKit} from "./regalia.js";
import {studio} from "./ultra.js";
import {tailoring,complexion,beard} from "./ringside-detail.js";
import {chadKit,chadFace,mondoKit,maskLayer,dalePortrait} from "./reference-kit.js";
import {printKit,embroidery} from "./fight-kit.js";
import { clawInk } from "./claw-gear.js";
import {sportswear,perspiration} from "./sportswear.js";
import { textile } from "./textile.js";
import {bindFace,expressionUniforms,facialShape} from "./face-rig.js";
import { faceLayer, faceUniforms } from "./closeup.js";
import {fitHairContacts} from "./filaments.js";
import { contour } from "./anatomy.js";
import { fighters,balance } from "./league.js";
import { Color,Box3, Float32BufferAttribute, Matrix4, Vector2, Vector3, Vector4 } from "three";

const clamp = (n, a = 0, b = 1) => Math.min(b, Math.max(a, n));
const sleeve = /UpperArm|Forearm/;
const fingers = /Hand|Thumb|Index|Middle|Ring|Little/;
const endSegment = { UpperArm: "Forearm", Forearm: "Hand", Thigh: "Shin", Shin: "Foot" };

export function exertion(f) {
  const cap =
    balance.stamina.baseCap +
    (f.stats?.stamina ?? 50) * balance.stamina.statScale;
  return clamp(
    0.07 +
      0.34 * clamp(1 - f.stamina / cap) +
      0.28 * clamp((f.distance ?? 0) / 75) +
      0.3 * clamp((100 - f.hp) / 60),
  );
}

// Shape the existing skinned surface in bind space. Joint centers and the source face stay put.
export function bindAthlete(mesh, physics, build, original, id, creation, reference) {
  if (mesh.material.name !== "skin-and-ring-gear") return null;
  const g = mesh.geometry,
    positions = g.getAttribute("position"),
    joints = g.getAttribute("skinIndex"),
    weights = g.getAttribute("skinWeight");
  if (!joints || !weights) return null;
  const bones = mesh.skeleton.bones;
  const toMesh = new Matrix4().copy(mesh.matrixWorld).invert();
  const center = (b) => b.getWorldPosition(new Vector3()).applyMatrix4(toMesh);
  const frames = bones.map((b) => {
    const part = b.name.match(/^(left|right)(UpperArm|Forearm|Thigh|Shin)$/);
    if (!part) return null;
    const end = bones.find(
      (other) => other.name === part[1] + endSegment[part[2]],
    );
    if (!end) return null;
    const origin = center(b),
      axis = center(end).sub(origin),
      length = axis.length();
    return length > 0.001
      ? { origin, axis: axis.normalize(), length, part: part[2] }
      : null;
  });
  // Read shirt and elbow depth in the existing bind pass. The chest
  // joint is inside the rib cage and moves independently of the abdomen.
  const sternum = bones.find(b=>b.name==="chest");
  const chestZ = sternum ? center(sternum).z : 0;
  let chestDepth = 0, elbowDepth = 0;
  const hips = frames.filter(frame => frame?.part === "Thigh");
  const middle = hips.length === 2 ? (hips[0].origin.x + hips[1].origin.x) / 2 : 0;
  const sockets = new Box3(), uv = g.attributes.uv;
  const head = new Box3(),
    point = new Vector3(),
    radial = new Vector3(),
    offset = new Vector3();
  const limb = new Float32Array(positions.count*4);
  const kit = new Float32Array(positions.count);
  const skin = new Float32Array(positions.count * 3);
  const flex = new Float32Array(positions.count * 3);
  const shape = clamp(
    0.55 +
      (physics.muscleStrength - 0.75) * 1.5 +
      (build === "powerhouse" ? 0.24 : build === "flyer" ? -0.14 : 0),
    0.35,
    1.15,
  );
  for (let i = 0; i < positions.count; i++) {
    point.fromBufferAttribute(positions, i);
    offset.set(0, 0, 0);
    let thigh = false;
    for (let j = 0; j < 4; j++) {
      const w = weights.getComponent(i, j);
      if (w <= 0) continue;
      const index = joints.getComponent(i, j),
        name = bones[index].name;
      const group=/UpperArm/.test(name)?0:/Forearm/.test(name)?1:/Thigh/.test(name)?2:
        ["chest","abdomen","pelvis"].includes(name)?3:-1;
      if(group>=0)limb[i*4+group]+=w;
      if (/Thigh|Shin|UpperArm/.test(name) || ["chest","abdomen","pelvis"].includes(name))kit[i]+=w;
      if (name === "chest" && w > .5) chestDepth=Math.max(chestDepth,point.z-chestZ);
      if (name === "head") {
        skin[i * 3] += w;
        if (w > 0.65) head.expandByPoint(point);
        // Archive eyeballs are separate geometry with a zero UV island.
        if (w > .99 && uv && uv.getX(i) === 0 && uv.getY(i) === 0) {
          skin[i*3] = 2;
          // Remove the baked black pupil from the clone. Three multiplies
          // vertex colour *after* the face fragment, hiding the live iris.
          g.attributes.color?.setXYZ(i, 1, 1, 1);
          if (point.x > 0) sockets.expandByPoint(point);
        }
      } else if (fingers.test(name)) skin[i * 3] += w * 0.92;
      else if (sleeve.test(name) || /Thigh|Shin/.test(name) ||
        name === "chest" || name === "abdomen" || name === "pelvis")
        skin[i * 3 + 1] += w;
      const frame = frames[index];
      if (!frame) continue;
      if (frame.part === "Thigh") thigh = true;
      radial.subVectors(point, frame.origin);
      const along = radial.dot(frame.axis),
        t = clamp(along / frame.length);
      radial.addScaledVector(frame.axis, -along);
      if((frame.part==="Forearm"||frame.part==="UpperArm") && w>.5){
        const end=frame.part==="UpperArm"?frame.length:0;
        if(Math.abs(along-end)<.045)
          elbowDepth=Math.max(elbowDepth,frame.origin.z+frame.axis.z*end-point.z);
      }
      offset.addScaledVector(
        radial,
        w * shape * contour(frame.part, t, radial.z >= 0),
      );
    }
    // Keep the separation in the original topology. Isotropic muscle gain
    // can push the inner seam through its counterpart on a narrow stance.
    if (thigh && original) {
      const x = original.getX(i) - middle;
      const extra = point.x - middle + offset.x - x;
      if (x * extra < 0) {
        const allowance = Math.abs(x) * 0.44;
        const fitted = allowance * Math.tanh(extra / allowance);
        offset.x *= Math.min(1, Math.abs(fitted / extra));
        point.x = middle + x + fitted - offset.x;
        positions.setX(i, point.x);
      }
    }
    if (offset.lengthSq() > 0)
      positions.setXYZ(
        i,
        point.x + offset.x,
        point.y + offset.y,
        point.z + offset.z,
      );
    flex.set([offset.x * 0.5, offset.y * 0.5, offset.z * 0.5], i * 3);
  }
  // Cheek coordinates are normalized separately on every original head, including shorter rigs.
  const size = head.getSize(new Vector3()),
    mid = head.getCenter(new Vector3());
  for (let i = 0; i < positions.count && size.x > 0 && size.y > 0; i++) {
    if (!skin[i * 3]) continue;
    point.fromBufferAttribute(positions, i);
    const x = (point.x - mid.x) / size.x,
      y = (point.y - head.min.y) / size.y,
      z = (point.z - head.min.z) / size.z;
    const cheek = clamp(
      1 - ((Math.abs(x) - 0.35) / 0.19) ** 2 - ((y - 0.47) / 0.17) ** 2,
    );
    skin[i * 3 + 2] = Math.sign(x) * cheek * clamp((z - 0.4) * 4) * skin[i * 3];
  }
  positions.needsUpdate = true;
  g.setAttribute("limbWeight",new Float32BufferAttribute(limb,4));
  g.setAttribute("kitWeight",new Float32BufferAttribute(kit,1));
  g.setAttribute("athleteSurface", new Float32BufferAttribute(skin, 3));
  const canFlex = !g.morphAttributes.position?.length;
  if (canFlex) {
    g.morphTargetsRelative = true;
    g.morphAttributes.position = [new Float32BufferAttribute(flex, 3)];
    mesh.updateMorphTargets();
  }
  g.computeVertexNormals();
  g.computeBoundingSphere();
  g.computeBoundingBox();
  const { iris, look, brow } = faceUniforms(id);
  const jaw = { value: 0 };
  const eyeCenter = sockets.getCenter(new Vector3());
  const face=bindFace(g,eyeCenter);
  const lip=new Vector3(face.fit?.y??0,face.fit?.z??0,face.fit?.unit??0);
  const time={value:0},modern={value:0},firstBell={value:0};
  const contact={value:Array.from({length:7},()=>new Vector3(0,-50,0))};
  const overlap={value:false};
  const bruises={value:new Vector4()},headInjury={value:new Vector2()};
  const wet = { value: 0 }, fabric={value:0},
    wear = { value: new Vector2() },fresh={value:new Vector2()};
  const number=Math.max(0,Object.keys(fighters).indexOf(id));
  const mondo=id==="mondo" && !creation;
  const chad=id==="chad" && !creation;
  const finish={value:new Vector4(1,.85,0,0)};
  const grooming={value:new Vector4(creation?0:({dale:1,mondo:.68,chad:.31,dale_young:.59})[id]??0,1,0,+chad)};
  const photo=(chad || id==="dale") && !!reference;
  const regalia=royalRole(creation);
  if(regalia==="king"){grooming.value.x=.53;iris.value.set(0x573424);}
  if(regalia==="queen")iris.value.set(0x345044);
  let print;
  mesh.material.addEventListener("dispose",()=>print?.dispose());
  mesh.material.onBeforeCompile = (shader, renderer, outer=false) => {
    const compress=!outer&&!!g.attributes.kitCompression;
    print??=printKit(id,creation,fighters[id]??fighters.chad,number);
    if(photo)shader.uniforms.frReference={value:reference};
    shader.uniforms.frRegalia={value:regalia==="king"?1:regalia==="queen"?2:0};
    shader.uniforms.frFinish=finish;
    shader.uniforms.frGroom=grooming;
    shader.uniforms.frPrint={value:print};
    shader.uniforms.frLayout={value:number};
    const palette=fighters[id]?.palette??fighters.chad.palette;
    shader.uniforms.frTeam={value:new Color(creation?.color??palette.primary)};
    shader.uniforms.frTrim={value:new Color(creation?.trim??palette.emissive)};
    shader.uniforms.frTime=time;
    shader.uniforms.frModern=modern;
    shader.uniforms.frFirstBell=firstBell;
    shader.uniforms.frContact=contact;
    shader.uniforms.frOverlap=overlap;
    shader.uniforms.frWet = wet;
    shader.uniforms.frFabric = fabric;
    shader.uniforms.frBruises = bruises;
    shader.uniforms.frHeadInjury = headInjury;
    shader.uniforms.frHeight = {value:g.boundingBox.max.y};
    shader.uniforms.frEyeCenter = { value: eyeCenter };
    shader.uniforms.frIris = iris;
    shader.uniforms.frBrow = brow;
    shader.uniforms.frMouth=face.mouth;
    shader.uniforms.frEyes=face.eyes;
    shader.uniforms.frLip={value:lip};
    shader.uniforms.frJaw = jaw;
    shader.uniforms.frLook = look;
    shader.uniforms.frWear = wear;
    shader.uniforms.frFresh = fresh;
    shader.vertexShader = (compress?"attribute vec3 kitCompression;\n":"")+expressionUniforms+"\n"+shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nuniform vec3 frContact[7]; uniform bool frOverlap; uniform float frFirstBell; uniform vec2 frWear; varying float frShade; attribute vec4 limbWeight; varying vec4 frLimb; attribute float kitWeight; varying float frKit; attribute vec3 athleteSurface; uniform float frJaw; uniform vec3 frEyeCenter; varying vec3 frMask; varying vec3 frLocal;",
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        frLimb=limbWeight; frKit=kitWeight; frMask=athleteSurface; frLocal=position;
        float lowerFace = smoothstep(.045,.09,frEyeCenter.y-position.y)
          * smoothstep(-.067,-.011,position.z-frEyeCenter.z)*(1.-smoothstep(.17,.24,frEyeCenter.y-position.y))*min(1.,frMask.x);
        // A moving lip seam already supplies most of the opening. Avoid
        // sliding the whole upper lip down over the fixed teeth on exertion.
        lowerFace*=1.-.8*smoothstep(.02,.45,frMouth.z);
        transformed.y -= .015 * lowerFace * frJaw;
        transformed.z -= .005 * lowerFace * frJaw;
        ${facialShape}
        float cheekSide = frMask.z < 0. ? frWear.x : frWear.y;
        transformed.x += frMask.z*.0072*frFirstBell*smoothstep(.21,.91,cheekSide);
        transformed.z += abs(frMask.z)*.005*frFirstBell*smoothstep(.21,.91,cheekSide);`,
      )
      .replace("#include <skinning_vertex>",`#include <skinning_vertex>
        ${compress?"transformed+=kitCompression;":""}`)
      .replace("#include <project_vertex>",`#include <project_vertex>
        // Soft occlusion from the other posed body. Evaluate after skinning
        // so a gripping hand casts its shade where the wrist really landed.
        frShade=0.;
        if(frOverlap) {
          vec3 frWorld=(modelMatrix*vec4(transformed,1.)).xyz;
          for(int i=0;i<7;i++) {
            vec3 delta=frWorld-frContact[i];
            float radius=i<2?.29:i<4?.32:i==4?.36:.48;
            float shade=1.-smoothstep(radius*radius*.09,radius*radius,dot(delta,delta));
            frShade=max(frShade,shade*(i<4?.31:.41));
          }
        }`);
    if(photo)shader.fragmentShader="uniform sampler2D frReference;\n"+shader.fragmentShader;
    shader.fragmentShader = expressionUniforms+"\n"+shader.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec4 frLimb; uniform vec4 frFinish,frGroom; uniform float frRegalia; varying float frShade; uniform vec3 frTeam,frTrim; uniform sampler2D frPrint; uniform float frLayout; uniform float frTime,frModern,frFirstBell; varying float frKit; uniform vec3 frIris; uniform vec2 frBrow; uniform vec3 frEyeCenter; uniform vec2 frLook; uniform float frWet,frHeight,frFabric; uniform vec4 frBruises; uniform vec2 frWear,frFresh,frHeadInjury; varying vec3 frMask; varying vec3 frLocal;",
      )
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
        vec3 atlas=diffuseColor.rgb;
        float warm=smoothstep(.04,.22,(atlas.r-atlas.b)/max(.045,atlas.r)) *
          smoothstep(.025,.13,(atlas.r-atlas.g)/max(.045,atlas.r));
        float skin=clamp(frMask.x+frMask.y*warm,0.,1.);
        vec3 cell=floor(frLocal*195.);
        float grain=fract(dot(fract(cell*.1031),fract(cell.yzx*.0973)+19.19));
        float detail=1.-smoothstep(.55,1.8,length(fwidth(frLocal))*195.);
        vec3 drop=fract(frLocal*195.)-.5;
        float bead = smoothstep(.66,.95,grain)*detail*(1.-smoothstep(.08,.29,dot(drop,drop)));
        ${sportswear}
        ${embroidery}
        ${mondo?mondoKit:chad?chadKit:""}
        ${photo && !chad?dalePortrait:""}
        ${royalKit}
        ${tailoring}
        ${textile}
        ${perspiration}
        ${id==="holly_claw"?clawInk:""}
        // Fine sweat beads break up highlights while distant pixels use smooth skin.
        float frSkinEdge=pow(max(0.,1.-abs(dot(normalize(vViewPosition),normalize(vNormal)))),3.);
        diffuseColor.rgb += skin*frSkinEdge*(.011+.031*frWet)*vec3(1.,.72,.53);
        diffuseColor.rgb *= 1.+skin*(grain-.5)*.049*detail;
        // Fine and broad skin variation with independent frequency filtering.
        // Local coordinates keep it attached to the deforming mesh.
        float dermisFade=1.-smoothstep(.38,1.35,length(fwidth(frLocal))*86.);
        vec3 dermisCell=floor(frLocal*86.);
        float dermisGrain=fract(dot(fract(dermisCell*.1217),fract(dermisCell.zxy*.0913)+11.73));
        float dermisMix=frModern*skin*dermisFade*(dermisGrain-.5);
        diffuseColor.rgb*=1.+dermisMix*vec3(.062,.041,.033);
        float toneFade=1.-smoothstep(.50,1.75,length(fwidth(frLocal))*24.);
        float skinTone=sin(frLocal.x*24.+sin(frLocal.y*18.))*sin(frLocal.z*21.-frLocal.y*13.);
        diffuseColor.rgb*=1.+frModern*skin*toneFade*skinTone*vec3(.035,.022,.018);
        ${photo && chad?chadFace:""}
        ${complexion}
        ${beard}
        ${faceLayer}
        ${mondo?maskLayer:""}
        diffuseColor.rgb *= 1.-frShade*vec3(.90,.98,1.);
        float flush=abs(frMask.z)*frWet*frFirstBell;
        diffuseColor.rgb *= vec3(1.+.043*flush,1.-.109*flush,1.-.142*flush);
      `,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
        float seamDetail=1.-smoothstep(.4,1.55,length(fwidth(frLocal))*118.);
        float clothGrain=sin(frLocal.x*118.)*sin(frLocal.y*122.+frLocal.z*36.);
        roughnessFactor=mix(roughnessFactor,.87-.16*frWet+.045*frModern*seamDetail*clothGrain,clothCover);
        roughnessFactor=mix(roughnessFactor,clamp(.68-frOil-frWet*(.21+.22*bead),.27,.86),skin);
        // Filter skin microfacet breakup by the existing screen-space detail mask.
        roughnessFactor=clamp(roughnessFactor+frModern*skin*detail*(grain-.5)*.055+dermisMix*.038,.12,1.);
        roughnessFactor=mix(roughnessFactor,.18,max(film,max(wetEye,.69*stainWet)));
      `,
      )
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
        // Submillimetre fabric relief follows the deformed surface without
        // another mesh or normal-map download. Distant weave is filtered out.
        vec3 clothDx=dFdx(-vViewPosition),clothDy=dFdy(-vViewPosition);
        vec3 clothR1=cross(clothDy,normal),clothR2=cross(normal,clothDx);
        float clothDet=dot(clothDx,clothR1);
        float surfaceRelief=reliefGain+clothRelief+frInk*.00075+frTrimMask*.00051+film*.00045+skin*frWet*bead*.00011+dermisMix*.00018+frModern*clothCover*seamDetail*clothGrain*.00013;
        if(abs(clothDet)>.0000000001)
          normal=normalize(abs(clothDet)*normal-sign(clothDet)*
            (dFdx(surfaceRelief)*clothR1+dFdy(surfaceRelief)*clothR2));
        `,
      )
      .replace("#include <opaque_fragment>",`
        // Soft warm return from the mat below the jaw and arms. The wet
        // highlight follows the viewing angle and fades at grip contacts.
        float returnLight=max(0.,dot(normal,mat3(viewMatrix)*vec3(0.,-1.,0.)));
        float edgeGlow=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
        vec3 bounce=diffuseColor.rgb*vec3(.175,.113,.083)*returnLight;
        vec3 frCoolEdge=vec3(.047,.062,.078)*edgeGlow*(.32+frWet*.68);
        // A narrow, warm falloff at the light boundary softens exposed
        // skin. Corneas and opaque costumes retain their own response.
        vec3 frScatter=vec3(0.);
        #if NUM_DIR_LIGHTS > 0
          float frKey=dot(normal,directionalLights[0].direction);
          float frWrap=1.-smoothstep(.0,.47,abs(frKey+.06));
          frScatter=directionalLights[0].color*diffuseColor.rgb*vec3(.019,.006,.003)*frWrap*frModern;
        #endif
        float frDermis=skin*(1.-smoothstep(1.25,1.56,frMask.x));
        outgoingLight+=(bounce+frCoolEdge+frScatter)*frDermis*(1.-frShade);
        #include <opaque_fragment>`
      );
  };
  mesh.material.customProgramCacheKey = () => "frwf-athlete-23-"+(g.attributes.kitCompression?"fit-":"")+(mondo?"mondo":photo?id+"-photo":chad?"chad":id==="holly_claw"?"claw":"base");
  return { mesh, chestDepth, elbowDepth, finish, grooming, canFlex, wet, time, modern, firstBell, contact, overlap, wear, fresh, fabric, bruises, headInjury, iris, look, jaw, face, eyeCenter };
}
export function updateAthlete(surface, f, tension, blood, tick=0) {
  if (!surface) return;
  surface.time.value=tick/60;
  surface.wet.value = clamp(exertion(f)*studio.damp);
  surface.grooming.value.y=blood?studio.bleed:0;
  surface.grooming.value.z=clamp(tension);
  surface.fabric.value = clamp((f.fabric??0)*studio.distress);
  const d=f.damageMap;
  // Head contusions are not bleeding. The blood toggle still zeroes every
  // blood/wet-cut uniform, while accumulated non-blood injury stays visible.
  surface.headInjury?.value.set(clamp(d?.head?.[0]??0),clamp(d?.head?.[1]??0));
  surface.bruises.value.set(d?.body?.[0]??0,d?.body?.[1]??0,d?.leg?.[0]??0,d?.leg?.[1]??0);
  surface.wear.value.set(
    blood ? (f.wear?.[0] ?? 0) : 0,
    blood ? (f.wear?.[1] ?? 0) : 0,
  );
  const reaction=f.reaction,age=tick-(reaction?.t??-Infinity);
  const recent=blood && reaction?.zone==="head" && age>=0?Math.exp(-age/330):0;
  if(blood && d?.fresh)surface.fresh.value.set(...d.fresh.map(t=>Math.exp(-Math.max(0,tick-t)/330)));
  else surface.fresh.value.set(reaction?.side<0?recent:0,reaction?.side>=0?recent:0);
  if (surface.canFlex) surface.mesh.morphTargetInfluences[0] = clamp(tension*studio.definition);
}

// Keep one set of joint uniforms per material. With four fighters, prefer
// the committed partner, then the nearest active body on the same floor.
export function shadeContact(actors,m) {
  // All poses and deck offsets have been finalized before shadeContact.
  // Hair and separate material uniforms read the same bone world positions.
  // Sample once within this draw; never reuse across frames or a rewind.
  const sampled=actors.length>2 || actors.some(actor=>actor.surfaces.length>1 || actor.hairMotion?.long)
    ?new Map():null;
  const readWorld=sampled?(bone,target)=>{
    const previous=sampled.get(bone);
    if(previous)target.copy(previous);
    else{bone.getWorldPosition(target);sampled.set(bone,target);}
  }:(bone,target)=>bone.getWorldPosition(target);
  for(const [i,actor] of actors.entries()) {
    const f=m.players[i];
    let best=2.95,partner;
    if(f && !f.eliminated)for(const p of m.players) {
      if(p===f || p.eliminated || p.outside!==f.outside)continue;
      const d=Math.hypot(p.x-f.x,p.z-f.z);
      if(d>=2.95 || d>=best && p.slot!==f.target)continue;
      best=d;
      partner=actors[p.slot];
      if(p.slot===f.target)break;
    }
    fitHairContacts(actor,partner,readWorld);
    for(const surface of actor.surfaces) {
      surface.overlap.value=m.version>=31 && !!partner;
      if(!surface.overlap.value)continue;
      const points=surface.contact.value;
      for(const [index,c] of partner.contacts.entries()) {
        readWorld(c.arm.tip,points[index]);
        readWorld(c.leg.tip,points[index+2]);
      }
      readWorld(partner.bones.head,points[4]);
      readWorld(partner.bones.chest,points[5]);
      readWorld(partner.bones.pelvis,points[6]);
    }
  }
}
