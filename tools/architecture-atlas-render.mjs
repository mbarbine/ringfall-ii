// tools/architecture-atlas-render.mjs
// Deterministic indexed-color PNG renderer; no external dependencies.
export function renderDiagram(spec){
 const W=1600,H=960;
 const palette=[[246,247,244],[18,35,48],[255,255,255],[205,215,216],[13,113,114],[220,91,38],[85,105,115],[226,240,236],[250,235,222],[36,54,66],[176,195,194]];
 const p=new Uint8Array(W*H);
 const font={
 A:"0e11111f111111",B:"1e11111e11111e",C:"0e11101010110e",D:"1e11111111111e",E:"1f10101e10101f",F:"1f10101e101010",G:"0e11101711110f",H:"1111111f111111",I:"0e04040404040e",J:"0702020212120c",K:"11121418141211",L:"1010101010101f",M:"111b1515111111",N:"11191513111111",O:"0e11111111110e",P:"1e11111e101010",Q:"0e11111115120d",R:"1e11111e141211",S:"0f10100e01011e",T:"1f040404040404",U:"1111111111110e",V:"11111111110a04",W:"11111115151b11",X:"11110a040a1111",Y:"11110a04040404",Z:"1f01020408101f",
 "0":"0e11131519110e","1":"040c040404040e","2":"0e11010204081f","3":"1e01010601111e","4":"02060a121f0202","5":"1f10101e01011e","6":"0610101e11110e","7":"1f010204080808","8":"0e11110e11110e","9":"0e11110f01010c",
 " ":"00000000000000","-":"0000001f000000",".":"00000000000c0c",",":"00000000000c08",":":"000c0c000c0c00","/":"01010204081010","+":"0004041f040400","=":"00001f001f0000","<":"02040810080402",">":"08040201020408","&":"0c12140815120d","(":"02040808080402",")":"08040202020408","?":"0e110102040004",";":"000c0c000c0800","!":"04040404040004","_":"0000000000001f","'":"04040800000000","%":"19190204081313","#":"0a0a1f0a1f0a0a","|":"04040404040404"};
 function rect(x,y,w,h,c){x=Math.round(x);y=Math.round(y);w=Math.round(w);h=Math.round(h);for(let yy=Math.max(0,y);yy<Math.min(H,y+h);yy++)p.fill(c,yy*W+Math.max(0,x),yy*W+Math.min(W,x+w))}
 function txt(s,x,y,scale,c){s=String(s).toUpperCase().replace(/[–—]/g,"-").replace(/≤/g,"<=").replace(/×/g,"X").replace(/[’‘]/g,"'");for(const ch of s){const bits=font[ch]??font["?"];for(let j=0;j<7;j++){const row=parseInt(bits.slice(2*j,2*j+2),16);for(let k=0;k<5;k++)if(row&(1<<(4-k)))rect(x+k*scale,y+j*scale,scale,scale,c)}x+=6*scale}}
 function wrap(s,max){const out=[];let line="";for(const word of String(s).split(/\s+/)){if(line&&line.length+word.length+1>max){out.push(line);line=word}else line+=(line?" ":"")+word}if(line)out.push(line);return out}
 function lines(s,x,y,scale,color,max,leading){for(const [i,line] of wrap(s,max).entries())txt(line,x,y+i*leading,scale,color)}
 function arrow(x1,y1,x2,y2){let dx=Math.sign(x2-x1),dy=Math.sign(y2-y1);if(dx){rect(Math.min(x1,x2),y1-2,Math.abs(x2-x1),4,4);for(let k=0;k<13;k++)rect(x2-dx*k,y2-k,1,2*k+1,4)}else{rect(x1-2,Math.min(y1,y2),4,Math.abs(y2-y1),4);for(let k=0;k<13;k++)rect(x2-k,y2-dy*k,2*k+1,1,4)}}
 rect(0,0,W,146,1);rect(0,0,14,146,5);
 txt("FRWF2 / RINGFALL    ARCHITECTURE ATLAS",56,22,2,10);
 txt("PHASE "+spec.phase+" / "+spec.title,56,52,3,2);
 txt(spec.subtitle,56,91,2,10);
 rect(1230,18,314,29,5);txt("PROPOSED / FUTURE",1242,25,2,2);
 const xs=[56,570,1084],ys=[200,402],cw=460,ch=144;
 const pos=[[0,0],[1,0],[2,0],[2,1],[1,1],[0,1]];
 for(let i=0;i<6;i++){const [col,row]=pos[i],x=xs[col],y=ys[row],n=spec.nodes[i];
  rect(x+3,y+4,cw,ch,3);rect(x,y,cw,ch,2);rect(x,y,cw,5,4);rect(x+16,y+17,44,30,7);
  txt(String(i+1).padStart(2,"0"),x+25,y+24,2,4);
  const label=wrap(n.label,20);lines(n.label,x+75,y+20,3,1,20,24);
  lines(n.detail,x+18,y+(label.length>1?90:77),2,6,34,20);
 }
 arrow(xs[0]+cw+5,ys[0]+72,xs[1]-7,ys[0]+72);
 arrow(xs[1]+cw+5,ys[0]+72,xs[2]-7,ys[0]+72);
 arrow(xs[2]+cw/2,ys[0]+ch+5,xs[2]+cw/2,ys[1]-7);
 arrow(xs[2]-5,ys[1]+72,xs[1]+cw+7,ys[1]+72);
 arrow(xs[1]-5,ys[1]+72,xs[0]+cw+7,ys[1]+72);
 txt("DESIGN FLOW / LOGICAL RESPONSIBILITIES - NOT A LITERAL CALL GRAPH",56,166,2,6);
 const rows=[["RECOMMENDATION",spec.recommendation,7,4],["DESIGN GUARDRAIL",spec.guardrail,8,5],["ACCEPTANCE TARGET",spec.acceptance,7,4]];
 for(const [i,[label,value,bg,accent]] of rows.entries()){
   const y=582+i*104;rect(56,y,1488,91,bg);rect(56,y,5,91,accent);
   txt(label,76,y+14,2,accent);lines(value,76,y+39,2,1,118,21);
 }
 rect(0,918,W,42,1);txt("FRWF2 1.0 / OWNER-GATED / NOT IMPLEMENTATION EVIDENCE",56,932,2,10);
 txt(spec.gate,1090,932,2,10);
 function u32(v){return [(v>>>24)&255,(v>>>16)&255,(v>>>8)&255,v&255]}
 function crc(a){let n=0xffffffff;for(let b of a){n^=b;for(let j=0;j<8;j++)n=(n>>>1)^((n&1)?0xedb88320:0)}return (n^0xffffffff)>>>0}
 function chunk(t,data){let type=[...t].map(c=>c.charCodeAt(0)),body=type.concat(Array.from(data));return [...u32(data.length),...body,...u32(crc(body))]}
 const raw=new Uint8Array((W+1)*H);for(let y=0;y<H;y++)raw.set(p.subarray(y*W,(y+1)*W),y*(W+1)+1);
 const bytes=[0x78,0x01];let acc=0,bits=0;
 function put(v,n){acc|=v<<bits;bits+=n;while(bits>=8){bytes.push(acc&255);acc>>>=8;bits-=8}}
 function rev(v,n){let z=0;for(let i=0;i<n;i++)z=z*2+((v>>i)&1);return z}
 function fixed(v){let c,n;if(v<144){c=48+v;n=8}else if(v<256){c=400+v-144;n=9}else if(v<280){c=v-256;n=7}else{c=192+v-280;n=8}put(rev(c,n),n)}
 const lens=[3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258],ext=[0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0];
 put(1,1);put(1,2);
 for(let i=0;i<raw.length;){let run=0;if(i>0&&raw[i]===raw[i-1]){while(run<258&&i+run<raw.length&&raw[i+run]===raw[i-1])run++}if(run>=3){let j=lens.length-1;while(lens[j]>run)j--;fixed(257+j);if(ext[j])put(run-lens[j],ext[j]);put(0,5);i+=run}else{fixed(raw[i]);i++}}
 fixed(256);if(bits)bytes.push(acc&255);let a=1,z=0;for(let v of raw){a=(a+v)%65521;z=(z+a)%65521}bytes.push(...u32((z<<16)|a));
 const header=[...u32(W),...u32(H),8,3,0,0,0],plte=palette.flat();
 return new Uint8Array([137,80,78,71,13,10,26,10,...chunk("IHDR",header),...chunk("PLTE",plte),...chunk("IDAT",bytes),...chunk("IEND",[])]);
}
