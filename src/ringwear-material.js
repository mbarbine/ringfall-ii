// src/ringwear-material.js
// Borrow the exact same dye, embroidery, condition and portrait uniforms.
// Object coordinates of the flat pattern never move relative to the print.
export function ringwearMaterial(source){
  const material=source.clone();
  material.name='FRWF woven outer layer';
  material.roughness=.88;
  material.customProgramCacheKey=()=>source.customProgramCacheKey()+'-fabric-1';
  material.onBeforeCompile=(shader,renderer)=>{
    source.onBeforeCompile(shader,renderer,true);
    const varying='varying vec4 frDrape;\n';
    shader.vertexShader=varying+'attribute vec4 clothPattern; attribute vec3 clothLoad;\n'+shader.vertexShader
      .replace('frLocal=position;','frLocal=clothPattern.xyz; frDrape=vec4(clothLoad,clothPattern.w);');
    shader.fragmentShader=varying+shader.fragmentShader
      .replace('float stainWet=0.;','skin=0.; float stainWet=0.;')
      .replace('#include <color_fragment>',finish+'\n#include <color_fragment>');
  };
  return material;
}

const finish=`
  {
    float top=step(0.,frDrape.w), edgeDist=abs(frDrape.w);
    float pull=frDrape.x, bunch=frDrape.y;
    float edgeAA=max(.00028,fwidth(edgeDist));
    float binding=1.-smoothstep(.004,.0053+edgeAA,edgeDist);
    float topstitch=1.-smoothstep(.0003,.00072+edgeAA,abs(edgeDist-.0065));
    float seamUV=panel.x+panel.y+panel.z*.83;
    float threadAA=1.-smoothstep(.0006,.0028,fwidth(seamUV));
    float stitch=.52+.48*threadAA*sin(seamUV*1950.);
    // Raised collar binding, turned cuffs, double stitching and a shadow
    // underneath the edge. Follow the cut, including the curved neckline.
    float neck=top*smoothstep(.75,.805,panel.y)*(1.-smoothstep(.055,.079,abs(panel.x)));
    vec3 tape=mix(vec3(.012,.016,.027),frTeam,.35);
    float ribs=.5+.5*threadAA*sin(1210.*seamUV);
    float edging=1.-smoothstep(.743,.788,panel.y)+.86*neck;
    // Carry the shoulder colour up to the crew neck even where the legacy
    // atlas has a soft transition onto the skin. Preserve the actual prints.
    float yoke=top*smoothstep(.769,.823,panel.y)*(1.-frInk)*smoothstep(.025,.086,abs(panel.x));
    diffuseColor.rgb=mix(diffuseColor.rgb,tape,yoke*.5);
    // Chad's alternate trunks stop above the bare thigh.
    if(top<.5 && frGroom.w>.5 && frFinish.z>.5 && frFinish.z<1.5 &&
       panel.y<.426+.056*smoothstep(.026,.104,abs(panel.x)))discard;
    diffuseColor.rgb=mix(diffuseColor.rgb,tape*(.89+.18*ribs),binding*edging*(.52+.42*neck));
    diffuseColor.rgb=mix(diffuseColor.rgb,frTrim,topstitch*stitch*.47*edging);
    diffuseColor.rgb*=.6+.4*smoothstep(-3.6,-1.7,frDrape.z);
    clothRelief+=edging*(.00068*binding+.00036*topstitch*stitch);
    // Bias folds converge toward the raised arm and become shallower on
    // the loaded side. Shorter creases gather below a bent hip.
    float across=abs(panel.x);
    float bias=panel.y+.3*across+.1*panel.x+.16*pull*across+.012*pull
      +.007*sin(31.*panel.x+18.*panel.z)+.008*panel.z;
    float pinch=sin(bias*223.+.45*sin(bias*104.+panel.x*17.));
    float tension=1.-smoothstep(.08,.74,pull);
    float roll=smoothstep(.37,.506,panel.y)*(1.-smoothstep(.648,.744,panel.y));
    float tuck=mix(.21+.39*bunch,.38+.62*tension,top);
    float detailFade=1.-smoothstep(.004,.011,fwidth(bias));
    float wake=(.60*roll+.34*smoothstep(.066,.113,across))*tuck;
    float fold=pinch*detailFade*wake;
    diffuseColor.rgb*=1.+.17*fold+.066*clamp(frDrape.z,-1.,1.);
    clothRelief+=.0021*fold;
    reliefGain*=.28;
    clothCover=1.;
  }
`;
