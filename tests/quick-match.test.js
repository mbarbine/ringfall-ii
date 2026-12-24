// tests/quick-match.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {quickMatchOptions,waitForOpeningInput} from "../src/quick-match.js";
import {adrenalineDefaults} from "../src/adrenaline.js";

test("quick match ignores advanced desk modes but preserves the selected cast and seed",()=>{
  const card={ids:["chad","mondo","dale"],designs:[null,{base:"mondo"},null],seed:123,
    mode:"tag",venue:"backstage",format:"brawl",difficulty:"hard",contract:"levels",discipline:2,opening:"rail"};
  assert.deepEqual(quickMatchOptions(card),{ids:["chad","mondo"],designs:[null,{base:"mondo"}],seed:123,
    mode:"singles",venue:"dome",format:"standard",difficulty:"normal",opening:"space",closeStart:true});
  assert.equal(card.venue,"backstage");
});

test("quick opening never waits for idle keyboard, touch or controller input",()=>{
  const match={tick:0,options:{mode:"singles",closeStart:true,opening:"space"}};
  for(const mobile of [false,true])for(const cmd of [{},{x:0,z:0,run:true},{act:"kick",pressId:1},{neutral:true}])
    assert.equal(waitForOpeningInput(match,cmd,{mobile,quick:true}),false);
});

test("explicit challenges and training retain their prior bell policy",()=>{
  const match={tick:0,options:{mode:"singles",closeStart:true,opening:"rush"}};
  assert.equal(waitForOpeningInput(match,{}),true);
  assert.equal(waitForOpeningInput(match,{run:true}),true);
  for(const cmd of [{act:"kick"},{x:1},{z:-1},{guard:true}])assert.equal(waitForOpeningInput(match,cmd),false);
  assert.equal(waitForOpeningInput({...match,tick:1},{}),false);
  assert.equal(waitForOpeningInput({...match,options:{mode:"training",closeStart:true}},{},{mobile:true}),false);
  assert.equal(waitForOpeningInput({...match,options:{mode:"singles"}},{},{mobile:false}),false);
  assert.equal(waitForOpeningInput({...match,options:{mode:"singles"}},{},{mobile:true}),true);
});

test("quick play keeps the selected adrenaline tuning independent of later menu changes",()=>{
  const card={ids:["chad","dale"],designs:[null,null],seed:17,
    adrenaline:{...adrenalineDefaults,enabled:false,durationSeconds:7.5}};
  const quick=quickMatchOptions(card);
  assert.deepEqual(quick.adrenaline,card.adrenaline);
  card.adrenaline.enabled=true;card.adrenaline.durationSeconds=30;
  assert.equal(quick.adrenaline.enabled,false);
  assert.equal(quick.adrenaline.durationSeconds,7.5);
});
