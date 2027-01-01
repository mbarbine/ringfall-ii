// tests/rooms-input.integration.mjs
// Isolate v4 admission and ownership from browser rendering through real local sockets.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync,spawn} from 'node:child_process';
import {mkdtemp,mkdir,readFile,readdir,rm,writeFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {createServer} from 'node:net';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {WebSocket as NetworkWebSocket} from 'ws';
import {currentRules} from '../src/league.js';
import {readFrame} from '../src/broadcast.js';
import {joinRoom} from '../src/rooms.js';

const repo=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const workerRoot=resolve(process.env.FRWF_ROOM_INPUT_WORKER_ROOT??repo);
const port=Number(process.env.FRWF_ROOM_INPUT_PORT??8793);
assert.ok(Number.isInteger(port)&&port>=1024&&port<=65535,'Use an unprivileged local port');
const origin='http://127.0.0.1:'+port;
const outputPath=resolve(process.env.FRWF_ROOM_INPUT_OUTPUT??join(repo,'test-results',
  'rooms-input-'+new Date().toISOString().replaceAll(':','-')+'.json'));
assert.ok(!existsSync(outputPath),'Refusing to overwrite an existing integration receipt');
const wait=ms=>new Promise(done=>setTimeout(done,ms));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const receipt={schema:1,status:'running',startedAt:new Date().toISOString(),
  scope:'Real loopback HTTP and independent v4 WebSockets using joinRoom.sendInput, without a renderer. No native keyboard, physical-phone, GPU or release-acceptance claim.',
  protocol:4,rules:currentRules,origin,workerRoot,
  budgets:{startupMs:30000,createMs:30000,observationMs:10000,heartbeatMs:200},
  checks:[],clients:[],errors:[]};
let child,persistence,cleaning=false;
const clients=[],heartbeats=[];
const owners=[],resumeOwners=new Map();
const nativeGlobals=new Map(['WebSocket','location'].map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
let openingOwner;
const privateChoiceReasons=new Set(['release-choice','breakfall-choice','choice-locked',
  'no-release-choice','not-open','guarded']);

async function sourceIdentity(root) {
  const entries=[];
  async function scan(path,relative) {
    for(const item of (await readdir(path,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))) {
      const name=relative+'/'+item.name,absolute=join(path,item.name);
      if(item.isDirectory())await scan(absolute,name);
      else if(item.isFile()&&/\.(?:js|mjs|json)$/.test(item.name))entries.push([name,sha(await readFile(absolute))]);
    }
  }
  for(const directory of ['edge','src'])await scan(join(root,directory),directory);
  entries.push(['wrangler.jsonc',sha(await readFile(join(root,'wrangler.jsonc')))]);
  let revision=null,dirty=null;
  try {
    revision=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();
    dirty=!!execFileSync('git',['status','--porcelain'],{cwd:root,encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();
  } catch {}
  return {revision,dirty,runtimeFiles:entries.length,runtimeSha256:sha(JSON.stringify(entries)),
    files:Object.fromEntries(entries.filter(([name])=>['edge/worker.js','src/league.js','src/broadcast.js','src/rooms.js','wrangler.jsonc'].includes(name)))};
}

async function until(predicate,label,timeout=receipt.budgets.observationMs) {
  const end=performance.now()+timeout;
  while(performance.now()<end) {
    for(const client of clients)if(client.failure)throw client.failure;
    if(child&&(child.exitCode!==null||child.signalCode!==null))throw Error('Local Worker exited before '+label);
    const value=predicate();
    if(value)return value;
    await wait(20);
  }
  throw Error('Timed out waiting for '+label+' after '+timeout+' ms');
}

function send(client,command={}) {
  assert.equal(client.owner.current,client,'Only the current physical connection may send');
  assert.equal(client.owner.transport.sendInput(command),true,'The production sender must accept the open connection');
}

// Supply browser-compatible transport globals while observing the real sender's envelopes.
// Resume ticket associations stay in memory and never enter the retained receipt.
class ObservedWebSocket extends NetworkWebSocket {
  constructor(url) {
    const owner=openingOwner??resumeOwners.get(new URL(url).searchParams.get('resume'));
    assert.ok(owner,'Every physical connection must belong to a known room client');
    super(url,{origin,handshakeTimeout:10000});
    const client={owner,name:owner.attempts?'resumed '+owner.name:owner.name,connection:++owner.attempts,
      seat:null,lastSentSeq:0,starts:0,events:[],startSnapshots:[],sent:[],decisions:[],
      frames:0,lastFrames:[],latest:null,failure:null,expectedClose:false,socket:this};
    this.observation=client;owner.current=client;clients.push(client);
    this.on('error',()=>{if(!cleaning&&!client.expectedClose)client.failure=Error(client.name+' socket error');});
    this.on('close',code=>{
      client.closed=true;
      client.events.push({type:'closed',code,at:Date.now(),cleanup:cleaning});
      if(!cleaning&&!client.expectedClose)client.failure=Error(client.name+' closed unexpectedly with code '+code);
    });
  }
  send(data,...args) {
    const value=JSON.parse(String(data)),client=this.observation;
    if(Number.isSafeInteger(value.seq)) {
      client.lastSentSeq=value.seq;
      if(value.act)client.sent.push({act:value.act,pressId:value.pressId,seq:value.seq,sentAt:Date.now(),
        startToSendMs:performance.now()-client.lastStartAt});
    }
    return super.send(data,...args);
  }
}

async function connect(code,host,name,onStart) {
  const owner={name,attempts:0,current:null,transport:null};
  owners.push(owner);
  const onMessage=packet=>{
    const client=owner.current;
    try {
      if(['seat','start','lobby','connection','error','input','votes'].includes(packet.type)) {
        client.events.push({type:packet.type,at:Date.now(),slot:packet.slot,waiting:packet.waiting,count:packet.count,total:packet.total,
          resumed:packet.resumed,status:packet.status,reason:packet.reason});
        if(client.events.length>80)client.events.shift();
      }
      if(packet.type==='error')throw Error(name+' received a room error');
      if(packet.type==='seat'){
        client.seat=packet.slot;client.ticket=packet.ticket;resumeOwners.set(packet.ticket,owner);
      }
      if(packet.type==='start'||packet.type==='frame')client.latest=packet.match;
      if(packet.type==='sample') {
        assert.ok(client.latest,name+' must receive start before compact samples');
        client.latest=readFrame(client.latest,packet.frame);
      }
      if(['start','frame','sample'].includes(packet.type)) {
        const frame=client.latest,own=frame.players[client.seat];
        assert.equal(frame.version,currentRules,'Authority rules must match the decoder');
        assert.equal(frame.viewer,client.seat,'Receipts must use the assigned viewer');
        assert.equal(own.slot,client.seat,'Own fighter slot must match the viewer');
        for(const fighter of frame.players) {
          assert.ok(!('pendingPresses' in fighter)&&!('buffer' in fighter),'Authority queues must stay off the wire');
          if(fighter.slot===client.seat)continue;
          // Public acknowledgments remain visible; pending commands and hidden choices do not.
          for(const row of [...(fighter.inputReceipts??[]),fighter.inputFeedback].filter(Boolean)) {
            assert.ok(!row.beats,'Opponent timing choices must remain redacted');
            assert.ok(row.move!=='sling'&&row.move!=='drive','Opponent release guesses must remain redacted');
            if(row.status==='queued'||privateChoiceReasons.has(row.reason))
              assert.ok(row.act===undefined&&row.move===undefined,'Opponent pending commands must remain redacted');
          }
        }
        client.frames++;
        client.lastFrames.push({type:packet.type,at:Date.now(),tick:frame.tick,viewer:frame.viewer,
          phase:frame.phase,ownMode:own.mode,ownReceiptCount:own.inputReceipts?.length??0});
        if(client.lastFrames.length>8)client.lastFrames.shift();
        for(const row of own.inputReceipts??[])if(!client.decisions.some(prior=>prior.seq===row.seq))
          client.decisions.push({seq:row.seq,pressId:row.pressId,act:row.act,status:row.status,
            reason:row.reason,tick:row.tick,observedAt:Date.now()});
        if(packet.type==='start') {
          client.starts++;client.lastStartAt=performance.now();
          client.startSnapshots.push({tick:frame.tick,viewer:frame.viewer,resumed:packet.resumed===true,
            ownReceiptCount:own.inputReceipts?.length??0});
          onStart?.(client);
        }
      }
    } catch(error) {client.failure=error;}
  };
  openingOwner=owner;
  try {
    owner.transport=joinRoom({code,host,onMessage,onLost:retrying=>{
      const client=owner.current;
      client.events.push({type:'client-connection-lost',retrying,at:Date.now(),cleanup:cleaning});
      if(!cleaning&&client.expectedClose!==(retrying?'resume':'finish'))client.failure=Error(name+' could not retain its expected connection');
    }});
  } finally {openingOwner=null;}
  await until(()=>owner.transport.readyState===NetworkWebSocket.OPEN,name+' socket admission');
  heartbeats.push(setInterval(()=>{
    const client=owner.current;
    if(!cleaning&&client.starts&&owner.transport.readyState===NetworkWebSocket.OPEN)send(client);
  },receipt.budgets.heartbeatMs));
  return owner.current;
}

async function started(client,pressId,act) {
  const decision=await until(()=>client.decisions.find(row=>row.pressId===pressId&&
    ['started','rejected','canceled','expired'].includes(row.status)),client.name+' '+act+' decision');
  assert.equal(decision.status,'started',client.name+' action must start: '+JSON.stringify(decision));
  assert.equal(decision.act,act,'Independent same-ID actions must retain their own commands');
  const sent=client.sent.find(row=>row.pressId===pressId);
  receipt.checks.push({name:client.name+' press '+pressId,seat:client.seat,act,
    sentSeq:sent.seq,sentAt:sent.sentAt,observedAt:decision.observedAt,
    sendToObservedDecisionMs:decision.observedAt-sent.sentAt,tick:decision.tick,status:decision.status});
  return decision;
}

// Exercise all non-singles cards through the production sender, decoder and
// local Durable Object. Leave the five-minute rematch available as a separate soak.
async function checkPrivateRooms(){
  const roster=['chad','dale','sonny','mondo','steve','nova'];
  const book=(mode,ids)=>fetch(origin+'/api/rooms',{method:'POST',headers:{origin,
    'content-type':'application/json','x-ringfall-rules':String(currentRules)},
    body:JSON.stringify({ids,mode,venue:'dome'})});
  for(const [mode,ids] of [['tag',roster.slice(0,5)],['tag',[...roster,'gil']],['online',roster]])
    assert.equal((await book(mode,ids)).status,400);
  for(const size of [3,4,5,6]){
    const mode=size%2?'royale':'tag',ids=roster.slice(0,size);
    const response=await book(mode,ids);
    assert.equal(response.status,201);
    const {code,host}=await response.json(),seats=[];
    const action=i=>i%2?'kick':'punch';
    for(let i=0;i<size;i++){
      const player=await connect(code,i?undefined:host,size+'p seat '+i);
      await until(()=>player.seat===i,'assigned seat '+i);
      seats.push(player);
      if(i<size-1){
        await until(()=>seats[0].events.some(e=>e.type==='lobby'&&e.count===i+1&&e.total===size),'lobby count');
        assert.equal(seats[0].starts,0);
      }
      if(i===0)send(player,{neutral:true});
    }
    await until(()=>seats.every(c=>c.starts===1),'all starts');
    for(const [i,c] of seats.entries()){
      assert.deepEqual(c.latest.options.ids,ids);
      assert.equal(c.latest.options.mode,mode);
      assert.equal(c.latest.players.length,size);
      send(c,{act:action(i),pressId:1});
    }
    await Promise.all(seats.map((c,i)=>started(c,1,action(i))));
    await until(()=>seats.every(c=>c.latest.players.every(f=>f.inputReceipts.some(r=>
      r.pressId===1&&r.status==='started'))),'all projected attacks');
    if(size!==6){
      // End smaller bookings explicitly. No background rooms should compete
      // for the clock during a long six-player run.
      for(const c of seats)c.expectedClose='finish';
      seats.at(-1).owner.transport.close();
      await until(()=>seats.every(c=>c.closed),'private room close');
      const expected=mode==='royale'?{method:'No contest',winner:null}:{method:'Forfeit',winner:2,team:0};
      for(const c of seats.slice(0,-1)){
        assert.equal(c.latest.phase,'result');
        assert.deepEqual(c.latest.result,{...expected,tick:c.latest.tick});
        assert.equal(c.owner.attempts,1);
      }
      receipt.checks.push({name:size+' players agree on '+expected.method,status:'passed'});
      continue;
    }
    const rejected=await new Promise((resolve,reject)=>{
      const extra=new NetworkWebSocket(origin.replace('http:','ws:')+'/api/rooms/'+code+
        '?v=4&maxPlayers=6&rules='+currentRules,{origin,handshakeTimeout:5000});
      extra.on('unexpected-response',(_,r)=>{r.resume();resolve(r.statusCode);});
      extra.on('open',()=>{extra.terminate();reject(Error('Seventh seat admitted'));});
      extra.on('error',reject);
    });
    assert.equal(rejected,403);
    await until(()=>seats.every(c=>c.latest.players.every(f=>f.mode==='ready')),'first recovery');
    const last=seats[5],first=seats[0];
    last.expectedClose='resume';
    last.socket.close(4001,'Fixture interruption');
    await until(()=>first.events.some(e=>e.type==='connection'&&e.waiting===1),'sixth seat pause');
    const tick=first.latest.tick;
    await until(()=>first.events.some(e=>e.type==='connection'&&e.waiting===0),'sixth seat recovery');
    const replacement=seats[5]=last.owner.current;
    await until(()=>replacement.starts===1 && seats.slice(0,5).every(c=>
      c.events.some(e=>e.type==='connection'&&e.waiting===0)),'replacement start');
    assert.equal(replacement.seat,5);
    assert.ok(replacement.ticket!==last.ticket,'Recovered guest must receive a new ticket');
    // Disconnect can fall between two four-tick broadcasts. The resume
    // snapshot carries the exact frozen tick to all six viewers.
    const frozen=replacement.startSnapshots[0].tick;
    assert.ok(frozen>=tick&&frozen<tick+4);
    for(const c of seats.slice(0,5))assert.ok(c.lastFrames.some(row=>row.type==='frame'&&row.tick===frozen));
    assert.equal(replacement.startSnapshots[0].resumed,true);
    assert.equal(first.starts,1);
    for(const [i,c] of seats.entries())send(c,{act:action(i),pressId:i===5?1:2});
    await Promise.all(seats.map((c,i)=>started(c,i===5?1:2,action(i))));
    receipt.checks.push({name:'six players, overflow refusal and seat six resume',status:'passed',tick});
    await until(()=>seats.every(c=>c.latest.players.every(f=>f.mode==='ready')),'second recovery');
    await recoverPair(seats,action);
    if(process.env.FRWF_ROOM_TRIOS_SOAK==='1')await triosRematch(seats);
  }
}

async function recoverPair(seats,action){
  const observer=seats[1],offset=observer.events.length;
  const interrupted=[seats[0],seats[3]];
  for(const c of interrupted){
    c.expectedClose='resume';
    c.socket.close(4001,'Two simultaneous interruptions');
  }
  const waits=()=>observer.events.slice(offset).filter(e=>e.type==='connection').map(e=>e.waiting);
  await until(()=>waits().includes(2),'simultaneous host and guest pause');
  await until(()=>waits().includes(0),'both seats recovered');
  assert.deepEqual(waits(),[1,2,1,0]);
  for(const prior of interrupted){
    const fresh=prior.owner.current;
    await until(()=>fresh!==prior&&fresh.starts===1,'restored slot '+prior.seat);
    assert.equal(fresh.seat,prior.seat);
    assert.ok(fresh.ticket!==prior.ticket,'Recovery must rotate both tickets');
    assert.equal(fresh.startSnapshots[0].resumed,true);
    assert.equal(fresh.startSnapshots[0].ownReceiptCount,0);
    seats[prior.seat]=fresh;
  }
  assert.equal(seats[0].startSnapshots[0].tick,seats[3].startSnapshots[0].tick);
  const press=i=>i===0||i===3?1:i===5?2:3;
  for(const [i,c] of seats.entries()){
    assert.equal(c.starts,1);
    send(c,{act:action(i),pressId:press(i)});
  }
  await Promise.all(seats.map((c,i)=>started(c,press(i),action(i))));
  receipt.checks.push({name:'simultaneous host and guest recovery',status:'passed',waiting:waits()});
}

async function triosRematch(seats){
  const [host]=seats,limit=host.latest.limit;
  assert.equal(limit,18000);
  await until(()=>seats.every(c=>c.latest.phase==='result'),'five-minute team decision',365000);
  for(const c of seats){
    assert.equal(c.latest.tick,limit);
    assert.equal(c.latest.result.method,'Team time decision');
    assert.deepEqual(c.latest.result,host.latest.result);
  }
  const vote=c=>c.owner.transport.send(JSON.stringify({type:'rematch'}));
  vote(host);
  seats.slice(0,5).forEach(vote);
  await until(()=>seats.every(c=>c.events.some(e=>e.type==='votes'&&e.count===5&&e.total===6)),'five unique votes');
  assert.ok(seats.every(c=>c.starts===1));
  vote(seats[5]);
  await until(()=>seats.every(c=>c.starts===2&&c.latest.tick>=4),'unanimous rematch');
  for(const c of seats){
    assert.equal(c.startSnapshots[1].tick,0);
    assert.equal(c.latest.phase,'live');
    c.decisions=[];c.sent=[];
    send(c,{act:'punch',pressId:1});
  }
  await Promise.all(seats.map(c=>started(c,1,'punch')));
  receipt.checks.push({name:'six-player regulation and unanimous rematch',status:'passed',limit});
}

async function stopWorker() {
  if(!child||child.exitCode!==null||child.signalCode!==null)return;
  await new Promise(done=>{
    const timer=setTimeout(()=>child.kill('SIGKILL'),5000);
    child.once('close',()=>{clearTimeout(timer);done();});
    child.kill('SIGTERM');
  });
}

async function assertFreePort() {
  await new Promise((done,reject)=>{
    const probe=createServer();
    probe.once('error',()=>reject(Error('Requested local port is already occupied or unavailable')));
    probe.listen({host:'127.0.0.1',port,exclusive:true},()=>probe.close(error=>error?reject(error):done()));
  });
}

try {
  receipt.clientSourceBefore=await sourceIdentity(repo);
  receipt.workerSourceBefore=workerRoot===repo?receipt.clientSourceBefore:await sourceIdentity(workerRoot);
  receipt.fixtureSha256=sha(await readFile(fileURLToPath(import.meta.url)));
  await assertFreePort();
  persistence=await mkdtemp(join(tmpdir(),'frwf-room-input-'));
  child=spawn(process.execPath,[join(repo,'node_modules/wrangler/bin/wrangler.js'),'dev','--env','local','--local',
    '--persist-to',persistence,'--ip','127.0.0.1','--port',String(port),'--inspector-port','0'],
    {cwd:workerRoot,stdio:['ignore','pipe','pipe'],env:{...process.env,WRANGLER_SEND_METRICS:'false'}});
  // Require this child to bind the requested origin before accepting any HTTP evidence.
  // Raw output can contain room URLs or tickets, so retain only the readiness timestamp.
  let readinessTail='';
  const readyLine=new RegExp('(?:^|\\s)Ready on http://127\\.0\\.0\\.1:'+port+'(?:\\s|$)');
  const observeReadiness=data=>{
    readinessTail=(readinessTail+data.toString()).slice(-2048).replace(/\x1b\[[0-9;]*[A-Za-z]/g,'');
    if(!receipt.workerReadyObservedAt&&readyLine.test(readinessTail))receipt.workerReadyObservedAt=new Date().toISOString();
  };
  child.stdout.on('data',observeReadiness);child.stderr.on('data',observeReadiness);
  child.on('error',()=>receipt.errors.push('Local Worker process could not start'));
  const readyEnd=performance.now()+receipt.budgets.startupMs;
  let release;
  while(performance.now()<readyEnd) {
    if(child.exitCode!==null||child.signalCode!==null)break;
    if(!receipt.workerReadyObservedAt){await wait(100);continue;}
    try {
      const response=await fetch(origin+'/api/release',{signal:AbortSignal.timeout(1000)});
      if(response.ok){release=await response.json();break;}
    } catch {}
    await wait(100);
  }
  assert.ok(release,'Local Worker must become ready within the startup budget');
  assert.equal(release.rules,currentRules,'Worker and client must use the same rules');
  receipt.release={rules:release.rules,version:release.version};
  const response=await fetch(origin+'/api/rooms',{method:'POST',headers:{origin,
    'content-type':'application/json','x-ringfall-rules':String(currentRules)},
    body:JSON.stringify({ids:['chad','dale'],venue:'dome',format:'standard'}),
    signal:AbortSignal.timeout(receipt.budgets.createMs)});
  assert.equal(response.status,201,'Local room creation must succeed');
  const card=await response.json();
  Object.defineProperty(globalThis,'WebSocket',{configurable:true,writable:true,value:ObservedWebSocket});
  Object.defineProperty(globalThis,'location',{configurable:true,writable:true,value:new URL(origin)});
  const host=await connect(card.code,card.host,'host',client=>send(client,{act:'punch',pressId:1}));
  await until(()=>host.seat===0&&host.events.some(event=>event.type==='lobby'),'host lobby');
  send(host,{neutral:true});
  const lobbySequence=host.lastSentSeq;
  assert.equal(lobbySequence,1,'A new physical socket owns its first neutral sequence');
  receipt.lobbyNeutral={seq:lobbySequence};
  assert.equal(host.starts,0,'Lobby neutral packets must not start a match');
  const guest=await connect(card.code,undefined,'guest',client=>send(client,{act:'kick',pressId:1}));
  await Promise.all([started(host,1,'punch'),started(guest,1,'kick')]);
  assert.equal(host.seat,0);assert.equal(guest.seat,1);
  assert.equal(host.sent[0].seq,lobbySequence+1,'The first host attack must follow its actual lobby neutral without resetting');
  assert.equal(guest.sent[0].seq,1);
  const hostFirst=host.decisions.find(row=>row.pressId===1&&row.status==='started');
  const hostSeqBeforeResume=host.lastSentSeq,oldGuestTicket=guest.ticket;
  assert.ok(typeof oldGuestTicket==='string'&&oldGuestTicket.length>0,'Guest must receive a resume ticket');
  guest.expectedClose='resume';guest.socket.close(4001,'Fixture connection interruption');
  await until(()=>host.events.some(event=>event.type==='connection'&&event.waiting===1),'guest interruption');
  // Exercise the production client's 750 ms retry and ticket handoff, not a fixture reconnect.
  const resumed=await until(()=>guest.owner.current!==guest&&guest.owner.current,'replacement guest socket');
  await until(()=>resumed.starts===1&&host.events.some(event=>event.type==='connection'&&event.waiting===0),'guest resume');
  assert.equal(resumed.seat,1);assert.equal(resumed.startSnapshots[0].resumed,true);
  assert.equal(resumed.startSnapshots[0].ownReceiptCount,0,'Only the replaced press namespace starts empty');
  assert.ok(resumed.ticket!==oldGuestTicket,'Resume must rotate the guest ticket');
  assert.equal(host.starts,1,'Guest resume must not send a new start to the host');
  assert.ok(host.lastSentSeq>=hostSeqBeforeResume,'Guest resume must not reset host transport ordering');
  assert.ok(host.latest.players[0].inputReceipts.some(row=>row.seq===hostFirst.seq&&row.pressId===1&&row.status==='started'),
    'Host receipt history must survive guest ownership replacement');
  send(host,{act:'punch',pressId:2});
  await Promise.all([started(host,2,'punch'),started(resumed,1,'kick')]);
  assert.ok(host.sent[1].seq>host.sent[0].seq);
  assert.equal(resumed.sent[0].seq,1,'Replacement guest transport and physical IDs restart independently');
  for(const [client,pressId] of [[host,1],[guest,1],[host,2],[resumed,1]])
    assert.equal(client.decisions.filter(row=>row.pressId===pressId&&row.status==='started').length,1,
      'Each physical edge must have one started receipt');
  receipt.checks.push({name:'guest resume preserves host ownership',status:'passed',hostStarts:host.starts,
    hostSeqBeforeResume,hostSeqAfterResume:host.lastSentSeq,guestResumed:true,guestTicketRotated:true});
  await checkPrivateRooms();
  receipt.status='passed';
} catch(error) {
  receipt.status='failed';receipt.errors.push(error.message);process.exitCode=1;
} finally {
  cleaning=true;
  for(const timer of heartbeats)clearInterval(timer);
  for(const owner of owners)owner.transport?.close();
  for(const client of clients) {
    client.socket.terminate();
    receipt.clients.push({name:client.name,connection:client.connection,seat:client.seat,starts:client.starts,frames:client.frames,
      startSnapshots:client.startSnapshots,sent:client.sent,decisions:client.decisions,
      events:client.events,lastFrames:client.lastFrames});
  }
  for(const [key,descriptor] of nativeGlobals) {
    if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];
  }
  try {
    await stopWorker();
    if(persistence)await rm(persistence,{recursive:true,force:true,maxRetries:3});
  } catch {
    receipt.status='failed';receipt.errors.push('Local Worker cleanup failed');process.exitCode=1;
  }
  try {
    receipt.clientSourceAfter=await sourceIdentity(repo);
    receipt.workerSourceAfter=workerRoot===repo?receipt.clientSourceAfter:await sourceIdentity(workerRoot);
    receipt.sourceUnchanged=receipt.clientSourceBefore?.runtimeSha256===receipt.clientSourceAfter.runtimeSha256&&
      receipt.workerSourceBefore?.runtimeSha256===receipt.workerSourceAfter.runtimeSha256;
    if(!receipt.sourceUnchanged)throw Error('Runtime source changed during the integration run');
  } catch(error) {receipt.status='failed';receipt.errors.push(error.message);process.exitCode=1;}
  receipt.finishedAt=new Date().toISOString();
  await mkdir(dirname(outputPath),{recursive:true});
  await writeFile(outputPath,JSON.stringify(receipt,null,2)+'\n',{flag:'wx'});
  console.log(JSON.stringify({status:receipt.status,checks:receipt.checks.length,sourceUnchanged:receipt.sourceUnchanged,receipt:outputPath}));
}
