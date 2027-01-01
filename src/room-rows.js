import {roomBySize} from "./room-formats.js";
// Optional live transport encoding. Public projection and recorded frames
// keep their positional rows. Three 31-bit masks cover the 91-field ground
// pose and its two optional traversal fields. A missing position reconstructs
// as JSON null, distinct from 0, false, an empty history or an empty string.
// Only fixed, public, already-projected fields may be moved into a tuple.
// Keep uncommon fields verbatim and leave short records alone. A missing
// private choice must stay absent. These indices are part of this encoding.
const poses=["tick","instance","pressId","actionInstance","actionStartedAt","actionPressId",
  "mode","action","target","duration","guard","hit","strikeKey","chain","kicks","rear","switches",
  "airFrom","turnStart","takeoff","spillLanding","stepIn","pressSide","dragSide","reaction",
  "gripLink","vx","vz","landed"];
const inputs=["seq","tick","pressId","status"];
const poseSet=new Set(poses),inputSet=new Set(inputs);

function tuple(record,keys,known){
  const values=[];
  for(const key of keys){
    if(record[key]===undefined)return record;
    values.push(record[key]);
  }
  const extra=Object.entries(record).filter(([k])=>!known.has(k));
  if(extra.length)values.push(Object.fromEntries(extra));
  return values;
}

function records(value,keys,limit){
  if(!Array.isArray(value)||value.length>limit)return null;
  const list=[];
  for(const item of value){
    if(!Array.isArray(item)){
      if(!item||typeof item!=="object")return null;
      list.push(item);
      continue;
    }
    const len=keys.length,extra=item[len];
    if(item.length!==len&&(item.length!==len+1||!extra||
       typeof extra!=="object"||Array.isArray(extra)))return null;
    const obj={...extra};
    for(let j=0;j<len;j++){
      if(Object.hasOwn(obj,keys[j]))return null;
      obj[keys[j]]=item[j];
    }
    list.push(obj);
  }
  return list;
}

export function sparseRoomRows(frame){
  if(!frame.p.every(row=>(row.length===91||row.length===93)&&
     Array.isArray(row[69])&&Array.isArray(row[70])))return frame;
  const p=frame.p.map(row=>{
    const out=[row.length,0,0,0];
    for(let i=0;i<row.length;i++){
      const v=row[i];
      if(v==null)continue;
      out[1+Math.floor(i/31)]|=1<<(i%31);
      out.push(i===69?v.map(t=>tuple(t,poses,poseSet)):
        i===70?v.map(t=>tuple(t,inputs,inputSet)):v);
    }
    return out;
  });
  return {...frame,sparse:1,p};
}

function dense(row){
  if(!Array.isArray(row))return null;
  const n=row[0];
  if((n!==91&&n!==93)||row.length>n+4)return null;
  for(let j=1;j<=3;j++){
    const mask=row[j];
    if(!Number.isInteger(mask)||mask<0||mask>0x7fffffff||
       (j===3&&mask>>>(n-62)))return null;
  }
  let cursor=4;
  const out=new Array(n).fill(null);
  for(let i=0;i<n;i++)if(row[1+Math.floor(i/31)]&(1<<(i%31))){
    if(row[cursor]==null)return null;
    const v=row[cursor++];
    out[i]=i===69?records(v,poses,8):i===70?records(v,inputs,16):v;
    if(out[i]==null)return null;
  }
  return cursor===row.length?out:null;
}

export function expandRoomRows(frame){
  if(!frame||!Object.hasOwn(frame,"sparse"))return frame;
  if(frame.sparse!==1||!Array.isArray(frame.p)||!roomBySize(frame.p.length))return null;
  const {sparse,p,...rest}=frame;
  const rows=p.map(dense);
  return rows.every(Boolean)?{...rest,p:rows}:null;
}
