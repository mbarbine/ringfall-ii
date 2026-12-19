// tests/standing-impact-cues.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {standingContactCue} from "../src/impact-spray.js";
test("uppercut, headbutt and low kick sell different confirmed contacts only",()=>{
 const jab={type:"punch",move:"jab",outcome:"hit",zone:"head"};
 const kick={type:"kick",move:"front_kick",outcome:"hit",zone:"body"};
 const upper=standingContactCue(39,{...jab,move:"uppercut"},false);
 const brow=standingContactCue(39,{...jab,move:"headbutt"},false);
 const low=standingContactCue(39,{...kick,move:"calf_kick",zone:"leg"},false);
 assert.ok(upper.lift>standingContactCue(39,jab,false).lift);
 assert.ok(brow.spread<standingContactCue(39,jab,false).spread);
 assert.ok(low.height<standingContactCue(39,kick,false).height);
 for(const outcome of ["block","miss"])assert.equal(standingContactCue(39,{...jab,move:"headbutt",outcome},false),null);
 assert.equal(standingContactCue(38,jab,false),null);
 assert.equal(standingContactCue(39,jab,true),null);
});
