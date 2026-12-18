// edge/media-policy.js
// Only explicitly catalogued fingerprinted public media are eligible for R2.
export function byteRange(value,size){
 if(value==null)return null;
 const m=/^bytes=(\d*)-(\d*)$/.exec(value);
 if(!m||(!m[1]&&!m[2]))return false;
 if(!Number.isSafeInteger(size)||size<=0)return false;
 const a=m[1]?Number(m[1]):null,b=m[2]?Number(m[2]):null;
 if((a!==null&&!Number.isSafeInteger(a))||(b!==null&&!Number.isSafeInteger(b)))return false;
 if(a===null){if(b<=0)return false;const length=Math.min(b,size);return {offset:size-length,length};}
 if(a>=size||b!==null&&b<a)return false;
 return {offset:a,length:Math.min(size-1,b??size-1)-a+1};
}
export function mediaPath(path){
 return /^\/(?:characters|optimized|venue\/(?:completion|surfaces)|audio)\/[A-Za-z0-9_-]+(?:[.-][A-Za-z0-9_-]+)*[.-][a-f0-9]{12,64}\.(?:glb|webp|avif|png|jpg|jpeg|ktx2|mp3|ogg|wav|mp4|webm)$/.test(path);
}
export function matchETag(value,etag){return !!value&&value.split(",").some(v=>v.trim()==="*"||v.trim().replace(/^W\//,"")===etag);}
