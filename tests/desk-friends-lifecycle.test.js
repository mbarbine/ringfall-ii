// tests/desk-friends-lifecycle.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {installDeskNavigation} from '../src/desk-navigation.js';

class Element {
  constructor(tagName='DIV') {Object.assign(this,{tagName,open:false,value:'',textContent:'',listeners:new Map()});}
  addEventListener(type,fn){if(!this.listeners.has(type))this.listeners.set(type,new Set());this.listeners.get(type).add(fn);}
  removeEventListener(type,fn){this.listeners.get(type)?.delete(fn);}
  emit(type){for(const fn of [...(this.listeners.get(type)??[])])fn({target:this,preventDefault(){}});}
  showModal(){this.open=true;}
  close(){this.open=false;}
  querySelector(){return this.summary;}
  focus(){this.focused=true;}
  scrollIntoView(){}
}
function fixture(){
  const ids=['friends-panel','friends-status','friend-kind','friends-selection','play-friends','friends-close','friend-customize','friend-code','friend-host-form','friend-join-form','custom-match','offline-play'];
  const nodes=new Map(ids.map(id=>[id,new Element()]));
  const get=id=>nodes.get(id),document=new Element(),window=new Element(),calls=[];
  for(const id of ['custom-match','offline-play']){get(id).tagName='DETAILS';get(id).summary=new Element('SUMMARY');}
  document.getElementById=get;window.location={hash:'',origin:'https://frwf2.ja1.io'};
  const controller=installDeskNavigation({document,window,navigator:{onLine:true},roomKind:()=> 'online',
    describeSelection:kind=>kind,onHost:kind=>calls.push(['host',kind]),onJoin:code=>calls.push(['join',code]),
    onCustomize:kind=>calls.push(['customize',kind]),onRoomKind:kind=>calls.push(['prefetch',kind])});
  return {get,controller,calls};
}

test('a delayed customize action cannot change the mode after host admission',()=>{
  const {get,controller,calls}=fixture();controller.open();get('friend-host-form').emit('submit');
  get('friend-customize').emit('click');
  assert.deepEqual(calls,[['host','online']]);
  assert.equal(get('custom-match').open,false);
});

test('a delayed room-size change after dismissal cannot initiate a prefetch',()=>{
  const {get,controller,calls}=fixture();controller.open();get('friends-close').emit('click');
  get('friend-kind').value='online-tag';get('friend-kind').emit('change');
  assert.deepEqual(calls,[]);
  controller.open();get('friend-kind').value='online-tag';get('friend-kind').emit('change');
  assert.deepEqual(calls,[['prefetch','online-tag']]);
});

test('duplicate open preserves the selected size and invitation feedback',()=>{
  const {get,controller,calls}=fixture();controller.open();get('friend-kind').value='online-tag';get('friend-kind').emit('change');
  get('friends-status').textContent='Paste a full code';controller.open();
  assert.equal(get('friend-kind').value,'online-tag');assert.equal(get('friends-status').textContent,'Paste a full code');
  get('friend-customize').emit('click');assert.deepEqual(calls,[['prefetch','online-tag'],['customize','online-tag']]);
});

test('disposal closes an owned dialog and invalidates retained controller handles',()=>{
  const {get,controller,calls}=fixture();controller.open();controller.dispose();controller.dispose();
  assert.equal(get('friends-panel').open,false);
  controller.open();assert.equal(controller.reveal('custom-match'),false);
  get('friend-host-form').emit('submit');assert.equal(get('friends-panel').open,false);assert.deepEqual(calls,[]);
});
