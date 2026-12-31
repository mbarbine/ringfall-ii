// src/ring-gear.js
import {
  Color, Vector3, BufferGeometry, Float32BufferAttribute, MeshStandardMaterial,
  SkinnedMesh, Uint16BufferAttribute,
} from "three";
import { easeInOut } from "./rhythm.js";
import { armBandFit } from "./arm-band-fit.js";

// Build both kneepads and both wraps in one skinned draw. All stations are
// relative to the fitted limb, including the shorter and heavyweight rigs.
export function fitPads(body, palette, creation) {
  let skin;
  body.traverse(o => {
    if (o.isSkinnedMesh && o.material.name === "skin-and-ring-gear") skin = o;
  });
  if (!skin) return () => {};
  const bones = skin.skeleton.bones;
  const positions = [], colors = [], joints = [], weights = [], faces = [];
  const base = new Color(creation?.color ?? "#20222d");
  const edge = new Color(creation?.trim ?? palette.primary);
  const tape = new Color("#e0dccd"), seam = new Color("#9c978a");
  const p = new Vector3(), lateral = new Vector3(), forward = new Vector3();
  const sides = 40;
  const point = i => skin.worldToLocal(bones[i].getWorldPosition(new Vector3()));
  const armFit = armBandFit(skin, point);
  for (const side of ["left", "right"]) {
    const index = name => bones.findIndex(b => b.name === side + name);
    function section(top, bottom, rows, knee) {
      const a = index(top), b = index(bottom);
      if (a < 0 || b < 0) return;
      const fitted = top === "UpperArm" || top === "Forearm"
        ? armFit(side, a, b, index("Hand"), rows, sides) : null;
      let start, axis, length;
      if (!fitted) {
        start = point(a);
        axis = point(b).sub(start);
        length = axis.length();
        axis.normalize();
        lateral.set(0, 0, 1).cross(axis).normalize();
        forward.crossVectors(axis, lateral).normalize();
      }
      for (const [row, [t, radius, color]] of rows.entries()) {
        const w = knee ? easeInOut((t - 0.82) / 0.36) : 0;
        for (let i = 0; i < sides; i++) {
          const theta = i * 2 * Math.PI / sides;
          const cap = knee ? Math.max(0, Math.cos(theta)) ** 2 *
            Math.max(0, 1 - ((t - 1) / 0.23) ** 2) : 0;
          const fit = fitted?.[row * sides + i], weight = fit?.weight ?? w;
          if (fit) p.copy(fit.p);
          else {
            const rib=knee?.004*Math.cos(10*theta)*cap:.003*Math.sin(4*theta+t*56);
            const wrap=knee?0:.013*Math.sin(theta+t*6);
            p.copy(start).addScaledVector(axis, length * (t+wrap))
              .addScaledVector(lateral, length * (radius+rib) * Math.sin(theta))
              .addScaledVector(forward, length * ((radius+rib) * Math.cos(theta) + 0.061 * cap));
          }
          const j = positions.length / 3;
          positions.push(p.x, p.y, p.z);
          joints.push(a, b, 0, 0);
          weights.push(1 - weight, weight, 0, 0);
          const stitch=knee && (t===.84 || t===1.16) && i%2===0;
          const rgb=stitch?tape:color??base;
          const shade=stitch?.47:knee?.83+.17*cap:.95+.05*Math.sin(theta*13);
          colors.push(rgb.r*shade,rgb.g*shade,rgb.b*shade);
          if (row) {
            const k = i + 1 === sides ? j - i : j + 1;
            faces.push(j - sides, j, k, j - sides, k, k - sides);
          }
        }
      }
    }
    section("Thigh", "Shin", [
      [0.77, 0.191], [0.78, 0.224], [0.81, 0.224, edge], [0.825, 0.226, edge],
      [.837,.227],[0.84,0.228],[.845,.226],[.88,.218],[0.91, 0.222],
      [.95,.221],[.975,.215],[1,.218],[1.048,.216],[1.1,.213],[1.154,.205],
      [1.16, 0.205], [1.18, 0.207, edge], [1.2, 0.205], [1.21, 0.156],
    ], true);
    // The throwing elbow has a thicker outer cap. Geometry above and
    // below the hinge shares the corresponding forearm's weight.
    if(side==="right" || creation) {
      section("UpperArm","Forearm",[
        [.72,.189],[.75,.222],[.78,.23,edge],[.795,.231,edge],
        [.805,.235],[.87,.239],[.94,.232],[1,.237],[1.055,.225],
        [1.108,.217],[1.122,.214,edge],[1.142,.21],[1.15,.169],
      ],true);
    }
    // Raised boot cuffs stay weighted to the shin when the ankle rolls.
    section("Shin","Foot",[
      [.46,.127],[.475,.147],[.486,.15,edge],[.502,.148],[.524,.14],
      [.531,.144],[.543,.144],[.551,.13],
    ],false);
    // Cross-laced vamps, leather tongue and reinforced rails. Generate the
    // strips in the shin frame and keep them in the same skinned draw.
    const shin=index("Shin"),ankle=index("Foot");
    if(shin>=0 && ankle>=0) {
      const start=point(shin),axis=point(ankle).sub(start);
      const length=axis.length();
      axis.normalize();
      lateral.set(0,0,1).cross(axis).normalize();
      forward.crossVectors(axis,lateral).normalize();
      const tongue=new Color("#191a20");
      const lace=new Color("#cab996").lerp(edge,.23);
      const metal=new Color("#a5a29a");
      function strip(x0,t0,x1,t1,width,height,rgb) {
        const dx=x1-x0,dt=t1-t0;
        const w=.5*width/Math.hypot(dx,dt);
        const offset=positions.length/3;
        for(const [x,t] of [[x0,t0],[x1,t1]])for(const sign of [-1,1]) {
          const u=x+sign*dt*w,v=t-sign*dx*w;
          const z=.155-.09*(v-.52)-u*u*2.1+height;
          p.copy(start).addScaledVector(axis,length*v).addScaledVector(lateral,length*u)
            .addScaledVector(forward,length*z);
          positions.push(p.x,p.y,p.z);
          joints.push(shin,0,0,0);weights.push(1,0,0,0);
          colors.push(rgb.r,rgb.g,rgb.b);
        }
        faces.push(offset,offset+2,offset+1,offset+1,offset+2,offset+3);
      }
      for(let i=-3;i<=3;i++)strip(i*.023,.519,i*.023,.945,.024,0,tongue);
      for(const s of [-1,1]) {
        strip(s*.072,.519,s*.068,.948,.015,.003,edge);
        for(let n=0;n<6;n++) {
          const t=.558+.059*n;
          strip(s*.048,t-.014,s*.048,t+.014,.028,.007,metal);
          strip(s*.048,t,-s*.048,t+.059,.012,s<0?.014:.017,lace);
        }
      }
    }
    if (!creation) section("Forearm", "Hand", [
      [0.55, 0.145, seam], [0.56, 0.168, tape], [0.63, 0.158, tape],
      [0.64, 0.155, seam], [0.65, 0.159, tape], [0.71, 0.145, tape],
      [0.72, 0.142, seam], [0.73, 0.151, tape], [0.79, 0.144, tape],
      [0.8, 0.113, seam],
    ], false);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.setAttribute("skinIndex", new Uint16BufferAttribute(joints, 4));
  geometry.setAttribute("skinWeight", new Float32BufferAttribute(weights, 4));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  const material = new MeshStandardMaterial({ roughness: 0.74, vertexColors: true });
  const pads = new SkinnedMesh(geometry, material);
  pads.name = "Stitched knee pads, laced boots and wrist tape";
  pads.applyMatrix4(skin.matrix);
  pads.bind(skin.skeleton, skin.bindMatrix);
  pads.castShadow = pads.receiveShadow = true;
  pads.frustumCulled = false;
  skin.parent.add(pads);
  return () => {
    pads.removeFromParent();
    geometry.dispose();
    material.dispose();
  };
}
