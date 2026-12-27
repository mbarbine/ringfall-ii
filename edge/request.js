// edge/request.js
const reject=(error,status)=>Response.json({error},{status,headers:{"Cache-Control":"no-store"}});

// Content-Length is only a hint. Count actual bytes before parsing or forwarding.
async function limitedBody(request,limit) {
  const claimed=Number(request.headers.get("content-length"));
  if(Number.isFinite(claimed) && claimed>limit)return {error:reject("Request too large",413)};
  const reader=request.body?.getReader();
  if(!reader)return {error:reject("Body required",400)};
  const chunks=[];let size=0;
  try {
    for(;;) {
      const {done,value}=await reader.read();
      if(done)break;
      size+=value.byteLength;
      if(size>limit) {
        // A known oversized body must not wait for underlying transport cleanup.
        // Cancellation can remain pending (e.g. a tee) or reject after disconnect.
        void reader.cancel().catch(()=>{});
        return {error:reject("Request too large",413)};
      }
      if(value.byteLength)chunks.push(value);
    }
    const body=new Blob(chunks);
    const headers=new Headers(request.headers);
    headers.set("content-length",String(size));
    return {body,request:new Request(request,{headers,body})};
  } catch {
    return {error:reject("Invalid body",400)};
  } finally {reader.releaseLock();}
}

export async function smallText(request,limit) {
  const result=await limitedBody(request,limit);
  return result.error?result:{request:result.request,value:await result.body.text()};
}

export async function smallJSON(request,limit) {
  if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type")??""))
    return {error:reject("JSON required",415)};
  const result=await smallText(request,limit);
  if(result.error)return result;
  try {
    const value=JSON.parse(result.value);
    if(!value || typeof value!=="object" || Array.isArray(value))
      return {error:reject("JSON object required",400)};
    return {value,request:result.request};
  } catch {return {error:reject("Invalid JSON body",400)};}
}
