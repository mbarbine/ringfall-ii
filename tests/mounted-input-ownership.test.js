// tests/mounted-input-ownership.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {commandFor,cancelPresses,inputReceipt} from "../src/command-queue.js";
function fixture(){
 const press={act:"slam",pressId:17,pressedAt:100};
 const f={rules:39,mode:"mat",pressSerial:17,lastInputPressId:17,inputReceipts:[],
  matPlay:{id:"mount",freestyle:true,freeStrike:{press,at:42,move:"mat_elbow"}}};
 inputReceipt(f,100,press,"queued","mount");
 return {f,press};
}
test("duplicate physical edge does not reject the mounted strike awaiting contact",()=>{
 const {f,press}=fixture();
 assert.equal(commandFor(f,press,101,39).act,null);
 assert.equal(f.inputReceipts.length,1);
 assert.equal(f.matPlay.freeStrike.press.pressId,17);
 inputReceipt(f,110,press,"started",undefined,{move:"mat_elbow"});
 assert.equal(f.inputReceipts.at(-1).status,"started");
});
test("ownership loss cancels the pending attack, and terminal receipts remain immutable",()=>{
 const {f,press}=fixture();
 const cmd=commandFor(f,{neutral:true},101,39);
 assert.equal(cmd.neutral,true);
 assert.equal(f.matPlay.freeStrike,null);
 assert.equal(f.inputReceipts.at(-1).status,"canceled");
 assert.equal(f.inputReceipts.at(-1).reason,"ownership");
 inputReceipt(f,110,press,"started");
 assert.equal(f.inputReceipts.at(-1).status,"canceled");
 assert.equal(f.inputReceipts.length,2);
});
test("ordinary defense keeps the active beat for the paired solver to settle",()=>{
 const {f}=fixture();
 cancelPresses(f,101,"defense");
 assert.equal(f.matPlay.freeStrike.move,"mat_elbow");
 assert.equal(f.inputReceipts.length,1);
});
