import { design } from "../src/creations.js";
import {ensureSqlIndexes} from "./sql-indexes.js";
const reply = (body, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const digest=async text=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text))),n=>n.toString(16).padStart(2,"0")).join("");
const visible="NOT EXISTS(SELECT 1 FROM ownership o WHERE o.id=roster.id AND o.hidden=1)";
export class WrestlerRegistry {
  constructor(ctx) {
    this.storage=ctx.storage;
    this.db=ctx.storage.sql;
    this.db.exec("CREATE TABLE IF NOT EXISTS ownership(id TEXT PRIMARY KEY,proof TEXT NOT NULL,hidden INTEGER DEFAULT 0)");
    this.db.exec("CREATE TABLE IF NOT EXISTS reports(id TEXT,source TEXT,submitted INTEGER,PRIMARY KEY(id,source))");
    this.db.exec(
      "CREATE TABLE IF NOT EXISTS roster (seq INTEGER PRIMARY KEY, id TEXT UNIQUE NOT NULL, design TEXT NOT NULL UNIQUE)",
    );
    this.db.exec(
      "CREATE TABLE IF NOT EXISTS publish_limits (source TEXT PRIMARY KEY, window INTEGER NOT NULL, tally INTEGER NOT NULL)",
    );
    ensureSqlIndexes(this.db,"registry");
  }
  row(sql,...args){return this.db.exec(sql,...args).toArray()[0];}
  limit(source,window,cap){
    this.db.exec("DELETE FROM publish_limits WHERE window<?",window);
    if((this.row("SELECT tally FROM publish_limits WHERE source=?",source)?.tally??0)>=cap)return false;
    this.db.exec("INSERT INTO publish_limits VALUES(?,?,1) ON CONFLICT(source) DO UPDATE SET tally=tally+1",source,window);
    return true;
  }
  async fetch(request) {
    const url = new URL(request.url),
      id = url.searchParams.get("id");
    if (request.method === "GET") {
      if (id) {
        const row = this.db
          .exec("SELECT design FROM roster WHERE id=? AND "+visible,id)
          .toArray()[0];
        return row
          ? reply({ id, ...JSON.parse(row.design) })
          : reply({ error: "Wrestler not found" }, 404);
      }
      const before = Number(
        url.searchParams.get("before") || Number.MAX_SAFE_INTEGER,
      );
      if (!Number.isSafeInteger(before) || before <= 0)
        return reply({ error: "Invalid page" }, 400);
      const rows = this.db
        .exec(
          "SELECT id,seq,design FROM roster WHERE seq<? AND "+visible+
          " AND instr(lower(json_extract(design,'$.name')||' '||json_extract(design,'$.build')),lower(?))>0 ORDER BY seq DESC LIMIT 25",
          before,(url.searchParams.get("q")||"").trim().slice(0,30),
        )
        .toArray();
      return reply({
        items: rows.map((r) => ({ id: r.id, ...JSON.parse(r.design) })),
        next: rows.length === 25 ? rows.at(-1).seq : null,
      });
    }
    if (request.method !== "POST")
      return reply({ error: "Unsupported method" }, 405);
    const body=await request.json().catch(()=>null);
    if(!body||typeof body!=="object")return reply({error:"Invalid design"},400);
    const window=Math.floor(Date.now()/3600000),action=body.action??"publish";
    if(["withdraw","restore","report"].includes(action)){
      if(typeof body.id!=="string")return reply({error:"Missing wrestler"},400);
      if(action==="report"){
        const source=await digest("report:"+window+":"+(request.headers.get("CF-Connecting-IP")||"local"));
        if(!this.row("SELECT 1 FROM roster WHERE id=? AND "+visible,body.id))return reply({error:"Wrestler not found"},404);
        if(!this.limit(source,window,16))return reply({error:"Hourly report limit reached"},429);
        this.db.exec("INSERT OR IGNORE INTO reports VALUES(?,?,?)",body.id,source,Date.now());
        return reply({reported:true});
      }
      const proof=typeof body.owner==="string"&&await digest(body.owner);
      if(!proof||this.row("SELECT proof FROM ownership WHERE id=?",body.id)?.proof!==proof)
        return reply({error:"Original publishing key required"},403);
      this.db.exec("UPDATE ownership SET hidden=? WHERE id=?",Number(action==="withdraw"),body.id);
      return reply({hidden:action==="withdraw"});
    }
    const data=action==="publish"&&design(body);
    if(!data)return reply({error:"Choose a valid ring name, colors, base wrestler, motion and build."},400);
    const encoded=JSON.stringify(data);
    const proof=typeof body.owner==="string"&&/^[a-f0-9-]{36}$/.test(body.owner)?await digest(body.owner):null;
    const source=await digest(window+":"+(request.headers.get("CF-Connecting-IP")||"local"));
    return this.storage.transactionSync(()=>{
      const existing=this.row("SELECT r.id,o.hidden FROM roster r LEFT JOIN ownership o ON o.id=r.id WHERE r.design=?",encoded);
      if(existing?.hidden)return reply({error:"This design has been withdrawn."},409);
      if(existing)return reply({id:existing.id,...data});
      if(!this.limit(source,window,8))return reply({error:"Hourly publish limit reached"},429);
      const key=crypto.randomUUID();
      this.db.exec("INSERT INTO roster(id,design) VALUES (?,?)",key,encoded);
      if(proof)this.db.exec("INSERT INTO ownership(id,proof) VALUES(?,?)",key,proof);
      return reply({id:key,...data},201);
    });
  }
}
