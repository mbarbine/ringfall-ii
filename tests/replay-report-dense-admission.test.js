// tests/replay-report-dense-admission.test.js
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {capturePlan,describeReplay,validReport,lifetime} from '../src/replay-report.js';
const now=1700000000000;
const shot={tick:256,angle:2,impact:256,start:220,end:353};
function report(){
  const meta=describeReplay({shot,clip:{},frame:{events:[{t:256,type:'strike',move:'punch',outcome:'hit',attacker:0,defender:1}],players:[{id:'chad'},{id:'dale'}],options:{venue:'dome',mode:'singles'},version:39},online:false,quality:'high',reduced:false,blood:true,deadline:now+1000},'human',now);
  return {...meta,tags:['fake'],note:'',rating:null,views:capturePlan(shot,true).map(v=>({...v,image:'data:image/jpeg;base64,/9j/'+ 'A'.repeat(200)+'/9k=',width:512,height:900,camera:Array(8).fill(1),landmarks:[Array(36).fill(0)]}))};
}
test('dense schema 1 and 2 reports retain exact contact and original deadline',()=>{
  const r=report();assert.equal(r.expires,now+1000);assert.equal(r.outcome,'hit');assert.equal(r.contacts[0].defender,1);assert.equal(validReport(r,now),true);
  const {lastEvent,...legacy}=r;assert.equal(validReport({...legacy,schema:1},now),true);
  assert.equal(validReport(r,now+1000),false);assert.equal(validReport({...r,expires:now+lifetime+1},now),false);
});
test('online evidence excludes landmarks; dense empty contacts remain legal',()=>{
  const r=report();r.online=true;assert.equal(validReport(r,now),false);
  for(const v of r.views)v.landmarks=[];r.contacts=[];assert.equal(validReport(r,now),true);
});
for(const [name,mutate] of [
  ['actor',r=>delete r.actors[0]],
  ['tag',r=>delete r.tags[0]],
  ['contact',r=>delete r.contacts[0]],
  ['primary view',r=>delete r.views[0]],
  ['all views',r=>r.views=Array(1)],
  ['camera component',r=>delete r.views[0].camera[0]],
  ['landmark row',r=>delete r.views[0].landmarks[0]],
  ['landmark coordinate',r=>delete r.views[0].landmarks[0][0]],
  ['inherited camera component',r=>{const a=r.views[0].camera;delete a[0];Object.setPrototypeOf(a,Object.assign(Object.create(Array.prototype),{0:1}));}]
])test(`reject missing own ${name} before serialization`,()=>{
  const r=report();mutate(r);assert.equal(validReport(r,now),false);
});
