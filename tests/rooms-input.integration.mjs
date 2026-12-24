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
import {WebSocket} from 'ws';
import {currentRules} from '../src/league.js';
import {readFrame} from '../src/broadcast.js';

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
  scope:'Real loopback HTTP and independent v4 WebSockets, without a renderer. No native keyboard, physical-phone, GPU or release-acceptance claim.',
  protocol:4,rules:currentRules,origin,workerRoot,
  budgets:{startupMs:30000,createMs:30000,observationMs:10000,heartbeatMs:200},
  checks:[],clients:[],errors:[]};
let child,persistence,cleaning=false;
const clients=[],heartbeats=[];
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
    files:Object.fromEntries(entries.filter(([name])=>['edge/worker.js','src/league.js','src/broadcast.js','wrangler.jsonc'].includes(name)))};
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
  assert.equal(client.socket.readyState,WebSocket.OPEN,'Local client must be connected');
  const value={seq:++client.seq,...command};
  client.socket.send(JSON.stringify(value));
  if(value.act)client.sent.push({act:value.act,pressId:value.pressId,seq:value.seq,sentAt:Date.now(),
    startToSendMs:performance.now()-client.lastStartAt});
  return value;
}

async function connect(path,name,onStart) {
  const client={name,seat:null,seq:0,starts:0,events:[],startSnapshots:[],sent:[],decisions:[],
    frames:0,lastFrames:[],latest:null,failure:null,expectedClose:false};
  clients.push(client);
  const url=new URL(path,origin.replace('http:','ws:'));
  url.searchParams.set('v','4');url.searchParams.set('rules',String(currentRules));
  const socket=client.socket=new WebSocket(url,{origin,handshakeTimeout:10000});
  socket.on('error',()=>{if(!cleaning&&!client.expectedClose)client.failure=Error(name+' socket error');});
  socket.on('close',code=>{
    client.closed=true;
    client.events.push({type:'closed',code,at:Date.now()});
    if(!cleaning&&!client.expectedClose)client.failure=Error(name+' closed unexpectedly with code '+code);
  });
  socket.on('message',data=>{
    try {
      const packet=JSON.parse(data.toString());
      if(['seat','start','lobby','connection','error','input'].includes(packet.type)) {
        client.events.push({type:packet.type,at:Date.now(),slot:packet.slot,waiting:packet.waiting,
          resumed:packet.resumed,status:packet.status,reason:packet.reason});
        if(client.events.length>80)client.events.shift();
      }
      if(packet.type==='error')throw Error(name+' received a room error');
      if(packet.type==='seat'){client.seat=packet.slot;client.ticket=packet.ticket;}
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
          client.starts++;client.seq=0;client.lastStartAt=performance.now();
          client.startSnapshots.push({tick:frame.tick,viewer:frame.viewer,resumed:packet.resumed===true,
            ownReceiptCount:own.inputReceipts?.length??0});
          onStart?.(client);
        }
      }
    } catch(error) {client.failure=error;}
  });
  await until(()=>socket.readyState===WebSocket.OPEN,name+' socket admission');
  heartbeats.push(setInterval(()=>{
    if(!cleaning&&client.starts&&socket.readyState===WebSocket.OPEN)send(client);
  },receipt.budgets.heartbeatMs));
  return client;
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
  const card=await response.json(),endpoint='/api/rooms/'+card.code;
  const host=await connect(endpoint+'?host='+encodeURIComponent(card.host),'host',client=>send(client,{act:'punch',pressId:1}));
  await until(()=>host.seat===0&&host.events.some(event=>event.type==='lobby'),'host lobby');
  host.seq=399;send(host,{neutral:true});
  assert.equal(host.starts,0,'Lobby neutral packets must not start a match');
  const guest=await connect(endpoint,'guest',client=>send(client,{act:'kick',pressId:1}));
  await Promise.all([started(host,1,'punch'),started(guest,1,'kick')]);
  assert.equal(host.seat,0);assert.equal(guest.seat,1);
  assert.equal(host.sent[0].seq,1,'The first host attack must survive lobby sequence 400');
  assert.equal(guest.sent[0].seq,1);
  const hostFirst=host.decisions.find(row=>row.pressId===1&&row.status==='started');
  const hostSeqBeforeResume=host.seq,oldGuestTicket=guest.ticket;
  assert.ok(typeof oldGuestTicket==='string'&&oldGuestTicket.length>0,'Guest must receive a resume ticket');
  guest.expectedClose=true;guest.socket.close(4001,'Fixture connection interruption');
  await until(()=>host.events.some(event=>event.type==='connection'&&event.waiting===1),'guest interruption');
  const resumed=await connect(endpoint+'?resume='+encodeURIComponent(oldGuestTicket),'resumed guest',
    client=>send(client,{act:'kick',pressId:1}));
  await until(()=>resumed.starts===1&&host.events.some(event=>event.type==='connection'&&event.waiting===0),'guest resume');
  assert.equal(resumed.seat,1);assert.equal(resumed.startSnapshots[0].resumed,true);
  assert.equal(resumed.startSnapshots[0].ownReceiptCount,0,'Only the replaced press namespace starts empty');
  assert.ok(resumed.ticket!==oldGuestTicket,'Resume must rotate the guest ticket');
  assert.equal(host.starts,1,'Guest resume must not send a new start to the host');
  assert.ok(host.seq>=hostSeqBeforeResume,'Guest resume must not reset host transport ordering');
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
    hostSeqBeforeResume,hostSeqAfterResume:host.seq,guestResumed:true,guestTicketRotated:true});
  receipt.status='passed';
} catch(error) {
  receipt.status='failed';receipt.errors.push(error.message);process.exitCode=1;
} finally {
  cleaning=true;
  for(const timer of heartbeats)clearInterval(timer);
  for(const client of clients) {
    client.socket.terminate();
    receipt.clients.push({name:client.name,seat:client.seat,starts:client.starts,frames:client.frames,
      startSnapshots:client.startSnapshots,sent:client.sent,decisions:client.decisions,
      events:client.events,lastFrames:client.lastFrames});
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
