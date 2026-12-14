// tools/live-play.mjs
// Use one invitation-only match. Do not enter matchmaking or publish any roster changes.
import assert from "node:assert/strict";
import { chromium, expect } from "@playwright/test";
import { WebSocket } from "ws";
import { mkdir } from "node:fs/promises";
import {currentRules} from "../src/league.js";

const origin = "https://frwf2.ja1.io";
const call = async (path,init={}) => {
  const r=await fetch(origin+path,{...init,signal:AbortSignal.timeout(25000)});
  assert.ok(r.ok,path+" returned "+r.status);
  return r.json();
};

async function roomCheck(){
  const ids=["chad","dale","mondo","sonny"];
  const room=await call("/api/rooms",{
    method:"POST",headers:{origin,"content-type":"application/json","x-ringfall-rules":String(currentRules)},
    body:JSON.stringify({venue:"dome",mode:"tag",ids})
  });
  const endpoint=origin.replace("https:","wss:")+"/api/rooms/"+room.code+"?v=4&rules="+currentRules;
  const sockets=[];
  async function join(query=""){
    const ws=new WebSocket(endpoint+query,{origin,handshakeTimeout:12000});
    sockets.push(ws);
    const inbox=[];
    let problem;
    ws.on("message",s=>inbox.push(JSON.parse(s.toString())));
    ws.on("error",e=>{problem=e;});
    const next=async(type,where=()=>true)=>{
      const deadline=Date.now()+15000;
      while(Date.now()<deadline){
        const item=inbox.find(m=>m.type===type && where(m));
        if(item)return item;
        if(problem)throw problem;
        await new Promise(r=>setTimeout(r,20));
      }
      throw Error("No room message of type "+type);
    };
    const seat=await next("seat");
    return {ws,next,seat};
  }
  try{
    const players=[];
    for(let i=0;i<4;i++){
      const p=await join(i===0?"&host="+room.host:"");
      assert.equal(p.seat.slot,i);
      players.push(p);
    }
    const captain=players[0];
    for(const p of players){
      const start=await p.next("start");
      assert.deepEqual(start.match.options.ids,ids);
    }
    const initial=await captain.next("sample");
    assert.equal(initial.frame.p.length,4);
    players[2].ws.close(4001,"Testing reconnect");
    await captain.next("connection",e=>e.waiting===1);
    const restored=await join("&resume="+players[2].seat.ticket);
    assert.equal(restored.seat.slot,2);
    assert.equal((await restored.next("start")).resumed,true);
    await restored.next("sample",e=>e.frame.t>initial.frame.t);
    restored.ws.send(JSON.stringify({type:"leave"}));
    const end=await captain.next("sample",e=>e.frame.result);
    assert.equal(end.frame.result.team,1);
    assert.equal(end.frame.result.method,"Forfeit");
    console.log("Private production tag passed four live seats, reconnect and team forfeit.");
  }finally{
    for(const socket of sockets)if(socket.readyState!==WebSocket.CLOSED)socket.terminate();
  }
}

async function play(){
  const browser=await chromium.launch({args:["--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
  try{
    const page=await browser.newPage({viewport:{width:1100,height:640},reducedMotion:"no-preference"});
    const errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    await page.goto(origin+"/?mode=training&drill=switch",{waitUntil:"domcontentloaded"});
    await mkdir("live-evidence",{recursive:true});
    // SwiftShader shares the runner CPU with the game and JPEG encoder.
    // Use the public graphics menu and keep every evidence frame mandatory.
    await page.locator("#controls").click();
    await page.locator("#graphics").selectOption("performance");
    await page.locator("#close-help").click();
    const capture = name => page.screenshot({
      path: "live-evidence/" + name + ".jpg", quality: 92, timeout: 75000,
    });
    await page.locator("#watch-switch").click();
    await expect(page.locator("#replay-strip")).toBeVisible({timeout:80000});
    await capture("replay");
    await page.getByRole("button",{name:"Try the switch"}).click({timeout:60000});
    await expect(page.locator("#overlay")).toBeHidden({timeout:30000});
    await page.keyboard.press("l");
    await expect(page.locator("#coach")).toContainText("Dodge to switch",{timeout:15000});
    await page.keyboard.press("q");
    await expect(page.locator("#coach")).toContainText("Rear control",{timeout:15000});
    // A software-rendered JPEG can take longer than the four-second grip.
    // Issue the release on the live cue while the evidence frame encodes.
    await Promise.all([capture("rear-control"), page.keyboard.press("j")]);
    await expect(page.locator("#overlay-title")).toHaveText("Drill complete",{timeout:30000});
    await capture("result");
    const lab=await call("/api/fight-lab");
    if(lab.match?.point) {
      await page.goto(origin,{waitUntil:"domcontentloaded"});
      await page.setViewportSize({width:390,height:780});
      await page.locator("#bill-turn").click({timeout:30000});
      await expect(page.locator("#overlay-title")).toContainText("Take over as",{timeout:75000});
      const before=await page.locator("#clock").textContent();
      await capture("turning-point");
      await page.getByRole("button",{name:"Take control"}).click();
      await page.locator('[data-control="guard"]').click();
      await expect(page.locator("#clock")).not.toHaveText(before,{timeout:35000});
      console.log("Production takeover resumed at",before);
    }
    assert.deepEqual(errors,[]);
    console.log("Production WebGL replay, keyboard control and drill result passed.");
  }finally{await browser.close();}
}

const note=await call("/api/corner?lesson=switch");
assert.equal(note.lesson,"switch");
assert.ok(note.text?.length);
console.log("Production coaching source",note.source);
await roomCheck();
await play();
