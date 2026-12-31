import test from 'node:test';
import assert from 'node:assert/strict';
import {verifyContext,verifyKeyboardContext} from '../tools/renaissance/routes-context-drive.mjs';
import {contextIds} from '../tools/renaissance/routes-context-cards.mjs';
import {contextChord,contextDelivery} from '../tools/renaissance/context-play-plan.mjs';
import {contextRequest,compareContextPlay} from '../tools/renaissance/context-play-evidence.mjs';
import {contextPlaySummary,planContextPair} from '../tools/renaissance/context-play-job.mjs';
import {sealPlay} from '../tools/renaissance/standing-play-evidence.mjs';
import {withPlayBrowser} from '../tools/renaissance/standing-play-run.mjs';

test('default keyboard and fallback keys cannot silently replace analog or unmapped inputs',()=>{
  assert.deepEqual(contextChord({act:'slam',guard:true,x:-1}),['KeyA','KeyI','KeyN']);
  assert.deepEqual(contextChord({act:'throw',run:true,z:1}),['KeyS','ShiftLeft','KeyY']);
  assert.deepEqual(contextChord({act:'jump'}),['Space']);
  assert.equal(contextChord({act:'unknown'}),null);
  assert.equal(contextChord({act:'kick',z:-.9}),null);
  assert.equal(planContextPair('aerial',0).held,'analog-or-unmapped');
  assert.equal(planContextPair('finisher',0).held,'comparison');
  assert.equal(planContextPair('env_bin_slam',0).held,'arranged-origin');
  assert.throws(()=>planContextPair('unlisted',0),/non-standing/);
});

test('the paired camera schedule and commands follow the real Dockyard start and early reversal',()=>{
  for(const seat of [0,1]){
    const {sample,plans}=planContextPair('dockyard_powerslam',seat);
    const [main,reply]=plans;
    assert.equal(main.start,69);
    assert.equal(main.at,116);
    assert.equal(main.next,286);
    assert.deepEqual(main.shots.map(s=>s.tick),[41,44,69,82,90,101,116,119,284,286]);
    assert.equal(reply.reply,'grip-counter');
    assert.equal(reply.at,51);
    assert.equal(reply.actual.event.type,'reversal');
    assert.equal(sample.analysis.defense.contact.outcome,'reversal');
    assert.deepEqual(main.states.slice(0,50),reply.states.slice(0,50));
    assert.notEqual(main.states[50],reply.states[50]);
    const down=p=>contextDelivery(p.strokes).edges.filter(e=>e.type==='keydown');
    assert.ok(down(main).some(e=>e.tick===68&&e.code==='KeyN'&&e.slot===seat));
    assert.ok(down(reply).some(e=>e.tick===50&&e.code==='KeyL'&&e.slot===1-seat));
    assert.ok(!down(reply).some(e=>e.code==='KeyN'));
    assert.throws(()=>contextRequest(sample.card,{...main,seat:1-seat}),/forecast/);
    assert.throws(()=>compareContextPlay(sample,plans,[]),/Incomplete/);
  }
});

test('extended routes earn a new native result before any keyboard or pointer observation',()=>{
  for(const [id,seat] of [['aerial',0],['runway_kick',0],['runway_kick',1],['env_chair_sweep',1],['pull_out',1]]){
    const {sample,originalHold,plans}=planContextPair(id,seat,true);
    assert.equal(originalHold,'analog-or-unmapped');
    assert.equal(planContextPair(id,seat).held,originalHold);
    assert.deepEqual(sample.analysis.issues,[]);
    assert.equal(sample.analysis.main.contact.move,id);
    const {card,clean,reply}=sample;
    assert.equal(clean.controls,'keyboard-v1');
    assert.throws(()=>verifyContext(card,clean),/Changed/);
    assert.equal(verifyKeyboardContext(card,clean),clean.authority);
    assert.equal(verifyKeyboardContext(card,reply),reply.authority);
    const changed=structuredClone(clean);
    changed.tape[0].packet[seat].z=.21;
    assert.throws(()=>verifyKeyboardContext(card,changed),/Changed/);
    assert.equal(plans.length,2);
    const pointer=id==='runway_kick';
    for(const p of plans){
      const down=contextDelivery(p.strokes).edges.filter(e=>e.type==='pointerdown');
      assert.equal(contextRequest(card,p).pointer,pointer);
      assert.deepEqual(down.map(e=>e.code),pointer?[seat?-1:1]:[]);
    }
    if(id==='env_chair_sweep')assert.equal(clean.before.custody,'chair');
  }
  assert.equal(planContextPair('env_chair_sweep',0,true).originalHold,undefined);
  assert.equal(planContextPair('env_bin_slam',0,true).held,'arranged-origin');
  assert.equal(planContextPair('finisher',1,true).held,'comparison');
});

test('a separate miss, an absent role and a single seat cannot fill in a paired result',()=>{
  const miss=planContextPair('grapple_miss',1);
  assert.equal(miss.plans.length,1);
  const rows=contextIds.flatMap(id=>[0,1].map(seat=>({id,seat,status:'held',rows:[]})));
  const branch={crossEngine:{identical:true}};
  Object.assign(rows[0],{prefix:true,status:'observed',rows:[branch,branch]});
  Object.assign(rows[1],{prefix:true,status:'observed',rows:[branch]});
  const summary=contextPlaySummary({},rows);
  assert.equal(summary.observedPairs,1);
  assert.equal(summary.bothSeats,0);
  assert.equal(summary.unplanned,rows.length-2);
  assert.throws(()=>contextPlaySummary({},rows.slice(1)),/Incomplete/);
});

test('trusted keys, reversal and paired WebGL recovery on the actual submitted frames',
  {skip:process.env.FRWF_CONTEXT_PLAY_BROWSER!=='1',timeout:360000},async()=>{
    await withPlayBrowser(async collect=>{
      const {sample,plans}=planContextPair('dockyard_powerslam',0),receipts=[];
      for(const p of plans){
        const receipt=sealPlay(await collect(contextRequest(sample.card,p),p));
        receipts.push(JSON.parse(JSON.stringify(receipt)));
      }
      const result=compareContextPlay(sample,plans,receipts);
      assert.equal(result.status,'observed',JSON.stringify(result));
      assert.equal(result.rows[0].early,false);
      assert.equal(result.rows[1].early,true);
      assert.ok(result.rows[0].supportSamples>0);
      assert.equal(result.rows[0].surface.status,'observed',JSON.stringify(result.rows[0].surface));
      assert.equal(result.rows[1].surface.status,'denied');
      for(const alter of [
        r=>r.lift=null,r=>r.lift.patches.reverse(),r=>r.lift.patches[0][0].tick--,
        r=>r.contact.landing.samples.pop(),r=>r.contact.landing.floor=-.67
      ]){
        const copy=structuredClone(receipts);
        alter(copy[0]);
        assert.equal(compareContextPlay(sample,plans,copy).rows[0].surface.status,'held');
      }
      for(const alter of [
        r=>r.opening.state='other',r=>r.events[0].trusted=false,r=>r.inputs.pop(),
        r=>r.contact.event.n++,r=>r.contact.hp[0]--,r=>r.frames.pop(),
        r=>r.frames.at(-2).modes[1]='attack',r=>r.shots[0].jpeg='changed',r=>r.decisions[0]='other',
        r=>r.tape.at(-1).value.raw[0].act=null,r=>r.replayed[0]='other']){
        const copy=structuredClone(receipts);
        alter(copy[0]);
        assert.equal(compareContextPlay(sample,plans,copy).status,'held');
      }
    });
  });

test('choosing a seat hands Space to the arena for a trusted Jump from the corner',
  {skip:process.env.FRWF_CONTEXT_PLAY_BROWSER!=='1',timeout:240000},async()=>{
    await withPlayBrowser(async collect=>{
      for(const seat of [0,1]){
        const {sample,plans}=planContextPair('aerial',seat,true);
        const p=plans[0],r=await collect(contextRequest(sample.card,p),p);
        const jump=p.tape.find(e=>e.value.raw[seat].act==='jump');
        assert.ok(jump);
        const presses=r.inputs.filter(e=>e.act==='jump');
        assert.deepEqual(presses.map(e=>[e.slot,e.tick,e.pressId,e.status]),
          ['captured','dispatched'].map(status=>[seat,jump.tick-1,jump.value.raw[seat].pressId,status]));
        assert.ok(r.events.some(e=>e.trusted&&e.code==='Space'&&e.type==='keydown'&&
          e.tick===jump.tick-1&&e.slot===seat&&e.at===presses[0].at));
        assert.deepEqual(r.tape,p.tape);
        const first=r.frames.find(f=>f.tick===p.start);
        assert.equal(first.action,'aerial');
        assert.equal(first.pressId,jump.value.raw[seat].pressId);
      }
    });
  });
