// edge/media-delivery.js
import {byteRange,mediaPath,matchETag} from "./media-policy.js";
import {createMediaFillBudget,mayCacheWholeMedia,maxWholeMediaCacheBytes,mediaCacheV2Enabled} from "./media-cache-budget.js";
const fillBudget=createMediaFillBudget();
const immutable="public, max-age=31536000, immutable";
const validEntry=e=>e&&/^[a-f0-9]{64}$/.test(e.sha256)&&Number.isSafeInteger(e.size)&&e.size>0&&
  e.key==="media/v1/"+e.sha256&&typeof e.type==="string"&&/^(?:image|audio|video|model)\/[a-z0-9.+-]+$/.test(e.type);
export function objectMatches(object,entry){
 if(!object||object.size!==entry.size)return false;
 const digest=object.checksums?.sha256;
 if(digest==null)return true;
 if(!(digest instanceof ArrayBuffer)||digest.byteLength!==32)return false;
 return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("")===entry.sha256;
}
function responseHeaders(entry){
 return new Headers({"Content-Type":entry.type,"Cache-Control":immutable,"ETag":'"sha256-'+entry.sha256+'"',
   "Accept-Ranges":"bytes","X-Content-Type-Options":"nosniff","X-FRWF-Media":"r2"});
}
const withSource=(response,source)=>{const headers=new Headers(response.headers);headers.set("X-FRWF-Media",source);return new Response(response.body,{status:response.status,statusText:response.statusText,headers});};
// A discarded cache/body branch must not block delivery while the other
// branch of a tee is still being consumed by the client.
function cancelUnused(response){
 try{void response?.body?.cancel?.()?.catch?.(()=>{});}catch{}
}
function contentRange(range,size){return "bytes "+range.offset+"-"+(range.offset+range.length-1)+"/"+size;}
function returnedRangeMatches(object,range,size){
 const actual=object.range;
 if(actual==null)return !range;
 const expected=range??{offset:0,length:size};
 return actual.offset===expected.offset&&actual.length===expected.length;
}
// Cloudflare Cache API can slice a stored complete response. Only pass a
// canonical range to match(), never caller cookies/auth/validators. A cache
// miss or unexpected metadata falls through to the ordinary origin path.
async function warmMedia(cache,key,request,entry,headers,range,notModified){
 let cached;
 try{
  const slice=request.method==="GET"&&!notModified&&range;
  const lookup=slice?new Request(key,{headers:{Range:"bytes="+slice.offset+"-"+(slice.offset+slice.length-1)}}):key;
  cached=await cache.match(lookup);
  if(!cached)return null;
  const length=String(slice?slice.length:entry.size),encoding=cached.headers.get("content-encoding");
  if(cached.status!==(slice?206:200)||cached.headers.get("etag")!==headers.get("etag")||
     cached.headers.get("content-type")!==entry.type||cached.headers.get("content-length")!==length||
     cached.headers.get("content-range")!==(slice?contentRange(slice,entry.size):null)||
     (encoding&&encoding!=="identity")||!cached.body){cancelUnused(cached);return null;}
  headers.set("X-FRWF-Media","r2-cache");
  if(notModified){cancelUnused(cached);return new Response(null,{status:304,headers});}
  headers.set("Content-Length",length);
  if(request.method==="HEAD"){cancelUnused(cached);return new Response(null,{headers});}
  if(slice)headers.set("Content-Range",contentRange(slice,entry.size));
  return new Response(cached.body,{status:slice?206:200,headers});
 }catch{cancelUnused(cached);return null;}
}
function scheduleFill(response,key,entry,env,cache,ctx){
 const release=fillBudget.reserve(entry.size,env);
 if(!release)return;
 let copy;
 try{copy=response.clone();}catch{release();return;}
 // Start in the originating request's context. The budget holds only
 // counters; no shared request promise or stream is exposed to others.
 let registered=true;
 const task=Promise.resolve().then(()=>registered?cache.put(key,copy):cancelUnused(copy)).catch(()=>cancelUnused(copy)).finally(release);
 try{ctx.waitUntil(task);}catch{registered=false;/* Optional caching must not replace a valid response. */}
}
export async function deliverMedia(request,env,ctx,manifest,cache){
 const url=new URL(request.url),path=url.pathname;
 if(!["GET","HEAD"].includes(request.method)||!mediaPath(path)||!Object.hasOwn(manifest,path)||!validEntry(manifest[path]))return null;
 const entry=manifest[path],headers=responseHeaders(entry),etag=headers.get("etag");
 const fallback=async()=>withSource(await env.ASSETS.fetch(request),"static-fallback");
 if(!env.MEDIA)return fallback();
 // Non-supported preconditions or multipart/malformed ranges use the existing static origin.
 if(request.headers.has("if-match")||request.headers.has("if-unmodified-since")||request.headers.has("if-modified-since"))return fallback();
 const rangeHeader=request.method==="GET"&&(!request.headers.has("if-range")||request.headers.get("if-range")===etag)?request.headers.get("range"):null;
 const range=byteRange(rangeHeader,entry.size);
 if(range===false)return fallback();
 const conditional=request.headers.has("if-none-match"),v2=mediaCacheV2Enabled(env);
 const notModified=matchETag(request.headers.get("if-none-match"),etag);
 const cacheable=mayCacheWholeMedia(entry.size,request.method,rangeHeader,conditional);
 const key=new Request(url.origin+"/__frwf_media_cache/v1/"+entry.sha256+"?type="+encodeURIComponent(entry.type));
 try{
  if(v2&&cache&&entry.size<=maxWholeMediaCacheBytes){
   const cached=await warmMedia(cache,key,request,entry,new Headers(headers),range,notModified);
   if(cached)return cached;
  }else if(!v2&&cacheable&&cache){const cached=await cache.match(key).catch(()=>null);if(cached&&cached.status===200&&cached.headers.get("etag")===etag&&cached.headers.get("content-length")===String(entry.size))return withSource(cached,"r2-cache");}
  const metaOnly=request.method==="HEAD"||notModified;
  const object=metaOnly?await env.MEDIA.head(entry.key):await env.MEDIA.get(entry.key,range?{range}:undefined);
  if(!objectMatches(object,entry)||(v2&&!metaOnly&&!returnedRangeMatches(object,range,entry.size))){
   if(v2)cancelUnused(object);else await object?.body?.cancel?.();
   return fallback();
  }
  if(notModified)return new Response(null,{status:304,headers});
  if(metaOnly){headers.set("Content-Length",String(entry.size));return new Response(null,{headers});}
  if(!object.body)return fallback();
  headers.set("Content-Length",String(range?.length??entry.size));
  if(range)headers.set("Content-Range",contentRange(range,entry.size));
  const response=new Response(object.body,{status:range?206:200,headers});
  if(cacheable&&cache&&ctx?.waitUntil){
   if(v2)scheduleFill(response,key,entry,env,cache,ctx);
   else ctx.waitUntil(cache.put(key,response.clone()).catch(()=>{}));
  }
  return response;
 }catch(error){
  console.warn("FRWF media fallback",path,String(error?.message??error).slice(0,160));
  return fallback();
 }
}
