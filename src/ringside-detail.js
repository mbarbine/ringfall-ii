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
    // The pectoral shelf turns up into the anterior deltoid. Use a broad
    // ramp under fabric so the print stays continuous over the body.
    float pecMask=frLimb.w*smoothstep(.007,.043,panel.z)*(1.-smoothstep(.087,.129,x));
    float pecY=y-.702-.025*smoothstep(.039,.109,x)-.009*(1.-smoothstep(.0,.031,x));
    float pec=(smoothstep(-.012,.018,pecY)*(1.-smoothstep(.041,.089,pecY))
      -.75*(1.-smoothstep(.0,.017,abs(pecY))))*pecMask;
    float sternum=(1.-smoothstep(.001,.013,x))*pecMask*smoothstep(.69,.74,y)*(1.-smoothstep(.77,.82,y));
    float deltoid=frLimb.x*(1.-smoothstep(.012,.052,length(vec2(x-.129,y-.793))));
    float relief=(.084*biceps+.074*quad+.067*forearm-.148*furrow-.112*triceps+
      .085*pec-.087*sternum+.104*deltoid)*flex;
    diffuseColor.rgb*=1.+relief;
    reliefGain+=.019*relief;
    float vessel=panel.z-.018-.137*fore+.006*sin(fore*7.3)+.002*sin(x*320.);
    float fade=forearm*skin*frFinish.y;
    float branch=abs(vessel+.033*(fore-.46)+.002*cos(x*205.));
    float line=min(abs(vessel),branch+.00065);
    float tube=(1.-smoothstep(.00023,.0019+aa,line))*fade;
    float soft=(1.-smoothstep(.0002,.0034+aa,line))*fade;
    float upperLine=abs(x-.139-t*.077+.004*sin(10.*t)+.0011*sin(39.*t));
    float cephalic=biceps*skin*frFinish.y*smoothstep(-.006,.022,panel.z);
    diffuseColor.rgb*=vec3(1.)-vec3(.20,.046,.028)*(soft+.67*cephalic*(1.-smoothstep(.0003,.0038+aa,upperLine)));
    reliefGain+=.0011*tube+.00087*cephalic*(1.-smoothstep(.0002,.0021+aa,upperLine));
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
    float warp=y+.004*sin(panel.x*62.+panel.z*35.)+.075*panel.x;
    vec3 folds=vec3(warp-.555-.15*x,warp-.613+.231*x,warp-.656-.51*x);
    vec3 tension=vec3(1.-smoothstep(.04,.09,abs(panel.x+.016)),
      smoothstep(.018,.086,x),smoothstep(.051,.114,x));
    vec3 width=vec3(.005,.007,.011)+aa;
    vec3 valleys=1.-smoothstep(vec3(0.),width,abs(folds));
    vec3 ridges=1.-smoothstep(vec3(0.),1.8*width,abs(folds-width));
    float crease=dot(tension,valleys-.48*ridges)*jerseyArea*(1.-skin);
    reliefGain-=crease*.0018;
    diffuseColor.rgb*=1.-crease*.128;
  }
`;

// Skin oil, mottling and pore relief share a stable, filtered bind-space
// field. Keep the cornea, costume, ink and blood on their own finishes.
export const complexion = `
  float frOil=0.;
  {
    float dermis=skin*(1.-smoothstep(1.25,1.56,frMask.x));
    vec2 patchUV=frLocal.xy+vec2(.53,-.32)*frLocal.z;
    float fleck=sin(153.*patchUV.x+sin(191.*patchUV.y))*sin(97.*patchUV.y-52.*patchUV.x);
    vec2 tiny=patchUV*624.;
    float nearSkin=1.-smoothstep(.51,1.35,length(fwidth(tiny)));
    vec2 jitter=fract(floor(tiny)*vec2(.431,.319)+floor(tiny.yx)*vec2(.578,.462));
    vec2 porePoint=fract(tiny)-.28-.44*jitter;
    float pit=(1.-smoothstep(.001,.083,dot(porePoint,porePoint)))*nearSkin;
    vec2 faceXY=vec2(abs(frLocal.x),frEyeCenter.y-frLocal.y)*(1.72/max(.1,frEyeCenter.y));
    float faceGate=smoothstep(-.054,-.026,frLocal.z-frEyeCenter.z)*smoothstep(-.10,-.03,faceXY.y)
      *(1.-smoothstep(.105,.144,faceXY.y))*frMask.x;
    float socket=(1.-smoothstep(.48,1.29,length((faceXY-vec2(.032,.002))*vec2(38.,55.))));
    float cheek=(1.-smoothstep(.24,1.04,length((faceXY-vec2(.049,.027))*vec2(33.,42.))));
    float nose=1.-smoothstep(.006,.028,faceXY.x);
    float smile=abs(faceXY.x-.017-.018*smoothstep(.032,.088,faceXY.y));
    float fold=(1.-smoothstep(.0004,.0046,smile))*smoothstep(.032,.047,faceXY.y)
      *(1.-smoothstep(.059,.087,faceXY.y));
    float warmTone=(.31*fleck+faceGate*(cheek+.44*nose))*(.76+.24*frWet);
    diffuseColor.rgb*=1.+dermis*(vec3(.054,-.052,-.063)*warmTone-.051*pit
      -faceGate*(.164*socket+.091*fold));
    reliefGain+=dermis*(.000052*fleck-.000037*pit-.00037*faceGate*fold);
    frOil=dermis*(.033*fleck-.031*(grain-.5)*detail-.059*pit+
      faceGate*(.079*nose+.034*cheek+.046*(1.-smoothstep(-.031,-.015,faceXY.y))));
  }
`;

export const beard = `
  if(frGroom.x>.0 && frMask.x>.6 && frMask.x<1.4){
    vec3 p=vec3(abs(frLocal.x),frEyeCenter.y-frLocal.y,frLocal.z);
    float sideburn=smoothstep(.052,.079,p.x)*smoothstep(.008,.039,p.y);
    p.xy*=1.72/max(.1,frEyeCenter.y);
    float jawline=smoothstep(.083,.102,p.y+p.x*.56+.004*grain);
    float whisker=length(vec2(p.x/.044,(p.y-.058-.34*p.x)/.009));
    float lips=1.-smoothstep(.77,1.14,length(vec2(p.x/.030,(p.y-.074)/.012)));
    float grow=max(sideburn,max(jawline,1.-smoothstep(.69,1.19,whisker)))*(1.-lips);
    grow*=smoothstep(.029,.095,p.z)*(1.-smoothstep(.119,.153,p.y))*frGroom.x;
    float comb=sin(frLocal.x*1850.+sin(90.*p.y)+p.y*344.*sign(frLocal.x));
    float clump=sin(p.x*412.+p.y*97.+sin(p.y*127.));
    float fibre=clamp(.79+.10*clump+.17*comb*detail+.12*grain,.1,1.);
    frOil-=.17*grow;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.024,.014,.009),grow*fibre);
    reliefGain+=grow*fibre*.00054;
  }
`;
