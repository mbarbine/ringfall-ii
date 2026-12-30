import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {simulate} from '../../tools/dockyard/episode.js';
import {landingWindow} from '../../tools/dockyard/landing-study.js';
import {runTrial} from '../../tools/dockyard/decision.js';
import {validateProbe} from '../../tools/dockyard/ingest.mjs';
import {alignPhases,trackPair} from '../../tools/dockyard/tracking.js';
import {names,reconstruct} from '../../tools/dockyard/reconstruct.js';
import {decodeTake,encodeTake,inspectionPacket,maximumTakeBytes} from '../../tools/dockyard/take.js';
import {sampleReference} from '../../tools/dockyard/reference.js';
import {validatePermit} from '../../tools/dockyard/learning.mjs';
import {repair,validateBinding} from '../../tools/dockyard/compile.mjs';
import {matchPractice,poseFeatures,compatiblePair} from '../../src/motion-lab-matching.js';

const hash='1'.repeat(64);
test('the landing window follows the receiving wrestler when the lifter is already ready',()=>{
  for(const seat of [0,1]){
    const ep=simulate({seat});
    assert.equal(ep.ready[seat],ep.beat);
    const {start,end}=landingWindow(ep);
    assert.equal(start,ep.beat-8);
    assert.equal(end,ep.beat+32);
    assert.ok(end<ep.ready[1-seat]);
    assert.throws(()=>landingWindow({...ep,ready:[ep.beat,ep.beat]}),/window/);
    assert.throws(()=>landingWindow(simulate({seat,reversal:true})),/window/);
  }
});
const camera={sha256:hash,size:[640,360],origin:[320,340],pixelsPerMetre:100,yawRadians:0,leftSlot:0};
const body=x=>names.map((_,i)=>[x+i,300-3*i,.88]);
function fixture(seat=0,approach=true){
  const ep=simulate({seat,approach});
  const firstPts=7.3,anchors=Object.fromEntries(ep.marks.map(m=>[m.label,m.tick]));
  const view={...camera,firstPts,frames:ep.frames.length,anchors};
  const frames=ep.frames.map((row,i)=>{
    const points=[body(160+i/4),body(420-i/4)];
    row.players=points.map(b=>({bones:Object.fromEntries(b.map(([x,y],j)=>[names[j],[(x-320)/100,(340-y)/100,.1]]))}));
    return {pts:firstPts+i/60,points,reason:null};
  });
  const header={schema:1,compiler:'dockyard-1.0.0',revision:'2'.repeat(40),action:'dockyard_powerslam',
    rules:39,hz:60,seat,approach,ids:ep.options.ids,count:frames.length,source:'engine-simulation',
    rightsRef:'synthetic',expiresAt:new Date(Date.now()+100000).toISOString(),scope:'review-practice-learning',
    views:[view],calibration:'3'.repeat(64),corrections:null,review:'pending'};
  return {ep,frames,header,view,shot:{frames,hash,size:camera.size}};
}
test('decoder rejects changes of raster, aspect, unbounded timestamps and malformed crops',()=>{
  const probe={streams:[{width:640,height:360,codec_name:'h264',side_data_list:[{rotation:-90}]}],
    frames:[0,.016,.066].map(t=>({width:640,height:360,best_effort_timestamp_time:String(t)}))};
  assert.deepEqual(validateProbe(probe).size,[360,640]);
  assert.deepEqual(validateProbe(probe,[2,4,250,540]).pts,[0,.016,.066]);
  for(const crop of [[0,0,641,360],[0,0,30,640],[-1,0,300,300]])assert.throws(()=>validateProbe(probe,crop));
  for(const change of [p=>p.streams[0].width=100000,p=>p.frames[1].height=356,
    p=>p.frames[0].best_effort_timestamp_time='18',p=>p.streams[0].sample_aspect_ratio='8:9',
    p=>p.frames.push(...Array(900).fill(p.frames[2])),p=>p.frames[2].best_effort_timestamp_time='900']){
    const broken=structuredClone(probe);change(broken);assert.throws(()=>validateProbe(broken));
  }
});
test('pair assignment survives shuffled detections and holds ambiguity, gaps and cuts',()=>{
  const frames=[[body(400),body(160)],[body(165),body(396)],[body(250),body(250)],[body(170),body(390)]]
    .map((detections,k)=>({detections,pts:k/60}));
  const rows=trackPair(frames,camera);
  assert.deepEqual(rows.map(r=>r.points[0][0]?.[0]),[160,165,undefined,170]);
  assert.equal(rows[2].reason,'ambiguous-pair');
  frames[2].cut=true;
  assert.deepEqual(trackPair(frames,camera).slice(2).map(r=>r.reason),['cut','identity-lost']);
  frames[2].cut=false;frames[3].pts=1;
  assert.equal(trackPair(frames,camera)[3].reason,'identity-lost');
  frames[1].detections.push(body(120));
  assert.equal(trackPair(frames,camera)[1].reason,'need-two-bodies');
});
test('synchronized second view informs depth, respects phase labels and never fills primary occlusion',()=>{
  const {ep,frames,view,shot}=fixture();
  const second={...view,yawRadians:Math.PI/2,sha256:'4'.repeat(64)};
  const other=structuredClone(shot);other.hash=second.sha256;
  for(const f of other.frames)for(const points of f.points)for(const p of points)p[0]=285;
  frames[3].points[0][4]=null;
  const r=reconstruct(ep,[shot,other],[view,second]);
  assert.ok(r.stereo>0);
  assert.ok(Math.abs(r.frames[0].points[0].pelvis.xyz[2]-.35)<.001);
  assert.equal(r.frames[3].points[0].leftForearm,undefined);
  assert.equal(r.frames[4].points[0].leftForearm.run,4);
  assert.throws(()=>reconstruct(ep,[shot,other],[view,{...second,yawRadians:.2}]),/parallax/);
  assert.throws(()=>alignPhases(ep,frames,{...view.anchors,Impact:0}));
  frames[ep.beat].reason='identity-lost';
  assert.throws(()=>alignPhases(ep,frames,view.anchors),/reliable/);
});
test('packed sources round trip both openings and seats on the decoded clock',async()=>{
  for(const seat of [0,1])for(const approach of [false,true]){
    const {header,view,ep,shot}=fixture(seat,approach);
    const {frames}=reconstruct(ep,[shot],[view]);
    const bytes=await encodeTake(header,frames);
    const take=await decodeTake(bytes,{source:hash});
    assert.equal(take.sha256,createHash('sha256').update(bytes).digest('hex'));
    assert.deepEqual(take.header,header);
    assert.ok(take.summary.confidence>.8&&take.summary.confidence<=1);
    assert.equal(take.guide.frames.at(-1),null);
    assert.ok(bytes.length<maximumTakeBytes);
    const packet=inspectionPacket(take);
    assert.equal(sampleReference(packet,ep,ep.beat).pts,view.firstPts+ep.beat/60);
    assert.equal(sampleReference(packet,{...ep,seat:1-seat},ep.beat),null);
    for(const t of [ep.beat,ep.both]){
      const original=frames[t].points[0].pelvis;
      const rebuilt=take.guide.frames[t].points[0].pelvis;
      assert.ok(rebuilt.xyz.every((v,k)=>Math.abs(v-original.xyz[k])<=.000251));
    }
  }
});
test('tampered, rehashed and wrong-source submissions fail even with a matching file extension',async()=>{
  const {header,view,ep,shot}=fixture();
  const {frames}=reconstruct(ep,[shot],[view]);
  const bytes=await encodeTake(header,frames);
  await assert.rejects(decodeTake(bytes,{source:'5'.repeat(64)}),/source/);
  await assert.rejects(decodeTake(bytes,{now:Date.parse(header.expiresAt)}),/expired/);
  for(const at of [0,4,400,bytes.length-1]){
    const corrupted=bytes.slice();corrupted[at]^=1;
    await assert.rejects(decodeTake(corrupted));
  }
  await assert.rejects(decodeTake(bytes.slice(0,-16)));
  for(const h of [{...header,extra:'payload'},{...header,review:'approved'},{...header,action:'jab'},
    {...header,ids:['chad','other']},{...header,rules:40},{...header,count:0}]){
    await assert.rejects(encodeTake(h,frames));
  }
  const late=structuredClone(frames);
  late[10].pts=late[11].pts;
  await assert.rejects(decodeTake(await encodeTake(header,late)),/clock/);
  const hidden=structuredClone(frames);
  hidden[ep.both+1]=hidden[ep.both];
  await assert.rejects(decodeTake(await encodeTake(header,hidden)),/outside/);
  const gap=structuredClone(frames);
  gap[ep.beat]=null;
  await assert.rejects(decodeTake(await encodeTake(header,gap)),/phase/);
});
test('review edits are bounded and an independent grant cannot upgrade review-only material',async()=>{
  const {header,view,ep,shot}=fixture();
  const take=await decodeTake(await encodeTake(header,reconstruct(ep,[shot],[view]).frames));
  const permit={sha256:take.sha256,sourceGroup:hash,reviewed:true,trainingApproved:true,
    rightsRef:header.rightsRef,expiresAt:header.expiresAt,split:'development'};
  validateBinding(header);
  validatePermit(take,permit);
  assert.throws(()=>validatePermit({...take,header:{...header,scope:'review'}},permit));
  for(const wrong of [{reviewed:false},{trainingApproved:false},{expiresAt:'2099-01-01T00:00:00Z'},
    {rightsRef:'different'},{sha256:hash},{sourceGroup:take.sha256},{split:'other'}])
    assert.throws(()=>validatePermit(take,{...permit,...wrong}));
  const p={source_frame:2,actor:'dale',joint:'near_wrist',kind:'manual_visible',xy:[121,76],pts:shot.frames[2].pts};
  const notes={schema:'frwf2.dockyard.annotations.v1',training_eligible:false,clip_id:'FRW1',
    source_sha256:hash,candidate_sha256:take.sha256,job_fingerprint:header.calibration,
    expires_at:header.expiresAt,rights_ref:header.rightsRef,points:[p]};
  repair(shot,notes,take);
  assert.deepEqual(shot.frames[2].points[1][5],[121,76,.85,true]);
  for(const bad of [{pts:0},{actor:'third'},{xy:[800,20]},{joint:'unknown'}])
    assert.throws(()=>repair(shot,{...notes,points:[{...p,...bad}]},take));
});
test('motion matching never starts a throw, changes timing or crosses a reversal',()=>{
  const {ep}=fixture(),r=runTrial({seat:0,approach:true},9);
  const t=r.beat;
  assert.ok(compatiblePair(ep.frames[t-1].match,r.frames[t-1].match));
  assert.ok(!compatiblePair(ep.frames[t].match,r.frames[t].match));
  const row=ep.frames[t];
  row.players.forEach((p,i)=>Object.assign(p,{angle:i,x:i,z:0,vx:0,vz:0,support:null}));
  const features=poseFeatures(row.players);
  const sample={match:row.match,features,frame:'fitted'};
  const clip={id:'a',expires:20,frames:{[t]:sample}};
  const wrong={id:'b',expires:20,frames:{[t]:{...sample,features:features.map(v=>v+1)}}};
  const baseline=JSON.stringify(row);
  assert.equal(matchPractice([wrong,clip],row,null,10).id,'a');
  assert.equal(matchPractice([clip],r.frames[t],null,10),null);
  assert.equal(matchPractice([clip],row,null,20),null);
  assert.equal(matchPractice([clip],ep.frames[t+1],null,10),null);
  assert.equal(JSON.stringify(row),baseline);
});

import {mkdtemp,writeFile,rm,symlink,chmod} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {saveCamera,restoreCamera,checkpointKey,hash as sha,privateJob,limited} from '../../tools/dockyard/workspace.mjs';
import {bindTake} from '../../tools/dockyard/compare.mjs';
import {analysis,readAnalysis,contactWindows} from '../../tools/dockyard/kinematics.mjs';
import {joints} from '../../tools/dockyard/fit.js';
import {paint,detectMarkers,calibrationI420,marker} from '../../tools/dockyard/calibration-pixels.js';

test('resumption binds one private camera to the actual source, detector, revision and deadline',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'frwf-camera-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const path=join(dir,'source.mp4');
  const bytes=Buffer.from('test-only fixed bytes');
  await writeFile(path,bytes,{mode:0o600});
  const {header,view,shot}=fixture();
  header.views[0].sha256=shot.hash=sha(bytes);
  shot.pts=shot.frames.map(f=>f.pts);shot.method='calibration';shot.codec='h264';
  const key=checkpointKey(view,header,shot.method,header.revision);
  await saveCamera(dir,key,shot);
  const read=()=>restoreCamera(dir,key,path,view,shot.method);
  assert.deepEqual(await read(),shot);
  assert.notEqual(key,checkpointKey(view,header,'vision',header.revision));
  assert.notEqual(key,checkpointKey(view,header,shot.method,'0'.repeat(40)));
  assert.notEqual(key,checkpointKey(view,{...header,expiresAt:'expired'},shot.method,header.revision));
  await assert.rejects(saveCamera(dir,key,shot));
  await writeFile(path,'changed');
  await assert.rejects(read(),/Stale/);
  await writeFile(path,bytes);
  const alias=join(dir,'alias');
  await symlink(path,alias);
  await assert.rejects(limited(alias,4096));
  await chmod(dir,0o755);
  await assert.rejects(privateJob(dir),/owner-only/);
  await writeFile(join(dir,key+'.camera'),'{"schema":1}');
  await assert.rejects(read());
});
test('the calibration detector reads the encoded body and joint identity from pixels',()=>{
  const view={...camera,yawRadians:0};
  const tracks=[0,1].map(slot=>Object.fromEntries(names.map((name,j)=>
    [name,{xyz:[(slot*300+40+16*j-320)/100,1.4,0]}])));
  const rgb=paint(view,tracks),rgba=new Uint8Array(640*360*4);
  for(let i=0,j=0;i<rgb.length;i+=3,j+=4)rgba.set(rgb.subarray(i,i+3),j);
  const observed=detectMarkers(rgba,640,360);
  assert.equal(observed.flat().filter(Boolean).length,30);
  assert.deepEqual(observed[1][10].slice(0,2),[499.5,199.5]);
  assert.ok(detectMarkers(rgba.fill(0),640,360).flat().every(x=>!x));
  const underlay=Uint8Array.from(rgba,(_,i)=>i%256);
  const plate=paint(view,tracks,underlay);
  for(let i=0,j=0;i<plate.length;i+=3,j+=4)rgba.set(plate.subarray(i,i+3),j);
  assert.deepEqual(detectMarkers(rgba,640,360),observed);
  assert.throws(()=>paint(view,tracks,underlay.subarray(3)));
});
test('limited-range VP8 planes preserve all 30 fiducials across colour conversion',()=>{
  const rgb=new Uint8Array(60*2*3),yuv=new Uint8Array(180),pixels=new Uint8ClampedArray(60*2*4);
  for(let i=0;i<120;i++)rgb.set(marker(Math.floor(i%60/2)),3*i);
  assert.equal(calibrationI420(rgb,60,2,yuv),yuv);
  for(let i=0;i<120;i++){
    const j=Math.floor(i%60/2),y=(yuv[i]-16)*1.164,u=yuv[120+j]-128,v=yuv[150+j]-128;
    pixels.set([y+1.596*v,y-.392*u-.813*v,y+2.017*u,255],4*i);
  }
  for(const [i,p] of detectMarkers(pixels,60,2).flat().entries())assert.deepEqual(p.slice(0,2),[2*i+.5,.5]);
  assert.throws(()=>calibrationI420(rgb,1,120,yuv));
  assert.throws(()=>calibrationI420(rgb,60,2,yuv.subarray(1)));
});
test('pair comparison keeps the phase markers, cannot bind a different role or outcome',async()=>{
  const {ep,header,shot,view}=fixture();
  const take=await decodeTake(await encodeTake(header,reconstruct(ep,[shot],[view]).frames));
  const other=simulate({ids:['chelsea','wrecking_ball']});
  const guide=bindTake(take,other);
  for(const [i,m] of other.marks.entries())assert.equal(guide.frames[m.tick].source,ep.marks[i].tick);
  assert.throws(()=>bindTake(take,simulate({seat:1})));
  assert.throws(()=>bindTake(take,simulate({reversal:true})));
});
test('FRK1 fitted analysis stores contact intervals, calibrated velocities and a cold-fit identity',()=>{
  const {ep,header}=fixture();
  const frames=ep.frames.map((_,tick)=>({tick,players:[0,1].map(i=>({
    support:i,bones:Object.fromEntries(joints.map(j=>[j,[i+tick/60,1,0]])),
    orientations:Object.fromEntries(joints.map(j=>[j,[0,0,0,1]]))
  })),local:[0,1].map(i=>({root:{p:[i,0,0],q:[0,0,0,1]}}))}));
  const guide={frames:frames.map((f,i)=>({index:i,points:[{leftHand:{confidence:.75}},{}]}))};
  const hit={slot:0,name:'carry',side:-1,hit:{gap:.001,intersection:false}};
  const track={frames,rigs:[],variant:'transfer',comparison:{holds:[]},
    metrics:{support:{penetrationM:0},transfer:{marginM:{min:.1}}},
    surfaces:{frames:frames.map(f=>[12,13,15].includes(f.tick)?[hit]:[])}};
  assert.deepEqual(contactWindows(track,guide).map(r=>[r.start,r.end,r.observedWristTicks]),[[12,13,2],[15,15,1]]);
  const a=analysis({header,sha256:hash},ep,track,guide,'2'.repeat(64));
  const decoded=readAnalysis(a.buf,a);
  assert.equal(decoded.manifest.trainingEligible,false);
  assert.equal(decoded.actor(2,1)[0],1);
  assert.equal(decoded.actor(2,1)[12+7],1);
  assert.throws(()=>decoded.actor(-1,0));
  const b=Buffer.from(a.buf);
  b[b.length-45]^=1;
  rehash(b);
  assert.throws(()=>readAnalysis(b,a));
  function rehash(buffer){
    createHash('sha256').update(buffer.subarray(0,-32)).digest().copy(buffer,buffer.length-32);
  }
});
