// Only a room binding can address /result. Public requests use /api/ladder.
import {fighters} from "../src/league.js";
const reply=(data,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"no-store"}});
const keyFor=async token=>{
  const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token));
  return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,"0")).join("");
};
export function ratings(a,b,winner){
  const expected=1/(1+10**((b-a)/400));
  const change=Math.round(24*((winner==null ? .5 : winner===0 ? 1 : 0)-expected));
  return [a+change,b-change];
}
export class FederationLadder{
  constructor(ctx,env){
    this.ctx=ctx;this.env=env;this.db=ctx.storage.sql;
    this.db.exec("CREATE TABLE IF NOT EXISTS standings(player TEXT PRIMARY KEY,rating INTEGER DEFAULT 1000,played INTEGER DEFAULT 0,wins INTEGER DEFAULT 0,wrestler TEXT)");
    this.db.exec("CREATE TABLE IF NOT EXISTS entrants(player TEXT PRIMARY KEY,wrestler TEXT,expires INTEGER,room TEXT,pass TEXT,seat INTEGER)");
    this.db.exec("CREATE INDEX IF NOT EXISTS entrants_age ON entrants(expires)");
    this.db.exec("CREATE TABLE IF NOT EXISTS decisions(room TEXT PRIMARY KEY,ended INTEGER,a INTEGER,b INTEGER)");
  }
  row(sql,...values){return this.db.exec(sql,...values).toArray()[0];}
  async fetch(request){
    if(new URL(request.url).pathname==="/result"){
      const data=await request.json();
      return this.ctx.storage.transactionSync(()=>this.record(data));
    }
    if(request.method==="GET"){
      const rows=this.db.exec("SELECT wrestler,rating,played,wins,substr(player,1,6) AS badge FROM standings WHERE played>0 ORDER BY rating DESC,wins DESC,player LIMIT 10").toArray();
      return reply({rows});
    }
    if(request.method!=="POST")return reply({error:"POST required"},405);
    const {token,id,action}=await request.json().catch(()=>null)??{};
    if(typeof token!=="string"||typeof id!=="string"||!/^[0-9a-f-]{36}$/.test(token)||!Object.hasOwn(fighters,id))return reply({error:"Invalid entry"},400);
    const player=await keyFor(token);
    return this.ctx.blockConcurrencyWhile(async()=>{
      const now=Date.now();
      this.db.exec("DELETE FROM entrants WHERE expires<?",now);
      const old=this.row("SELECT * FROM entrants WHERE player=?",player);
      const sheet=this.row("SELECT rating,played,wins FROM standings WHERE player=?",player)??{rating:1000,played:0,wins:0};
      if(action==="profile")return reply({...sheet,badge:player.slice(0,6)});
      if(action==="cancel"){
        this.db.exec("DELETE FROM entrants WHERE player=? AND room IS NULL",player);
        return reply({cancelled:!old?.room});
      }
      if(action!=="join")return reply({error:"Unknown action"},400);
      if(old?.room)return reply({...sheet,code:old.room,host:old.pass});
      const opponent=this.row("SELECT * FROM entrants WHERE room IS NULL AND player<>? ORDER BY expires LIMIT 1",player);
      if(!opponent){
        this.db.exec("INSERT OR REPLACE INTO entrants(player,wrestler,expires) VALUES(?,?,?)",player,id,now+8500);
        return reply({...sheet,queued:true});
      }
      const entries=[opponent,{player,wrestler:id}];
      const code=crypto.randomUUID(),passes=entries.map(()=>crypto.randomUUID());
      const room=this.env.RING.get(this.env.RING.idFromName(code));
      const setup=await room.fetch("https://room/setup",{method:"POST",body:JSON.stringify({
        ids:entries.map(e=>e.wrestler),venue:"dome",format:"standard",ranked:code,passes,designs:[null,null]
      })});
      if(!setup.ok)return reply({error:"Unable to book match"},503);
      this.ctx.storage.transactionSync(()=>{
        entries.forEach((e,i)=>this.db.exec("INSERT OR REPLACE INTO entrants VALUES(?,?,?,?,?,?)",e.player,e.wrestler,now+350000,code,passes[i],i));
      });
      return reply({...sheet,code,host:passes[1]});
    });
  }
  record({room,winner,abandoned}){
    const done=this.row("SELECT a,b FROM decisions WHERE room=?",room);
    if(done)return reply({ratings:[done.a,done.b]});
    const players=this.db.exec("SELECT * FROM entrants WHERE room=? ORDER BY seat",room).toArray();
    if(players.length!==2)return reply({error:"Match expired"},410);
    this.db.exec("DELETE FROM entrants WHERE room=?",room);
    if(abandoned)return reply({abandoned:true});
    const current=players.map(({player})=>this.row("SELECT rating FROM standings WHERE player=?",player)?.rating??1000);
    const next=ratings(...current,winner);
    players.forEach(({player,wrestler},i)=>this.db.exec(
      "INSERT INTO standings VALUES(?,?,1,?,?) ON CONFLICT(player) DO UPDATE SET rating=excluded.rating,played=played+1,wins=wins+excluded.wins,wrestler=excluded.wrestler",
      player,next[i],Number(i===winner),wrestler));
    this.db.exec("INSERT INTO decisions VALUES(?,?,?,?)",room,Date.now(),...next);
    return reply({ratings:next});
  }
}
