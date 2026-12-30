// Optional replay on the presentation rigs. Both controller paths and
// the authority digests are rebuilt before any observed packet is used.
import {isDeepStrictEqual} from 'node:util';
import {Vector3} from 'three';
import {poseCard} from '../../src/ensemble.js';
import {throwStage} from '../../src/performance.js';
import {supportGrip} from '../../src/grip-fit.js';
import {preload,fittedActor} from '../grip-continuity.mjs';
import {rigSample,articulationFrom} from '../standing-strike-audit.mjs';
import {skinDistance} from './routes-fit.mjs';
import {digestFile} from '../dockyard/workspace.mjs';
import art from '../../src/data/visuals.json' with {type:'json'};
import {sceneryCard} from './scenery-approach.mjs';
import {replayScenery} from './scenery-drive.mjs';
import {sceneryMesh,skinToFixture} from './scenery-mesh.mjs';

const mm=n=>Math.round(n*1000);
const point=bone=>bone.getWorldPosition(new Vector3());
function body(actor){
  const joints=Object.entries(rigSample(actor));
  if(joints.some(([,p])=>!p.every(Number.isFinite)))throw Error('Nonfinite posed joint.');
  return Object.fromEntries(joints.map(([joint,p])=>[joint,p.map(mm)]));
}
function support(a,b,f){
  if(f.mode!=='throw'||f.rear||f.rack)return;
  const stage=throwStage(f);
  if(stage<.32||stage>.49)return;
  const target=new Vector3(),samples=[];
  for(let i=0;i<2;i++)if(supportGrip(target,a,b,f,i))
    samples.push(mm(target.distanceTo(point(a.contacts[i].arm.tip))));
  if(samples.length)return samples;
}
function boots(a,b,e){
  if(!['side_kick','split_boot_kick'].includes(e.move)||!['hit','block'].includes(e.outcome))return [];
  const lead=a.strikeSide<0?'left':'right',other=lead==='left'?'right':'left';
  const to=e.outcome==='block'?other+'Hand':'chest';
  // Split Decision delivers both boots to the same target plane.
  return (e.move==='split_boot_kick'?[lead,other]:[lead]).map(side=>{
    const from=side+'Foot',skin=skinDistance(a,b,{from,to});
    const jointGapM=point(a.bones[from]).distanceTo(point(b.bones[to]));
    return {from,to,jointGapM,skin};
  });
}

export async function fitScenery(card,run,audit){
  if(!isDeepStrictEqual(card,sceneryCard(card.id,card.seat)))throw Error('Changed fitted scenery card.');
  const early=run.reply==='carry-escape'&&run.carry;
  const source=audit.contact,conditional=audit.conditionalTick;
  if(run.hold||!source||!run.reply&&!conditional||!early&&(!audit.start?.selected||!audit.start?.authorized)){
    const authority=replayScenery(card,run);
    return {authority,skipped:'no-matched-surface-or-reply'};
  }
  const ids=card.opts.ids,seat=card.seat,models=[];
  for(const id of ids){
    const path=art.fighters[id].model;
    models.push({id,path,sha256:await digestFile('public'+path)});
  }
  await preload(ids);
  const item=await sceneryMesh(card.piece),actors=[];
  const first=Math.max(0,run.path.at(-1).tick-4),at=conditional??source.tick;
  const frames=[],measurements=[];
  let contact,transition;
  function observe(m){
    if(m.tick<first)return;
    if(m.players.some((f,i)=>f.id!==ids[i]))throw Error('Changed fitted scenery pair.');
    poseCard(actors,m);
    actors.forEach(a=>a.root.updateMatrixWorld(true));
    const owner=actors[seat],receiver=actors[1-seat];
    const geometry=item.draw(m,actors);
    frames.push({tick:m.tick,modes:m.players.map(f=>f.mode),bodies:actors.map(body),geometry,
      support:support(owner,receiver,m.players[seat])});
    if(m.tick===source.tick){
      const e=m.events.find(e=>e.t===source.tick&&e.n===source.n);
      if(!e||(e.outcome??e.type)!==source.outcome)throw Error('Missing fitted source or defense.');
      contact={serial:e.n,tick:m.tick,move:e.move??null,outcome:source.outcome,boots:boots(owner,receiver,e)};
    }
    if(m.tick===conditional){
      const e=m.events.find(e=>e.t===m.tick&&e.moveId===card.id&&e.prop===card.piece&&
        e.slot===seat&&e.target===1-seat);
      if(!e)throw Error('Missing fitted scenery transition.');
      transition={serial:e.n,tick:m.tick,type:e.type,moveId:e.moveId,piece:e.prop};
    }
    if(Math.abs(m.tick-at)<=1||m.tick===source.tick){
      const skin=skinToFixture(receiver,item.group);
      if(!skin&&geometry.roots.length)throw Error('Visible fixture has no usable surface.');
      measurements.push({tick:m.tick,skin,debris:geometry.debris});
    }
  }
  try{
    for(const id of ids)actors.push(fittedActor(id));
    const authority=replayScenery(card,run,observe);
    if(!contact||!run.reply&&!transition||frames.length!==run.ticks-first+1||
       frames.some((r,i)=>r.tick!==first+i)||!measurements.some(r=>r.tick===at))
      throw Error('Incomplete fitted scenery replay.');
    const motion=(slot,from,to)=>{
      const series=frames.filter(r=>r.tick>=from&&r.tick<=to).map(r=>r.bodies[slot]);
      return series.length<2?null:articulationFrom(series[0],series.slice(1));
    };
    const attackMm=motion(seat,first,contact.tick);
    const responseMm=motion(1-seat,contact.tick-1,contact.tick+12);
    const hands=frames.flatMap(f=>f.support??[]),event=measurements.find(r=>r.tick===at);
    const issues=[];
    if(!(attackMm>1)||!(responseMm>1))issues.push('inspect-articulation');
    if(contact.boots.some(p=>!(p.jointGapM<=.45)))issues.push('inspect-source-joint');
    if(contact.boots.some(p=>!p.skin||!(p.skin.gapM<=.1)))issues.push('inspect-source-skin');
    if(transition&&!event.skin)issues.push('surface-replaced');
    else if(transition&&event.skin.gapM>.1)issues.push('inspect-fixture-gap');
    return {authority,scope:early?'pre-release':run.reply?'defense':'conditional',
      models,item:item.asset,first,at,contact,transition,measurements,attackMm,responseMm,
      supportSamples:hands.length,maxSupportMm:hands.length?Math.max(...hands):null,
      units:'Body samples and support in mm. Matrices, skin and joint distances in m.',frames,issues};
  }finally{
    for(const actor of actors)actor.release();
    item.dispose();
  }
}
