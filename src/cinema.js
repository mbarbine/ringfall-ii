// src/cinema.js
import * as T from "three";
import {studio} from "./ultra.js";
import {filmicGrade} from "./cinematic-quality.js";

const focusBones=["head","pelvis","rightFoot","leftFoot","rightHand","leftHand"];

// Resolve scene-linear highlights once, after depth-aware diffusion. The
// sharp interval spans both bodies, including the far end of a long throw.
export function cinemaLens(renderer,independent=false){
  const resolution=new T.Vector2();
  const gpu=renderer.getContext();
  const hdr=renderer.extensions.has("EXT_color_buffer_float");
  if(!hdr)return null;
  const counts=gpu.getInternalformatParameter(gpu.RENDERBUFFER,gpu.RGBA16F,gpu.SAMPLES);
  const samples=Math.max(0,...Array.from(counts??[]).filter(n=>n<=4));
  let film=null,filmDepth=false,disposed=false;
  const scene=new T.Scene(),ortho=new T.OrthographicCamera(-1,1,1,-1,0,1);
  const nearFar={value:new T.Vector2()},zone={value:new T.Vector2()};
  const grade={value:1},blur={value:1},glare={value:0},px={value:new T.Vector2()},meter={value:0};
  const sun={value:0},grain={value:0},vig={value:.23},clock={value:0};
  const pool={value:new T.Vector4()},worldFromClip={value:new T.Matrix4()};
  const bounds=new T.Box3(),center=new T.Vector3();
  const colour={value:null},depth={value:null};
  const material=new T.ShaderMaterial({
    uniforms:{pool,worldFromClip,nearFar,zone,grade,blur,glare,px,colour,depth,sun,grain,vig,clock,meter},
    depthWrite:false,depthTest:false,
    vertexShader:`varying vec2 v;
      void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`
      varying vec2 v;
      uniform sampler2D colour,depth;
      uniform vec2 nearFar,zone,px;
      uniform vec4 pool;
      uniform mat4 worldFromClip;
      uniform float grade,blur,glare,sun,grain,vig,clock;
      ${independent?"uniform float meter;":""}
      float rangeAt(vec2 uv){
        float f=nearFar.y,n=nearFar.x;
        return n*f/(f-texture2D(depth,uv).x*(f-n));
      }
      void main(){
        float centerDepth=zone.y, coc=0.;
        if(blur>0.){
          centerDepth=rangeAt(v);
          coc=smoothstep(zone.y+.36,zone.y+5.8,centerDepth)*blur;
        }
        vec3 c=texture2D(colour,v).rgb;
        if(coc>.12){
          // A subpixel halo does not need the same tap count as a large,
          // out-of-focus stand. All tiers use the same aperture spiral.
          const mat2 spiral=mat2(-.73737,.67549,-.67549,-.73737);
          int taps=coc<.85?4:coc<2.35?8:12;
          vec2 stepUV=px*min(8.,coc);
          float sum=1.;
          vec2 a=vec2(1.,.0);
          for(int i=0;i<12;i++){
            if(i>=taps) break;
            a=spiral*a;
            float radius=1.12*sqrt((float(i)+.5)/float(taps));
            vec2 uv=v+a*stepUV*radius;
            float sampleDepth=rangeAt(uv);
            // Keep nearby rails and fighter silhouettes out of a farther blur plane.
            float gap=max(0.,centerDepth-sampleDepth);
            float tolerance=max(.36,centerDepth*.11);
            float w=smoothstep(zone.y+.12,zone.y+.62,sampleDepth)*
              (1.-smoothstep(tolerance,2.3*tolerance,gap));
            if(w>.002){ c+=texture2D(colour,uv).rgb*w; sum+=w; }
          }
          c/=sum;
        }
        // Restrained optical halation from scene-linear HDR highlights, not a flash.
        if(glare>0.){
          vec2 d=px*clamp(4.*min(1./px.x,1./px.y)/720.,3.,8.);
          vec3 halo=vec3(0.);
          halo+=max(texture2D(colour,v+vec2(d.x,0.)).rgb-vec3(1.3),vec3(0.));
          halo+=max(texture2D(colour,v-vec2(d.x,0.)).rgb-vec3(1.3),vec3(0.));
          halo+=max(texture2D(colour,v+vec2(0.,d.y)).rgb-vec3(1.3),vec3(0.));
          halo+=max(texture2D(colour,v-vec2(0.,d.y)).rgb-vec3(1.3),vec3(0.));
          c+=min(halo*.25,vec3(2.))*glare*vec3(1.,.83,.73);
        }
        ${independent?`
        if(meter>0.){
          vec3 sampleSum=texture2D(colour,vec2(.28,.46)).rgb+
            texture2D(colour,vec2(.5,.46)).rgb+texture2D(colour,vec2(.72,.46)).rgb;
          c*=clamp(1.105-.137*dot(sampleSum,vec3(.2126,.7152,.0722)),.89,1.075);
        }`:""}
        // Warm highlights roll into cooler shadows. Keep the mat neutral.
        float luma=dot(c,vec3(.2126,.7152,.0722));
        vec3 shoulder=mix(vec3(.91,.977,1.075),vec3(1.074,1.006,.944),smoothstep(.045,.72,luma));
        vec2 uv=v-.5;
        float edge=smoothstep(.066,.49,dot(uv,uv));
        vec3 mapped=max(vec3(0.),c*shoulder${independent?"":"*(1.-vig*edge)"});
        mapped*=mix(.91,1.035,smoothstep(.035,.35,luma));
        // Sun-bleached warmth: highlights lean amber and lift slightly,
        // shadows keep a whisper of the same heat. Off unless a filmic
        // tier supplies it, so existing tiers keep their exact grade.
        if(sun>0.){
          vec3 bleached=mapped*vec3(1.07,1.0,.88)+vec3(.028,.016,.004)*smoothstep(.05,.8,luma);
          mapped=mix(mapped,bleached,sun);
        }
        ${independent?"mapped=mix(c,mapped,grade)*(1.-vig*edge);":""}
        // Fine animated grain, scaled down in the highlights where the
        // eye reads it as dirt instead of film.
        if(grain>0.){
          float seed=fract(sin(dot(gl_FragCoord.xy+vec2(clock*61.7,clock*37.3),vec2(12.9898,78.233)))*43758.5453);
          mapped+=(seed-.5)*grain*(.35+.65*(1.-smoothstep(0.,.9,luma)));
        }
        // Anchor the overhead wash in ring space, even on reverse shots.
        if(pool.w>0.){
          vec4 world=worldFromClip*vec4(v*2.-1.,texture2D(depth,v).r*2.-1.,1.);
          float radius=length(world.xz/world.w-pool.xy);
          float falloff=smoothstep(pool.z,pool.z+3.5,radius);
          mapped*=mix(vec3(1.),vec3(.52,.59,.71),falloff*pool.w);
        }
        gl_FragColor=vec4(max(vec3(0.),${independent?"mapped":"mix(c,mapped,grade)"}),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const plane=new T.Mesh(new T.PlaneGeometry(2,2),material);
  plane.frustumCulled=false;
  scene.add(plane);
  const at=new T.Vector3();
  function releaseFilm(){
    film?.dispose();film=null;filmDepth=false;colour.value=depth.value=null;
  }
  function expose(arena,review){
    if(disposed)return;
    const {camera,actors}=arena;
    const effects=arena.presentation?.effects;
    const focus=effects && (!review||!effects.focus||arena.minimizeMotion?.matches)?0:studio.focus;
    const contrast=effects?.grade===false?0:studio.grade;
    const enabled=arena.quality!=="performance" && !arena.spectator &&
      (arena.quality==="cinema" || arena.quality==="cinematic" || review || renderer.shadowMap.enabled && !arena.touchDisplay.matches);
    const extra=independent&&(effects?.vignette||(!arena.minimizeMotion?.matches&&(effects?.bloom||effects?.grain||effects?.exposure)));
    if(!enabled || (!focus && !contrast && !extra)){
      releaseFilm();
      renderer.render(arena.scene,camera);
      return;
    }
    renderer.getDrawingBufferSize(resolution);
    const filmic=filmicGrade(arena.quality,independent?1:contrast);
    const cap=filmic.targetCap;
    const k=Math.min(1,Math.sqrt(cap/(resolution.x*resolution.y)));
    const w=Math.max(1,Math.round(resolution.x*k)),h=Math.max(1,Math.round(resolution.y*k));
    // Colour grading still needs z-testing in the scene, not sampled depth.
    const withDepth=!!focus;
    if(!film || film.width!==w || film.height!==h || filmDepth!==withDepth){
      releaseFilm();
      film=new T.WebGLRenderTarget(w,h,{type:T.HalfFloatType,samples,
        resolveDepthBuffer:withDepth,
        depthTexture:withDepth?new T.DepthTexture(w,h,T.UnsignedIntType):null});
      filmDepth=withDepth;
      colour.value=film.texture;depth.value=film.depthTexture;
    }
    blur.value=0;
    pool.value.w=0;
    bounds.makeEmpty();
    if(focus){
      camera.updateMatrixWorld(true);
      let low=Infinity,high=0;
      for(const actor of actors){
        if(actor.root?.visible===false)continue;
        for(const name of focusBones){
          const bone=actor.bones[name];
          if(!bone)continue;
          bone.getWorldPosition(at);
          bounds.expandByPoint(at);
          const z=-at.applyMatrix4(camera.matrixWorldInverse).z;
          low=Math.min(low,z);high=Math.max(high,z);
        }
      }
      if(high>0){
        if(arena.immersiveLook && contrast>0){
          bounds.getCenter(center);
          const radius=Math.hypot(bounds.max.x-center.x,bounds.max.z-center.z);
          pool.value.set(center.x,center.z,Math.max(1.15,radius+.25),Math.min(1,focus));
          worldFromClip.value.multiplyMatrices(camera.matrixWorld,camera.projectionMatrixInverse);
        }
        nearFar.value.set(camera.near,camera.far);
        zone.value.set(low,high);
        // Keep distant seats soft at higher resolution while protecting
        // extended hands. Use the short edge for portrait and landscape.
        const radius=T.MathUtils.clamp(3.35*Math.min(w,h)/720,3.35,4.8);
        blur.value=focus*(review?1.22:.91)*radius;
      }
    }
    grade.value=contrast;
    sun.value=filmic.sun;
    grain.value=effects && (!effects.grain||arena.minimizeMotion?.matches)?0:filmic.grain;
    vig.value=effects?.vignette===false?0:filmic.vignette;
    meter.value=effects?.exposure&&!arena.minimizeMotion?.matches?1:0;
    clock.value=effects?(arena.presentationFrame?.tick??0)/60:(performance.now()/1000)%97;
    glare.value=arena.immersiveLook && (!effects || effects.bloom&&!arena.minimizeMotion?.matches) && (arena.quality==="cinema" || arena.quality==="cinematic")
      ? .12*filmic.glare : 0;
    px.value.set(1/w,1/h);
    const old=renderer.getRenderTarget();
    const face=renderer.getActiveCubeFace?.(),level=renderer.getActiveMipmapLevel?.();
    try{
      renderer.setRenderTarget(film);
      renderer.render(arena.scene,camera);
    }finally{renderer.setRenderTarget(old,face,level);}
    renderer.render(scene,ortho);
  }
  // This pass lives outside the arena scene graph. Its owner must release
  // the framebuffer and fullscreen resources before retiring the renderer.
  expose.releaseTarget=releaseFilm;
  expose.dispose=()=>{
    if(disposed)return;
    disposed=true;
    releaseFilm();
    plane.geometry.dispose();
    material.dispose();
    scene.clear();
  };
  return expose;
}
