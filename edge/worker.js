import {feedbackRoute} from "./replay-feedback.js";
import {meshPolicy} from "../src/climb.js";
import {equipmentPolicy} from "../src/held-combat.js";
import {normalizeAdrenalineTuning} from "../src/adrenaline.js";
// One fixed-step authority per match, with independent input for every seat.
import {roomBySize,extendedRoom} from "../src/room-formats.js";
export { FederationLadder } from "./ladder.js";
import pkg from "../package.json" with { type: "json" };
import {
  createMatch,
  step,
  cleanInput,
  currentRules,
  HZ,
} from "../src/simulation.js";
export { CornerCoach } from "./corner.js";
import { lessons } from "../src/corner.js";
export { WrestlerRegistry } from "./creators.js";
import { design } from "../src/creations.js";
import { packFrame, publicFrame, roomSampleProjector } from "../src/broadcast.js";
import {sparseRoomRows} from "../src/room-rows.js";
import { fighters, venues } from "../src/league.js";
import { captureLimit, intentCaptureLimit, enqueuePress, inputReceipt, cancelPresses } from "../src/command-queue.js";
import {smallJSON,smallText} from "./request.js";
import {normalizeTelemetryRecord,telemetryMaxBytes} from "./telemetry-policy.js";
import {admission,requestSource,admissionLimits} from "./admission.js";
import {roomRules} from "./room.js";
import {createRoomPressIngress,createRoomPacketOrder} from "./room-press-ingress.js";
import {historicalDirectActions} from "../src/archive/room-input.js";
const reply = (data, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
import {lab} from "./fight-lab.js";
import {channel} from "./channel.js";
export {FightLab} from "./fight-lab.js";
const inputLeaseMs=1000;
const currentClient=request=>request.headers.get("x-ringfall-rules")===String(currentRules);
const upgradeRequired=()=>reply({code:"rules-upgrade",rules:currentRules,
  error:"The game has updated. Reload before starting a new online match."},409);
export default {
  async scheduled(event,env) {
    const result=await lab(env).fetch("https://lab/rotate",{
      method:"POST",body:JSON.stringify({scheduledTime:event.scheduledTime})
    });
    if(!result.ok)throw Error("Fight Lab rotation failed");
  },
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if(url.pathname==="/api/replay-feedback")return feedbackRoute(request,env,ctx);
    if(url.pathname==="/api/show") {
      if(request.method!=="GET")return reply({error:"GET required"},405);
      return channel(env).fetch("https://show/air");
    }
    if(url.pathname==="/api/fight-lab") {
      if(request.method!=="GET")return reply({error:"GET required"},405);
      return lab(env).fetch("https://lab/current");
    }
    if(url.pathname==="/api/fight-lab/persona") {
      if(request.method!=="GET")return reply({error:"GET required"},405);
      return lab(env).fetch("https://lab/persona"+url.search);
    }
    if(url.pathname==="/api/fight-lab/recap") {
      if(request.method!=="GET")return reply({error:"GET required"},405);
      return lab(env).fetch("https://lab/recap");
    }
    if(url.pathname==="/api/fight-lab/telemetry") {
      if(request.method==="GET")return lab(env).fetch("https://lab/telemetry");
      if(request.method==="POST") {
        if(request.headers.get("origin")!==url.origin)return reply({error:"Use the game origin"},403);
        const body=await smallJSON(request,telemetryMaxBytes);
        if(body.error)return body.error;
        const record=normalizeTelemetryRecord(body.value);
        if(!record)return reply({error:"Invalid telemetry record"},400);
        const allowed=await admission(env,{action:"consume",kind:"telemetry",source:await requestSource(request)});
        if(!allowed.ok)return allowed;
        return lab(env).fetch("https://lab/telemetry",{method:"POST",
          headers:{"Content-Type":"application/json"},body:JSON.stringify(record)});
      }
      return reply({error:"GET or POST required"},405);
    }
    if (url.pathname === "/api/release") {
      if (request.method !== "GET")
        return reply({ error: "GET required" }, 405);
      return reply({
        game: "Front Royal Wrestling Federation · Ringfall II",
        version: pkg.version,
        rules: currentRules,
        roomProtocol:4,
        workerVersion: env.CF_VERSION_METADATA?.id ?? null,
        builtAt: env.CF_VERSION_METADATA?.timestamp ?? null,
      });
    }
    if(url.pathname==="/api/ladder"){
      if(request.method!=="GET"&&request.headers.get("origin")!==url.origin)return reply({error:"Use the game origin"},403);
      if(request.method==="POST"){
        const body=await smallJSON(request,1024);
        if(body.error)return body.error;
        if(body.value?.action==="join" && !currentClient(request))return upgradeRequired();
        request=body.request;
        const allowed=await admission(env,{action:"consume",kind:"queue",source:await requestSource(request)});
        if(!allowed.ok)return allowed;
      }
      return env.LADDER.get(env.LADDER.idFromName("federation")).fetch(request);
    }
    if (url.pathname === "/api/corner") {
      if (request.method !== "GET")
        return reply({ error: "GET required" }, 405);
      if (!Object.hasOwn(lessons, url.searchParams.get("lesson")))
        return reply({ error: "Unknown lesson" }, 400);
      return env.CORNER.get(env.CORNER.idFromName("federation-corner")).fetch(
        request,
      );
    }
    if (url.pathname === "/api/wrestlers") {
      if (request.method === "POST") {
        if (request.headers.get("origin") !== url.origin)
          return reply({ error: "Use the game origin" }, 403);
        const body=await smallJSON(request,2048);
        if(body.error)return body.error;
        request=body.request;
        const allowed=await admission(env,{action:"consume",kind:"design",source:await requestSource(request)});
        if(!allowed.ok)return allowed;
      }
      return env.WRESTLERS.get(
        env.WRESTLERS.idFromName("public-catalog"),
      ).fetch(request);
    }
    if (url.pathname === "/api/rooms" && request.method === "POST") {
      if (request.headers.get("origin") !== url.origin)
        return reply({ error: "Use the game origin" }, 403);
      const body=await smallJSON(request,4096);
      if(body.error)return body.error;
      const card=body.value;
      if (
        !Array.isArray(card?.ids) ||
        roomBySize(card.ids.length)?.mode !== (card.mode??"online") ||
        card.ids.some((id) => typeof id!=="string"||!Object.hasOwn(fighters, id)) ||
        typeof card.venue!=="string"||!Object.hasOwn(venues, card.venue)
      )
        return reply({ error: "Unknown wrestler or venue" }, 400);
      if(!currentClient(request))return upgradeRequired();
      const adrenaline=normalizeAdrenalineTuning(card.adrenaline);
      const source=await requestSource(request);
      const allowed=await admission(env,{action:"consume",kind:"room",source});
      if(!allowed.ok)return allowed;
      const code=crypto.randomUUID(),host=crypto.randomUUID();
      const reserved=await admission(env,{action:"reserve",source,room:code,expires:Date.now()+900000});
      if(!reserved.ok)return reserved;
      const room = env.RING.get(env.RING.idFromName(code));
      const created = await room.fetch("https://room/setup", {
        method: "POST",
        body: JSON.stringify({
          host,mode:card.mode??"online",admission:code,
          venue: card.venue,
          ids: card.ids,
          format: card.format,
          ...(adrenaline?{adrenaline}:{}),
          designs: card.ids.map((id, i) => {
            const d = design(card.designs?.[i]);
            return d?.base === id ? d : null;
          }),
        }),
      });
      if(!created.ok)await admission(env,{action:"release",room:code});
      return created.ok
        ? reply({ code, host }, 201)
        : reply({ error: "Room unavailable" }, 503);
    }
    const leave=url.pathname.match(/^\/api\/rooms\/([0-9a-f-]{36})\/leave$/);
    if(leave&&request.method==="POST"){
      if(request.headers.get("origin")!==url.origin)return reply({error:"Use the game origin"},403);
      const body=await smallText(request,36);
      if(body.error)return body.error;
      if(!/^[0-9a-f-]{36}$/.test(body.value))return reply({error:"Seat ticket required"},400);
      return env.RING.get(env.RING.idFromName(leave[1])).fetch(body.request);
    }
    const match = url.pathname.match(/^\/api\/rooms\/([0-9a-f-]{36})$/);
    if (match) {
      if (request.headers.get("origin") !== url.origin)
        return reply({ error: "Use the game origin" }, 403);
      if (request.headers.get("upgrade")?.toLowerCase() !== "websocket")
        return reply({ error: "WebSocket required" }, 426);
      const allowed=await admission(env,{action:"consume",kind:"connect",source:await requestSource(request)});
      if(!allowed.ok)return allowed;
      return env.RING.get(env.RING.idFromName(match[1])).fetch(request);
    }
    if (url.pathname.startsWith("/api/"))
      return reply({ error: "Unknown route" }, 404);
    // The Motion Lab lives at /motion-lab; /motion is its short address.
    if(url.pathname==="/motion"||url.pathname==="/motion/")
      return Response.redirect(new URL("/motion-lab"+url.search,url.origin),301);
    return env.ASSETS.fetch(request);
  },
};
export class RingRoom {
  constructor(ctx,env) {
    this.env=env;this.seats=new Map();
    this.missing=new Map();this.votes=new Set();
    this.ctx = ctx;
    this.clients = new Map();
    this.compact = new Set();
    this.recovery = new Set();
    this.sparse = new Set();
    this.bases = [];
    this.sentHistory = new Set();
    this.sentEvent = 0;
    this.inputs = [{}, {}];
    this.presses = [[], []];
    this.receivedAt = [0,0];
    this.clock=()=>performance.now();
    this.tickTimer = null;
    this.closed = false;
  }
  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === "/setup" && request.method === "POST") {
      if(await this.ctx.storage.get("card"))return reply({error:"Room already booked"},409);
      const card = await request.json();
      const adrenaline=normalizeAdrenalineTuning(card.adrenaline);
      delete card.adrenaline;
      if(adrenaline)card.adrenaline=adrenaline;
      const now=Date.now();
      card.rules=currentRules;card.createdAt=now;
      card.absoluteExpires=now+admissionLimits.leaseMs;
      card.expires=now+(card.ranked?30000:900000);
      await this.ctx.storage.put("card",card);
      await this.ctx.storage.setAlarm(card.expires);
      return reply({ready:true});
    }
    if(request.method==="POST"&&url.pathname.endsWith("/leave")){
      const ticket=await request.text();
      const slot=[...this.seats.keys()].find(i=>this.seats.get(i)===ticket);
      if(slot==null||this.closed)return reply({error:"Seat ended"},410);
      this.leave(slot,this.clients.get(slot),false);
      return reply({left:true});
    }
    const card=await this.ctx.storage.get("card");
    const resume=url.searchParams.get("resume");
    if(!card||this.closed||(!resume&&Date.now()>card.expires))return reply({error:"Invite expired"},410);
    this.card=card;
    if(card.started && !this.match && !this.starting) {
      // No seat or winner may be invented after an isolate loses its live state.
      // A started marker is durable before the first start packet is emitted.
      this.finish();
      return reply({error:"Match interrupted by a server restart. Create a new room.",code:"room-interrupted"},410);
    }
    const rules=roomRules(card,this.match);
    if(rules==null)return reply({code:"room-version-unknown",
      error:"This invitation predates a game update and its rules version was not recorded. Create a new room."},409);
    if(card.rules==null) {
      card.rules=rules;
      await this.ctx.storage.put("card",card);
    }
    if(card.absoluteExpires && Date.now()>=card.absoluteExpires){this.finish();return reply({error:"Room ended"},410);}
    const token=url.searchParams.get("host"),protocol=url.searchParams.get("v");
    const clientRules=Number(url.searchParams.get("rules"));
    if(card.rules>=39 && clientRules!==currentRules)return upgradeRequired();
    if(protocol==="4" && clientRules!==currentRules)return upgradeRequired();
    // Older v4 clients only decode two or four rows. Do not let one take
    // a seat whose opening packet it would silently discard.
    const capacity=Number(url.searchParams.get("maxPlayers"));
    if(extendedRoom(card.ids.length) && (protocol!=="4" ||
       !Number.isInteger(capacity) || capacity<card.ids.length))return upgradeRequired();
    let slot;
    if(resume)slot=[...this.seats.keys()].find(i=>this.missing.has(i)&&this.seats.get(i)===resume);
    else if(card.ranked)slot=card.passes.indexOf(token);
    else if(token)slot=token===card.host?0:-1;
    else slot=card.ids.findIndex((_,i)=>i!==0&&!this.seats.has(i));
    if(slot==null||slot<0)return reply({error:"Unavailable seat"},403);
    if(this.clients.has(slot)||(!resume&&this.seats.has(slot)))return reply({error:"Seat reserved"},409);
    const pair = new WebSocketPair(),
      peer = pair[1];
    peer.accept();
    // A replacement browser has its own physical-press counter. Cancel the
    // previous owner's accepted tail before opening that new ID namespace.
    // Receipt sequence and action instances remain monotonic for observers.
    this.clearControls(slot,"ownership");
    if(this.match?.version>=39) {
      const f=this.match.players[slot];
      delete f.lastInputPressId;
      f.pressSerial=0;f.inputReceipts=[];f.inputFeedback=null;f.inputGuard=false;
    }
    this.clients.set(slot, peer);
    if(protocol==="2"||protocol==="3"||protocol==="4")this.compact.add(slot);
    if(protocol==="4"&&url.searchParams.get("history")==="3")this.recovery.add(slot);
    if(protocol==="4"&&url.searchParams.get("rows")==="1")this.sparse.add(slot);
    const ticket=crypto.randomUUID();
    this.seats.set(slot,ticket);this.missing.delete(slot);
    peer.send(JSON.stringify({type:"seat",slot,ticket,capacity:card.ids.length,ranked:!!card.ranked}));
    const admitPacket=createRoomPacketOrder(this.match);
    const receiveLivePress=createRoomPressIngress();
    let windowAt = Date.now(),
      messages = 0;
    peer.addEventListener("message", (e) => {
      if (this.clients.get(slot)!==peer||typeof e.data !== "string" || e.data.length > 300) return;
      if (Date.now() - windowAt >= 1000) {
        messages = 0;
        windowAt = Date.now();
      }
      if (++messages > 90) return;
      let value;
      try {
        value = JSON.parse(e.data);
      } catch {
        return;
      }
      if(value?.type==="leave"){this.leave(slot,peer,false);return;}
      if(value?.type==="rematch"){
        if(this.match?.phase!=="result"||this.card.ranked||this.closed)return;
        this.votes.add(slot);
        this.broadcast({type:"votes",count:this.votes.size,total:this.card.ids.length});
        if(this.votes.size===this.card.ids.length)void this.start();
        return;
      }
      if(!admitPacket(this.match,this.missing.size,value?.seq))return;
      const clean = cleanInput(value,this.match.version);
      // Packet seq orders the transport; pressId identifies one physical edge.
      if(this.match.version>=39 && Number.isSafeInteger(value.pressId) && value.pressId>=0)
        clean.pressId=value.pressId;
      if(this.match.version>=39){
        receiveLivePress(this,slot,peer,value.seq,clean);
        return;
      }
      this.receivedAt[slot]=this.clock();
      if(value.neutral===true) {
        if(clean.act && this.match.version>=39)
          inputReceipt(this.match.players[slot],this.match.tick,clean,"canceled","focus-lost");
        this.clearControls(slot,"focus-lost");
        return;
      }
      if(this.match.version>=21) {
        const version=this.match.version;
        const direct=historicalDirectActions(version);
        const striking=clean.act==="punch" || clean.act==="kick" || (version>=31 && clean.act==="headbutt") || direct.includes(clean.act);
        const limit=version>=39?intentCaptureLimit:
          striking && version>=25?(version>=31?10:captureLimit):undefined;
        if(clean.act && !enqueuePress(this.presses[slot],clean,value.seq,limit)) {
          if(this.match.version>=39)
            inputReceipt(this.match.players[slot],this.match.tick,clean,"rejected","capture-full");
          peer.send(JSON.stringify({type:"input",seq:value.seq,tick:this.match.tick,
            ...(clean.pressId!=null?{pressId:clean.pressId}:{}),
            status:"rejected",reason:this.match.version>=39?"capture-full":"queue-full"}));
        }
        this.inputs[slot]={...clean,act:null};
      } else this.inputs[slot] = { ...clean, act: clean.act ?? this.inputs[slot].act };
    });
    const resumable=protocol==="3"||protocol==="4";
    peer.addEventListener("close",e=>this.leave(slot,peer,resumable&&e.code!==1000));
    peer.addEventListener("error",()=>this.leave(slot,peer,resumable));
    if(resume){
      // A fresh press namespace clears the replaced seat's history for all
      // observers. Restart everyone's deltas at the same paused tick.
      if(this.match.version>=39)this.sendFrame(slot);
      else peer.send(JSON.stringify({type:"start",match:this.match,resumed:true}));
      this.broadcast({type:"connection",waiting:this.missing.size});
    }else if(this.clients.size===card.ids.length)await this.start();
    else this.broadcast({type:"lobby",count:this.clients.size,total:card.ids.length});
    return new Response(null,{status:101,webSocket:pair[0]});
  }
  start(){
    if(this.closed)return Promise.resolve();
    if(this.starting)return this.starting;
    this.starting=this.begin().catch(()=>{
      this.broadcast({type:"error",error:"The room could not start safely. Create a new room."});
      this.finish();
    }).finally(()=>{this.starting=null;});
    return this.starting;
  }
  async begin(){
      const card=this.card;
      const rules=roomRules(card,this.match);
      if(rules==null)throw Error("Room authority version is unknown");
      const now=Date.now();
      card.absoluteExpires??=now+admissionLimits.leaseMs;
      card.started=true;card.startedAt??=now;
      card.expires=Math.min(card.absoluteExpires,now+(card.ranked?300000:900000));
      if(card.expires<=now)throw Error("Room expired");
      if(card.admission) {
        const renewed=await admission(this.env,{action:"renew",room:card.admission,expires:card.expires});
        if(!renewed.ok)throw Error("Room admission expired");
      }
      // A player can leave while admission or the durable write is pending.
      // Never recreate a closed booking or schedule work after its cleanup.
      if(this.closed)return;
      await this.ctx.storage.put("card",card);
      if(this.closed)return;
      await this.ctx.storage.setAlarm(card.expires);
      if(this.closed)return;
      clearInterval(this.tickTimer);
      this.votes.clear();this.inputs=card.ids.map(()=>({}));
      this.presses=card.ids.map(()=>[]);
      this.receivedAt=card.ids.map(()=>rules>=30 && rules<=32?null:this.clock());
      this.sentEvent=0;this.sentTick=0;this.sentObjects=this.sentMarks=null;
      this.sentHistory.clear();this.bases.length=0;
      const adrenaline=rules===currentRules?normalizeAdrenalineTuning(card.adrenaline):null;
      this.match=createMatch({
        equipmentPolicy,traversal:meshPolicy,
        mode:card.mode==="tag" || card.mode==="royale" ? card.mode : "online",
        ids: card.ids,
        format: card.format,
        designs: card.designs,
        venue: card.venue,
        rules,
        ...(adrenaline?{adrenaline}:{}),
        seed: crypto.getRandomValues(new Uint32Array(1))[0],
      });
      this.broadcast({ type: "start", match: this.match });
      let last = this.clock(),
        credit = 0;
      this.tickTimer = setInterval(() => {
        const now = Date.now();
        const clock=this.clock();
        credit = Math.min(12, credit + Math.max(0,clock-last) * HZ / 1000);
        last = clock;
        this.expireInputs(clock);
        if(this.missing.size){credit=0;for(const [slot,deadline] of this.missing)if(now>=deadline){this.forfeit(slot);break;}return;}
        while (credit >= 1 && this.match.phase === "live") {
          credit--;
          const commands=this.match.version>=21 ? this.inputs.map((input,slot)=>
            this.presses[slot].shift()?.command??input) : this.inputs;
          step(this.match, commands);
          this.inputs.forEach((i) => {
            i.act = null;
          });
          if (this.match.tick % 4 === 0 || this.match.phase === "result")
            this.sendFrame();
        }
        if(this.match.result){
          clearInterval(this.tickTimer);
          if(card.ranked)this.finish();
          else{
            this.broadcast({type:"votes",count:0,total:card.ids.length});
            this.ctx.storage.setAlarm(Date.now()+90000);
          }
        }
      },1000/30);
  }
  clearControls(slot,reason) {
    this.inputs[slot]={x:0,z:0,guard:false,run:false,act:null};
    this.receivedAt[slot]=null;
    const peer=this.clients.get(slot);
    const f=this.match?.players[slot];
    for(const press of this.presses[slot]??[]) {
      if(f && this.match.version>=39)inputReceipt(f,this.match.tick,press.command,"canceled",reason);
      try {peer?.send(JSON.stringify({type:"input",seq:press.at,tick:this.match?.tick,
        ...(press.command.pressId!=null?{pressId:press.command.pressId}:{}),
        status:"canceled",reason}));}catch{}
    }
    this.presses[slot]=[];
    if(f){
      if(this.match.version>=39)cancelPresses(f,this.match.tick,reason);
      else {f.pendingPresses=[];f.buffer=null;delete f.commit;}
      delete f.haul;
      delete f.weaveReply;
      delete f.tieQueue;
      delete f.tieFinish;
      delete f.afterThrow;
      delete f.rideInputs;
      delete f.groundPress;
      if(f.mode==="mat" && f.matPlay?.id==="mount")f.matPlay.queued=null;
      if(f.turnStart)delete f.turnStart.release;
      if(f.inside)delete f.inside.next;
    }
  }
  expireInputs(now=this.clock()) {
    const lease=this.match?.version>=30 && this.match.version<=38?600:inputLeaseMs;
    for(let slot=0;slot<this.receivedAt.length;slot++)
      if(this.receivedAt[slot]!=null && now-this.receivedAt[slot]>=lease)
        this.clearControls(slot,"lease-expired");
  }
  broadcast(data) {
    const scoped=data.match?.version>=39;
    const message=scoped?null:JSON.stringify(data);
    for (const [slot,peer] of this.clients) {
      try {
        peer.send(scoped?JSON.stringify({...data,match:publicFrame(data.match,slot)}):message);
      } catch {
        /* Close event releases the seat. */
      }
    }
  }
  sendFrame(resumedSlot) {
    let full, compact;
    const scoped=this.match.version>=39;
    // Keep two previous delta boundaries, never encoded packets. Repeat
    // only retained changes against the oldest one for opted-in seats.
    // Each send still applies the current viewer's projection independently.
    const base={event:this.sentEvent,objects:this.sentObjects,marks:this.sentMarks,
      tick:this.sentTick,history:this.sentHistory};
    if(resumedSlot!=null||!this.recovery.size)this.bases.length=0;
    const projections=scoped && this.compact.size>2 ? new Map() : null;
    const sample=slot=>{
      const from=scoped&&this.recovery.has(slot)&&this.bases.length?this.bases[0]:base;
      if(projections){
        if(!projections.has(from))projections.set(from,roomSampleProjector(this.match,from));
        return JSON.stringify({type:"sample",frame:projections.get(from)(slot,this.sparse.has(slot))});
      }
      const frame=packFrame(this.match,from.event,from.objects,from.marks,from.tick,slot,from.history);
      return JSON.stringify({type:"sample",frame:scoped&&this.sparse.has(slot)?sparseRoomRows(frame):frame});
    };
    const snapshot=slot=>JSON.stringify({
      ...(resumedSlot!=null && slot===resumedSlot?{type:"start",resumed:true}:{type:"frame"}),
      match:publicFrame(this.match,slot),
    });
    for (const [slot, peer] of this.clients) {
      const packet = resumedSlot==null && this.compact.has(slot)
        ? scoped?sample(slot):(compact??=sample())
        : scoped?snapshot(slot):(full??=snapshot());
      try {
        peer.send(packet);
      } catch {}
    }
    this.sentEvent = this.match.serial;
    this.sentTick = this.match.tick;
    this.sentObjects = this.match.objects;
    this.sentMarks = this.match.marks;
    // A full snapshot establishes a fresh press namespace for every seat.
    if(scoped&&this.recovery.size&&resumedSlot==null){
      this.bases.push(base);
      if(this.bases.length>2)this.bases.shift();
      this.sentHistory=new Set();
    }else this.sentHistory.clear();
    if(scoped)for(const f of this.match.players) {
      for(const row of f.actionTransitions??[])this.sentHistory.add(row);
      for(const row of f.inputReceipts??[])this.sentHistory.add(row);
    }
  }
  async alarm(){
    if(!this.card)this.card=await this.ctx.storage.get("card");
    if(this.card?.ranked){
      const saved=await this.ctx.storage.get("decision");
      if(saved)return this.submit(saved);
    }
    this.finish();
  }
  async submit(decision){
    const ladder=this.env.LADDER.get(this.env.LADDER.idFromName("federation"));
    try{
      const res=await ladder.fetch("https://ladder/result",{method:"POST",body:JSON.stringify(decision)});
      if(!res.ok&&res.status!==410)throw Error("Ladder busy");
      const data=await res.json();
      if(data.ratings)this.broadcast({type:"rank",ratings:data.ratings});
      await this.ctx.storage.delete(["decision","card"]);
      await this.ctx.storage.deleteAlarm();
    }catch{
      await this.ctx.storage.setAlarm(Date.now()+5000);
    }finally{this.closeAll();}
  }
  finish(){
    if(this.closed)return;
    this.closed=true;clearInterval(this.tickTimer);
    if(this.card?.admission)this.ctx.waitUntil(admission(this.env,{action:"release",room:this.card.admission})
      .catch(()=>{})); // The bounded lease still expires if admission is unavailable.
    if(this.card?.ranked){
      const decision={room:this.card.ranked,winner:this.match?.result?.winner??null,abandoned:!this.match?.result};
      this.ctx.waitUntil((async()=>{
        // A reconnect after an isolate restart must not replace a completed,
        // durably saved result that is only waiting for the ladder to accept it.
        const saved=await this.ctx.storage.get("decision");
        if(!saved)await this.ctx.storage.put("decision",decision);
        await this.submit(saved??decision);
      })());
    }else{
      this.closeAll();
      this.ctx.waitUntil(Promise.all([this.ctx.storage.delete("card"),this.ctx.storage.deleteAlarm()]));
    }
  }
  closeAll(){
    for(const peer of this.clients.values()){
      try{peer.close(1000,"Ring closed");}catch{}
    }
  }
  forfeit(slot){
    if(this.match&&!this.match.result){
      this.match.phase="result";
      // An individual elimination match has no single opposing side.
      this.match.result=this.card.mode==="royale"
        ? {winner:null,method:"No contest",tick:this.match.tick}
        : {winner:slot^1,method:"Forfeit",tick:this.match.tick};
      if(this.card.mode==="tag")this.match.result.team=(slot^1)%2;
      this.sendFrame();
    }
    this.finish();
  }
  leave(slot,peer,recover){
    if(this.clients.get(slot)!==peer||this.closed)return;
    this.clients.delete(slot);this.compact.delete(slot);
    this.recovery.delete(slot);this.sparse.delete(slot);
    if(!this.match){
      this.seats.delete(slot);
      // Do not start an unowned seat if a guest leaves during the durable start.
      if(this.starting||this.card.ranked||slot===0)this.finish();
      else this.broadcast({type:"lobby",count:this.clients.size,total:this.card.ids.length});
    }else if(recover&&this.match.phase==="live"){
      this.card.ids.forEach((_,i)=>this.clearControls(i,"connection-lost"));
      this.missing.set(slot,Date.now()+12000);
      this.broadcast({type:"connection",waiting:this.missing.size});
    }else this.forfeit(slot);
  }
}
