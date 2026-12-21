// tools/rope-sequence.js
import {floorStrikePolicy} from '../src/strike-context.js';
import {rearSequence} from './rear-sequence.js';
const run={act:'grapple',run:true,x:1,z:0};
export const ropeScenes=[
 ['Return • early Kick',{reply:121}],
 ['Return • close Punch',{reply:130,act:'punch',slot:1}],
 ['Return • guarded',{reply:121,block:true}],
 ['Return • no input',{}],
 ['Corner • splash',{corner:true}],
 ['Corner • check',{corner:true,check:144}],
 ['Corner • slip',{corner:true,slip:175}],
 ['Corner • kick',{corner:true,attack:'kick',slot:1,ids:['wrecking_ball','chelsea']}],
 ['Return • cancelled',{reply:121,cancel:123}],
 ['Return • exhausted',{reply:130,empty:true}],
 ['Short side • rebound',{reply:93,direction:{x:0,z:1}}],
 ['Rear • corner smash',{corner:true,rear:true,press:130}]
];
export function ropeSequence(opts={}){
 const {reply,act='kick',slot=0,ids,block,corner,check,slip,empty,cancel,attack='punch',press=112,
   rear,commands,defend,direction={x:1,z:0},observe,policy,limit,at=30}=opts;
 const sequence={1:'grapple',[at]:corner?{act:'corner',...direction}:{...run,...direction}},guards={};
 if(rear)sequence[25]='dodge';
 if(corner&&press)sequence[press]=attack;
 if(check)sequence[check]='dodge';
 if(reply)guards[reply]={act};
 if(cancel)guards[cancel]={guard:true};
 if(slip)guards[slip]={act:'dodge'};
 if(block)for(let t=reply-6;t<reply+42;t++)sequence[t]={guard:true};
 Object.assign(sequence,commands);Object.assign(guards,defend);
 const events=[];
 let ownerHP,targetHP,launch,peak=0;
 const r=rearSequence(corner?'corner_smash':'whip',{slot,ids,sequence,guards,policy,limit,strikeContact:opts.live?floorStrikePolicy:undefined,exhaust:false,observe(m,b,a){
  if(empty&&m.tick===reply-1)b.stamina=0;
  ownerHP=a.hp;targetHP=b.hp;
  if(b.action==='rebound'&&!launch)launch={tick:m.tick,press:b.actionPressId,instance:b.actionInstance};
  if(b.mode==='whipped'&&b.whip?.returning)peak=Math.max(peak,b.speed);
  for(const e of m.events)if(e.t===m.tick)events.push({tick:m.tick,type:e.type,move:e.move??null,slot:e.slot,
   outcome:e.outcome??e.contact?.outcome??null,surface:e.contact?.surface??null,loss:e.loss??0});
  observe?.(m,b,a);
 }});
 return {ids:r.ids,slot,events,done:r.done,launch,peak,ownerLoss:+(100-ownerHP).toFixed(3),
   targetLoss:+(100-targetHP).toFixed(3),owner:r.receipts,target:r.defense};
}
