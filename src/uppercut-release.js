const unit=x=>Math.max(0,Math.min(1,x));
const ease=x=>{const t=unit(x);return t*t*(3-2*t);};

export const risingReleaseMove=id=>id==="uppercut" || id==="running_uppercut" || id==="corkscrew_uppercut";

// Advance away from the saved surface, not toward the moving receiver.
// Weight is one on the rise; the existing fit fade still owns the return.
export function risingUppercutRelease(point,since,angle,side,move) {
  const swing=ease((since-.024)/.059);
  const lift=move==="running_uppercut"?.23:.195;
  const outside=(move==="corkscrew_uppercut"?.112:.057)*side;
  point.x+=swing*outside*Math.cos(angle);
  point.z-=swing*outside*Math.sin(angle);
  point.y+=swing*lift;
  return point;
}
