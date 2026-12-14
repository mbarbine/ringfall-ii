// src/royal-card.js
// Original touring characters. Store the same six fields as a workshop
// wrestler so rooms and saved matches keep the established rules contract.
export const royals={
  king:{name:"King of England",base:"atlas",motion:"dale",build:"powerhouse",color:"#50142b",trim:"#efbd56"},
  queen:{name:"Queen of England",base:"chelsea",motion:"vex",build:"flyer",color:"#093948",trim:"#f2d695"}
};
export function royalRole(design){
  if(!design)return null;
  return Object.keys(royals).find(k=>Object.entries(royals[k]).every(([key,val])=>design[key]===val))??null;
}
export function blockParty(base){
  const designs=Object.values(royals);
  return {...base,ids:designs.map(d=>d.base),designs,venue:"dome",format:"brawl",
    mode:"singles",opening:"rush",closeStart:true};
}
