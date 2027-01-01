// src/desk-navigation.js
// Keep the first decision short while retaining every booking and recovery route.
import {roomFormat} from "./room-formats.js";
import {preservesIPv4Authority} from "./desk-launch-authority.js";
const roomCode=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseRoomInvite(value,origin) {
  if(typeof value!=="string"||value.length>512)return null;
  const text=value.trim();
  // Allow surrounding paste whitespace, but never let URL parsing erase embedded controls.
  if(/\p{Cc}/u.test(text)||/[\ud800-\udfff]/u.test(text))return null;
  if(roomCode.test(text))return text.toLowerCase();
  try {
    // Require the written authority and route to identify the same invitation before normalization.
    const address=text.split(/[?#]/,1)[0];
    const explicit=address.match(/^https?:\/\/([^/]+)(\/.*)?$/i);
    if(!explicit||address.includes("\\")||/[@%]|[^\x00-\x7f]/u.test(explicit[1])||explicit[1].endsWith(":")||
      !["","/","/index.html"].includes(explicit[2]??""))return null;
    const url=new URL(text);
    if(!preservesIPv4Authority(explicit[1],url))return null;
    if(!["http:","https:"].includes(url.protocol)||url.origin!==origin||url.username||url.password)return null;
    if(!["/","/index.html"].includes(url.pathname)||url.searchParams.getAll("room").length!==1)return null;
    // Do not admit lossy query decoding; preserve legacy well-formed shortcut metadata.
    if(/\p{Cc}/u.test(decodeURIComponent(url.search)))return null;
    const code=url.searchParams.get("room");
    return roomCode.test(code??"")?code.toLowerCase():null;
  } catch {return null;}
}

export function revealDeskSection(document,id,{focus=false,scroll=false}={}) {
  const target=document.getElementById(id);
  if(!target)return false;
  for(let node=target;node;node=node.parentElement)
    if(node.tagName==="DETAILS")node.open=true;
  if(scroll)target.scrollIntoView({block:"start"});
  if(focus)(target.tagName==="DETAILS"?target.querySelector("summary"):target)?.focus();
  return true;
}

export function deskPwaNotice(state) {
  const urgent=!!(state.error||state.admission==="error"||state.recoveryAvailable||state.pendingLaunch||
    ["available","reload","activating"].includes(state.update)||state.updateLocked&&state.admission!=="checking");
  const text=state.error||state.admission==="error"?"Offline support needs attention":state.recoveryAvailable?"Check a pending operation":
    state.pendingLaunch?"A game invite is waiting":
    state.update==="activating"||state.update==="reload"&&state.reloadReady===false?"Update activation is finishing":
    state.update==="reload"?"Reload to finish the update":state.update==="available"?"Game update available":
    state.admission==="checking"?"Checking offline support…":state.updateLocked?"An update or download operation is finishing":
    state.supported===false?"Offline support unavailable here":
    state.offline?.downloading?"Downloading the game…":state.busy?"Offline storage operation is finishing":
    state.offline?.ready===true?"Ready for offline local play":
    state.online===false?"Offline · full game download not ready":state.installed?"Installed on this device":"Keep the game on this device";
  return {urgent,text};
}

export function syncDeskPwa(document,state) {
  const section=document.getElementById("offline-play"),summary=document.getElementById("offline-summary");
  if(!section||!summary)return;
  const notice=deskPwaNotice(state);
  summary.textContent=notice.text;
  if(notice.urgent)section.setAttribute("data-notice","");else section.removeAttribute("data-notice");
  if(notice.urgent)section.open=true;
}

export function installDeskNavigation({document,window,navigator,onHost,onJoin,onCustomize,
  describeSelection=()=>"",roomKind=()=>"online",canNavigate=()=>true,onRoomKind=()=>{}}) {
  const get=id=>document.getElementById(id),panel=get("friends-panel");
  let disposed=false;
  const reveal=(id,options)=>!disposed&&revealDeskSection(document,id,options);
  const listeners=[];
  const listen=(target,type,handler)=>{target.addEventListener(type,handler);listeners.push(()=>target.removeEventListener(type,handler));};
  const targetHash=hash=>{try{return decodeURIComponent(hash.slice(1));}catch{return "";}};
  const followHash=()=>{const id=targetHash(window.location.hash);if(id)reveal(id,{scroll:true});};
  listen(window,"hashchange",followHash);
  listen(document,"click",event=>{
    // Only ordinary in-document navigation should expand the current desk.
    if(event.defaultPrevented||(event.button??0)!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
    const link=event.target.closest?.('a[href^="#"]');
    if(!link||link.hasAttribute("download"))return;
    const target=link.getAttribute("target");
    if(target&&target.toLowerCase()!=="_self")return;
    const id=targetHash(link.getAttribute("href"));if(id)reveal(id);
  });
  followHash();

  const refreshSelection=()=>{get("friends-selection").textContent=describeSelection(get("friend-kind").value);};
  const open=()=>{
    if(disposed||panel.open)return;
    get("friends-status").textContent="";
    get("friend-kind").value=roomFormat(roomKind())?.kind??"online";
    refreshSelection();
    panel.showModal();
  };
  const ready=()=>{
    if(navigator.onLine===false){get("friends-status").textContent="Connect to the internet to create or join a room.";return false;}
    if(!canNavigate()){
      panel.close();
      reveal("offline-play",{focus:true,scroll:true});
      return false;
    }
    return true;
  };
  listen(get("play-friends"),"click",open);
  listen(get("friends-close"),"click",()=>panel.close());
  listen(get("friend-kind"),"change",()=>{if(panel.open){refreshSelection();onRoomKind(get("friend-kind").value);}});
  listen(get("friend-customize"),"click",()=>{
    if(!panel.open)return;
    const kind=get("friend-kind").value;
    panel.close();onCustomize(kind);reveal("custom-match",{focus:true,scroll:true});
  });
  listen(get("friend-code"),"input",()=>{if(panel.open)get("friends-status").textContent="";});
  listen(get("friend-host-form"),"submit",event=>{
    event.preventDefault();
    if(!panel.open||!ready())return;
    const kind=get("friend-kind").value;
    panel.close();onHost(kind);
  });
  listen(get("friend-join-form"),"submit",event=>{
    event.preventDefault();
    if(!panel.open)return;
    const code=parseRoomInvite(get("friend-code").value,window.location.origin);
    if(!code){
      get("friends-status").textContent="Paste the full room code or an invite link from this game site.";
      get("friend-code").focus();return;
    }
    if(!ready())return;
    panel.close();onJoin(code);
  });
  return {reveal,open,dispose(){
    if(disposed)return;
    disposed=true;
    listeners.splice(0).forEach(cleanup=>cleanup());
    if(panel.open)panel.close();
  }};
}
