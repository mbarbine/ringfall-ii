const unit=x=>Math.max(0,Math.min(1,x));
const ease=x=>{const t=unit(x);return t*t*(3-2*t);};

// Preserve the rear tie's waist grip at takeoff. The leading hand opens
// first; the posting hand leaves the waist before the receiver touches down.
export function rearGermanWaist(phase,side,lead) {
 const extension=ease((phase-.12)/.46);
 const release=lead?ease((phase-.55)/.20):ease((phase-.63)/.19);
 return {x:side*.175,y:.17-.068*extension,z:.065-.028*extension,weight:1-release};
}
