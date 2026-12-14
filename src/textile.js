// src/textile.js
// Work in the original, undeformed coordinates. Keep the dark lining
// under each split so torn ring gear stays opaque, including in close-up.
export const textile = `
  float stainWet=0.;
  vec3 suit=frLocal/frHeight;
  float clothCover=(1.-skin)*clamp(frMask.y,0.,1.);
  vec2 fibers=frLocal.xy*1640.;
  float weaveDetail=1.-smoothstep(.8,2.5,length(fwidth(fibers)));
  float weave=sin(fibers.x)*sin(fibers.y);
  float clothRelief=.000035*clothCover*weave*weaveDetail;
  diffuseColor.rgb*=1.+clothCover*weave*.018*weaveDetail;
  float upper=1.-smoothstep(.114,.147,abs(suit.x));
  float shirt=clothCover*upper*smoothstep(.558,.598,suit.y)*(1.-smoothstep(.795,.837,suit.y))*(1.-warm*(1.-shell));
  float legging=clothCover*smoothstep(.34,.37,suit.y)*(1.-smoothstep(.44,.49,suit.y))*(1.-warm*(1.-shell));
  // Side-specific rib and thigh contusions, under the same cloth mask as the kit.
  float ribs=suit.x<0.?frBruises.x:frBruises.y;
  float thigh=suit.x<0.?frBruises.z:frBruises.w;
  vec2 strike=vec2(abs(suit.x),suit.y);
  float noise=.16*grain+.054*sin(156.*suit.y+49.*suit.x);
  float bruiseLoad=max(ribs*(1.-smoothstep(.1,1.2,length((strike-vec2(.083,.63))*vec2(23.,17.))+noise)),
      thigh*(1.-smoothstep(.1,1.2,length((strike-vec2(.061,.34))*vec2(26.,13.))+noise)));
  diffuseColor.rgb*=mix(vec3(1.),mix(vec3(.64,.54,.51),vec3(.57,.21,.32),skin),bruiseLoad);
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
        float end=1.-smoothstep(.017*phase,.027*phase+.001,abs(d.x));
        float jag=.00065*sin(439.*d.x+i)+.00024*sin(1261.*d.x);
        float width=(.0017+.0026*max(thigh,ribs))*phase*end;
        float gap=abs(d.y+s*d.x*(.28+.12*i)+jag);
        float edge=max(.0006,.5*fwidth(gap));
        float amount=phase*end*(ri==2?legging:shirt)*(.47+.53*max(ri==2?thigh:ribs,frFabric));
        seam=max(seam,(1.-smoothstep(width,width+edge,gap))*amount);
        fray=max(fray,(1.-smoothstep(.00025,.0008+edge,abs(gap-width)))*amount);
      }
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.011,.009,.008)+.16*diffuseColor.rgb,seam);
      clothRelief+=fray*.0014-.0024*seam;
      vec3 looseThread=diffuseColor.rgb*.78+vec3(.16,.14,.102);
      diffuseColor.rgb=mix(diffuseColor.rgb,looseThread,fray*(.51+.29*thread));
    }
    // Each cut keeps its own transfer mark. A later hit on the other side
    // must not teleport the old stain across the wrestler's shirt.
    for(int si=0;si<2;si++) {
      float bleed=min(1.22,(si==0?frWear.x:frWear.y)*frGroom.y);
      if (bleed>.45 && shirt>.0) {
        vec2 q=suit.xy-vec2(si==0?-.047:.047,.796);
        float edge=length(q*vec2(16.,9.))+.07*sin(q.y*266.)+.13*grain;
        float drip=1.-smoothstep(.002,.005+fwidth(q.x),abs(q.x+.008*sin(q.y*63.)));
        float spill=1.-smoothstep(.28,.72,edge);
        float streak=drip*smoothstep(.77-.29*(bleed-.45),.82,q.y+.796);
        float wick=(1.-smoothstep(.002,.006+fwidth(q.x),abs(q.x-.012-.007*sin(q.y*44.+1.5))))*
          smoothstep(.612,.72,q.y+.796)*smoothstep(.62,.97,bleed);
        float soak=smoothstep(.50,1.2,bleed);
        float neckRun=abs(q.x+.013*sin(33.*q.y+float(si))+.041*q.y+.0015*thread);
        float trail=(1.-smoothstep(.001,.006+.008*soak,neckRun))
          *smoothstep(.773-.194*soak,.812,suit.y);
        float fleck=fract(sin(dot(floor(suit.xy*307.),vec2(17.19,73.172)))*31875.);
        float spatter=smoothstep(.83,.99,fleck)*soak*(1.-smoothstep(.02,.13,length(q*vec2(1.,.65))));
        float stain=frontPanel*shirt*smoothstep(.45,.82,bleed)*max(max(spill,streak),max(wick,max(trail,spatter)));
        float halo=frontPanel*shirt*soak*(1.-smoothstep(.45,1.08,edge));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.156,.012,.009),halo*.61);
        float fresh=si==0?frFresh.x:frFresh.y;
        stainWet=max(stainWet,stain*(.15+.85*fresh));
        vec3 bloodTone=mix(vec3(.078,.006,.010),vec3(.235,.006,.009),fresh);
        diffuseColor.rgb=mix(diffuseColor.rgb,bloodTone,stain*.93);
      }
    }
  }
  diffuseColor.rgb+=skin*frWet*frWet*bead*.135;
`;
