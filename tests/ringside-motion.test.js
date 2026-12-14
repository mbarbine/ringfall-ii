// tests/ringside-motion.test.js
import assert from "node:assert/strict";
import test from "node:test";
import { makeReel,startShot } from "../src/film-room.js";
import { guardPhrase,guardWrist } from "../src/fight-performance.js";
import { motion } from "../src/motion.js";

test("the lead wrist checks distance and returns without stealing a strike or a guard",()=>{
  const f={age:50,slot:0,mode:"ready",hp:90,stamina:60};
  const style={...motion.chad,travel:0};
  const at=tick=>guardPhrase(f,style,tick,2);
  const tick=(38.5-23*style.lead)/style.tempo;
  const peak=at(tick),lead={x:0,y:0,z:0},rear={...lead};
  guardWrist(lead,peak,style.lead);guardWrist(rear,peak,-style.lead);
  assert.ok(lead.z>.1 && rear.z<0);
  assert.ok(at(tick+55/style.tempo).check<1e-8);
  assert.deepEqual(at(tick),peak);
  assert.equal(guardPhrase(f,style,tick,.9),null);
  assert.equal(guardPhrase({...f,guard:true},style,tick,2),null);
  assert.equal(guardPhrase({...f,mode:"attack"},style,tick,2),null);
});

test("the new films show a manual stand and simultaneous hits through normal inputs",()=>{
  const {film}=makeReel("recovery");
  assert.equal(film.at(128).players[1].crawl.weight,1);
  assert.equal(film.at(129).players[1].wake.plant.weight,1);
  assert.equal(film.at(189).players[1].mode,"ready");
  assert.equal(startShot(film.best,"recovery").impact,82);
  const {film:trade}=makeReel("trade");
  assert.equal(trade.best.event.t,9);
  assert.equal(trade.at(9).events.filter(e=>e.type==="punch" && e.t===9).length,2);
});
