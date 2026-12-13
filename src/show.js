// src/show.js
import {blendFor} from "./spotbook.js";
import { currentRules, fighters, roster, unlocked, venues } from "./league.js";

export const formats = ["standard", "sprint", "brawl", "ironman", "best-of-three"];
export const historyLimit = 24;
export const candidateLimit = 8;
const pool = roster.filter(f => unlocked(f)).map(f => f.id);
const pair = ids => [...ids].sort().join("/");
const strategies = ["pressure", "variety", "counter"];
const text = value => typeof value === "string" ? value.slice(0, 96) : undefined;
const winnerId = value => value.ids?.includes(value.winner) ? value.winner :
  value.winner === 0 || value.winner === 1 ? value.ids?.[value.winner] ?? null : null;

// Browser storage and the public broadcast endpoint are untrusted inputs.
export function showCard(value) {
  if (!value || !Array.isArray(value.ids) || value.ids.length !== 2 ||
      value.ids[0] === value.ids[1] || value.ids.some(id => !Object.hasOwn(fighters, id)) ||
      !Object.hasOwn(venues, value.venue) || !Number.isInteger(value.seed) ||
      value.seed < 0 || value.seed > 0xffffffff) return null;
  return {
    ids: [...value.ids], venue: value.venue, seed: value.seed,
    format: formats.includes(value.format) ? value.format : "standard",
    difficulty: "hard",
    ...(Number.isInteger(value.rules) && value.rules >= 7 && value.rules <= currentRules ? {rules:value.rules} : {}),
    ...(strategies.includes(value.strategy) ? {strategy:value.strategy} : {}),
  };
}

export function showHistory(values) {
  if (!Array.isArray(values)) return [];
  return values.slice(-historyLimit).flatMap(value => {
    const card = showCard(value);
    if (!card) return [];
    return [{...card,
      opening: Array.isArray(value.opening) ? value.opening.slice(0,4).map(text).filter(Boolean) : [],
      lastMove: text(value.lastMove ?? value.closer), finish: text(value.finish),
      winner: winnerId(value),...(text(value.pattern)?{pattern:text(value.pattern)}:{}),
    }];
  });
}

// Keep the six opening beats identical in local playback and advance scouting.
export function recordPattern(pattern,event) {
  if(pattern.length>=6)return;
  if(event.outcome==="block")pattern.push("block");
  else if(event.type==="miss" || event.type==="grip" || (event.outcome==="hit" && event.move))
    pattern.push(event.type);
}

export function finishFamily(value) {
  return text(value)?.split(" · ")[0] ?? "";
}

function generator(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let n = Math.imul(state ^ state >>> 15, state | 1);
    n ^= n + Math.imul(n ^ n >>> 7, n | 61);
    return (n ^ n >>> 14) >>> 0;
  };
}

function shuffle(values, draw) {
  for (let i=values.length-1; i>0; i--) {
    const j=draw()%(i+1);
    [values[i],values[j]]=[values[j],values[i]];
  }
  return values;
}

// Finite decks always terminate. Resting wrestlers and recent pairings stay out
// even when a worker fails; match outcomes still belong to the simulation.
export function shortlist(records, seed, count=6, strategy) {
  const history=showHistory(records), draw=generator(seed);
  const blocked=new Set(history.map(h=>pair(h.ids)));
  const resting=new Set(history.slice(-2).flatMap(h=>h.ids));
  const sites=shuffle(Object.keys(venues).filter(id=>id!==history.at(-1)?.venue),draw);
  const deck=shuffle(pool.flatMap((a,i)=>pool.slice(i+1).map(b=>[a,b]))
    .filter(ids=>!blocked.has(pair(ids)) && ids.every(id=>!resting.has(id))),draw);
  const rules=shuffle([...formats],draw);
  const limit=Math.max(1,Math.min(candidateLimit,Math.floor(count)||6));
  return deck.slice(0,limit).map((ids,i)=>{
    if(draw()&1)ids.reverse();
    return {ids,format:rules[i%rules.length],venue:sites[i%sites.length],seed:draw(),difficulty:"hard",
      ...(strategies.includes(strategy)?{strategy}:{})};
  });
}

function repeatsCycle(values, value) {
  if (!value) return false;
  const sequence=[...values,value];
  if(sequence.slice(-3).length===3 && sequence.slice(-3).every(v=>v===value))return true;
  for(const period of [2,3]) {
    if(sequence.length<period*2)continue;
    const tail=sequence.slice(-period*2);
    if(tail.every((v,i)=>i<period || (v && v===tail[i-period])))return true;
  }
  return false;
}

export function showRepeats(bout, records) {
  const completed=showHistory(records).filter(h=>h.finish), history=completed.slice(-6);
  const winner=winnerId(bout);
  const appearances=winner?completed.filter(h=>h.ids.includes(winner)).slice(-2):[];
  return repeatsCycle(history.map(h=>finishFamily(h.finish)),finishFamily(bout.finish)) ||
    repeatsCycle(history.map(h=>h.format),bout.format) ||
    repeatsCycle(history.map(h=>h.lastMove),bout.lastMove ?? bout.closer) ||
    appearances.length===2 && appearances.every(h=>h.winner===winner);
}

function signatures(card) {
  const styles=card.ids.map(id=>{const b=blendFor({id});return b.indexOf(Math.max(...b));});
  return styles.sort().join("-");
}
function score(bout, history) {
  const family=finishFamily(bout.finish);
  const winner=winnerId(bout);
  const recent=history.slice(-6);
  const closers=bout.lastMove ?? bout.closer;
  const novelty=recent.reduce((n,h,i)=>{
    const weight=(i+1)/recent.length;
    return n+weight*(Number(finishFamily(h.finish)===family)*8+Number(!!winner && h.winner===winner)*6+
      Number(h.format===bout.format)*6+Number(h.lastMove===closers)*7+
      Number(h.opening?.[0]===bout.opening?.[0])*5+
      Number(h.opening?.length>=2 && h.opening.slice(0,2).join("/")===bout.opening.slice(0,2).join("/"))*5+
      Number(signatures(h)===signatures(bout))*3+Number(h.venue===bout.venue)*2+
      Number(!!h.pattern && h.pattern===bout.pattern)*4);
  },0);
  return Math.min(32,bout.distinct)+2*bout.families+Math.min(bout.changes,16)+
    2*bout.turns.length-100*bout.share-1.1*bout.quiet-18*bout.issues.length-novelty;
}

// Selection is seeded and weighted among measured, causal outcomes. Prefer a
// different pattern when available; never fabricate a winner or change damage.
export function selectShow(bouts, records=[], seed=0) {
  const history=showHistory(records), recent=history.slice(-6);
  const blocked=new Set(history.map(h=>pair(h.ids)));
  const resting=new Set(history.slice(-2).flatMap(h=>h.ids));
  let eligible=bouts.filter(b=>showCard(b) && Array.isArray(b.issues) && Array.isArray(b.turns) &&
    Array.isArray(b.opening) && [b.distinct,b.families,b.changes,b.share,b.quiet].every(Number.isFinite) &&
    !blocked.has(pair(b.ids)) && b.ids.every(id=>!resting.has(id)) && b.venue!==history.at(-1)?.venue);
  if(!eligible.length)return null;
  const clean=eligible.filter(b=>!b.issues.length);
  if(clean.length)eligible=clean;
  const varied=eligible.filter(b=>!showRepeats(b,history));
  if(varied.length)eligible=varied;
  const fresh=eligible.filter(b=>!recent.some(h=>h.opening.length===4 && h.opening.join("/")===b.opening.join("/")));
  if(fresh.length)eligible=fresh;
  const scores=eligible.map(b=>score(b,recent));
  const best=Math.max(...scores);
  const weights=scores.map(value=>Math.exp(Math.max(-4,(value-best)/8)));
  const draw=generator(seed ^ eligible.reduce((n,b)=>n^b.seed,0));
  let roll=draw()/0x100000000*weights.reduce((sum,n)=>sum+n,0);
  return eligible.find((_,i)=>(roll-=weights[i])<0) ?? eligible.at(-1);
}
