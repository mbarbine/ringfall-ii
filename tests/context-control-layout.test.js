// tests/context-control-layout.test.js
// tests/context-control-layout.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {attachContextLayout,scoreRowTop} from '../src/context-control-layout.js';
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-10,`${actual} != ${expected}`);

test('only a one-line call fitting the real singles scoreboard can reclaim the upper strip',()=>{
  const left={right:191,top:65},right={left:653,top:65};
  const hit={left:222,right:398},name={left:402,right:622};
  const place=(r=[left,right],labels=[hit,name],h=20,clock=52,next=87)=>
    scoreRowTop(r,labels,h,clock,next);
  assert.equal(place(),65);
  assert.equal(place([{...left,top:65.5},right],undefined,19.90625,52,86.5),66);
  assert.equal(place([left,{...right,top:65.1}]),66);
  assert.equal(place([left,right,right]),null);
  assert.equal(place([left,{left:626,top:65}]),null);
  assert.equal(place(undefined,[{left:195,right:398},name]),null);
  assert.equal(place(undefined,[],20),null);
  assert.equal(place(undefined,undefined,42),null);
  assert.equal(place(undefined,undefined,20,69),null);
  assert.equal(place(undefined,undefined,20,59,84),null);
});

function fixture(){
  let reads=0,nextFrame=1;
  const frames=new Map(),events=new Map(),mutations=[],resizes=[],nodes=new Map(),published=[];
  const rect=(left,top,width,height)=>({left,top,width,height,right:left+width,bottom:top+height});
  const media={matches:false,addEventListener:(key,fn)=>events.set('media-'+key,fn),
    removeEventListener:key=>events.delete('media-'+key)};
  class Node{
    constructor(id,box,parent=null){
      this.id=id;this.box=box;this.parent=parent;this.hidden=false;this.visibility='visible';
      this.attrs=new Map();this.classes=new Set();this.textContent=id;
      this.classList={contains:value=>this.classes.has(value)};
      this.style={values:new Map(),getPropertyValue:key=>this.style.values.get(key)??'',
        setProperty:(key,value)=>this.style.values.set(key,value),removeProperty:key=>this.style.values.delete(key)};
      nodes.set(id,this);
    }
    getAttribute(name){return name==='class'?[...this.classes].join(' '):name==='hidden'?(this.hidden?'':null):this.attrs.get(name)??null;}
    getClientRects(){reads++;for(let p=this;p;p=p.parent)if(p.hidden)return [];return this.box.width&&this.box.height?[this.box]:[];}
    getBoundingClientRect(){reads++;return this.box;}
    closest(selector){const ids=selector.split(',').map(s=>s.slice(1));for(let p=this;p;p=p.parent)if(ids.includes(p.id))return p;return null;}
  }
  class MutationObserver{
    constructor(callback){this.callback=callback;this.registrations=new Map();mutations.push(this);}
    observe(node,options){this.registrations.set(node,options);}
    disconnect(){this.registrations.clear();}
  }
  class ResizeObserver{
    constructor(callback){this.callback=callback;this.nodes=new Set();resizes.push(this);}
    observe(node){this.nodes.add(node);}
    disconnect(){this.nodes.clear();}
  }
  const view={matchMedia:()=>media,MutationObserver,ResizeObserver,
    getComputedStyle:node=>{reads++;return {display:node.hidden?'none':'block',visibility:node.visibility};},
    requestAnimationFrame:fn=>{const id=nextFrame++;frames.set(id,fn);return id;},
    cancelAnimationFrame:id=>frames.delete(id),
    addEventListener:(key,fn)=>events.set(key,fn),removeEventListener:key=>events.delete(key)};
  const root=new Node('game',rect(0,0,1280,800));root.ownerDocument={defaultView:view};
  for(const id of ['arena','fighters-hud','clock','gym-bar','moves-tray','calls','director','more-moves','pause',
    'rough','coach','stick','buttons','hardline','match-meter','intro','replay-strip','overlay'])
    new Node(id,rect(0,0,0,0),root);
  nodes.get('arena').box=rect(0,0,1280,800);
  for(const id of ['gym-bar','moves-tray','intro','replay-strip','overlay'])nodes.get(id).hidden=true;
  nodes.get('coach').textContent='';
  const one=new Node('call-one',rect(370,645,116,44),nodes.get('calls'));
  const two=new Node('call-two',rect(491,645,116,44),nodes.get('calls'));
  const primary=new Node('primary',rect(1040,680,73,50),nodes.get('buttons'));
  const controls=[one,two,primary,nodes.get('stick'),nodes.get('coach'),nodes.get('pause')];
  root.querySelector=selector=>nodes.get(selector==='.clock'?'clock':selector==='.buttons'?'buttons':selector.slice(1))??null;
  root.querySelectorAll=()=>controls;
  const notify=(node,name,oldValue)=>{
    for(const observer of mutations){
      for(const [target,options] of observer.registrations){
        let inside=node===target;
        if(options.subtree)for(let p=node.parent;p;p=p.parent)if(p===target)inside=true;
        if(inside&&options.attributes&&options.attributeFilter?.includes(name)){
          observer.callback([{type:'attributes',target:node,attributeName:name,oldValue}]);break;
        }
      }
    }
  };
  const attr=(id,name,value)=>{
    const node=nodes.get(id),oldValue=node.getAttribute(name);
    if(name==='hidden')node.hidden=!!value;
    else if(name==='class')node.classes=new Set(value?value.split(' '):[]);
    else if(value==null)node.attrs.delete(name);else node.attrs.set(name,value);
    notify(node,name,oldValue);
  };
  const text=(id,value,type='childList')=>{
    const node=nodes.get(id);node.textContent=value;
    for(const observer of mutations)for(const [target,options] of observer.registrations){
      if(target===node&&options[type]&&(type!=='characterData'||options.subtree)){
        observer.callback([{type,target:type==='characterData'?{parent:node}:node}]);break;
      }
    }
  };
  const flush=()=>{const callbacks=[...frames.values()];frames.clear();for(const fn of callbacks)fn();};
  const settle=()=>{for(let n=0;frames.size&&n<10;n++)flush();assert.equal(frames.size,0,'observer must settle');};
  const resize=id=>{for(const observer of resizes)if(observer.nodes.has(nodes.get(id)))observer.callback([]);};
  return {root,nodes,media,events,published,attr,text,flush,settle,resize,rect,
    start:()=>attachContextLayout(root,value=>published.push(value)),
    get reads(){return reads;},get pending(){return frames.size;},get current(){return published.at(-1);}};
}

test('a hidden intro cache is refreshed when visibility changes without a size change',()=>{
  const f=fixture();f.nodes.get('intro').hidden=false;const dispose=f.start();f.settle();
  assert.equal(f.current,null);
  f.attr('intro','hidden',false); // An unchanged attribute must not schedule work.
  assert.equal(f.pending,0);
  f.attr('intro','hidden',true);assert.equal(f.pending,1);f.settle();
  assert.equal(f.current,.5925);dispose();
});

test('ordinary frames and non-layout button classes do not trigger layout reads',()=>{
  const f=fixture(),dispose=f.start();f.settle();const reads=f.reads;
  for(let i=0;i<120;i++)f.flush();
  assert.equal(f.reads,reads);
  f.attr('call-one','class','pressed-edge');f.flush();assert.equal(f.reads,reads);
  f.attr('game','data-floor','down');f.settle();const afterState=f.reads;
  for(let i=0;i<60;i++)f.attr('game','data-floor','down');
  f.flush();assert.equal(f.reads,afterState,'redundant HUD state writes must not poll layout');
  f.resize('arena');f.resize('game');f.events.get('resize')();assert.equal(f.pending,1);
  f.settle();assert.ok(f.reads>reads);assert.equal(f.current,.5925);dispose();
});

test('empty and class-hidden coach changes release space even with an identical saved box',()=>{
  const f=fixture(),dispose=f.start();f.settle();
  const coach=f.nodes.get('coach');coach.box=f.rect(350,610,450,32);
  f.text('coach','Wait for recovery');f.settle();near(f.current,.505);
  coach.visibility='hidden';f.attr('coach','class','context-hidden');f.settle();assert.equal(f.current,.5925);
  coach.visibility='visible';f.attr('coach','class','');f.settle();near(f.current,.505);
  f.text('coach','');assert.equal(f.pending,1);f.settle();assert.equal(f.current,.5925);
  dispose();
});

test('coach text changes reserve only empty/nonempty transitions without polling or resize',()=>{
  const f=fixture(),coach=f.nodes.get('coach');coach.box=f.rect(350,610,450,32);
  coach.textContent='Wait for recovery';const dispose=f.start();f.settle();near(f.current,.505);
  const reads=f.reads;
  for(let i=0;i<60;i++)f.text('coach','Recovery cue '+i,i%2?'characterData':'childList');
  f.flush();assert.equal(f.pending,0);assert.equal(f.reads,reads);
  f.text('coach',' \n ','characterData');assert.equal(f.pending,1);
  f.text('coach','\t');assert.equal(f.pending,1);f.settle();assert.equal(f.current,.5925);
  f.text('coach','Counter the next kick','characterData');assert.equal(f.pending,1);
  f.settle();near(f.current,.505);
  dispose();const stopped=f.reads;f.text('coach','');f.flush();
  assert.equal(f.pending,0);assert.equal(f.reads,stopped);
});

test('hidden and empty contextual rows release their reservation without polling',()=>{
  const f=fixture(),dispose=f.start();f.settle();
  f.attr('call-one','hidden',true);f.attr('call-two','hidden',true);f.settle();
  near(f.current,.68);
  f.attr('primary','hidden',true);f.settle();assert.equal(f.current,null);
  f.attr('call-one','hidden',false);f.nodes.get('call-one').visibility='hidden';
  f.attr('call-one','data-floor-alias','');f.settle();assert.equal(f.current,null);
  f.nodes.get('call-one').visibility='visible';f.attr('call-one','data-floor-alias',null);f.settle();
  assert.equal(f.current,.5925);dispose();
});

test('overlay, highlight, clean-feed and rematch visibility cannot retain stale bands',()=>{
  const f=fixture(),dispose=f.start();f.settle();
  for(const id of ['overlay','replay-strip','intro']){
    f.attr(id,'hidden',false);f.settle();assert.equal(f.current,null,id);
    f.attr(id,'hidden',true);f.settle();assert.equal(f.current,.5925,id);
  }
  f.attr('game','class','clean-feed');f.settle();assert.equal(f.current,null);
  f.attr('game','class','');f.settle();assert.equal(f.current,.5925);
  f.attr('game','hidden',true);f.settle();assert.equal(f.current,null);
  f.attr('game','hidden',false);f.settle();assert.equal(f.current,.5925);dispose();
});

test('viewport and expanded-layout changes remeasure canvas-relative bounds once',()=>{
  const f=fixture(),dispose=f.start();f.settle();
  f.nodes.get('arena').box=f.rect(100,50,1280,600);
  for(const id of ['call-one','call-two'])f.nodes.get(id).box=f.rect(370,495,116,44);
  f.nodes.get('primary').box=f.rect(1040,550,73,50);
  f.resize('arena');f.settle();assert.ok(Math.abs(f.current-(2*437/600-1))<1e-10);
  for(const id of ['call-one','call-two'])f.nodes.get(id).box=f.rect(370,455,116,44);
  f.attr('game','class','expanded');f.settle();assert.ok(Math.abs(f.current-(2*397/600-1))<1e-10);
  dispose();
});

test('compact CSS writes settle before measurement and the pad below canvas reserves nothing',()=>{
  const f=fixture();f.media.matches=true;
  f.root.box=f.rect(0,0,390,844);f.nodes.get('arena').box=f.rect(0,0,390,660);
  f.nodes.get('primary').box=f.rect(180,700,200,130);
  const dispose=f.start();f.flush();assert.equal(f.published.length,0,'CSS writes schedule a later read');
  f.settle();assert.equal(f.current,null,'top-anchored calls and the pad below canvas do not form a lower band');
  const reads=f.reads;for(let i=0;i<60;i++)f.flush();assert.equal(f.reads,reads);
  dispose();f.resize('arena');f.events.get('resize')?.();f.flush();assert.equal(f.reads,reads);
});
