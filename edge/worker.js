// One fixed-step authority per match, including all four tag seats.
export { FederationLadder } from "./ladder.js";
import {directActions} from "../src/roughhouse.js";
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
import { packFrame } from "../src/broadcast.js";
import { fighters, venues } from "../src/league.js";
import { captureLimit, enqueuePress } from "../src/command-queue.js";
const reply = (data, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
import {lab} from "./fight-lab.js";
import {channel} from "./channel.js";
export {FightLab} from "./fight-lab.js";
// Bound actual bytes even for chunked bodies. Downstream services only
// receive complete, size-checked payloads.
async function limitedBody(request,limit) {
  if(Number(request.headers.get("content-length"))>limit)return null;
  const reader=request.body?.getReader();
  if(!reader)return null;
  const chunks=[];
  let size=0;
  try {
    for(;;) {
      const {value,done}=await reader.read();
      if(done)return new Request(request,{body:new Blob(chunks)});
      size+=value.byteLength;
      if(size>limit){await reader.cancel();return null;}
      chunks.push(value);
    }
  } finally {reader.releaseLock();}
}
export default {
  async scheduled(event,env) {
    const result=await lab(env).fetch("https://lab/rotate",{
      method:"POST",body:JSON.stringify({scheduledTime:event.scheduledTime})
    });
    if(!result.ok)throw Error("Fight Lab rotation failed");
  },
  async fetch(request, env) {
    const url = new URL(request.url);
    if(url.pathname==="/api/show") {
      if(request.method!=="GET")return reply({error:"GET required"},405);
      return channel(env).fetch("https://show/air");
    }
    if(url.pathname==="/api/fight-lab") {
      if(request.method!=="GET")return reply({error:"GET required"},405);
      return lab(env).fetch("https://lab/current");
    }
    if (url.pathname === "/api/release") {
      if (request.method !== "GET")
        return reply({ error: "GET required" }, 405);
      return reply({
        game: "Front Royal Wrestling Federation · Ringfall II",
        version: pkg.version,
        rules: currentRules,
        workerVersion: env.CF_VERSION_METADATA?.id ?? null,
        builtAt: env.CF_VERSION_METADATA?.timestamp ?? null,
      });
    }
    if(url.pathname==="/api/ladder"){
      if(request.method!=="GET"&&request.headers.get("origin")!==url.origin)return reply({error:"Use the game origin"},403);
      if(request.method==="POST"){
        request=await limitedBody(request,1024);
        if(!request)return reply({error:"Send a small JSON entry"},413);
        if(!request.headers.get("content-type")?.includes("application/json"))return reply({error:"JSON required"},415);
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
        if (!request.headers.get("content-type")?.includes("application/json"))
          return reply({ error: "JSON required" }, 415);
        request=await limitedBody(request,2048);
        if(!request)return reply({error:"Design too large or missing"},413);
      }
      return env.WRESTLERS.get(
        env.WRESTLERS.idFromName("public-catalog"),
      ).fetch(request);
    }
    if (url.pathname === "/api/rooms" && request.method === "POST") {
      if (request.headers.get("origin") !== url.origin)
        return reply({ error: "Use the game origin" }, 403);
      const code = crypto.randomUUID(),
        host = crypto.randomUUID();
      let card;
      try {
        request=await limitedBody(request,4096);
        if(!request)return reply({error:"Match card too large or missing"},413);
        card = await request.json();
      } catch {
        return reply({ error: "Invalid match card" }, 400);
      }
      if (
        !Array.isArray(card?.ids) ||
        card.ids.length !== (card.mode==="tag"?4:2) ||
        card.ids.some((id) => typeof id!=="string"||!Object.hasOwn(fighters, id)) ||
        typeof card.venue!=="string"||!Object.hasOwn(venues, card.venue)
      )
        return reply({ error: "Unknown wrestler or venue" }, 400);
      const room = env.RING.get(env.RING.idFromName(code));
      const created = await room.fetch("https://room/setup", {
        method: "POST",
        body: JSON.stringify({
          host,mode:card.mode==="tag"?"tag":"online",
          venue: card.venue,
          ids: card.ids,
          format: card.format,
          designs: card.ids.map((id, i) => {
            const d = design(card.designs?.[i]);
            return d?.base === id ? d : null;
          }),
        }),
      });
      return created.ok
        ? reply({ code, host }, 201)
        : reply({ error: "Room unavailable" }, 503);
    }
    const leave=url.pathname.match(/^\/api\/rooms\/([0-9a-f-]{36})\/leave$/);
    if(leave&&request.method==="POST"){
      if(request.headers.get("origin")!==url.origin)return reply({error:"Use the game origin"},403);
      if(Number(request.headers.get("content-length"))!==36)return reply({error:"Seat ticket required"},400);
      return env.RING.get(env.RING.idFromName(leave[1])).fetch(request);
    }
    const match = url.pathname.match(/^\/api\/rooms\/([0-9a-f-]{36})$/);
    if (match) {
      if (request.headers.get("origin") !== url.origin)
        return reply({ error: "Use the game origin" }, 403);
      if (request.headers.get("upgrade")?.toLowerCase() !== "websocket")
        return reply({ error: "WebSocket required" }, 426);
      return env.RING.get(env.RING.idFromName(match[1])).fetch(request);
    }
    if (url.pathname.startsWith("/api/"))
      return reply({ error: "Unknown route" }, 404);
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
    this.sentEvent = 0;
    this.inputs = [{}, {}];
    this.presses = [[], []];
    this.tickTimer = null;
    this.closed = false;
  }
  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === "/setup" && request.method === "POST") {
      const card = await request.json();
      card.rules=currentRules;
      card.expires=Date.now()+(card.ranked?30000:900000);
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
    // Losing the in-memory authority also loses every ticket and score.
    // Never turn an interrupted match into a fresh match on the same invite.
    if(card.started && !this.match)
      return reply({error:"Match interrupted. Create a new room."},410);
    if(!card.started && card.rules!==currentRules)
      return reply({error:"Match rules changed. Create a new room."},410);
    this.card=card;
    const token=url.searchParams.get("host"),protocol=url.searchParams.get("v");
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
    this.clients.set(slot, peer);
    if(protocol==="2"||protocol==="3")this.compact.add(slot);
    const ticket=crypto.randomUUID();
    this.seats.set(slot,ticket);this.missing.delete(slot);
    peer.send(JSON.stringify({type:"seat",slot,ticket,capacity:card.ids.length,ranked:!!card.ranked}));
    let previous=this.match;
    let last = -1,
      windowAt = Date.now(),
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
        if(this.votes.size===this.card.ids.length)this.start();
        return;
      }
      if(previous!==this.match){previous=this.match;last=-1;}
      if(!this.match||this.missing.size||!Number.isSafeInteger(value?.seq)||value.seq<=last)return;
      last = value.seq;
      if(value.neutral===true) {
        this.releaseControls(slot);
        return;
      }
      this.lastPacket[slot]=Date.now();
      const clean = cleanInput(value);
      if(this.match.version>=21) {
        const version=this.match.version;
        const striking=clean.act==="punch" || clean.act==="kick" || (version>=31 && clean.act==="headbutt") || (version>=32 && directActions.includes(clean.act));
        const capacity=striking && version>=25 ? (version>=31 ? captureLimit : 6) : undefined;
        if(clean.act && !enqueuePress(this.presses[slot],clean,value.seq,capacity))
          peer.send(JSON.stringify({type:"input",seq:value.seq,tick:this.match.tick,
            status:"rejected",reason:"queue-full"}));
        this.inputs[slot]={...clean,act:null};
      } else this.inputs[slot] = { ...clean, act: clean.act ?? this.inputs[slot].act };
    });
    peer.addEventListener("close",e=>this.leave(slot,peer,protocol==="3"&&e.code!==1000));
    peer.addEventListener("error",()=>this.leave(slot,peer,protocol==="3"));
    if(resume){
      peer.send(JSON.stringify({type:"start",match:this.match,resumed:true}));
      this.broadcast({type:"connection",waiting:this.missing.size});
    }else if(this.clients.size===card.ids.length)this.start();
    else this.broadcast({type:"lobby",count:this.clients.size,total:card.ids.length});
    return new Response(null,{status:101,webSocket:pair[0]});
  }
  releaseControls(slot) {
    this.inputs[slot]={};
    this.lastPacket[slot]=null;
    this.presses[slot].length=0;
    const f=this.match?.players[slot];
    if(!f)return;
    f.pendingPresses=[];
    f.buffer=null;
    delete f.commit;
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
  start(){
      const card=this.card;
      this.votes.clear();this.inputs=card.ids.map(()=>({}));
      this.presses=card.ids.map(()=>[]);
      this.lastPacket=card.ids.map(()=>null);
      this.sentEvent=0;this.sentObjects=this.sentMarks=null;
      this.match=createMatch({
        rules:card.rules,
        mode:card.mode==="tag"?"tag":"online",
        ids: card.ids,
        format: card.format,
        designs: card.designs,
        venue: card.venue,
        seed: crypto.getRandomValues(new Uint32Array(1))[0],
      });
      if(!card.started) {
        card.started=true;
        this.ctx.waitUntil(this.ctx.storage.put("card",card));
      }
      this.broadcast({ type: "start", match: this.match });
      this.ctx.storage.setAlarm(Date.now()+(card.ranked?300000:900000));
      let last = Date.now(),
        credit = 0;
      this.tickTimer = setInterval(() => {
        const now = Date.now();
        credit = Math.min(12, credit + ((now - last) * HZ) / 1000);
        last = now;
        if(this.missing.size){credit=0;for(const [slot,deadline] of this.missing)if(now>=deadline){this.forfeit(slot);break;}return;}
        // A disconnected background tab must not keep running or guarding.
        for(const [slot,t] of this.lastPacket.entries())
          if(t!=null && now-t>=600)this.releaseControls(slot);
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
  broadcast(data) {
    const message = JSON.stringify(data);
    for (const peer of this.clients.values()) {
      try {
        peer.send(message);
      } catch {
        /* Close event releases the seat. */
      }
    }
  }
  sendFrame() {
    let full, compact;
    for (const [slot, peer] of this.clients) {
      const packet = this.compact.has(slot)
        ? (compact ??= JSON.stringify({
            type: "sample",
            frame: packFrame(
              this.match,
              this.sentEvent,
              this.sentObjects,
              this.sentMarks,
            ),
          }))
        : (full ??= JSON.stringify({ type: "frame", match: this.match }));
      try {
        peer.send(packet);
      } catch {}
    }
    this.sentEvent = this.match.serial;
    this.sentObjects = this.match.objects;
    this.sentMarks = this.match.marks;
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
    if(this.card?.ranked){
      const decision={room:this.card.ranked,winner:this.match?.result?.winner??null,abandoned:!this.match?.result};
      this.ctx.waitUntil(this.ctx.storage.put("decision",decision).then(()=>this.submit(decision)));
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
      this.match.result={winner:slot^1,method:"Forfeit",tick:this.match.tick};
      if(this.card.mode==="tag")this.match.result.team=(slot^1)%2;
      this.sendFrame();
    }
    this.finish();
  }
  leave(slot,peer,recover){
    if(this.clients.get(slot)!==peer||this.closed)return;
    this.clients.delete(slot);this.compact.delete(slot);
    if(!this.match){
      this.seats.delete(slot);
      if(this.card.ranked||slot===0)this.finish();
      else this.broadcast({type:"lobby",count:this.clients.size,total:this.card.ids.length});
    }else if(recover&&this.match.phase==="live"){
      for(const f of this.match.players)this.releaseControls(f.slot);
      this.missing.set(slot,Date.now()+12000);
      this.broadcast({type:"connection",waiting:this.missing.size});
    }else this.forfeit(slot);
  }
}
