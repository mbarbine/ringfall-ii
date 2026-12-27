// edge/media-delivery.js
import {byteRange,mediaPath,matchETag} from "./media-policy.js";
import {mayCacheWholeMedia} from "./media-cache-budget.js";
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
 const conditional=request.headers.has("if-none-match");
 const cacheable=mayCacheWholeMedia(entry.size,request.method,rangeHeader,conditional);
 const key=new Request(url.origin+"/__frwf_media_cache/v1/"+entry.sha256+"?type="+encodeURIComponent(entry.type));
 try{
  if(cacheable&&cache){const cached=await cache.match(key).catch(()=>null);if(cached&&cached.status===200&&cached.headers.get("etag")===etag&&cached.headers.get("content-length")===String(entry.size))return withSource(cached,"r2-cache");}
  const notModified=matchETag(request.headers.get("if-none-match"),etag);
  const metaOnly=request.method==="HEAD"||notModified;
  const object=metaOnly?await env.MEDIA.head(entry.key):await env.MEDIA.get(entry.key,range?{range}:undefined);
  if(!objectMatches(object,entry)){await object?.body?.cancel?.();return fallback();}
  if(notModified)return new Response(null,{status:304,headers});
  if(metaOnly){headers.set("Content-Length",String(entry.size));return new Response(null,{headers});}
  if(!object.body)return fallback();
  headers.set("Content-Length",String(range?.length??entry.size));
  if(range)headers.set("Content-Range","bytes "+range.offset+"-"+(range.offset+range.length-1)+"/"+entry.size);
  const response=new Response(object.body,{status:range?206:200,headers});
  if(cacheable&&cache&&ctx?.waitUntil)ctx.waitUntil(cache.put(key,response.clone()).catch(()=>{}));
  return response;
 }catch(error){
  console.warn("FRWF media fallback",path,String(error?.message??error).slice(0,160));
  return fallback();
 }
}
