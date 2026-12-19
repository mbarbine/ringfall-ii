// tests/open-rules-heavy-mount.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {mountDecision} from "../src/open-rules-mount-cpu.js";
const f={mode:"mat",age:51,stamina:40,stats:{power:85},matPlay:{id:"mount",landed:true,freestyle:true,freeCount:1,impact:30,impacts:[{body:false}]}};
test("local heavy mount choices require power, reserve and an unblocked second beat",()=>{
 assert.equal(mountDecision(f,.1).act,"headbutt");
 assert.equal(mountDecision(f,.3).act,"slam");
 assert.equal(mountDecision({...f,stamina:19},.1).act,"kick");
 assert.equal(mountDecision({...f,stats:{power:79}},.1).act,"kick");
 assert.equal(mountDecision({...f,matPlay:{...f.matPlay,block:true}},.1).act,"kick");
 assert.equal(mountDecision({...f,matPlay:{...f.matPlay,freeCount:0}},.1).act,"punch");
 assert.equal(mountDecision({...f,matPlay:{...f.matPlay,impacts:[{brow:true}]}},.1).act,"slam");
});
