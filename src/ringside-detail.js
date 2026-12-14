// src/ringside-detail.js
// Body-space coordinates follow the fitted skin through every bone transform.
// frFinish = muscle gain, vein contrast, kit number, optional transfer ink.
// frGroom = beard density, blood flow, muscle load, Chad's trunk cut.
export const tailoring = `
  float reliefGain=0.;
  {
    float x=abs(panel.x), y=panel.y;
    float cut=frFinish.z;
    float jerseyArea=smoothstep(.54,.58,y)*(1.-smoothstep(.78,.82,y))*frLimb.w;
    float lower=smoothstep(.254,.306,y)*(1.-smoothstep(.53,.54,y))*frKit;
    vec3 brass=vec3(.78,.46,.13);
    vec3 plum=vec3(.135,.013,.025);
    vec3 blue=vec3(.009,.019,.048);
    float selvedge=x+.10*abs(panel.z)+.009*cos(y*27.);
    float aa=max(.0007,fwidth(selvedge));
    float border=abs(selvedge-.103);
    if(cut>1.5){
      bool vintage=cut>2.5;
      vec3 baseTone=vintage?mix(plum,frTeam,.36):blue;
      vec3 bandTone=vintage?brass:mix(vec3(.61,.69,.72),frTrim,.35);
      float pin=abs(fract((y-.12*x)*78.)-.5);
      float pinstripe=(1.-smoothstep(.018,.11+fwidth(y)*78.,pin))*.17;
      float inset=smoothstep(.001,.003+aa,border)*(1.-smoothstep(.011,.014+aa,border));
      float sideTape=1.-smoothstep(.001,.002+aa,abs(border-.006));
      float twill=max(sideTape,.52*inset);
      float chevron=abs(y-.367-x*.38);
      float stripe=1.-smoothstep(.002,.003+aa,min(chevron,abs(chevron-.019)));
      vec3 tights=mix(baseTone,bandTone,max(twill,stripe)*.90);
      diffuseColor.rgb=mix(diffuseColor.rgb,tights,lower);
      frTrimMask=mix(frTrimMask,twill,lower);
      // Preserve the screen print and original embroidery under the dye.
      float cling=(1.-skin)*jerseyArea*(1.-frInk);
      vec3 dyeTone=mix(baseTone,bandTone,max(twill,pinstripe));
      diffuseColor.rgb=mix(diffuseColor.rgb,dyeTone,cling*(vintage?.49:.78));
    }
    if(frGroom.w>.5 && cut>.5 && cut<1.5){
      float hemY=.426+.056*smoothstep(.026,.104,x);
      float tights=(1.-smoothstep(.54,.547,y))*smoothstep(.26,.298,y)*frKit;
      float covered=smoothstep(hemY-.001,hemY+.001,y);
      // The centre and seat are opaque from every angle, even inverted.
      float welt=min(abs(hemY+.006-y),abs(.531-y));
      float trim=1.-smoothstep(.0015,.0025+aa,welt);
      float panelStripe=1.-smoothstep(.002,.004+aa,abs(x-.092-.31*(y-.5)));
      vec3 trunks=mix(plum,brass,max(trim,panelStripe)*.89);
      float taper=smoothstep(.275,.45,y);
      vec3 thighTone=vec3(.594,.322,.202)*(.87+.13*taper+.04*grain);
      diffuseColor.rgb=mix(diffuseColor.rgb,mix(thighTone,trunks,covered),tights);
      skin=mix(skin,1.-covered,tights);
      frTrimMask=mix(frTrimMask,trim*covered,tights);
    }
    if(cut>.5 && cut<1.5 && frGroom.w<.5){
      float waist=1.-smoothstep(.007,.011,abs(y-.51));
      float braid=1.-smoothstep(.002,.003+aa,abs(y-.398-.22*x));
      vec3 baseTone=mix(frTeam,blue,.53);
      diffuseColor.rgb=mix(diffuseColor.rgb,mix(baseTone,brass,max(waist,braid)),lower);
      frTrimMask=mix(frTrimMask,braid,lower);
    }
    // Soft underlighting and micro-relief for loaded biceps, quads and forearms.
    float t=clamp((.802-y)*7.51,0.,1.);
    float biceps=sin(t*3.14159)*frLimb.x;
    float fore=clamp((x-.195)*10.1,0.,1.);
    float forearm=frLimb.y*sin(fore*3.14159);
    float quad=frLimb.z*sin(clamp((y-.286)*4.23,0.,1.)*3.14159);
    float arch=abs(x-.077-.013*sin(18.*y));
    float furrow=exp(-pow(arch*156.,2.))*quad;
    float contourLine=abs(x-.113-.089*t-.008*sin(5.*t));
    float triceps=exp(-pow(contourLine*153.,2.))*biceps;
    float flex=frFinish.x*(.52+.48*frGroom.z);
    float relief=(.062*biceps+.046*quad+.058*forearm-.125*furrow-.096*triceps)*flex;
    diffuseColor.rgb*=1.+relief;
    reliefGain+=.014*relief;
    float vessel=panel.z-.018-.137*fore+.006*sin(fore*7.3)+.002*sin(x*320.);
    float fade=forearm*skin*frFinish.y;
    float branch=abs(vessel+.033*(fore-.46)+.002*cos(x*205.));
    float line=min(abs(vessel),branch+.00065);
    float tube=(1.-smoothstep(.00023,.0019+aa,line))*fade;
    float soft=(1.-smoothstep(.0002,.0034+aa,line))*fade;
    diffuseColor.rgb*=vec3(1.)-vec3(.20,.036,.031)*soft;
    reliefGain+=.0011*tube;
    if(frFinish.w>.5 && frLimb.y>.25 && frLocal.x<0.){
      // Faded compass rose on the inner forearm. Coverage follows the sleeve.
      vec2 p=vec2(fore-.49,vessel*8.2);
      float r=length(p), theta=atan(p.y,p.x+.00001);
      float tip=pow(abs(cos(theta*4.)),5.)*(.75+.25*cos(theta*4.));
      float rays=1.-smoothstep(.055,.069,r-.126*tip);
      float edgeLine=1.-smoothstep(.004,.012,abs(r-.155));
      float inkMark=max(edgeLine,max(rays,1.-smoothstep(.002,.008,abs(r-.199))));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.028,.042,.045),inkMark*skin*frLimb.y*(.54+.15*grain));
    }
    // Folds gather at the belt and underarm and flatten over the chest.
    float fold=sin(317.*y+sin(52.*x)*1.6+sign(panel.z)*x*29.);
    float crease=pow(.5+.5*fold,4.)*jerseyArea*(1.-skin)*(.27+.73*smoothstep(.03,.12,x));
    reliefGain-=crease*.0014;
    diffuseColor.rgb*=1.-crease*.14;
  }
`;

export const beard = `
  if(frGroom.x>.0 && frMask.x>.6 && frMask.x<1.4){
    vec3 p=vec3(abs(frLocal.x),frEyeCenter.y-frLocal.y,frLocal.z);
    float sideburn=smoothstep(.052,.079,p.x)*smoothstep(.008,.039,p.y);
    float jawline=smoothstep(.093,.105,p.y+p.x*.48+.003*grain);
    float whisker=length(vec2(p.x/.044,(p.y-.058-.34*p.x)/.009));
    float grow=max(sideburn,max(jawline,1.-smoothstep(.69,1.19,whisker)));
    grow*=smoothstep(.029,.095,p.z)*(1.-smoothstep(.119,.153,p.y))*frGroom.x;
    float comb=sin(frLocal.x*1850.+sin(90.*p.y)+p.y*344.*sign(frLocal.x));
    float clump=sin(p.x*412.+p.y*97.+sin(p.y*127.));
    float fibre=clamp(.62+.17*clump+.21*comb*detail+.09*grain,.1,1.);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.024,.014,.009),grow*fibre);
    reliefGain+=grow*fibre*.00054;
  }
`;
