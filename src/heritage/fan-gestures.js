// src/heritage/fan-gestures.js
// Adapted from mbarbine/platphorm-frwf at 7b11c651, presentation/crowdActivity.ts
// and crowdMaterial.ts. Preserve the original paired hinge weights in UV0.
function fanBurst(time,phase,frequency,offset) {
  return Math.max(0,Math.sin(time*frequency+phase+offset))**8;
}
/** One reusable pose drives both the instanced human and their held object. */
export function fanGesture(time, phase, activity, prop, hype, reaction, reduced, out) {
  const excitement = Math.min(1, Math.max(0, hype * .5 + reaction));
  out.left = 0; out.right = 0; out.leftElbow = .18; out.rightElbow = .22;
  out.leftForward = 0; out.rightForward = 0; out.lean = 0; out.bounce = 0; out.sip = 0;
  if (prop < .15) {
    const lift = reduced ? 1 : Math.max(fanBurst(time, phase, .28, 0), excitement * (.65 + .35 * Math.sin(phase)));
    out.left = -1.95 - lift * .8; out.right = -out.left;
    out.leftElbow = 0; out.rightElbow = 0;
  } else if (prop < .22) {
    // The can travels with the hand from waist level to the mouth, then back.
    const sip = reduced ? 0 : fanBurst(time, phase, .32, 1.1);
    out.sip = sip; out.right = .08;
    out.rightForward = .12 + sip * 1.2; out.rightElbow = .5 + sip * 1.1;
  } else if (!reduced) {
    const cheer = Math.max(fanBurst(time, phase, .56 + activity * .22, 0), excitement * fanBurst(time, phase, .9, .4));
    if (activity < .3) {
      // A bent fist pump, with a quieter opposite arm.
      out.right = .28 + cheer * 1.7; out.rightElbow = .7 + cheer * .65;
      out.leftElbow = .3; out.rightForward = .15;
    } else if (activity < .65) {
      out.left = -cheer * 2.1; out.right = cheer * 2.3;
      out.leftElbow = .25 + cheer * .65; out.rightElbow = .25 + cheer * .8;
    } else {
      // Attentive fans lean in; only a big match reaction gets them cheering.
      out.lean = excitement * .055;
      out.right = excitement * fanBurst(time, phase, .7, 2) * 1.65;
      out.rightElbow = .3 + excitement * .7;
    }
    out.bounce = activity < .65 ? Math.max(0, Math.sin(time * 6 + phase)) ** 4 * excitement * .035 : 0;
  }
  return out;
}

/** Shared by normal matches and the development contact inspection view. */
export function attachCrowdDeformation(material, contact) {
  material.onBeforeCompile = shader => {
        shader.uniforms.fanLeftShoulder = {value:contact.left.shoulder};
        shader.uniforms.fanRightShoulder = {value:contact.right.shoulder};
        shader.uniforms.fanLeftHinge = {value:contact.left.axis};
        shader.uniforms.fanRightHinge = {value:contact.right.axis};
        shader.uniforms.fanLeftElbow = {value:contact.left.elbow};
        shader.uniforms.fanRightElbow = {value:contact.right.elbow};
        shader.vertexShader = `attribute vec4 fanAngles; attribute vec4 fanForward;
          uniform vec3 fanLeftShoulder; uniform vec3 fanRightShoulder;
          uniform vec3 fanLeftElbow; uniform vec3 fanRightElbow;
          uniform vec3 fanLeftHinge; uniform vec3 fanRightHinge;
          vec3 fanHinge(vec3 p,vec3 axis,float angle) { float c=cos(angle),s=sin(angle);return p*c+cross(axis,p)*s+axis*dot(axis,p)*(1.-c); }
          mat3 fanTurn(float angle) { float c=cos(angle),s=sin(angle); return mat3(c,s,0.,-s,c,0.,0.,0.,1.); }
          mat3 fanYaw(float angle) { float c=cos(angle),s=sin(angle); return mat3(c,0.,-s,0.,1.,0.,s,0.,c); }
          mat3 fanCurl(float angle) { float c=cos(angle),s=sin(angle); return mat3(1.,0.,0.,0.,c,s,0.,-s,c); }
          ${shader.vertexShader}`;
        // UV0 stores baked arm influence, including fingers. No full skeleton per spectator.
        shader.vertexShader = shader.vertexShader.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
          float leftElbowWeight = uv.x * (1. - smoothstep(fanLeftElbow.y - .045, fanLeftElbow.y + .045, position.y));
          float rightElbowWeight = uv.y * (1. - smoothstep(fanRightElbow.y - .045, fanRightElbow.y + .045, position.y));
          objectNormal = mix(objectNormal, fanHinge(objectNormal,fanLeftHinge,fanAngles.z), leftElbowWeight);
          objectNormal = mix(objectNormal, fanHinge(objectNormal,fanRightHinge,fanAngles.w), rightElbowWeight);
          objectNormal = mix(objectNormal, fanCurl(-fanForward.x)*objectNormal, uv.x);
          objectNormal = mix(objectNormal, fanCurl(-fanForward.y)*objectNormal, uv.y);
          objectNormal = mix(objectNormal, fanTurn(fanAngles.x)*objectNormal, uv.x);
          objectNormal = mix(objectNormal, fanTurn(fanAngles.y)*objectNormal, uv.y);
          objectNormal = mix(objectNormal, fanYaw(fanForward.z)*objectNormal, uv.x);
          objectNormal = mix(objectNormal, fanYaw(fanForward.w)*objectNormal, uv.y);`);
        shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
          transformed = mix(transformed, fanLeftElbow + fanHinge(transformed-fanLeftElbow,fanLeftHinge,fanAngles.z), leftElbowWeight);
          transformed = mix(transformed, fanRightElbow + fanHinge(transformed-fanRightElbow,fanRightHinge,fanAngles.w), rightElbowWeight);
          transformed = mix(transformed, fanLeftShoulder + fanCurl(-fanForward.x)*(transformed-fanLeftShoulder), uv.x);
          transformed = mix(transformed, fanRightShoulder + fanCurl(-fanForward.y)*(transformed-fanRightShoulder), uv.y);
          transformed = mix(transformed, fanLeftShoulder + fanTurn(fanAngles.x)*(transformed-fanLeftShoulder), uv.x);
          transformed = mix(transformed, fanRightShoulder + fanTurn(fanAngles.y)*(transformed-fanRightShoulder), uv.y);
          transformed = mix(transformed, fanLeftShoulder + fanYaw(fanForward.z)*(transformed-fanLeftShoulder), uv.x);
          transformed = mix(transformed, fanRightShoulder + fanYaw(fanForward.w)*(transformed-fanRightShoulder), uv.y);`);
      };
  material.customProgramCacheKey = () => 'frwf-crowd-arms-v6-contact-hinge';
}

