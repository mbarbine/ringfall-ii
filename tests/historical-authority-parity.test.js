import test from "node:test";
import assert from "node:assert/strict";
import * as current from "../src/simulation.js";
import * as published from "../src/legacy/rules38/src/simulation.js";

// The checked-in rules 38 archive is the independent public source for these
// historical matches. Compare state throughout the replay, not only its digest.
test("older replay states match the published rules 38 authority",()=>{
  for(const rules of [15,20,25,28]) {
    const options=rules<=20?{rules,seed:17,ids:["chad","dale"],mode:"singles"}:
      rules===25?{rules,seed:9002,venue:"yard"}:
        {rules,seed:98312,format:"standard",venue:"yard",difficulty:"hard"};
    const actual=current.createMatch(options),expected=published.createMatch(options);
    assert.deepEqual(actual,expected,`rules ${rules} opening`);
    const limit=rules<=20?540:rules===25?18000:54000;
    for(let tick=0;tick<limit&&!actual.result&&!expected.result;tick++) {
      const cycle=tick%90,cmd={x:tick<60?1:0,z:0,guard:cycle>=60&&cycle<70,run:tick<30,
        act:cycle===0?"punch":cycle===6?"kick":cycle===24?"grapple":cycle===40?"action":cycle===78?"jump":null};
      const input=rules<=20?(tick<360?[cmd,{}]:{}):{};
      current.step(actual,structuredClone(input));
      published.step(expected,structuredClone(input));
      if(tick%59===0)assert.deepEqual(actual,expected,`rules ${rules}, tick ${tick+1}`);
    }
    assert.deepEqual(actual,expected,`rules ${rules} final state`);
  }
});
