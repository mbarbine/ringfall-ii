import test from "node:test";
import assert from "node:assert/strict";
import {roster} from "../src/league.js";
import {createMatch} from "../src/simulation.js";
import {openMatRoster,normalizeOpenMatCast} from "../src/open-mat-roster.js";

test("local cast selection exposes all built-ins without treating unknown keys as fighter IDs",()=>{
  assert.deepEqual(openMatRoster,roster.map(({id,name})=>({id,name})));
  assert.equal(new Set(openMatRoster.map(f=>f.id)).size,openMatRoster.length);
  assert.deepEqual(normalizeOpenMatCast(),["chad","dale"]);
  assert.deepEqual(normalizeOpenMatCast("unknown","constructor"),["chad","dale"]);
  assert.deepEqual(normalizeOpenMatCast("nova","nova"),["nova","nova"]);
});

test("every catalog fighter arrives in the actual mat authority in both configured roles",()=>{
  for(const {id} of openMatRoster)for(const side of [0,1]){
    const ids=normalizeOpenMatCast(...(side===0?[id,"dale"]:["chad",id]));
    const m=createMatch({rules:39,ids,mode:"training",drill:"mat",closeStart:true});
    assert.deepEqual(m.options.ids,ids);
    assert.equal(m.players[side].id,id);
    assert.equal(m.players[0].mode,"ready");
    assert.equal(m.players[1].mode,"down");
    assert.equal(m.options.drill,"mat");
  }
});
