// tests/desk-navigation.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {parseRoomInvite,revealDeskSection,deskPwaNotice,syncDeskPwa,installDeskNavigation} from "../src/desk-navigation.js";

const code="12345678-1234-4234-abcd-123456789abc",origin="https://frwf2.ja1.io";

test("room joining accepts the existing full code or a same-site game invitation",()=>{
  for(const text of [code,"  "+code.toUpperCase()+"  ",origin+"/?room="+code,
    origin+"/index.html?room="+code+"&quick=1"])
    assert.equal(parseRoomInvite(text,origin),code);
});

test("malformed, ambiguous and foreign invitations never become a room connection",()=>{
  for(const text of [null,{},"",code.slice(0,-1),"-".repeat(36),"x".repeat(513),
    "https://other.example/?room="+code,origin+"/exhibition.html?room="+code,
    origin+"/?room="+code+"&room="+code,"https://name:secret@frwf2.ja1.io/?room="+code,
    "javascript:alert(1)","data:text/html,room="+code,origin+"/#room="+code])
    assert.equal(parseRoomInvite(text,origin),null,String(text));
});

class Node {
  constructor(tagName="DIV"){this.tagName=tagName;this.listeners=new Map();this.attributes=new Map();this.value="";this.textContent="";this.open=false;}
  addEventListener(type,fn){if(!this.listeners.has(type))this.listeners.set(type,new Set());this.listeners.get(type).add(fn);}
  removeEventListener(type,fn){this.listeners.get(type)?.delete(fn);}
  emit(type,extra={}){const event={target:this,preventDefault(){this.prevented=true;},...extra};for(const fn of this.listeners.get(type)??[])fn(event);return event;}
  setAttribute(key,value){this.attributes.set(key,value);}
  removeAttribute(key){this.attributes.delete(key);}
  getAttribute(key){return this.attributes.get(key)??null;}
  querySelector(selector){return selector==="summary"?this.summary:null;}
  scrollIntoView(){this.scrolled=true;}
  focus(){this.focused=true;}
  showModal(){this.open=true;}
  close(){this.open=false;}
}
function fixture({hash="",online=true,admitted=true,kind="online"}={}) {
  const html=readFileSync(new URL("../index.html",import.meta.url),"utf8");
  const nodes=new Map([...html.matchAll(/\bid="([^"]+)"/g)].map(([,id])=>[id,new Node()]));
  for(const id of ["custom-match","practice","more-play","offline-play"]){nodes.get(id).tagName="DETAILS";nodes.get(id).summary=new Node("SUMMARY");}
  nodes.get("player").parentElement=nodes.get("custom-match");nodes.get("player").value="king";
  const document=new Node(),window=new Node(),navigator={onLine:online};
  document.getElementById=id=>nodes.get(id);
  window.location={origin,hash};
  const calls=[],options={document,window,navigator,roomKind:()=>kind,canNavigate:()=>admitted,
    describeSelection:value=>value==="online-tag"?"King + Sonny vs Queen + Mondo":"King vs Queen",
    onHost:value=>calls.push(["host",value]),onJoin:value=>calls.push(["join",value]),
    onCustomize:value=>calls.push(["customize",value]),onRoomKind:value=>calls.push(["prefetch",value])};
  const controller=installDeskNavigation(options);
  return {document,window,navigator,nodes,calls,controller,get:id=>nodes.get(id),setAdmitted:value=>{admitted=value;}};
}

test("nested anchors reveal the existing options without resetting the selected wrestler",()=>{
  const f=fixture({hash:"#player"});
  assert.equal(f.get("custom-match").open,true);assert.equal(f.get("player").value,"king");
  assert.equal(f.get("practice").open,false);
  f.window.location.hash="#practice";f.window.emit("hashchange");
  assert.equal(f.get("practice").open,true);assert.equal(f.get("practice").scrolled,true);
  assert.equal(revealDeskSection(f.document,"missing"),false);
  f.window.location.hash="#%ZZ";assert.doesNotThrow(()=>f.window.emit("hashchange"));
});

test("creating a room submits the selected size once and uses the existing host callback",()=>{
  const f=fixture();f.get("play-friends").emit("click");
  assert.equal(f.get("friends-panel").open,true);assert.equal(f.get("friends-selection").textContent,"King vs Queen");
  f.get("friend-kind").value="online-tag";f.get("friend-kind").emit("change");
  assert.equal(f.get("friends-selection").textContent,"King + Sonny vs Queen + Mondo");
  const event=f.get("friend-host-form").emit("submit");f.get("friend-host-form").emit("submit");
  assert.equal(event.prevented,true);assert.equal(f.get("friends-panel").open,false);
  assert.deepEqual(f.calls,[["prefetch","online-tag"],["host","online-tag"]]);
});

test("invitation joining validates before closing and sends only the normalized room code",()=>{
  const f=fixture();f.controller.open();f.get("friend-code").value="not a room";
  f.get("friend-join-form").emit("submit");assert.equal(f.get("friends-panel").open,true);
  assert.equal(f.get("friend-code").focused,true);assert.equal(f.calls.length,0);
  assert.match(f.get("friends-status").textContent,/full room code/);
  f.get("friend-code").value=origin+"/?room="+code.toUpperCase()+"&quick=1";
  f.get("friend-code").emit("input");assert.equal(f.get("friends-status").textContent,"");
  f.get("friend-join-form").emit("submit");f.get("friend-join-form").emit("submit");
  assert.deepEqual(f.calls,[["join",code]]);assert.equal(f.get("friends-panel").open,false);
});

test("offline or update-locked friend actions never start a network booking",()=>{
  const f=fixture({online:false});f.controller.open();f.get("friend-host-form").emit("submit");
  assert.match(f.get("friends-status").textContent,/Connect to the internet/);
  assert.equal(f.get("friends-panel").open,true);assert.equal(f.calls.length,0);
  f.navigator.onLine=true;f.setAdmitted(false);f.get("friend-code").value=code;
  f.get("friend-join-form").emit("submit");
  assert.equal(f.calls.length,0);assert.equal(f.get("friends-panel").open,false);
  assert.equal(f.get("offline-play").open,true);assert.equal(f.get("offline-play").summary.focused,true);
});

test("customize retains the chosen room size and exposes every existing setup control",()=>{
  const f=fixture({kind:"online-tag"});f.controller.open();
  assert.equal(f.get("friend-kind").value,"online-tag");
  f.get("friend-customize").emit("click");
  assert.deepEqual(f.calls,[["customize","online-tag"]]);assert.equal(f.get("friends-panel").open,false);
  assert.equal(f.get("custom-match").open,true);assert.equal(f.get("custom-match").summary.focused,true);
  assert.equal(f.get("player").value,"king");
});

test("quiet install status stays collapsed while recovery, updates and received links reveal their controls",()=>{
  const f=fixture();
  for(const state of [{admission:"checking",updateLocked:true},{admission:"ready",registered:true},
    {admission:"ready",offline:{ready:true}},{admission:"ready",online:false}]){
    syncDeskPwa(f.document,state);assert.equal(f.get("offline-play").open,false);
  }
  for(const state of [{admission:"error"},{error:"Registration timed out"},{recoveryAvailable:true},
    {pendingLaunch:"/?room="+code},{update:"available"},{update:"reload"},{admission:"ready",updateLocked:true}]){
    f.get("offline-play").open=false;syncDeskPwa(f.document,state);
    assert.equal(f.get("offline-play").open,true,JSON.stringify(state));assert.equal(deskPwaNotice(state).urgent,true);
  }
  syncDeskPwa(f.document,{admission:"ready",offline:{ready:true}});
  assert.equal(f.get("offline-play").open,true,"clearing a notice must not close the user's panel");
  assert.equal(f.get("offline-summary").textContent,"Ready for offline local play");
});

test("closing and disposal leave no pending friend action",()=>{
  const f=fixture();f.controller.open();f.get("friends-close").emit("click");
  f.get("friend-host-form").emit("submit");assert.equal(f.calls.length,0);
  f.controller.dispose();f.get("play-friends").emit("click");assert.equal(f.get("friends-panel").open,false);
});
