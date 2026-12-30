// Local observation only. No room IDs, ticket, commands, frame bodies,
// actor names, chat, endpoint or other request content enters a record.
export const clockTag='FRWF_LOCAL_CLOCK_V1 ';
export const gapMs=250;
const valid=n=>Number.isSafeInteger(n)&&n>=0;
export function cadence(write){
  let prior=null,last=null,seq=0,lastBeat=-Infinity,clockBack=0;
  return (now,wall,tick,absent)=>{
    if(![now,wall,tick,absent].every(Number.isFinite))return;
    const delta=prior===null?0:now-prior;
    const age=last===null?0:wall-last;
    if(delta<0||age<0)clockBack++;
    // Emit first, infrequent landmarks and every scheduling interruption.
    // No feedback to the source timer and no attempt to repay any credit.
    if(delta>=gapMs||age>=gapMs||delta<0||age<0||wall-lastBeat>=5000){
      write([++seq,Math.trunc(wall),tick,Math.round(delta*1000),Math.round(age),absent,clockBack]);
      lastBeat=wall;
    }
    prior=now;last=wall;
  };
}
export function readPulse(line){
  const at=line.indexOf(clockTag);
  if(at<0||line.length>1024)return null;
  const packed=line.slice(at+clockTag.length).trim();
  if(!/^\[\d+,\d+,\d+,-?\d+,-?\d+,\d+,\d+\]$/.test(packed))return null;
  const values=JSON.parse(packed);
  if(!values.every(Number.isSafeInteger))return null;
  const [sequence,wall,tick,micros,dt,absent,clockBack]=values;
  if(sequence<1||wall<1||absent>4||tick>1e7)return null;
  return {sequence,wall,tick,micros,dt,absent,clockBack};
}

export function socketCadence(){
  let before=null,total=0,lastTick=0,maximum=0,delayed=0,reversals=0;
  const gaps=[];
  return {
    frame(at,tick){
      if(!Number.isFinite(at)||!valid(tick))return;
      if(before!==null){
        const dt=at-before;
        if(dt<0||tick<lastTick)reversals++;
        maximum=Math.max(maximum,dt);
        if(dt>=gapMs){
          delayed++;
          if(gaps.length<128)gaps.push({from:lastTick,to:tick,at:Math.round(at),ms:Math.round(dt)});
        }
      }
      before=at;total++;lastTick=tick;
    },
    read:()=>({total,lastTick,maximum,delayed,reversals,gaps:gaps.map(row=>({...row})),omitted:delayed-gaps.length})
  };
}

// Only confirm that bookings finished during the observed match. Keep
// selected seeds, fighters, results and private match patterns out.
export const showTag='FRWF_LOCAL_BOOKING_V1 ';
export function readBooking(line){
  const at=line.indexOf(showTag);
  if(at<0||line.length>1024)return null;
  const row=line.slice(at+showTag.length).trim();
  if(!/^\[\d+,\d+,\d+,\d+,\d+,\d+\]$/.test(row))return null;
  const [start,end,sequence,current,next,failures]=JSON.parse(row);
  if(![start,end,sequence,current,next,failures].every(valid)||!start||end<start||failures>6||
      (next&&current>=next)||(!failures&&(!current||!next)))return null;
  return {start,end,sequence,current,next,failures};
}
