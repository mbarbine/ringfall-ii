// tests/desk-pwa-notice.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {deskPwaNotice,syncDeskPwa} from "../src/desk-navigation.js";

test("offline desk never advertises a complete download without confirmed readiness",()=>{
  for(const offline of [null,{ready:false,completed:0},{ready:false,completed:12}]){
    assert.deepEqual(deskPwaNotice({admission:"ready",online:false,offline}),
      {urgent:false,text:"Offline · full game download not ready"});
  }
  assert.deepEqual(deskPwaNotice({admission:"ready",online:false,offline:{ready:true}}),
    {urgent:false,text:"Ready for offline local play"});
});

test("committed update waits for activation readiness before advising reload",()=>{
  const state={admission:"ready",update:"reload",updateLocked:true,offline:{ready:true}};
  assert.deepEqual(deskPwaNotice({...state,reloadReady:false}),
    {urgent:true,text:"Update activation is finishing"});
  assert.deepEqual(deskPwaNotice({...state,reloadReady:true}),
    {urgent:true,text:"Reload to finish the update"});
  assert.deepEqual(deskPwaNotice({update:"activating"}),
    {urgent:true,text:"Update activation is finishing"});
});

test("admission checking does not advertise stale offline readiness",()=>{
  assert.deepEqual(deskPwaNotice({admission:"checking",updateLocked:true,offline:{ready:true}}),
    {urgent:false,text:"Checking offline support…"});
});

test("admission failure remains explicit even without an error string",()=>{
  assert.deepEqual(deskPwaNotice({admission:"error",recoveryAvailable:true,offline:{ready:true}}),
    {urgent:true,text:"Offline support needs attention"});
});

test("error, recovery, invite and update notices retain precedence over ready downloads",()=>{
  const ready={admission:"ready",offline:{ready:true}};
  for(const [state,text] of [
    [{error:"Registration failed",pendingLaunch:"/?room=1"},"Offline support needs attention"],
    [{recoveryAvailable:true,pendingLaunch:"/?room=1"},"Check a pending operation"],
    [{pendingLaunch:"/?room=1",update:"available"},"A game invite is waiting"],
    [{update:"available"},"Game update available"],
    [{updateLocked:true},"An update or download operation is finishing"]
  ])assert.deepEqual(deskPwaNotice({...ready,...state}),{urgent:true,text});
  assert.equal(deskPwaNotice({admission:"ready",offline:{downloading:true}}).text,"Downloading the game…");
  assert.equal(deskPwaNotice({admission:"ready",installed:true}).text,"Installed on this device");
});

test("urgent notices reveal the recovery controls without collapsing the user's panel",()=>{
  const section={open:false,notice:false,setAttribute(){this.notice=true;},removeAttribute(){this.notice=false;}};
  const summary={textContent:""};
  const document={getElementById:id=>id==="offline-play"?section:summary};
  syncDeskPwa(document,{update:"reload",reloadReady:false});
  assert.equal(section.open,true);assert.equal(section.notice,true);
  syncDeskPwa(document,{admission:"ready",offline:{ready:true}});
  assert.equal(section.open,true);assert.equal(section.notice,false);
  assert.equal(summary.textContent,"Ready for offline local play");
});

test("unsupported browsers do not advertise offline installation or readiness",()=>{
  for(const state of [{online:true},{online:false},{installed:true},{offline:{ready:true}}]){
    assert.deepEqual(deskPwaNotice({supported:false,registration:"unsupported",...state}),
      {urgent:false,text:"Offline support unavailable here"});
  }
});

test("unsupported offline capability does not obscure a pending invite or error",()=>{
  const state={supported:false,registration:"unsupported"};
  assert.deepEqual(deskPwaNotice({...state,pendingLaunch:"/?room=1"}),
    {urgent:true,text:"A game invite is waiting"});
  assert.deepEqual(deskPwaNotice({...state,error:"Offline error"}),
    {urgent:true,text:"Offline support needs attention"});
});

test("storage removal never advertises stale offline readiness while maintenance is busy",()=>{
  const state={admission:"ready",supported:true,busy:true,online:true,offline:{ready:true,downloading:false}};
  assert.deepEqual(deskPwaNotice(state),{urgent:false,text:"Offline storage operation is finishing"});
  assert.deepEqual(deskPwaNotice({...state,busy:false,offline:{ready:false}}),
    {urgent:false,text:"Keep the game on this device"});
});

test("maintenance before the first progress report is not presented as an idle desk",()=>{
  const state={admission:"ready",supported:true,busy:true,online:true,offline:null};
  assert.deepEqual(deskPwaNotice(state),{urgent:false,text:"Offline storage operation is finishing"});
  assert.deepEqual(deskPwaNotice({...state,offline:{downloading:true}}),
    {urgent:false,text:"Downloading the game…"});
});

test("busy storage preserves urgent recovery and update notices",()=>{
  const state={admission:"ready",supported:true,busy:true,offline:{ready:true}};
  assert.deepEqual(deskPwaNotice({...state,recoveryAvailable:true}),{urgent:true,text:"Check a pending operation"});
  assert.deepEqual(deskPwaNotice({...state,pendingLaunch:"/?room=1"}),{urgent:true,text:"A game invite is waiting"});
  assert.deepEqual(deskPwaNotice({...state,update:"available"}),{urgent:true,text:"Game update available"});
});
