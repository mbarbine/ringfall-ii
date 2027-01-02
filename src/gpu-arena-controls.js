// src/gpu-arena-controls.js
import {ArenaEdges,stickAxis} from "./gpu-arena-clock.js";
const actions={KeyJ:"punch",KeyK:"kick",KeyL:"grapple",KeyN:"slam",KeyE:"action",KeyR:"corner",Space:"jump",KeyQ:"dodge",KeyY:"throw",KeyH:"headbutt",KeyV:"kung",KeyB:"smack",KeyM:"drag",KeyU:"fly",KeyF:"prop"};
const movement=new Set(["KeyW","KeyA","KeyS","KeyD","ArrowUp","ArrowLeft","ArrowDown","ArrowRight","ShiftLeft","ShiftRight","KeyI"]);
const padActions={0:"punch",1:"kick",2:"grapple",3:"action",4:"dodge",6:"corner",7:"jump",8:"throw",9:"fly",11:"prop",12:"headbutt",13:"slam",14:"smack",15:"drag"};
export function arenaControls(root,active,onPress=null){
 const edges=new ArenaEdges(),held=new Set(),touch=new Map(),padHeld=new Set();
 const reserve=(act,aim)=>{if(edges.press(act,aim))onPress?.(edges.serial);};
 let lastPad=null,analog={x:0,z:0,run:false,guard:false};
 let focused=document.hasFocus?.()??true,disposed=false,pageActive=true;
 let captureFaultReported=false;
 const enabled=()=>!disposed&&pageActive&&focused&&!document.hidden&&active();
 const controller=new AbortController(),opts={signal:controller.signal};
 const on=(target,event,fn,extra={})=>target.addEventListener(event,fn,{...opts,...extra});
 // A disabled fieldset also disables its descendants. Never admit unavailable controls.
 const ownsButton=button=>button.isConnected!==false&&root.contains?.(button)!==false&&!button.disabled&&!button.matches?.(":disabled");
 const pruneTouch=()=>{for(const [id,owner] of touch)if(!ownsButton(owner.button)||owner.button.dataset.control!==owner.code)touch.delete(id);};
 const has=(...codes)=>codes.some(c=>held.has(c)||[...touch.values()].some(owner=>owner.code===c));
 const aim=(padState=analog)=>{
  const digital=has("KeyD","ArrowRight","KeyA","ArrowLeft","KeyS","ArrowDown","KeyW","ArrowUp");
  const x=Number(has("KeyD","ArrowRight"))-Number(has("KeyA","ArrowLeft"));
  const z=Number(has("KeyS","ArrowDown"))-Number(has("KeyW","ArrowUp"));
  const length=Math.hypot(x,z)||1;
  return {x:digital?x/length:padState.x,z:digital?z/length:padState.z,
   run:has("ShiftLeft","ShiftRight")||padState.run,guard:has("KeyI")||padState.guard};
 };
 const resetPad=()=>{padHeld.clear();lastPad=null;analog={x:0,z:0,run:false,guard:false};};
 const reset=()=>{held.clear();touch.clear();edges.clear();resetPad();};
 // An observed closed input boundary invalidates queued pre-boundary state
 // even if no simulation sample occurs before the gate reopens.
 // A removed or reparented control may never deliver a pointer release.
 // Relinquish its continuous ownership, not its already captured edge.
 const accepting=()=>{if(enabled()){pruneTouch();return true;}reset();return false;};
 const readPad=()=>{
  try{return Array.from(navigator.getGamepads?.()??[]).find(p=>p&&p.connected!==false)??null;}
  // A failed optional device query must not interrupt the keyboard/touch path.
  // Match standard input fallback; polling still rearms the controller on recovery.
  catch(error){return error?.name==="SecurityError"?null:undefined;}
 };
 const buttonState=(pad,i)=>pad.buttons?.[i]?.pressed;
 const pressed=(pad,i)=>buttonState(pad,i)===true;
 const padAim=pad=>({x:stickAxis(pad.axes?.[0]),z:stickAxis(pad.axes?.[1]),run:pressed(pad,10),guard:pressed(pad,5)});
 // Establish a held-button baseline at the first observation of an ownership
 // epoch, without booking any controller action. Only poll claims fresh edges.
 const adoptPad=pad=>{
  if(lastPad?.index===pad.index&&lastPad?.id===pad.id)return false;
  lastPad={index:pad.index,id:pad.id};padHeld.clear();
  // An unobserved button has no release baseline in this selection.
  for(const i of Object.keys(padActions))if(buttonState(pad,i)!==false)padHeld.add(i);
  return true;
 };
 // A successful auxiliary observation can rearm a released button without
 // reserving newly pressed buttons. Only poll books controller attacks.
 const observePad=pad=>{
  if(adoptPad(pad))return;
  for(const i of padHeld)if(buttonState(pad,i)===false)padHeld.delete(i);
 };
 // Capture continuous modifiers at the physical edge, not the previous frame.
 // An observed replacement must not defer its baseline until the next poll:
 // a new button pressed after this observation is a fresh eligible edge.
 const captureAim=()=>{
  const pad=readPad();
  // A failed auxiliary query is not an observed departure. Capture neutral
  // pad modifiers without discarding the known edge baseline; poll owns recovery.
  if(pad===undefined)return aim({x:0,z:0,run:false,guard:false});
  if(!pad){resetPad();return aim();}
  observePad(pad);
  return aim(padAim(pad));
 };
 // A trusted non-repeating down starts a new physical lifetime even if the
 // prior release was lost. Retire the old hold before widgets can consume
 // the new down; the bubble handler alone admits an attack.
 on(window,"keydown",e=>{
  if(accepting()&&e.isTrusted===true&&e.repeat===false)held.delete(e.code);
 },{capture:true});
 on(window,"keydown",e=>{
  // Keep browser shortcuts, text composition and native widget activation outside combat.
  if(!accepting()||e.defaultPrevented||e.isComposing||e.ctrlKey||e.metaKey||e.altKey)return;
  const editable="input,select,textarea,[role='textbox'],[role='combobox'],[role='spinbutton'],[role='listbox'],[role='slider']";
  if(e.target?.isContentEditable||e.target?.matches?.(editable)||e.target?.closest?.(editable))return;
  // Focus on an arena control does not transfer ordinary combat letters to the UI.
  // Native button activation and unrelated widgets retain their keyboard ownership.
  const button=e.target?.closest?.("button");
  const arenaButton=e.target?.closest?.("button[data-control]");
  if((button||e.target?.matches?.("button"))&&(!arenaButton||!root.contains(arenaButton)||e.code==="Space"||e.code==="Enter")){
   // A held Enter can emit repeated native clicks; preserve the initial activation only.
   if(e.code==="Enter"&&e.repeat&&arenaButton&&root.contains(arenaButton)&&Object.hasOwn(actions,arenaButton.dataset.control))e.preventDefault();
   return;
  }
  // Non-button native and ARIA widgets retain their activation key. Arena
 // buttons have already applied their own repeat/activation handling above.
 if(e.code==="Space"&&e.target?.closest?.("summary,a[href],[role='button'],[role='link'],[role='checkbox'],[role='switch'],[role='radio'],[role='tab'],[role='menuitem'],[role='menuitemcheckbox'],[role='menuitemradio']"))return;
 // Composite navigation keys belong to the focused widget, not movement.
 // Keep ordinary arrow movement on the arena's own control buttons.
 if(e.code?.startsWith("Arrow")&&!arenaButton&&e.target?.closest?.("[role='tablist'],[role='radiogroup'],[role='menu'],[role='menubar'],[role='tree'],[role='treegrid'],[role='grid'],[role='toolbar']"))return;
 if(!movement.has(e.code)&&!Object.hasOwn(actions,e.code))return;
  e.preventDefault();if(e.repeat||held.has(e.code))return;
  held.add(e.code);if(actions[e.code])reserve(actions[e.code],captureAim());
 });
 // Release owned holds before a descendant can consume keyup; never claim the event.
 on(window,"keyup",e=>{if(accepting())held.delete(e.code);},{capture:true});
 on(window,"blur",()=>{focused=false;reset();});
 // Preserve an open input epoch across redundant lifecycle notifications.
 // An observed closed gate still invalidates pre-boundary ownership.
 on(window,"focus",()=>{const wasFocused=focused;focused=true;if(!wasFocused||!enabled())reset();});
 on(document,"visibilitychange",()=>{
  if(document.hidden){reset();return;}
  // Visibility restoration can occur without a paired window focus notification.
  focused=document.hasFocus?.()??focused;
  if(!enabled())reset();
 });
 // Page caching can suspend input without delivering blur or key releases.
 // A focus notification alone cannot reopen a suspended page epoch.
 on(window,"pagehide",()=>{pageActive=false;reset();});
 on(window,"pageshow",()=>{if(!pageActive){focused=document.hasFocus?.()??true;pageActive=true;reset();}else if(!enabled())reset();});
 // A connection into the selected slot establishes a new ownership epoch.
 on(window,"gamepadconnected",e=>{
  if(!accepting())return;
  const selected=readPad();
  // Same-model reconnections remain conservative, but a delayed notification
  // for the previous owner cannot hide a distinguishable selected replacement.
  if(lastPad&&lastPad.index===e.gamepad?.index&&lastPad.id===e.gamepad?.id){
   resetPad();
   // A matching selected snapshot is the new epoch's observed baseline.
   // A neutral button here must not lose its next fresh press before poll.
   if(!selected)return;
  }
  // Establish the observed selection baseline immediately; poll alone books
  // attacks. A later fresh edge must not become part of a deferred baseline.
  if(selected)observePad(selected);
  // An empty observation ends selection; a failed unrelated query does not.
  else if(selected===null)resetPad();
 });
 on(window,"gamepaddisconnected",e=>{
  if(!accepting())return;
  const departed=e.gamepad;
  if(lastPad&&lastPad.index===departed?.index&&lastPad.id===departed?.id)resetPad();
  const selected=readPad();
  // Multiple disconnects can arrive out of order. Observe any distinguishable
  // selected replacement now, even if this notification names another pad.
  // Never adopt a stale snapshot of the disconnected device or clear a still
  // observed owner on an unrelated notification with a failed query.
  if(selected&&(selected.index!==departed?.index||selected.id!==departed?.id))observePad(selected);
  else if(selected===null)resetPad();
 });
 const knownPointerDevice=kind=>kind==="mouse"||kind==="pen"||kind==="touch";
 const primaryChordStart=e=>(e.pointerType==="mouse"||e.pointerType==="pen")&&e.button===0&&Number.isSafeInteger(e.buttons)&&e.buttons>1&&(e.buttons&1)===1;
 const retireObservedPointer=e=>{
  const owner=touch.get(e.pointerId);
  if(!owner)return;
  const changed=knownPointerDevice(owner.pointerType)&&knownPointerDevice(e.pointerType)&&owner.pointerType!==e.pointerType;
  const released=(e.pointerType==="mouse"||e.pointerType==="pen")&&Number.isSafeInteger(e.buttons)&&e.buttons>=0&&(e.buttons&1)===0;
  if(changed||released)touch.delete(e.pointerId);
 };
 // A new primary down proves an earlier lifetime of the same pointer ended.
 // Release only its continuous hold; already captured attacks stay queued.
 on(window,"pointerdown",e=>{
  if(!accepting())return;
  if(e.button===0&&e.buttons===1)touch.delete(e.pointerId);
  else retireObservedPointer(e);
 },{capture:true});
 const admitPointer=e=>{
  if(!accepting())return;
  const btn=e.target?.closest?.("button[data-control]");
  if(!btn||!ownsButton(btn)||e.defaultPrevented||(e.button!=null&&e.button!==0)||touch.has(e.pointerId))return;
  const code=btn.dataset.control;
  if(!movement.has(code)&&!Object.hasOwn(actions,code))return;
  e.preventDefault();
  // Capture is auxiliary to a physical down. An already inactive pointer
  // cannot own a continuous hold, but its action edge is still valid.
  let canHold=true;
  try{btn.setPointerCapture?.(e.pointerId);}
  // Other capture failures still have the global release fallback.
  catch(error){
   if(error?.name==="NotFoundError")canHold=false;
   else if(error?.name!=="InvalidStateError"&&!captureFaultReported){
    // Preserve unexpected fault visibility without interrupting valid combat edges.
    captureFaultReported=true;
    console.warn("FRWF2 pointer capture failed; using global release fallback",error);
   }
  }
  if(canHold&&ownsButton(btn))touch.set(e.pointerId,{code,button:btn,pointerType:e.pointerType});
  if(Object.hasOwn(actions,code))reserve(actions[code],captureAim());
 };
 on(root,"pointerdown",admitPointer);
 // Mouse/pen report a primary press during an existing secondary-button
 // chord as pointermove, not pointerdown. Do not admit hover or releases.
 on(root,"pointermove",e=>{
  if(primaryChordStart(e))admitPointer(e);
 });
 // Pointer input is captured on down. Only trusted non-pointer native activation
 // (keyboard or assistive technology) may reserve an additional action edge.
 on(root,"click",e=>{
  if(!accepting()||e.defaultPrevented||!e.isTrusted||e.detail!==0||e.pointerType)return;
  const btn=e.target?.closest?.("button[data-control]");
  if(!btn||!ownsButton(btn)||!Object.hasOwn(actions,btn.dataset.control))return;
  reserve(actions[btn.dataset.control],captureAim());
 });
 const releasePointer=e=>{
  if(!accepting())return;
  const owner=touch.get(e.pointerId);
  // A terminal event from a distinguishable retired device cannot release
  // a replacement owner. Unknown metadata still permits conservative release.
  if(owner&&knownPointerDevice(owner.pointerType)&&knownPointerDevice(e.pointerType)&&owner.pointerType!==e.pointerType)return;
  // A delayed loss from an earlier target cannot revoke current capture.
  if(e.type==="lostpointercapture"&&owner){
   if(owner.button.hasPointerCapture?.(e.pointerId))return;
   const previous=e.target?.closest?.("button[data-control]");
   // A known old target does not own the current fallback hold. Retargeted
   // loss without an identifiable control still cancels conservatively.
   if(previous&&previous!==owner.button)return;
  }
  touch.delete(e.pointerId);
 };
 for(const event of ["pointerup","pointercancel","lostpointercapture"])on(root,event,releasePointer);
 // Release before descendants consume the event, including capture loss retargeted after removal.
 for(const event of ["pointerup","pointercancel","lostpointercapture"])on(window,event,releasePointer,{capture:true});
 // Touch compatibility events can outlive missing pointer releases. A completed
 // target with no remaining touch can relinquish its holds without guessing IDs.
 // Contacts sharing a target remain ambiguous until that target is empty.
 for(const event of ["touchend","touchcancel"])on(window,event,e=>{
  if(!accepting()||!e.touches)return;
  if(e.touches.length===0){
   for(const [id,owner] of touch)if(owner.pointerType==="touch")touch.delete(id);
   return;
  }
  if(!e.changedTouches)return;
  const remaining=Array.from(e.touches);
  if(remaining.some(contact=>typeof contact.target?.closest!=="function"))return;
  const activeButtons=new Set(remaining.map(contact=>contact.target.closest("button[data-control]")));
  const endedButtons=new Set(Array.from(e.changedTouches,contact=>contact.target?.closest?.("button[data-control]")));
  for(const [id,owner] of touch)if(owner.pointerType==="touch"&&endedButtons.has(owner.button)&&!activeButtons.has(owner.button))touch.delete(id);
 },{capture:true,passive:true});
 // Mouse and pen may release the initiating contact outside the window.
 // Reentry can report the released button before any pointermove is delivered.
 for(const event of ["pointermove","pointerover"])on(window,event,e=>{
  if(!touch.has(e.pointerId)||!accepting())return;
  // A trusted primary transition during a secondary chord starts a new
  // physical lifetime even if the prior release and capture loss were missed.
  // Retire the stale hold in capture phase, even if a widget consumes the down.
  if(event==="pointermove"&&e.isTrusted===true&&primaryChordStart(e))touch.delete(e.pointerId);
  else retireObservedPointer(e);
 },{capture:true});
 function poll(){
  const pad=readPad();
  if(!pad){resetPad();return;}
  analog=padAim(pad);
  if(adoptPad(pad))return;
  for(const [i,act] of Object.entries(padActions)){
   if(pressed(pad,i)){if(!padHeld.has(i))reserve(act,aim());padHeld.add(i);}
   // Missing button evidence is not a physical release.
   else if(buttonState(pad,i)===false)padHeld.delete(i);
  }
 }
 // A closed gate must be neutral at the sampling boundary, not just the DOM handlers.
 return {sample(){if(!accepting())return edges.sample(aim());poll();return edges.sample(aim());},
  reset,dispose(){disposed=true;reset();controller.abort();},get dropped(){return edges.dropped;}};
}
