// Cloth, stitch and side-specific wear layers from textile.js and
// ringwear-material.js. Derivatives stay in uniform control flow.

export const textile = `

  var stainWet = 0.;
  let suit = frLocal/frHeight;
  var clothCover = (1.-skin)*clamp(frMask.y,0.,1.);
  let fibers = frLocal.xy*1640.;
  let weaveDetail = 1.-smoothstep(.8,2.5,length(fwidth(fibers)));
  let weave = sin(fibers.x)*sin(fibers.y);
  var clothRelief = .000035*clothCover*weave*weaveDetail;
  color*=1.+clothCover*weave*.018*weaveDetail;
  let upper = 1.-smoothstep(.114,.147,abs(suit.x));
  let shirt = clothCover*upper*smoothstep(.558,.598,suit.y)*(1.-smoothstep(.795,.837,suit.y))*(1.-warm*(1.-shell));
  let legging = clothCover*smoothstep(.34,.37,suit.y)*(1.-smoothstep(.44,.49,suit.y))*(1.-warm*(1.-shell));
  // Side-specific rib and thigh contusions, under the same cloth mask as the kit.
  let ribs = select(frBruises.y,frBruises.x,suit.x<0.);
  let thigh = select(frBruises.w,frBruises.z,suit.x<0.);
  let strike = vec2f(abs(suit.x),suit.y);
  let noise = .16*grain+.054*sin(156.*suit.y+49.*suit.x);
  let bruiseLoad = max(ribs*(1.-smoothstep(.1,1.2,length((strike-vec2f(.083,.63))*vec2f(23.,17.))+noise)),
      thigh*(1.-smoothstep(.1,1.2,length((strike-vec2f(.061,.34))*vec2f(26.,13.))+noise)));
  color*=mix(vec3f(1.),mix(vec3f(.64,.54,.51),vec3f(.57,.21,.32),skin),bruiseLoad);
  let seamAA = fwidth(abs(abs(suit.x)-(.095+.014*sin(18.*suit.y+.3))));
  let panelPixel = fwidth(suit.xy);
  let inCloth = shirt+legging>.009;
  {
    let frontPanel = step(.01,suit.z);
    let thread = sin(suit.x*832.)*sin(suit.y*610.);
    // The side seam puckers under tension. Fade out single stitches below
    // pixel scale to keep a distant moving shirt from sparkling.
    let ribLine = abs(abs(suit.x)-(.095+.014*sin(18.*suit.y+.3)));
    let pixelSeam = max(.00024,seamAA);
    let doubleRow = 1.-smoothstep(.00036,.0012+pixelSeam,abs(ribLine-.0018));
    let stitchAA = 1.-smoothstep(.001,.0029,panelPixel.y);
    let sewing = .5+.5*sin(suit.y*1730.);
    let stitching = shirt*doubleRow*(.32+.68*stitchAA*sewing);
    if(inCloth){
      color*=1.-.17*stitching;
      clothRelief+=.00052*stitching;
      let damp = frWet*(.13+.26*smoothstep(.038,.107,abs(suit.x))+.075*grain);
      color *= 1.-shirt*damp;
    }
    if (frFabric>.075) {
      var seam = 0.;
      var fray = 0.;
      var pucker = 0.;
      let cloth = suit.xy;
      for(var ri=0;ri<4;ri++) {
        let i = f32(ri);
        let s = select(1.,-1.,(i+frontPanel) % 2. <.5);
        let localLoad = select(select(frBruises.y,frBruises.x,s<0.),select(frBruises.w,frBruises.z,s<0.),ri==2);
        let phase = clamp((frFabric-.075-i*.161)*3.7+.41*localLoad,0.,1.);
        let centre = select(.621+.038*i,.41,ri==2);
        let d = cloth-vec2f(s*(.066+.011*frBrow.x),centre+.012*frBrow.y);
        let end = 1.-smoothstep(.017*phase,.027*phase+.001,abs(d.x));
        let jag = .00065*sin(439.*d.x+i)+.00024*sin(1261.*d.x);
        let width = (.00093+.0024*localLoad)*phase*end*(.82+.18*cos(176.*d.x));
        let gap = abs(d.y+s*d.x*(.28+.12*i)+jag+.0017*sin(126.*d.x+i));
        let edge = max(.0006,.5*fwidth(gap));
        let amount = phase*end*(select(shirt,legging,ri==2))*(.47+.53*max(select(ribs,thigh,ri==2),frFabric));
        let bridge = stitchAA*smoothstep(.81,1.,sin(d.x*1120.+i+thread));
        seam=max(seam,(1.-smoothstep(width,width+edge,gap))*amount*(1.-.52*bridge));
        fray=max(fray,(1.-smoothstep(.00025,.00094+edge,abs(gap-width)))*amount);
        pucker=max(pucker,(1.-smoothstep(.0004,.0042+edge,abs(gap-width-.0019)))*amount);
      }
      if(inCloth){
        color*=1.-.18*pucker;
        color=mix(color,vec3f(.014,.011,.009)+.20*color,seam);
        clothRelief+=fray*.00086-.00145*seam+.00061*pucker;
        let looseThread = color*.78+vec3f(.16,.14,.102);
        color=mix(color,looseThread,fray*(.51+.29*thread));
      }
    }
    // Each cut keeps its own transfer mark. A later hit on the other side
    // must not teleport the old stain across the wrestler's shirt.
    for(var si=0;si<2;si++) {
      let bleed = min(1.22,frWear[si]*frGroom.y);
      if (inCloth && bleed>.38 && shirt>.0) {
        let q = suit.xy-vec2f(select(.047,-.047,si==0),.796);
        let edge = length(q*vec2f(16.,9.))+.07*sin(q.y*266.)+.13*grain;
        let drip = 1.-smoothstep(.002,.005+panelPixel.x,abs(q.x+.008*sin(q.y*63.)));
        let spill = 1.-smoothstep(.28,.72,edge);
        let streak = drip*smoothstep(.77-.29*(bleed-.45),.82,q.y+.796);
        let wick = (1.-smoothstep(.002,.006+panelPixel.x,abs(q.x-.012-.007*sin(q.y*44.+1.5))))*
          smoothstep(.612,.72,q.y+.796)*smoothstep(.62,.97,bleed);
        let soak = smoothstep(.50,1.2,bleed);
        let neckRun = abs(q.x+.013*sin(33.*q.y+f32(si))+.041*q.y+.0015*thread);
        let trail = (1.-smoothstep(.001,.006+.008*soak,neckRun))
          *smoothstep(.773-.194*soak,.812,suit.y);
        // Round, irregular satellite droplets. Their footprint follows
        // the original weave, including when the torso is upside down.
        let grid = (q+vec2f(.11*frBrow.x,.1*frBrow.y))*vec2f(125.,93.);
        let cellId = floor(grid);
        let seedSpot = fract(sin(vec2f(dot(cellId,vec2f(17.19,73.172)),dot(cellId,vec2f(12.44,41.41))))*31875.);
        let fleck = fract(7.318*seedSpot.x+13.85*seedSpot.y);
        let fleckOffset = fract(grid)-vec2f(.5)-(seedSpot-vec2f(.5))*.49;
        let fleckDistance = length(fleckOffset*vec2f(1.,.86));
        let fleckAA = min(.21,.55*length(panelPixel*vec2f(125.,93.)));
        let fleckRadius = .068+.132*seedSpot.x*seedSpot.x;
        let satellite = 1.-smoothstep(fleckRadius*.57,fleckRadius+fleckAA,fleckDistance);
        let spatter = smoothstep(.56,.85,fleck)*satellite*soak*(1.-smoothstep(.024,.143,length(q*vec2f(1.,.65))));
        let stain = frontPanel*shirt*smoothstep(.38,.76,bleed)*max(max(spill,streak),max(wick,max(trail,spatter)));
        var capillary = 1.-smoothstep(.002,.009+.009*soak,neckRun+.0013*thread);
        capillary*=smoothstep(.765-.198*soak,.806,suit.y);
        let halo = frontPanel*shirt*soak*max(capillary,1.-smoothstep(.45,1.08,edge));
        color=mix(color,vec3f(.156,.012,.009),halo*(.69+.096*grain));
        let fresh = frFresh[si];
        stainWet=max(stainWet,stain*(.15+.85*fresh));
        clothRelief+=.00021*stain*fresh;
        let bloodTone = mix(vec3f(.078,.006,.010),vec3f(.235,.006,.009),fresh);
        color=mix(color,bloodTone,stain*.93);
      }
    }
  }
  color+=vec3f(skin*frWet*frWet*bead*.135);
`;

export const finish = `

  {
    let top = step(0.,frDrape.w);
    let edgeDist = abs(frDrape.w);
    let pull = frDrape.x;
    let bunch = frDrape.y;
    let edgeAA = max(.00028,fwidth(edgeDist));
    let binding = 1.-smoothstep(.004,.0053+edgeAA,edgeDist);
    let topstitch = 1.-smoothstep(.0003,.00072+edgeAA,abs(edgeDist-.0065));
    let seamUV = panel.x+panel.y+panel.z*.83;
    let threadAA = 1.-smoothstep(.0006,.0028,fwidth(seamUV));
    let stitch = .52+.48*threadAA*sin(seamUV*1950.);
    // Raised collar binding, turned cuffs, double stitching and a shadow
    // underneath the edge. Follow the cut, including the curved neckline.
    let neck = top*smoothstep(.75,.805,panel.y)*(1.-smoothstep(.055,.079,abs(panel.x)));
    let tape = mix(vec3f(.012,.016,.027),frTeam,.35);
    let ribs = .5+.5*threadAA*sin(1210.*seamUV);
    let edging = 1.-smoothstep(.743,.788,panel.y)+.86*neck;
    // Carry the shoulder colour up to the crew neck even where the legacy
    // atlas has a soft transition onto the skin. Preserve the actual prints.
    let yoke = top*smoothstep(.769,.823,panel.y)*(1.-frInk)*smoothstep(.025,.086,abs(panel.x));
    color=mix(color,tape,yoke*.5);
    color=mix(color,tape*(.89+.18*ribs),binding*edging*(.52+.42*neck));
    color=mix(color,frTrim,topstitch*stitch*.47*edging);
    color*=.6+.4*smoothstep(-3.6,-1.7,frDrape.z);
    clothRelief+=edging*(.00068*binding+.00036*topstitch*stitch);
    // Bias folds converge toward the raised arm and become shallower on
    // the loaded side. Shorter creases gather below a bent hip.
    let across = abs(panel.x);
    let bias = panel.y+.3*across+.1*panel.x+.16*pull*across+.012*pull
      +.007*sin(31.*panel.x+18.*panel.z)+.008*panel.z;
    let pinch = sin(bias*223.+.45*sin(bias*104.+panel.x*17.));
    let tension = 1.-smoothstep(.08,.74,pull);
    let roll = smoothstep(.37,.506,panel.y)*(1.-smoothstep(.648,.744,panel.y));
    let tuck = mix(.21+.39*bunch,.38+.62*tension,top);
    let detailFade = 1.-smoothstep(.004,.011,fwidth(bias));
    let wake = (.60*roll+.34*smoothstep(.066,.113,across))*tuck;
    let fold = pinch*detailFade*wake;
    color*=1.+.17*fold+.066*clamp(frDrape.z,-1.,1.);
    clothRelief+=.0021*fold;
    reliefGain*=.28;
    clothCover=1.;
  }
`;
