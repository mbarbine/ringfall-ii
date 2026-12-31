import assert from 'node:assert/strict';
import test from 'node:test';
import {createMatch,step,cleanInput,currentRules} from '../src/simulation.js';
import {ringsideEvent,showRingsideCall} from '../src/ringside-caption.js';

function fixture(){
  const m=createMatch({rules:currentRules,mode:'singles',ids:['chad','dale'],venue:'dome',
    seed:1,closeStart:true});
  const neutral=cleanInput({},currentRules);
  const advance=tick=>{while(m.tick<tick)step(m,{0:neutral});};
  const feed={dataset:{outcome:''},textContent:''};
  let text='',writes=0;
  const call={hidden:true,get textContent(){return text;},set textContent(v){writes++;text=v;},
    toggleAttribute(key,value){assert.equal(key,'data-repeat');this.repeat=value;}};
  const show=(enabled=true,after=0,heat=0)=>showRingsideCall(call,feed,m,heat,after,enabled);
  return {m,advance,feed,call,show,writes:()=>writes};
}

test('an ordinary CPU throw and splash share the original clock with the outcomes',()=>{
  const {m,advance,feed,call,show,writes}=fixture();
  advance(80);assert.equal(show(),Infinity);assert.equal(call.hidden,true);
  advance(81);
  const before=JSON.stringify(m);
  const event=ringsideEvent(m,0);
  assert.equal(event.type,'throw');
  assert.equal(event.outcome,'hit');
  feed.textContent=event.label;feed.dataset.outcome='taken';
  assert.equal(show(),196);assert.equal(call.hidden,false);assert.equal(call.repeat,false);
  assert.match(call.textContent,/Dale Damage · Overpass · Drive!/i);
  show(true,0,100);assert.equal(writes(),1);
  assert.equal(JSON.stringify(m),before);
  advance(195);assert.equal(show(),196);assert.equal(call.hidden,false);
  advance(196);assert.equal(show(),Infinity);assert.equal(call.hidden,true);
  advance(220);show();assert.match(call.textContent,/Skyline Frog Splash/);
  assert.equal(writes(),2);
});

test('a repeated label never suppresses contact or a different input notification',()=>{
  const {m,advance,feed,call,show}=fixture();
  advance(81);
  feed.textContent=m.events.at(-1).label;
  show();assert.equal(call.repeat,true);
  feed.dataset.outcome='hit';
  show();assert.equal(call.repeat,false);
  feed.dataset.outcome='';feed.textContent='Kick queued';
  show();assert.equal(call.repeat,false);
  assert.equal(feed.textContent,'Kick queued');
});

test('disabled captions, training, takeover and future events retain no visible stale call',()=>{
  const {m,advance,call,show}=fixture();
  advance(81);show();
  show(false);assert.equal(call.hidden,true);
  show();assert.equal(call.hidden,false);
  show(true,m.serial);assert.equal(call.hidden,true);
  assert.equal(ringsideEvent({...m,tick:80},0),undefined);
  assert.equal(ringsideEvent({...m,players:[]},0),undefined);
  show();assert.equal(call.hidden,false);
  showRingsideCall(call,{}, {...m,options:{mode:'training'}},0,0,true);
  assert.equal(call.hidden,true);
});

test('a local ring name remains plain text and cannot hijack the next match at the same tick',()=>{
  const {m,advance,call,show}=fixture();
  advance(81);show();
  const local={...m,players:[m.players[0],{...m.players[1],design:{name:'Local <Ace>'}}]};
  showRingsideCall(call,{dataset:{}},local,74,0,true);
  assert.equal(call.textContent,'Local <Ace> · Overpass · Drive! The house is on its feet!');
  show();
  assert.match(call.textContent,/Dale Damage/i);
});
