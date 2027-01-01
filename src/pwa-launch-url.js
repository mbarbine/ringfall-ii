// src/pwa-launch-url.js
// Admit unambiguous, same-origin app launch routes.
import {preservesIPv4Authority} from "./desk-launch-authority.js";
import {scenes} from "./film-scenes.js";
const safeRootPaths=new Set(["/","/index.html"]);
const controlCharacter=/\p{Cc}/u;
const actionKeys=new Set(["room","gym","film","quick","wild"]);
const reelKeys=new Set(["film","frame","angle","source"]);
const launchKeys=new Set(["quick","gym","room","film","wild","mode","drill","format","tick","frame","angle","t","view","rate","source","seed"]);

export function safeLaunchURL(value,origin) {
  try {
    // URL parsing discards boundary spaces and some controls; admit only lossless launch arguments.
    if(typeof value!=="string"||value.length>2048||value.startsWith(" ")||value.endsWith(" ")||controlCharacter.test(value))return null;
    // URL converts isolated UTF-16 surrogates to replacement characters.
    if(/[\ud800-\udfff]/u.test(value))return null;
    // A non-launch path must not become an admitted route through URL normalization.
    const address=value.split(/[?#]/,1)[0];
    if(address.includes("\\")||/(?:^|\/)(?:\.|%2e){1,2}(?=\/|$)/i.test(address))return null;
    // An absolute or network-path reference must identify its authority explicitly.
    // Do not let special-scheme parsing repair missing or surplus separators.
    if(/^[a-z][a-z0-9+.-]*:/i.test(address)&&!/^https?:\/\/[^/]/i.test(address))return null;
    if(address.startsWith("///"))return null;
    // Reject authority syntax that URL parsing silently decodes, maps or removes.
    const authority=address.match(/^(?:https?:)?\/\/([^/]*)/i)?.[1];
    if(authority!==undefined&&(/[@%]|[^\x00-\x7f]/u.test(authority)||authority.endsWith(":")))return null;
    const url=new URL(value,origin);
    if(!preservesIPv4Authority(authority,url))return null;
    if(url.origin!==origin||!safeRootPaths.has(url.pathname)||url.username||url.password)return null;
    // URLSearchParams tolerates malformed escapes and replaces invalid UTF-8.
    // Require lossless query decoding before accepting launch arguments.
    decodeURIComponent(url.search);
    const keys=[...url.searchParams.keys()];
    // Empty and fragment-only references are not launch requests. Preserve
    // query-relative shortcuts only when they actually carry a launch argument.
    if(!address&&!keys.length)return null;
    if(new Set(keys).size!==keys.length||keys.some(key=>!launchKeys.has(key)))return null;
    // The desk dispatches only one automatic launch; never silently prioritize competing actions.
    if(keys.filter(key=>actionKeys.has(key)).length>1)return null;
    if([...url.searchParams.values()].some(value=>value.length>120||controlCharacter.test(value)))return null;
    if(url.searchParams.has("room")&&!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(url.searchParams.get("room")))return null;
    // Built-in reels have fixed cards and clocks, even without a frame selector.
    const reel=scenes.includes(url.searchParams.get("film"));
    if(url.searchParams.has("frame")&&(!reel||!/^\d{1,6}$/.test(url.searchParams.get("frame"))))return null;
    if(reel&&(keys.some(key=>!reelKeys.has(key))||
      (url.searchParams.has("angle")&&!/^(?:auto|side|reverse|high|tight)$/i.test(url.searchParams.get("angle")))))return null;
    url.hash="";
    return url.href;
  } catch { return null; }
}
