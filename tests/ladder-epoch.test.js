// tests/ladder-epoch.test.js
// Exercise a deployed SQLite schema crossing the client rules boundary.
import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {DatabaseSync} from "node:sqlite";
import {FederationLadder} from "../edge/ladder.js";
import {currentRules} from "../src/league.js";
import {adrenalineDefaults} from "../src/adrenaline.js";

const token=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
const player=n=>createHash("sha256").update(token(n)).digest("hex");
const request=(value,path="/")=>new Request("https://ladder"+path,{
  method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(value),
});

function oldSchema() {
  const db=new DatabaseSync(":memory:");
  db.exec("CREATE TABLE entrants(player TEXT PRIMARY KEY,wrestler TEXT,expires INTEGER,room TEXT,pass TEXT,seat INTEGER)");
  const sql={exec(statement,...values){
    const rows=db.prepare(statement).all(...values);
    return {toArray:()=>rows};
  }};
  const ctx={storage:{sql,transactionSync(fn){
    db.exec("BEGIN");
    try {const value=fn();db.exec("COMMIT");return value;}
    catch(error){db.exec("ROLLBACK");throw error;}
  }},blockConcurrencyWhile:fn=>fn()};
  const setups=[],admissions=[];
  const env={
    LADDER:{idFromName:name=>name,get:()=>({async fetch(url,options){
      admissions.push(JSON.parse(options.body));
      return Response.json({accepted:true});
    }})},
    RING:{idFromName:name=>name,get:code=>({async fetch(url,options){
      setups.push({code,card:JSON.parse(options.body)});
      return Response.json({ready:true});
    }})},
  };
  const rows=()=>sql.exec("SELECT * FROM entrants ORDER BY player").toArray().map(row=>({...row}));
  return {db,sql,ctx,env,setups,admissions,rows,
    add(n,wrestler,room=null,pass=null,seat=null){
      sql.exec("INSERT INTO entrants VALUES(?,?,?,?,?,?)",player(n),wrestler,Date.now()+8500,room,pass,seat);
    }};
}

test("ranked queue schema migration is repeatable and preserves issued tickets",()=>{
  const store=oldSchema();
  try {
    store.add(1,"chad");
    store.add(2,"dale","issued-room","issued-pass",1);
    const before=store.rows();
    new FederationLadder(store.ctx,store.env);
    new FederationLadder(store.ctx,store.env);
    const columns=store.sql.exec("PRAGMA table_info(entrants)").toArray();
    assert.equal(columns.filter(column=>column.name==="rules").length,1);
    assert.equal(columns.find(column=>column.name==="rules").notnull,0);
    assert.deepEqual(store.rows(),before.map(row=>({...row,rules:null})));
    assert.equal(store.setups.length,0);
  } finally {store.db.close();}
});

test("rules39 matchmaking excludes all published epochs and books only current clients",async()=>{
  const store=oldSchema();
  try {
    assert.equal(currentRules,39,"this regression covers the public30–38 to combined39 cutover");
    store.add(1,"atlas");
    const epochs=[30,31,32,33,34,35,36,37,38];
    for(const rules of epochs)store.add(rules+10,"chad");
    const ladder=new FederationLadder(store.ctx,store.env);
    for(const rules of epochs)
      store.sql.exec("UPDATE entrants SET rules=? WHERE player=?",rules,player(rules+10));
    const legacyPlayers=[player(1),...epochs.map(rules=>player(rules+10))];
    const old=store.rows();
    const first=await ladder.fetch(request({action:"join",token:token(3),id:"dale"}));
    assert.equal(first.status,200);
    assert.equal((await first.json()).queued,true);
    assert.equal(store.setups.length,0,"null and public30–38 are incompatible queued opponents");
    const queued=store.rows().find(row=>row.player===player(3));
    assert.equal(queued.rules,39);
    assert.equal(queued.room,null);
    const second=await ladder.fetch(request({action:"join",token:token(4),id:"chad"}));
    assert.equal(second.status,200);
    const booking=await second.json();
    assert.equal(store.setups.length,1);
    assert.deepEqual(store.setups[0].card.ids,["dale","chad"]);
    assert.deepEqual(store.setups[0].card.adrenaline,adrenalineDefaults,
      "only a newly issued ranked booking receives the server-owned boost defaults");
    assert.equal(store.setups[0].code,booking.code);
    const issued=store.rows().filter(row=>row.room===booking.code).sort((a,b)=>a.seat-b.seat);
    assert.deepEqual(issued.map(row=>[row.player,row.rules,row.seat]),[[player(3),39,0],[player(4),39,1]]);
    assert.equal(issued[1].pass,booking.host);
    assert.deepEqual(store.rows().filter(row=>legacyPlayers.includes(row.player)),old,
      "incompatible queued rows retain their original expiry instead of acquiring a new room");
    store.sql.exec("UPDATE entrants SET expires=? WHERE player IN ("+legacyPlayers.map(()=>"?").join(",")+")",
      Date.now()-1,...legacyPlayers);
    await ladder.fetch(request({action:"profile",token:token(5),id:"atlas"}));
    assert.equal(store.rows().filter(row=>row.room===null).length,0,"normal expiry cleans the unassigned old rows");
  } finally {store.db.close();}
});

test("a refreshed formerly queued client can explicitly join the current rules epoch",async()=>{
  const store=oldSchema();
  try {
    store.add(1,"atlas");
    const ladder=new FederationLadder(store.ctx,store.env);
    const joined=await ladder.fetch(request({action:"join",token:token(1),id:"dale"}));
    assert.equal((await joined.json()).queued,true);
    const row=store.rows()[0];
    assert.equal(row.player,player(1));
    assert.equal(row.wrestler,"dale");
    assert.equal(row.rules,currentRules);
    assert.equal(row.room,null);
    assert.equal(store.setups.length,0);
  } finally {store.db.close();}
});

test("legacy issued rooms remain retrievable and their result is committed only once",async()=>{
  const store=oldSchema();
  try {
    store.add(1,"chad","legacy-room","legacy-left",0);
    store.add(2,"dale","legacy-room","legacy-right",1);
    const ladder=new FederationLadder(store.ctx,store.env),before=store.rows();
    for(const [n,host] of [[1,"legacy-left"],[2,"legacy-right"]]) {
      const joined=await ladder.fetch(request({action:"join",token:token(n),id:"atlas"}));
      const body=await joined.json();
      assert.equal(body.code,"legacy-room");
      assert.equal(body.host,host);
    }
    assert.deepEqual(store.rows(),before);
    assert.equal(store.setups.length,0);
    assert.equal(store.admissions.length,0);
    const result=await ladder.fetch(request({room:"legacy-room",winner:0},"/result"));
    assert.deepEqual(await result.json(),{ratings:[1012,988]});
    const retry=await ladder.fetch(request({room:"legacy-room",winner:1},"/result"));
    assert.deepEqual(await retry.json(),{ratings:[1012,988]});
    assert.deepEqual(store.rows(),[]);
    const standings=store.sql.exec("SELECT player,rating,played,wins,wrestler FROM standings").toArray();
    assert.deepEqual({...standings.find(row=>row.player===player(1))},
      {player:player(1),rating:1012,played:1,wins:1,wrestler:"chad"});
    assert.deepEqual({...standings.find(row=>row.player===player(2))},
      {player:player(2),rating:988,played:1,wins:0,wrestler:"dale"});
  } finally {store.db.close();}
});
