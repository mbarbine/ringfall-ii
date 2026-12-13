// src/bout-story.js
// Capture the exchange as it happens. The broadcast event ring can wrap
// many times in a long bout. Keep only the leading candidate in each row.
const stamp=t=>Math.floor(t/3600)+":"+String(Math.floor(t/60)%60).padStart(2,"0");
export const encoreGoals=["Counter after a block","Escape a hold","Land a dive","Turn a grapple"];
export class BoutStory {
  seen=0;
  best=0;
  run=0;
  last=-500;
  low=[0,0];
  recovery=0;
  bonus=new Set();
  intents=[0,0,0];
  observe(m) {
    if(m.players.length!==2 || m.serial<=this.seen)return;
    for(const e of m.events) {
      if(e.n<=this.seen)continue;
      this.seen=e.n;
      const slot=e.attacker??e.slot;
      const hit=e.outcome==="hit";
      const turn=e.type==="reversal" || e.type==="switch" || hit && e.counter;
      if(turn && !this.first)this.first={t:e.t,slot};
      if(slot===0){
        if(hit && e.counter)this.bonus.add(0);
        if(e.type==="escape")this.bonus.add(1);
        if(e.type==="dive-hit")this.bonus.add(2);
        if(e.type==="switch" || e.type==="reversal")this.bonus.add(3);
        if(hit || e.type==="grip")this.intents[e.type==="grip"?2:e.type==="kick"?1:0]++;
      }
      if(hit || e.type==="parry" || e.outcome==="block"){
        this.run=e.t-this.last<=100?this.run+1:1;
        this.last=e.t;
        if(this.run>this.best){this.best=this.run;this.at=e.t;}
      }
      if(hit || ["cover","lock","squeeze","escape","break"].includes(e.type))
        this.final={slot,t:e.t,label:e.label??e.type};
    }
    for(const a of m.players) {
      const margin=Math.round(a.hp-m.players[1-a.slot].hp);
      if(margin-this.low[a.slot]>this.recovery && this.low[a.slot]<0) {
        this.recovery=margin-this.low[a.slot];
        this.rally={t:m.tick,slot:a.slot};
      }
      this.low[a.slot]=Math.min(this.low[a.slot],margin);
    }
  }
  adjustment() {
    return ["angle","press","circle"][this.intents.indexOf(Math.max(...this.intents))];
  }
  rows(m,names) {
    const details=[];
    const row=(t,text)=>details.push({t,text});
    if(this.first)row(this.first.t,"First reversal · "+names[this.first.slot]);
    if(this.best)row(this.at,"Longest exchange · "+this.best+" contacts");
    if(this.rally)row(this.rally.t,names[this.rally.slot]+" recovered "+this.recovery+" points of margin");
    if(this.final)row(this.final.t,names[this.final.slot]+" · "+this.final.label);
    row(m.tick,m.result.method);
    return details.sort((a,b)=>a.t-b.t).map(r=>stamp(r.t)+"   "+r.text);
  }
}
