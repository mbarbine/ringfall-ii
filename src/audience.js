// src/audience.js
// Seat identities come from the booking. No frame rate or gameplay RNG
// affects a fan's colours, allegiances, rhythm or response time.
export function spectator(seed,seat,count){
  let n=((seed^Math.imul(seat+9,0x85ebca6b))>>>0)||1;
  const draw=()=>{n^=n<<13;n^=n>>>17;n^=n<<5;return (n>>>0)/4294967296;};
  return {phase:draw()*31.4159,favorite:Math.floor(draw()*count),
    energy:.38+draw()*.83,delay:.09+draw()*.41,tempo:.68+draw()*.61,
    tint:draw(),look:draw(),outfit:draw(),stature:.918+draw()*.148,
    width:.88+draw()*.37,quiet:draw()<.24,habit:Math.floor(draw()*5),habitSpeed:.59+draw()*.66};
}
// Clip the view segment to the height of a spectator before testing its
// horizontal distance. This also catches a lens inside a row or directly
// above a fan. Simulation roots remain a fallback for unposed previews.
export function blocksView(p,eye,targets,radius=.78,height=2.38){
  const x=p.x-eye.x,z=p.z-eye.z;
  const bottom=(p.level??p.y)-eye.y-.08,top=bottom+height+.16;
  for(const target of targets){
    if(target.eliminated)continue;
    const dx=target.x-eye.x,dz=target.z-eye.z;
    const dy=(target.y??((target.outside?-.67:0)+.13))-eye.y;
    let lo=0,hi=1;
    if(Math.abs(dy)<1e-6){
      if(bottom>0 || top<0)continue;
    }else{
      lo=Math.max(0,(dy>0?bottom:top)/dy);
      hi=Math.min(1,(dy>0?top:bottom)/dy);
      if(lo>hi)continue;
    }
    const along=(x*dx+z*dz)/(dx*dx+dz*dz||1);
    const t=Math.max(lo,Math.min(hi,along));
    const lateral=x-dx*t,depth=z-dz*t;
    const width=radius+t*.25;
    if(lateral*lateral+depth*depth<width*width)return true;
  }
  return false;
}
