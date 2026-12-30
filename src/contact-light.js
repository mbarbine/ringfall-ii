// src/contact-light.js
import * as T from "three";

// Analytic texture, generated once. The two off-centre arcs read as
// deflection even in monochrome. There is no full-screen flash.
function scatter() {
  const n = 128;
  const deflect = new Uint8Array(n*n*4), strike = new Uint8Array(n*n*4);
  const ridge = d => Math.exp(-480*d*d);
  // Both maps share the same pixel centres and radial geometry. Reuse the
  // polar coordinates and the strike's row-only term without changing either
  // texture's arithmetic, resolution, independent storage or sampling.
  for (let row=0; row<n; row++) {
    const y = (row+.5)*2/n-1;
    const line = Math.exp(-y*y*1950);
    for (let col=0; col<n; col++) {
      const x = (col+.5)*2/n-1;
      const d = Math.hypot(x,y);
      if (d>=1) continue;
      const a = Math.atan2(y,x), i = 4*(row*n+col);
      const arc = Math.max(0,(Math.cos(2*a+.38)+.52)*.66);
      const guard = arc*(ridge(d-.69)+.6*ridge(d-.49))+.42*Math.exp(-7*d*d);
      deflect[i] = 97;
      deflect[i+1] = 217;
      deflect[i+2] = 255;
      deflect[i+3] = Math.min(255,Math.round(300*guard));
      const streak = Math.pow(Math.max(0, Math.cos(7*a+Math.sin(3*a))),16);
      let v = Math.exp(-28*d*d) + (.33*line + .56*streak)*(1-d)**1.4;
      v += .25*Math.exp(-5*d*d);
      strike[i] = 255;
      strike[i+1] = 207+Math.round(48*Math.exp(-58*d*d));
      strike[i+2] = 127+Math.round(128*Math.exp(-45*d*d));
      strike[i+3] = Math.min(255,Math.round(300*v));
    }
  }
  return [deflect,strike].map(data => {
    const map = new T.DataTexture(data,n,n);
    map.colorSpace = T.SRGBColorSpace;
    map.minFilter = map.magFilter = T.LinearFilter;
    map.needsUpdate = true;
    return map;
  });
}

// The pose sampler is at the contact surface between rigs. A shallow
// view-space lift covers skin/cloth while still letting foreground geometry
// occlude the flash. Keep its screen position rather than moving sideways.
const maxDepthBias = .15;
export class ContactLight {
  constructor(scene) {
    [this.deflect,this.strike] = scatter();
    this.sprite = new T.Sprite(new T.SpriteMaterial({
      map:this.strike, transparent:true, toneMapped:false, depthWrite:false,
      depthTest:false, fog:false, blending:T.AdditiveBlending,
    }));
    this.anchor = new T.Vector3();
    const eye = new T.Vector3();
    const lift = new T.Vector3();
    const forward = new T.Vector3();
    this.sprite.onBeforeRender = (_renderer,_scene,camera) => {
      if (!this.sprite.material.depthTest) return;
      // Repeat from the captured world anchor for each eye/pass or replay.
      camera.getWorldPosition(eye);
      const distance = lift.subVectors(eye,this.anchor).length();
      camera.getWorldDirection(forward);
      const depth = -lift.dot(forward);
      const clearance = depth-(camera.near??.05);
      // The near plane is perpendicular to the viewing direction, not a sphere
      // around the eye. Convert view depth to distance along the lift ray.
      const available = camera.isOrthographicCamera ? clearance
        : depth>0 ? clearance*distance/depth : 0;
      if (camera.isOrthographicCamera) lift.copy(forward).negate();
      else lift.divideScalar(distance || 1);
      const bias = Math.min(maxDepthBias,Math.max(0,available*.25));
      this.sprite.position.copy(this.anchor).addScaledVector(lift,bias);
      this.sprite.updateWorldMatrix(false,false);
    };
    this.sprite.visible = false;
    this.sprite.renderOrder = 4;
    scene.add(this.sprite);
  }
  draw(origin, event, age, enabled, shape=null, occlude=false) {
    const sprite = this.sprite;
    const guard = event?.outcome === "block";
    const u = age / (guard ? .158 : shape?.duration ?? .126);
    sprite.visible = !!(enabled && (guard || event?.outcome === "hit") && u>=0 && u<1);
    if (!sprite.visible) return;
    this.anchor.copy(origin);
    sprite.position.copy(origin);
    sprite.material.depthTest=occlude;
    const power = Math.min(1.35, .78+.43*(event.impulse ?? .6));
    const size = (guard ? .29+.34*u : .34+.27*u)*power;
    const parry=event.type==="parry";
    const sweep=shape?.sweep ?? 0;
    sprite.scale.set(size*(parry?1+u:1+sweep*(.72+.28*u)),size*(parry?.56:guard?1:shape?.height??.86),1);
    sprite.material.map = guard ? this.deflect : this.strike;
    const roll = shape ? (event.side===-1?-1:1)*shape.roll : 0;
    sprite.material.rotation = parry ? event.side*(.21+.64*u) : guard ? .32*u : roll+.28*Math.sin((event.n??0)*3.7);
    sprite.material.opacity = (guard ? .67 : shape?.opacity??.29)*Math.pow(1-u,guard ? 1 : shape?.fade??1.4);
  }
}
