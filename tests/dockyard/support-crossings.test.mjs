import {test} from "node:test";
import assert from "node:assert/strict";
import {BoxGeometry,Triangle,Vector3} from "three";
import {gripWitnesses,supportQuery} from "../../tools/dockyard/surface.mjs";

function skin(size){
  const g=new BoxGeometry(size,size,size);
  const input=g.getAttribute("position");
  const v=Array.from({length:input.count},(_,i)=>new Vector3().fromBufferAttribute(input,i));
  const points=v.map(p=>p.clone());
  const indices=new Uint16Array(g.index.array);
  g.dispose();
  return {indices,vertex:i=>points[i],move(x,y,z,angle=0){
    points.forEach((p,i)=>p.copy(v[i]).applyAxisAngle(new Vector3(.6,.8,0),angle).add(new Vector3(x,y,z)));
  }};
}

function fixture(){
  const hand=skin(.25),arm=skin(.5),body=skin(2);
  const probes=[
    {update(){},armSkin:(k,lower)=>lower?arm:hand,region:()=>hand},
    {update(){},skin:body,region:()=>body},
  ];
  return {hand,arm,body,probes,query:supportQuery(probes,0,0)};
}

test("trial flags and the complete closest pairs agree across contact, near gaps and full containment",()=>{
  const {hand,arm,query}=fixture();
  for(const d of [0,1e-10,1e-8,-1e-8,.125,1,0,-.5]){
    hand.move(1.125+d,0,0);arm.move(0,1.25-d,0);
    const flags=query.crossings(),gaps=query.check();
    assert.deepEqual(flags,{handHit:gaps.handM===0,armHit:gaps.armM===0});
    if(d===0)assert.deepEqual(flags,{handHit:true,armHit:true});
    if(d>0)assert.equal(flags.handHit,false);
  }
  // A hand entirely inside needs the separate solid angle check.
  hand.move(0,0,0);arm.move(0,0,0);
  assert.deepEqual(query.crossings(),{handHit:false,armHit:false});
});

test("rotated fitted subsets preserve both flags when trees are refit and sought backwards",()=>{
  const {hand,arm,query}=fixture();
  const expected=[];
  function evaluate(t){
    const a=t*.111;
    hand.move(Math.sin(a)*1.4,Math.cos(a)*.9,t%3*.5,a*.9);
    arm.move(Math.cos(a)*1.3,Math.sin(a)*1.1,t%7*.24,a);
    const flags=query.crossings(),{handM,armM}=query.check();
    assert.deepEqual(flags,{handHit:handM===0,armHit:armM===0});
    return flags;
  }
  for(let i=0;i<168;i++)expected.push(evaluate(i));
  for(let i=expected.length-1;i>=0;i--)assert.deepEqual(evaluate(i),expected[i]);
  assert.equal(new Set(expected.map(x=>JSON.stringify(x))).size,4);
});

test("a non-finite candidate cannot be classified as clear by a disjoint bound",()=>{
  const {hand,query}=fixture();
  hand.move(10,10,10);
  hand.vertex(0).x=NaN;
  assert.throws(()=>query.crossings(),/Invalid contact bounds/);
});

test("optimizer faces point to the original material on each rig in either edge order",()=>{
  const {hand,arm,body,probes,query}=fixture();
  for(const x of [1,1.1,1.3,1.5]){
    hand.move(x,.6,.1,.4);
    arm.move(-x,-.2,.4,-.67);
    const result=gripWitnesses(probes,0,0,'collar'),ordinary=query.witnesses();
    for(const [name,hit] of Object.entries(result)){
      const {faces,...measurement}=hit;
      assert.deepEqual(measurement,ordinary[name==='arm'?'arm':'hand']);
      for(const [side,skin] of [name==='arm'?arm:hand,body].entries()){
        const triangle=new Triangle(...faces[side].map(skin.vertex));
        const witness=new Vector3(...(side?hit.to:hit.from));
        assert.ok(triangle.closestPointToPoint(witness,new Vector3()).distanceTo(witness)<1e-8);
      }
      faces[0][0]=-1;
    }
    assert.deepEqual(query.witnesses(),ordinary);
  }
});
