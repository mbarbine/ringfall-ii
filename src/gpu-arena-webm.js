// Single-track WebM for this eight-second Film Studio cut. Only accept
// displayed, ordered VP8 frames. No input file parser or external media.
const videoLimit=64*1024*1024;
const bytes=(...values)=>Uint8Array.from(values);
function unsigned(n,width){
 if(!Number.isSafeInteger(n)||n<0)throw RangeError("Invalid WebM number");
 if(width==null){
  width=1;
  while(n>=256**width)width++;
 }
 const out=new Uint8Array(width);
 for(let i=width-1;i>=0;i--){
  out[i]=n%256;
  n=Math.floor(n/256);
 }
 if(n)throw RangeError("WebM number too large");
 return out;
}
function size(length){
 // Reserve the all-ones value for unknown lengths. All sizes here are known.
 let width=1;
 while(length>=2**(7*width)-1)width++;
 return unsigned(length+2**(7*width),width);
}
function float64(n){
 const out=new Uint8Array(8);
 new DataView(out.buffer).setFloat64(0,n);
 return out;
}
const string=value=>new TextEncoder().encode(value);
const lengthOf=parts=>parts.reduce((sum,data)=>sum+data.byteLength,0);
function element(id,...parts){
 const payload=parts.flat();
 return [unsigned(id),size(lengthOf(payload)),...payload];
}
const integer=(id,n)=>element(id,unsigned(n));
const infoId=0x1549a966,tracksId=0x1654ae6b,cuesId=0x1c53bb6b;
const segmentId=0x18538067,clusterId=0x1f43b675;
function seekHead(info,tracks,cues){
 const seek=(id,offset)=>element(0x4dbb,element(0x53ab,unsigned(id)),element(0x53ac,unsigned(offset,4)));
 return element(0x114d9b74,seek(infoId,info),seek(tracksId,tracks),seek(cuesId,cues));
}
function assemble(width,height,fps,count,clusters){
 const ebml=element(0x1a45dfa3,integer(0x4286,1),integer(0x42f7,1),integer(0x42f2,4),integer(0x42f3,8),
  element(0x4282,string("webm")),integer(0x4287,2),integer(0x4285,2));
 const app=string("FRWF2 Film Studio");
 const info=element(infoId,integer(0x2ad7b1,1000000),element(0x4489,float64(count*1000/fps)),
  element(0x4d80,app),element(0x5741,app));
 const track=element(0xae,integer(0xd7,1),integer(0x73c5,1),integer(0x83,1),integer(0x9c,0),
  element(0x86,string("V_VP8")),integer(0x23e383,Math.round(1e9/fps)),
  element(0xe0,integer(0xb0,width),integer(0xba,height)));
 const tracks=element(tracksId,track);
 // Fixed-width positions allow the entire keyframe index to precede the
 // media without moving offsets on the second pass. All positions are
 // relative to the first byte after the Segment size field.
 const first=lengthOf(seekHead(0,0,0)),second=first+lengthOf(info),third=second+lengthOf(tracks);
 const seeks=seekHead(first,second,third);
 const media=clusters.map(({at,blocks})=>element(clusterId,integer(0xe7,at),...blocks));
 function index(offset){
  return element(cuesId,...clusters.map(({at},i)=>{
   const point=element(0xbb,integer(0xb3,at),
    element(0xb7,integer(0xf7,1),element(0xf1,unsigned(offset,4))));
   offset+=lengthOf(media[i]);
   return point;
  }));
 }
 const cues=index(third+lengthOf(index(0)));
 const segment=element(segmentId,seeks,info,tracks,cues,...media);
 return new Blob([...ebml,...segment],{type:"video/webm"});
}

export const frameTimeUs=(index,fps)=>Math.round(index*1e6/fps);

export function filmWebM({width,height,fps,count,maxBytes=videoLimit}){
 if(![width,height,count,maxBytes].every(Number.isSafeInteger)||width<1||width>3840||height<1||height>2160||
    count<2||count>481||![15,30,60].includes(fps)||maxBytes<1||maxBytes>videoLimit)
  throw RangeError("Invalid Film Studio video dimensions or duration");
 const clusters=[];
 let index=0,total=0,closed=false;
 function append(chunk){
  if(closed||index>=count||chunk.timestamp!==frameTimeUs(index,fps)||
     !["key","delta"].includes(chunk.type))throw Error("Missing or out-of-order video frame");
  const key=chunk.type==="key",length=chunk.byteLength;
  if(!Number.isSafeInteger(length)||length<(key?10:3)||!index&&!key)throw Error("Incomplete VP8 frame");
  if(total+length>maxBytes)throw Error("Video size limit reached. Trim the cut.");
  const data=new Uint8Array(length);
  chunk.copyTo(data);
  if(!(data[0]&16)||key!==!(data[0]&1))throw Error("Expected one displayed VP8 frame per tick");
  if(key&&(data[3]!==157||data[4]!==1||data[5]!==42||
      (data[6]+256*data[7])!==width||(data[8]+256*data[9])!==height))
   throw Error("Unexpected VP8 key frame size");
  const at=Math.round(index*1000/fps);
  if(key)clusters.push({at,blocks:[]});
  const group=clusters.at(-1),relative=at-group.at;
  if(relative>32767)throw Error("Missing video key frame");
  // Track 1, big-endian signed millisecond offset and SimpleBlock flags.
  const block=element(0xa3,bytes(0x81,relative>>8,relative&255,key?0x80:0),data);
  group.blocks.push(block);
  total+=lengthOf(block);index++;
 }
 function finish(){
  if(closed||index!==count)throw Error("Incomplete video. No file saved.");
  closed=true;
  const blob=assemble(width,height,fps,count,clusters);
  clusters.length=0;
  if(blob.size>maxBytes)throw Error("Video size limit reached. Trim the cut.");
  return blob;
 }
 return {append,finish};
}
