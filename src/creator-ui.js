import { roster } from "./league.js";
import { motion } from "./motion.js";
import { builds } from "./creations.js";

const $ = (id) => document.getElementById(id);
export function installCreator(customs, fillRoster, updateCard) {
  let cursor=null,revision=0,timer;
  const owned={},ignored=new Set();
  try{
    Object.assign(owned,JSON.parse(localStorage.getItem("ringfall2.owners")||"{}"));
    for(const id of JSON.parse(localStorage.getItem("ringfall2.ignored")||"[]"))ignored.add(id);
  }catch{}
  const status=text=>{$("creator-status").textContent=text;};
  function save(){
    try{
      localStorage.setItem("ringfall2.owners",JSON.stringify(owned));
      localStorage.setItem("ringfall2.ignored",JSON.stringify([...ignored]));
      return true;
    }catch{return false;}
  }
  async function change(id,action,button){
    button.disabled=true;
    try{
      const r=await fetch("/api/wrestlers",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({id,action,owner:owned[id]?.owner})});
      const data=await r.json();
      if(!r.ok)throw Error(data.error);
      if(action==="report")ignored.add(id);
      else owned[id].hidden=data.hidden;
      if(data.hidden||data.reported){
        customs.delete(id);$("share-fighter").hidden=true;fillRoster();
      }
      save();controls();await list();
      status(data.reported?"Report sent. Hidden from your roster.":data.hidden?"Withdrawn from the shared roster.":"Restored to the shared roster.");
    }catch(e){status(e.message);}finally{button.disabled=false;}
  }
  function controls(){
    $("owned-designs").replaceChildren();
    for(const [id,entry] of Object.entries(owned)){
      const button=document.createElement("button");
      button.textContent=(entry.hidden?"Restore ":"Withdraw ")+entry.name;
      button.onclick=()=>change(id,entry.hidden?"restore":"withdraw",button);
      $("owned-designs").append(button);
    }
  }
  const select = (c) => {
    customs.set(c.id, c);
    fillRoster();
    $("player").value = c.id;
    updateCard();
  };
  const share = (c) => {
    const url = new URL(location.href);
    url.search = "";
    url.searchParams.set("wrestler", c.id);
    const a = $("share-fighter");
    a.href = url.href;
    a.textContent = "Play or share " + c.name;
    a.hidden = false;
  };
  const row = (c) => {
    if ($("community").querySelector('[data-id="' + c.id + '"]')) return;
    const button = document.createElement("button");
    button.dataset.id = c.id;
    button.textContent = c.name + " · " + c.build;
    button.onclick = () => {
      select(c);
      share(c);
      $("creator-status").textContent = c.name + " selected.";
    };
    const line=document.createElement("div");line.className="creation";
    line.append(button);
    if(!owned[c.id]){
      const flag=document.createElement("button");
      flag.className="report";flag.textContent="Report";
      flag.onclick=()=>{
        if(flag.textContent==="Report"){flag.textContent="Report & hide";return;}
        change(c.id,"report",flag);
      };
      line.append(flag);
    }
    $("community").append(line);
  };
  async function list(more=false){
    const generation=++revision;
    $("more-designs").disabled=true;
    try{
      const query=new URLSearchParams({q:$("roster-search").value.trim()});
      if(more&&cursor)query.set("before",cursor);
      const r=await fetch("/api/wrestlers?"+query);
      if(!r.ok)throw Error();
      const page=await r.json();
      if(generation!==revision)return;
      if(!more)$("community").replaceChildren();
      for(const c of page.items){
        if(ignored.has(c.id))continue;
        customs.set(c.id,c);row(c);
      }
      if(!$("community").children.length)$("community").textContent="No matching wrestlers.";
      fillRoster();cursor=page.next;$("more-designs").hidden=!cursor;
    }catch{if(generation===revision)status("Community roster unavailable. Try opening the studio again.");}
    finally{if(generation===revision)$("more-designs").disabled=false;}
  }
  $("roster-search").oninput=()=>{revision++;clearTimeout(timer);timer=setTimeout(()=>list(),220);};
  controls();
  for (const f of roster) {
    $("base-rig").add(new Option(f.name, f.id));
    $("custom-motion").add(
      new Option(f.name + " · " + motion[f.id].name, f.id),
    );
  }
  for (const [name, stats] of Object.entries(builds))
    $("custom-build").add(
      new Option(
        name +
          " · " +
          Object.entries(stats)
            .filter(([, n]) => n !== 0)
            .map(([k, n]) => k + " " + (n > 0 ? "+" : "") + n)
            .join(", "),
        name,
      ),
    );
  $("open-creator").onclick = () => {
    $("creator").showModal();
    list();
  };
  $("more-designs").onclick = () => list(true);
  $("close-studio").onclick = () => $("creator").close();
  $("designer").onsubmit = async (e) => {
    e.preventDefault();
    const button = e.submitter;
    button.disabled = true;
    try {
      const body = {
        owner: crypto.randomUUID(),name: $("ring-name").value,
        base: $("base-rig").value,
        motion: $("custom-motion").value,
        build: $("custom-build").value,
        color: $("gear-color").value,
        trim: $("trim-color").value,
      };
      const r = await fetch("/api/wrestlers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const c = await r.json();
      if (!r.ok) throw Error(c.error);
      if(r.status===201)owned[c.id]={owner:body.owner,name:c.name,hidden:false};
      ignored.delete(c.id);
      const stored=save();
      controls();
      $("roster-search").value="";
      select(c);
      list();
      share(c);
      status(c.name+" published and selected."+(stored?"":" Allow browser storage to keep the publishing key."));
    } catch (err) {
      $("creator-status").textContent = err.message || "Unable to publish.";
    } finally {
      button.disabled = false;
    }
  };
  const id = new URLSearchParams(location.search).get("wrestler");
  if (id && !ignored.has(id) && /^[a-f0-9-]{36}$/.test(id)) {
    fetch("/api/wrestlers?id=" + id)
      .then(async (r) => {
        if (!r.ok) throw Error();
        const c = await r.json();
        select(c);
        share(c);
      })
      .catch(() => {
        $("setup-message").textContent =
          "This shared wrestler could not be loaded.";
      });
  }
}
