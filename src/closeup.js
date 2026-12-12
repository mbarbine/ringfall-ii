// src/closeup.js
import { Color, Vector2 } from "three";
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
      float pixel = max(.53, length(fwidth(face))*.40);
      float pores = fract(sin(dot(floor(face*1.9), vec2(24.3,71.5)))*438.32);
      float broken = sin(face.x*.53 + sin(face.y*.57))*sin(face.y*.77+face.x*.18);
      float rim = length((e-vec2(3.,6.))/vec2(21.,13.));
      float bruise = (1.-smoothstep(.25,1.35,rim+.094*broken)) * smoothstep(.09,.76,wear);
      diffuseColor.rgb *= mix(vec3(1.),vec3(.78,.39,.48),bruise);
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.08,.028,.04),
        bruise*.33*(.96+.04*broken));
      float rel = side < 0. ? .62 : -.23;
      vec2 cutAt = e-vec2(13.+3.*rel,-11.+4.*rel);
      float jag = sin(e.x*1.2)*.26 + sin(e.x*.45)*.49;
      float line = abs(cutAt.y+.25*cutAt.x+jag);
      float cut = (1.-smoothstep(.32,1.25+pixel,line)) *
        (1.-smoothstep(5.,10.,abs(cutAt.x))) * smoothstep(.46,.60,wear);
      float trail = abs(cutAt.x - 2. - 3.*sin(.092*cutAt.y) - .09*cutAt.y - broken*.44);
      float run = (1.-smoothstep(.34,1.42+pixel,trail)) * smoothstep(-.9,1.,cutAt.y)
        * (1.-smoothstep(0.,1.,cutAt.y-82.*max(0.,wear-.5))) * smoothstep(.5,.68,wear);
      float stain = max(cut,run);
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.185,.004,.006)*(.83+.28*pores),stain);
      wetEye = .79 * stain;
      if (abs(e.x) < 20. && abs(e.y) < 18.) {
        float blink = min(1.,frLook.y+.32*bruise);
        float arch = max(0.,1.-e.x*e.x/164.);
        float lid = e.y + .065*e.x - .85;
        float slit = (1.-blink)*arch*4.8;
        float eye = (1.-smoothstep(-pixel,pixel,abs(lid)-slit))*smoothstep(0.,.23,arch)*(1.-blink);
        vec2 q = e-vec2(frLook.x*side,-.05);
        float r = length(q);
        float radial = .78+.2*sin(31.*atan(q.y,q.x)+.73*r);
        vec3 iris = frIris * (.44 + .58*smoothstep(-3.,4.,q.y)) * radial;
        iris *= .32 + .68*(1.-smoothstep(4.,5.8,r));
        iris = mix(vec3(.004,.004,.005),iris,smoothstep(1.8,2.8,r));
        vec3 globe = mix(iris,vec3(.72,.68,.59),smoothstep(5.,5.8,r));
        globe *= .52+.45*smoothstep(-4.,2.,lid);
        globe += vec3(.85)*exp(-1.45*dot(q-vec2(-side*1.5,-1.55),q-vec2(-side*1.5,-1.55)));
        float mask = 1.-smoothstep(1.3,4.2,pixel);
        float crease = (1.-smoothstep(.5,1.4+pixel,abs(lid+slit))) * arch;
        diffuseColor.rgb *= 1.-.66*crease*mask;
        diffuseColor.rgb = mix(diffuseColor.rgb,globe,eye*mask);
        wetEye = max(wetEye,eye*mask);
      }
    }
  #endif
`;

export function faceUniforms(id = "chad") {
  const visual = fighterVisual(id);
  return { iris: {value:new Color(visual.eyeColor)}, look:{value:new Vector2()} };
}
export function expression(surface, f, tick) {
  const t = (tick + 37*f.slot + f.id.length*11) % 221;
  const blink = Math.exp(-((t - 60)**2)/6);
  const since = f.reaction?.zone === "head" ? tick - f.reaction.t : Infinity;
  const wince = since>=0 && since<20 ? Math.sin(Math.PI * (since/20)**.58)**2 : 0;
  const fatigue = f.mode==="out" ? 1 : ["down","covered"].includes(f.mode) ? .53 : 0;
  surface.look.value.set(.82*Math.sin(tick*.029+f.slot),Math.max(blink,wince,fatigue));
}

export function groom(mesh, id) {
  const visual = fighterVisual(id);
  mesh.material.color.set(visual.hairColor).lerp(new Color(0xa69c91), .65);
  mesh.material.roughness = .61;
  const sway = { value: new Vector2() };
  mesh.geometry.computeBoundingBox();
  const {max,min} = mesh.geometry.boundingBox;
  mesh.material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { frSway:sway, frCrown:{value:max.y}, frLength:{value:max.y-min.y} });
    shader.vertexShader = "uniform vec2 frSway; uniform float frCrown, frLength;\n" +
      shader.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
        float freeEnd = smoothstep(.16,.56,frCrown-position.y);
        transformed.xz += frSway * freeEnd * min(1.,frLength*2.);
      `);
    shader.fragmentShader = shader.fragmentShader.replace("#include <map_fragment>", `#include <map_fragment>
      #ifdef USE_MAP
        float comb = vMapUv.x*1050.+2.2*sin(vMapUv.y*28.+vMapUv.x*31.);
        float strand = sin(comb)*.11+sin(comb*2.21)*.08;
        diffuseColor.rgb *= 1.+strand*(1.-smoothstep(.7,3.,fwidth(comb)));
      #endif`);
  };
  mesh.material.customProgramCacheKey=()=>"frwf-strands-2";
  return sway;
}
