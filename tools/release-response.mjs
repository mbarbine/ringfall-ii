// tools/release-response.mjs — Validate and bound authoritative release metadata.
const maxMetadataBytes = 64 * 1024;

function hasNoStore(value) {
  // A comma inside a quoted extension is not a directive separator.
  let quoted=false,escaped=false,part="",found=false;
  for(const char of value){
    if(escaped){escaped=false;part+=char;continue;}
    if(quoted && char==="\\"){escaped=true;part+=char;continue;}
    if(char==='"')quoted=!quoted;
    if(char===","&&!quoted){found||=part.trim().toLowerCase()==="no-store";part="";}
    else part+=char;
  }
  return !quoted&&!escaped&&(found||part.trim().toLowerCase()==="no-store");
}

function rejectResponse(response,message){
  // Cancel without waiting on an independent branch of a tee'd body.
  void response.body?.cancel().catch(()=>{});
  throw Error(message);
}

export async function readReleaseMetadata(response){
  if(!hasNoStore(response.headers.get("cache-control")??""))
    rejectResponse(response,"Release metadata is not marked no-store");
  const mime=(response.headers.get("content-type")??"").split(";")[0].trim().toLowerCase();
  if(mime!=="application/json")
    rejectResponse(response,"Unexpected content type for /api/release");
  const reader=response.body?.getReader();
  if(!reader)throw Error("Missing release metadata body");
  const chunks=[];let bytes=0;
  try{
    for(;;){
      const {done,value}=await reader.read();
      if(done)break;
      bytes+=value.byteLength;
      if(bytes>maxMetadataBytes)throw Error("Release metadata exceeds byte limit");
      chunks.push(value);
    }
    return JSON.parse(Buffer.concat(chunks,bytes).toString("utf8"));
  }finally{
    void reader.cancel().catch(()=>{});
    reader.releaseLock();
  }
}
