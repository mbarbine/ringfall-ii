// tests/desk-anchor-navigation.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {installDeskNavigation} from '../src/desk-navigation.js';

function fixture({target='',download=false}={}) {
  const listeners=new Map(), nodes=new Map();
  const node=id=>{
    if(!nodes.has(id))nodes.set(id,{open:false,tagName:'DETAILS',addEventListener(){},removeEventListener(){},
      scrollIntoView(){this.scrolled=true;},querySelector(){return null;}});
    return nodes.get(id);
  };
  const document={getElementById:node,addEventListener:(type,fn)=>listeners.set(type,fn),removeEventListener:type=>listeners.delete(type)};
  const window={location:{origin:'https://frwf2.ja1.io',hash:''},addEventListener(){},removeEventListener(){}};
  installDeskNavigation({document,window,navigator:{onLine:true}});
  const link={getAttribute:name=>name==='href'?'#practice':name==='target'?target:null,hasAttribute:name=>name==='download'&&download};
  return {practice:node('practice'),click:overrides=>listeners.get('click')({target:{closest:()=>link},button:0,...overrides})};
}

test('ordinary primary and keyboard-style anchor activation reveal the target',()=>{
  for(const target of ['', '_self']){const f=fixture({target});f.click({});assert.equal(f.practice.open,true);}
});

test('modified and non-primary activations do not change the current desk',()=>{
  for(const overrides of [{ctrlKey:true},{metaKey:true},{shiftKey:true},{altKey:true},{button:1},{button:2}]){
    const f=fixture();f.click(overrides);assert.equal(f.practice.open,false,JSON.stringify(overrides));
  }
});

test('a prevented anchor activation must not reveal a panel',()=>{
  const f=fixture();f.click({defaultPrevented:true});assert.equal(f.practice.open,false);
});

test('new-context or download links must not reveal a panel in this document',()=>{
  for(const options of [{target:'_blank'},{target:'preview'},{download:true}]){
    const f=fixture(options);f.click({});assert.equal(f.practice.open,false,JSON.stringify(options));
  }
});
