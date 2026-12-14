// src/audience.js
// Seat identities come from the booking. No frame rate or gameplay RNG
// affects a fan's colours, allegiances, rhythm or response time.
export function spectator(seed,seat,count){
  let n=(seed^Math.imul(seat+9,0x85ebca6b))>>>0;
  const draw=()=>{n^=n<<13;n^=n>>>17;n^=n<<5;return (n>>>0)/4294967296;};
  return {phase:draw()*31.4159,favorite:Math.floor(draw()*count),
    energy:.38+draw()*.83,delay:.09+draw()*.41,tempo:.68+draw()*.61,
    tint:draw(),look:draw(),outfit:draw(),stature:.918+draw()*.148,
    width:.88+draw()*.37,quiet:draw()<.24};
}
export function blocksView(p,eye,players){
  for(const f of players){
    if(f.eliminated)continue;
    const x=f.x-eye.x,z=f.z-eye.z;
    const d=x*x+z*z;
    if(d<.001)continue;
    const k=((p.x-eye.x)*x+(p.z-eye.z)*z)/d;
    if(k<-.1 || k>1.02)continue;
    const y=eye.y+( (f.outside?-.67:0)+.13-eye.y)*k;
    if(y>p.level+2.25)continue;
    const delta=Math.hypot(eye.x+x*k-p.x,eye.z+z*k-p.z);
    if(delta<.83+k*.74)return true;
  }
  return false;
}
