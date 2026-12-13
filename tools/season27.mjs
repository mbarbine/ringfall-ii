// tools/season27.mjs
// node tools/season27.mjs [zero-based shard] [shards] > results.jsonl
import {roster,venues} from "../src/league.js";
import {measureBout} from "../src/card-lab.js";
const [shard=0,shards=1]=process.argv.slice(2).map(Number);
const sites=Object.keys(venues),levels=["normal","hard","rookie"];
let n=0;
function run(group,ids,seed,venue,difficulty,rules=26) {
  if(n++%shards!==shard)return;
  const b=measureBout({ids,seed,venue,difficulty,rules,mode:"singles",format:"standard"});
  const {finish,ticks,hits,ledger,share,issues,quiet,opening,pattern,lastMove}=b;
  console.log(JSON.stringify({group,seed,ids,venue,difficulty,finish,ticks,hits,ledger,share,issues,quiet,opening,pattern,lastMove}));
}
let index=0;
for(const a of roster)for(const b of roster)if(a!==b)
  for(const v of sites)run("roster",[a.id,b.id],240000+index++,v,"normal");
for(let i=0;i<360;i++) {
  const ids=[0,1].map(s=>roster[(i*3+s*5)%roster.length].id);
  for(const rules of [25,26])run("fixed"+rules,ids,5001+i,sites[i%5],levels[i%3],rules);
  run("holdout",[roster[i%23].id,roster[(i+1+Math.floor(i/23))%23].id],
    460000+i,sites[(i*3+1)%5],levels[i%3]);
}
