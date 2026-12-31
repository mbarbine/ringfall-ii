// src/result-card.js
// Keep campaign progression and rematch above the score table. Move the
// original buttons so their handlers and accessible names survive grouping.
export function arrangeResult(overlay,actions){
  const buttons=Array.from(actions.children);
  const lab=buttons.find(b=>b.textContent==="Review in Motion Lab");
  const extra=new Set(["Timeline","Corner coach","Change the finish"]);
  if(lab)extra.add("Watch replay");
  const secondary=buttons.filter(b=>extra.has(b.textContent));
  if(secondary.length){
    const details=document.createElement("details"),summary=document.createElement("summary");
    summary.textContent="More options";
    details.append(summary,...secondary);
    actions.append(details);
  }
  if(lab)lab.classList.add("motion-review-action");
  overlay.classList.add("match-result");
  overlay.scrollTop=overlay.querySelector("article").scrollTop=0;
}
