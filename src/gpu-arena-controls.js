// src/gpu-arena-controls.js
import {ArenaEdges,stickAxis} from "./gpu-arena-clock.js";
const actions={KeyJ:"punch",KeyK:"kick",KeyL:"grapple",KeyN:"slam",KeyE:"action",KeyR:"corner",Space:"jump",KeyQ:"dodge",KeyY:"throw",KeyH:"headbutt",KeyV:"kung",KeyB:"smack",KeyM:"drag",KeyU:"fly",KeyF:"prop"};
const movement=new Set(["KeyW","KeyA","KeyS","KeyD","ArrowUp","ArrowLeft","ArrowDown","ArrowRight","ShiftLeft","ShiftRight","KeyI"]);
const padActions={0:"punch",1:"kick",2:"grapple",3:"action",4:"dodge",6:"corner",7:"jump",8:"throw",9:"fly",11:"prop",12:"headbutt",13:"slam",14:"smack",15:"drag"};
export function arenaControls(root,active){
 const edges=new ArenaEdges(),held=new Set(),touch=new Map(),padHeld=new Set();
 let lastPad=null,analog={x:0,z:0,run:false,guard:false};
 const controller=new AbortController(),opts={signal:controller.signal};
 const on=(target,event,fn,extra={})=>target.addEventListener(event,fn,{...opts,...extra});
 const has=(...codes)=>codes.some(c=>held.has(c)||[...touch.values()].includes(c));
 const aim=()=>{
  const digital=has("KeyD","ArrowRight","KeyA","ArrowLeft","KeyS","ArrowDown","KeyW","ArrowUp");
  const x=Number(has("KeyD","ArrowRight"))-Number(has("KeyA","ArrowLeft"));
  const z=Number(has("KeyS","ArrowDown"))-Number(has("KeyW","ArrowUp"));
  const length=Math.hypot(x,z)||1;
  return {x:digital?x/length:analog.x,z:digital?z/length:analog.z,
   run:has("ShiftLeft","ShiftRight")||analog.run,guard:has("KeyI")||analog.guard};
 };
 const reset=()=>{held.clear();touch.clear();edges.clear();padHeld.clear();lastPad=null;analog={x:0,z:0,run:false,guard:false};};
 on(window,"keydown",e=>{
  if(!active()||e.target?.matches?.("input,select,textarea,button")||(!movement.has(e.code)&&!actions[e.code]))return;
  e.preventDefault();if(e.repeat||held.has(e.code))return;
  held.add(e.code);if(actions[e.code])edges.press(actions[e.code],aim());
 });
 on(window,"keyup",e=>held.delete(e.code));
 on(window,"blur",reset);on(document,"visibilitychange",()=>{if(document.hidden)reset();});
 on(root,"pointerdown",e=>{
  const btn=e.target.closest("button[data-control]");
  if(!btn||!active())return;
  e.preventDefault();btn.setPointerCapture?.(e.pointerId);
  const code=btn.dataset.control;
  if(movement.has(code))touch.set(e.pointerId,code);
  else if(actions[code])edges.press(actions[code],aim());
 });
 for(const event of ["pointerup","pointercancel","lostpointercapture"])on(root,event,e=>touch.delete(e.pointerId));
 function poll(){
  const pad=Array.from(navigator.getGamepads?.()??[]).find(Boolean);
  if(!pad){lastPad=null;padHeld.clear();analog={x:0,z:0,run:false,guard:false};return;}
  const pressed=i=>Boolean(pad.buttons[i]?.pressed);
  analog={x:stickAxis(pad.axes[0]),z:stickAxis(pad.axes[1]),run:pressed(10),guard:pressed(5)};
  if(lastPad!==pad.index){lastPad=pad.index;padHeld.clear();for(const i of Object.keys(padActions))if(pressed(i))padHeld.add(i);return;}
  for(const [i,act] of Object.entries(padActions)){
   if(pressed(i)){if(!padHeld.has(i))edges.press(act,aim());padHeld.add(i);}
   else padHeld.delete(i);
  }
 }
 return {sample(){poll();return edges.sample(aim());},reset,dispose(){reset();controller.abort();},get dropped(){return edges.dropped;}};
}
