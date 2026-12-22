// tests/ground-control-preview.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createMatch,step,enableOpenRulesExhibition,stepOpenRulesExhibition} from '../src/simulation.js';
import {attachCalls,callChoices} from '../src/call-pad.js';
import {guidance} from '../src/controls.js';
import {groundRow} from '../src/ground-control-preview.js';
import {previewMatEntry} from '../src/mat-exchange.js';
import {callPanel} from './call-pad-fixture.js';
import {venues} from '../src/league.js';

function fixture(seat,stamina=100,open=false){
  const ids=seat?['dale','chad']:['chad','dale'];
  const m=createMatch({rules:39,mode:'singles',venue:'dome',seed:17,ids});
  if(open)enableOpenRulesExhibition(m);
  const f=m.players[seat],p=m.players[1-seat];
  Object.assign(f,{x:0,z:-1.35,angle:0,stamina});
  Object.assign(p,{x:0,z:.55,mode:'down',age:30,duration:180,landed:true,angle:0});
  const input={keys:{},aim:{x:0,z:0,guard:false}},root=callPanel(true);
  const render=attachCalls(root,input);
  const tip=()=>guidance(m,f,input.keys,input.aim,p);
  const choices=()=>callChoices(m,f,p,tip(),input.aim.guard,null,false,open);
  const paint=()=>render(m,f,p,tip(),null,false,false,open);
  const row=()=>groundRow(m,f,p,input.aim,open);
  const play=(cmd={},reply={})=>(open?stepOpenRulesExhibition:step)(m,{[seat]:cmd,[1-seat]:reply});
  return {m,f,p,input,root,tip,choices,paint,row,play};
}

const drops=[['elbow_drop',13],['leg_drop',15],['head_plunge',18],['mount',14]];
for(const seat of [0,1]){
  test('P'+(seat+1)+' retains numbered slots and pays once for the advertised mat entry',()=>{
    for(const stamina of [12,13,14,15,17,18]){
      for(const [i,[id,cost]] of drops.entries()){
        const {m,f,p,input,root,paint,play}=fixture(seat,stamina);
        const before=structuredClone(m);
        paint();
        const cmd=input.resolveCall('call'+(i+1));
        assert.equal(root.buttons[i].disabled,stamina<cost,id);
        assert.equal(!!cmd,stamina>=cost,id);
        assert.deepEqual(m,before);
        if(!cmd){
          assert.match(root.buttons[i].title,new RegExp('Needs '+cost+' stamina'));
          continue;
        }
        play({...cmd,pressId:1});
        assert.deepEqual([f.mode,f.action,p.mode],['mat',id,'grounded']);
        assert.equal(f.stamina,stamina-cost);
        assert.equal(p.matPlay,f.matPlay);
      }
    }
  });

  test('P'+(seat+1)+' invalidates stale presses and retains clear landings beside the ropes',()=>{
    const {f,p,input,root,paint,tip,row,play,m}=fixture(seat);
    paint();
    assert.ok(input.resolveCall('call3'));
    f.stamina=12;
    assert.equal(input.resolveCall('call3'),undefined);
    assert.deepEqual([tip().punch,tip().kick,tip().cue],['Punch','Kick','Grab hair']);
    assert.deepEqual(row(),['—','—','—','Hair drag','—']);
    f.stamina=100;
    f.z=-3.86;p.z=-3.37;
    assert.equal(input.resolveCall('call1'),undefined);
    assert.equal(input.resolveCall('call4'),undefined);
    paint();
    assert.deepEqual(root.buttons.map(b=>b.disabled),[true,false,false,true]);
    assert.doesNotMatch(tip().cue,/elbow|mount|hair/i);
    assert.equal(row()[1],'—');
    play(input.resolveCall('call2'));
    for(let i=0;i<80;i++)play();
    assert.deepEqual(m.events.filter(e=>e.outcome==='hit').map(e=>e.move),['leg_drop']);
  });

  test('P'+(seat+1)+' distinguishes the guarded rise, plain drag and Gear lift range',()=>{
    const {m,f,p,input,paint,root,tip,row,play}=fixture(seat,23);
    input.aim.guard=true;
    assert.equal(f.guard,false);
    assert.deepEqual([tip().punch,tip().kick],['Mount','Plunge']);
    assert.match(tip().cue,/stand behind/);
    assert.equal(row()[3],'Stand behind');
    const before=structuredClone(m);
    assert.ok(previewMatEntry(m,f,p,{act:'grapple',...input.aim}).rise);
    paint();
    assert.deepEqual(m,before);
    assert.equal(root.buttons[1].disabled,true);
    assert.equal(input.resolveCall('call2'),undefined);
    assert.equal(row()[2],'—');
    f.z=-.80;
    paint();
    assert.equal(row()[2],'Lift bomb');
    assert.equal(input.resolveCall('call2').act,'prop');
    f.z=-1.35;
    assert.equal(input.resolveCall('call2'),undefined);
    play(input.resolveCall('call1'));
    assert.equal(f.action,'hair_drag');
    assert.equal(f.matPlay.rise,undefined);
    assert.equal(f.stamina,11);
  });

  test('P'+(seat+1)+' rechecks apron alignment and hides the stale pull',()=>{
    const {m,f,p,input,paint,row}=fixture(seat);
    Object.assign(f,{z:venues.dome.z+.5,outside:true,angle:Math.PI});
    p.z=venues.dome.z-.55;
    paint();
    assert.equal(row()[3],'Pull out');
    assert.equal(input.resolveCall('call1').act,'grapple');
    p.angle=Math.PI;
    assert.equal(row()[3],'—');
    assert.equal(input.resolveCall('call1'),undefined);
    assert.equal(m.tick,0);
  });

  test('P'+(seat+1)+' keeps Open Rules landing checks separate from the standard bank',()=>{
    for(const [i,id] of ['standing_stomp','knee_drop','seated_kick','rolling_elbow'].entries()){
      const {f,input,paint,play,choices,row}=fixture(seat,100,true);
      assert.equal(row()[2],'Stomp');
      const option=choices()[i];
      assert.equal(option.id,id);
      paint();
      play(input.resolveCall('call'+(i+1)));
      assert.deepEqual([f.mode,f.action],['mat',id]);
    }
  });
}
