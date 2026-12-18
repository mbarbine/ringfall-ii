import test from "node:test";
import assert from "node:assert/strict";
import {groundPlan,groundRouteDistance} from "../src/ground-route.js";
import {obstructsGround,stops} from "../src/showground.js";
import {gym} from "../src/gym.js";

function safe(from,route,obstructs) {
  for(const to of route){
    const steps=Math.max(1,Math.ceil(Math.hypot(to.x-from.x,to.z-from.z)/.025));
    for(let i=0;i<=steps;i++) assert.equal(obstructs(from.x+(to.x-from.x)*i/steps,from.z+(to.z-from.z)*i/steps),false,
      JSON.stringify({from,to,i,steps}));
    from=to;
  }
}

test("all booked gates can be reached from each normal showground return",()=>{
  const gates=[...stops,gym,{id:"cup",x:3.3,z:7.3}];
  for(const goal of gates){
    const plan=groundPlan(goal,obstructsGround);
    for(const where of [{x:0,z:0},...gates.map(({x,z})=>({x,z:z+1.5}))]){
      const route=plan(where);
      assert.ok(route,JSON.stringify({where,goal}));
      assert.equal(route.at(-1),goal);
      safe(where,route,obstructsGround);
      assert.deepEqual(plan(where),route);
    }
  }
});

test("the Training Hall uses its doors, and an open boulevard stays direct",()=>{
  const north={x:9,z:-14.3};
  const route=groundPlan(gym,obstructsGround)(north);
  assert.ok(route?.length>2);
  assert.ok(groundRouteDistance(north,route)>10);
  safe(north,route,obstructsGround);
  const dome=stops[0];
  assert.deepEqual(groundPlan(dome,obstructsGround)({x:0,z:0}),[dome]);
  assert.equal(groundRouteDistance({x:0,z:0},[dome]),9);
});

test("unreachable gates and invalid geometry do not produce a misleading through-wall arrow",()=>{
  const wall=(x)=>Math.abs(x)<.5;
  const from={x:-4,z:0};
  assert.equal(groundPlan({x:4,z:0},wall)(from),null);
  assert.equal(groundPlan({x:0,z:0},wall)(from),null);
  assert.equal(groundPlan({x:4,z:0},wall)({x:0,z:-200}),null);
  assert.equal(groundRouteDistance(from,null),null);
});
