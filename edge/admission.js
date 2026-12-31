// edge/admission.js
import {ensureSqlIndexes} from "./sql-indexes.js";
// Reuse the existing binding in a separate named object: no account settings or
// new class migration are needed for this application-owned admission budget.
export const admissionName="admission-v1";
export const admissionLimits=Object.freeze({rooms:128,sourceRooms:16,windows:4096,
  leaseMs:45*60*1000,room:{count:24,ms:10*60*1000},queue:{count:180,ms:60000},
  connect:{count:180,ms:60000},design:{count:24,ms:60*60*1000},
  feedback:{count:12,ms:60*60*1000},telemetry:{count:30,ms:60*60*1000}});
const reply=(data,status=200,retry=0)=>Response.json(data,{status,
  headers:{"Cache-Control":"no-store",...(retry?{"Retry-After":String(retry)}:{})}});
const uuid=value=>typeof value==="string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value);
const sourceKey=value=>typeof value==="string" && /^[0-9a-f]{64}$/.test(value);

export async function requestSource(request,now=Date.now()) {
  // Cloudflare supplies this header. Rotate the digest daily; never retain the IP.
  const source=(request.headers.get("cf-connecting-ip")??"local")+"/"+Math.floor(now/86400000);
  const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(source));
  return Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,"0")).join("");
}

export const admission=async(env,value)=>env.LADDER.get(env.LADDER.idFromName(admissionName))
  .fetch("https://admission/_admission",{method:"POST",body:JSON.stringify(value)});

export class AdmissionLedger {
  constructor(storage) {
    this.storage=storage;this.sql=storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS admission_windows(source TEXT,kind TEXT,slot INTEGER,hits INTEGER,expires INTEGER,PRIMARY KEY(source,kind))");
    this.sql.exec("CREATE TABLE IF NOT EXISTS room_leases(room TEXT PRIMARY KEY,source TEXT,expires INTEGER)");
    this.sql.exec("CREATE INDEX IF NOT EXISTS room_leases_expiry ON room_leases(expires)");
    this.sql.exec("CREATE INDEX IF NOT EXISTS room_leases_source ON room_leases(source)");
    ensureSqlIndexes(this.sql,"admission");
  }
  row(sql,...values){return this.sql.exec(sql,...values).toArray()[0];}
  apply(value,now=Date.now()) {
    const {action,source,kind,room}=value??{};
    if(!["consume","reserve","renew","release"].includes(action))return reply({error:"Invalid admission action"},400);
    if(action!=="consume" && !uuid(room))return reply({error:"Invalid room"},400);
    if(["consume","reserve"].includes(action) && !sourceKey(source))return reply({error:"Invalid source"},400);
    const policy=admissionLimits[kind];
    if(action==="consume" && (!policy || !Number.isFinite(policy.count)))return reply({error:"Invalid budget"},400);
    return this.storage.transactionSync(()=>{
      this.sql.exec("DELETE FROM admission_windows WHERE expires<=?",now);
      this.sql.exec("DELETE FROM room_leases WHERE expires<=?",now);
      if(action==="release") {
        this.sql.exec("DELETE FROM room_leases WHERE room=?",room);
        return reply({released:true});
      }
      if(action==="consume") {
        const slot=Math.floor(now/policy.ms),entry=this.row("SELECT * FROM admission_windows WHERE source=? AND kind=?",source,kind);
        const hits=entry?.slot===slot?entry.hits:0,expires=(slot+1)*policy.ms;
        if(hits>=policy.count)return reply({error:"Please wait before trying again"},429,Math.max(1,Math.ceil((expires-now)/1000)));
        if(!entry && this.row("SELECT count(*) AS n FROM admission_windows").n>=admissionLimits.windows)
          return reply({error:"Admission is busy"},503,60);
        // Same-window hits change only the counter, not the identity or expiry index.
        if(entry?.slot===slot && entry.expires===expires)
          this.sql.exec("UPDATE admission_windows SET hits=? WHERE source=? AND kind=?",hits+1,source,kind);
        else this.sql.exec("INSERT OR REPLACE INTO admission_windows VALUES(?,?,?,?,?)",source,kind,slot,hits+1,expires);
        return reply({accepted:true});
      }
      const entry=this.row("SELECT * FROM room_leases WHERE room=?",room);
      if(action==="renew" && !entry)return reply({error:"Room admission expired"},410);
      if(action==="reserve" && !entry) {
        if(this.row("SELECT count(*) AS n FROM room_leases").n>=admissionLimits.rooms)
          return reply({error:"All active rings are occupied"},503,30);
        if(this.row("SELECT count(*) AS n FROM room_leases WHERE source=?",source).n>=admissionLimits.sourceRooms)
          return reply({error:"Close an unused room before opening another"},429,30);
      }
      if(action==="reserve" && entry && entry.source!==source)return reply({error:"Room already reserved"},409);
      if(!Number.isSafeInteger(value.expires) || value.expires<=now)return reply({error:"Invalid expiry"},400);
      const expires=Math.min(value.expires,now+admissionLimits.leaseMs);
      // A retry with the same bounded deadline is already committed. Update
      // only expiry for an existing valid lease, preserving its source index.
      if(entry?.source!=null) {
        if(entry.expires!==expires)this.sql.exec("UPDATE room_leases SET expires=? WHERE room=?",expires,room);
      } else this.sql.exec("INSERT OR REPLACE INTO room_leases VALUES(?,?,?)",room,entry?.source??source,expires);
      return reply({accepted:true,expires});
    });
  }
}
