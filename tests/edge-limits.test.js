// tests/edge-limits.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {smallJSON} from "../edge/request.js";
import {AdmissionLedger,admissionLimits,requestSource} from "../edge/admission.js";

function streamed(chunks,headers={}) {
  let canceled=false;
  const body=new ReadableStream({pull(controller){
    if(chunks.length)controller.enqueue(new TextEncoder().encode(chunks.shift()));else controller.close();
  },cancel(){canceled=true;}});
  return {request:new Request("https://ring/api/rooms",{method:"POST",headers:{"content-type":"application/json",...headers},body,duplex:"half"}),
    canceled:()=>canceled};
}
test("room-sized JSON counts streamed bytes even with absent or false Content-Length",async()=>{
  for(const headers of [{},{"content-length":"1"}]) {
    const stream=streamed(['{"ids":', '"'+"x".repeat(256)+'"}',"unused"],headers);
    assert.equal((await smallJSON(stream.request,128)).error.status,413);
    assert.equal(stream.canceled(),true);
  }
  const good=await smallJSON(streamed(['{"ids":', '["chad","dale"]}']).request,128);
  assert.deepEqual(good.value.ids,["chad","dale"]);
  assert.deepEqual(await good.request.json(),good.value);
  assert.equal((await smallJSON(streamed(["[]"]).request,128)).error.status,400);
  assert.equal((await smallJSON(streamed(["{"]).request,128)).error.status,400);
  assert.equal((await smallJSON(streamed(["{}"],{"content-type":"text/plain"}).request,128)).error.status,415);
});
test("admission uses rotating digests, bounded rate windows and atomic room leases",async()=>{
  const request=new Request("https://ring",{headers:{"cf-connecting-ip":"192.0.2.8"}});
  const source=await requestSource(request,0);
  assert.match(source,/^[0-9a-f]{64}$/);
  assert.equal(await requestSource(request,100),source);
  assert.notEqual(await requestSource(request,86400000),source);
  const db=new DatabaseSync(":memory:");
  const storage={sql:{exec(sql,...values){const rows=db.prepare(sql).all(...values);return {toArray:()=>rows};}},transactionSync:fn=>fn()};
  try {
    const ledger=new AdmissionLedger(storage),now=1000;
    for(let i=0;i<admissionLimits.room.count;i++)
      assert.equal(ledger.apply({action:"consume",source,kind:"room"},now).status,200);
    const limited=ledger.apply({action:"consume",source,kind:"room"},now);
    assert.equal(limited.status,429);assert.ok(Number(limited.headers.get("retry-after"))>0);
    assert.equal(ledger.apply({action:"consume",source,kind:"room"},admissionLimits.room.ms).status,200);
    const rooms=Array.from({length:admissionLimits.sourceRooms+1},()=>crypto.randomUUID());
    for(const room of rooms.slice(0,-1))assert.equal(ledger.apply({action:"reserve",source,room,expires:now+10000},now).status,200);
    assert.equal(ledger.apply({action:"reserve",source,room:rooms.at(-1),expires:now+10000},now).status,429);
    assert.equal(ledger.apply({action:"renew",room:rooms[0],expires:now+10000},now).status,200);
    assert.equal(ledger.apply({action:"release",room:rooms[0]},now).status,200);
    assert.equal(ledger.apply({action:"reserve",source,room:rooms.at(-1),expires:now+10000},now).status,200);
    assert.equal(ledger.apply({action:"renew",room:rooms[1],expires:now+20000},now+10001).status,410);
    assert.equal(ledger.row("SELECT count(*) AS n FROM room_leases").n,0);
    for(let i=0;i<admissionLimits.rooms;i++)
      assert.equal(ledger.apply({action:"reserve",source:i.toString(16).padStart(64,"0"),room:crypto.randomUUID(),expires:now+10000},now).status,200);
    assert.equal(ledger.apply({action:"reserve",source,room:crypto.randomUUID(),expires:now+10000},now).status,503);
  } finally {db.close();}
});
