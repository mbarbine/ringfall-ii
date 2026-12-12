// src/textile.js
// Work in the original, undeformed coordinates. Keep the dark lining
// under each split so torn ring gear stays opaque, including in close-up.
export const textile = `
  float stainWet=0.;
  vec3 suit=frLocal/frHeight;
  float upper=1.-smoothstep(.114,.147,abs(suit.x));
  float shirt=upper*smoothstep(.558,.598,suit.y)*(1.-smoothstep(.795,.837,suit.y))*(1.-warm);
  float legging=smoothstep(.34,.37,suit.y)*(1.-smoothstep(.44,.49,suit.y))*(1.-warm);
  if(shirt+legging>.009) {
    float frontPanel=step(.01,suit.z);
    float thread=sin(suit.x*832.)*sin(suit.y*610.);
    float damp=frWet*(.13+.26*smoothstep(.038,.107,abs(suit.x))+.075*grain);
    diffuseColor.rgb *= 1.-shirt*damp;
    if (frFabric>.075) {
      float seam=0.,fray=0.;
      vec2 cloth=suit.xy;
      for(int ri=0;ri<4;ri++) {
        float i=float(ri);
        float phase=clamp((frFabric-.075-i*.161)*3.7,0.,1.);
        float s=mod(i+frontPanel,2.)<.5?-1.:1.;
        float centre=ri==2?.41:.621+.038*i;
        vec2 d=cloth-vec2(s*(.066+.011*frBrow.x),centre+.012*frBrow.y);
        float end=1.-smoothstep(.029*phase,.041*phase+.001,abs(d.x));
        float jag=.0016*sin(439.*d.x+i)+.00081*sin(1261.*d.x);
        float width=.0052*phase*end;
        float gap=abs(d.y+s*d.x*(.28+.12*i)+jag);
        float edge=max(.0006,.5*fwidth(gap));
        float amount=phase*end*(ri==2?legging:shirt);
        seam=max(seam,(1.-smoothstep(width,width+edge,gap))*amount);
        fray=max(fray,(1.-smoothstep(.0006,.0023+edge,abs(gap-width)))*amount);
      }
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.013,.011,.015),seam);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.58,.51,.38),fray*(.48+.37*thread));
    }
    float bleed=max(frWear.x,frWear.y);
    if (bleed>.45 && shirt>.0) {
      vec2 q=suit.xy-vec2(frWear.x>frWear.y?-.047:.047,.796);
      float edge=length(q*vec2(16.,9.))+.07*sin(q.y*266.)+.13*grain;
      float drip=1.-smoothstep(.002,.005+fwidth(q.x),abs(q.x+.008*sin(q.y*63.)));
      float spill=1.-smoothstep(.28,.72,edge);
      float streak=drip*smoothstep(.77-.14*(bleed-.45),.82,q.y+.796);
      stainWet=frontPanel*shirt*smoothstep(.45,.82,bleed)*max(spill,streak);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.196,.007,.008),stainWet*.93);
    }
  }
  diffuseColor.rgb+=skin*frWet*frWet*bead*.135;
`;
