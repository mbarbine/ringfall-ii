// src/scoreboard.js
import {displayName} from "./creations.js";

// These are monotonically accumulating match totals on the authority. Never
// rebuild them from the short, lossy event history or increment them in paint.
export const categories=[
  ["hits","Hits","Hits landed"],
  ["falls","Falls","Falls taken"],
  ["blocks","Blocks","Blocks made"],
];

export function attachScore(host) {
  const line=document.createElement("span");
  line.className="live-score";
  line.setAttribute("role","group");
  line.setAttribute("aria-label","Scoreboard");
  const values=categories.map(([key,short,title])=>{
    const cell=document.createElement("span");
    cell.dataset.stat=key;
    cell.title=title;
    const label=document.createElement("span"),value=document.createElement("strong");
    label.textContent=short;
    value.textContent="0";
    cell.append(label,value);
    line.append(cell);
    return {key,title,cell,value};
  });
  host.append(line);
  return f=>{
    for(const {key,title,cell,value} of values) {
      const count=f[key]??0;
      if(value.textContent===String(count) && cell.hasAttribute("aria-label"))continue;
      if(count>Number(value.textContent))cell.dataset.beat=String(count%2);
      else delete cell.dataset.beat;
      value.textContent=String(count);
      cell.setAttribute("aria-label",title+" "+count);
    }
  };
}
export function scoreTable(host,m,note) {
  const table=document.createElement("table");
  table.setAttribute("aria-label","Final scoreboard");
  const header=table.createTHead().insertRow();
  for(const title of ["Wrestler",...categories.map(c=>c[2])]) {
    const cell=document.createElement("th");
    cell.scope="col";cell.textContent=title;header.append(cell);
  }
  const body=table.createTBody();
  for(const f of m.players) {
    const row=body.insertRow(),name=document.createElement("th");
    name.scope="row";
    name.textContent=displayName(f);
    row.append(name);
    if(m.result.team!=null ? f.slot%2===m.result.team : f.slot===m.result.winner)row.className="winner";
    for(const [key] of categories)row.insertCell().textContent=String(f[key]??0);
  }
  host.replaceChildren(table);
  if(note) {
    const banner=document.createElement("p");
    banner.textContent=note;
    host.append(banner);
  }
  host.hidden=false;
}
