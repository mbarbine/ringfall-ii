// tests/pwa-launch-control-characters.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {safeLaunchURL} from "../src/pwa-launch-url.js";

const origin="https://frwf2.ja1.io";
for(const [label,path] of [
  ["tab in launch key","/?qu\tick=1"],
  ["newline in launch mode","/?quick=ru\nsh"],
  ["carriage return in room identity","/?room=12345678-1234-1234-1234-123456789\rabc"],
  ["leading null","\u0000/?quick=1"],
  ["trailing control","/?quick=1\u001f"],
])test(`rejects ${label} before URL normalization`,()=>{
  assert.equal(safeLaunchURL(path,origin),null);
});

test("encoded C0 characters remain rejected",()=>{
  for(const code of ["00","09","0A","0D","1F"]){
    assert.equal(safeLaunchURL(`/?source=%${code}`,origin),null);
  }
});

test("ordinary encoded spaces and canonical routes remain valid",()=>{
  for(const path of ["/?quick=rush&source=home%20screen","/?room=12345678-1234-1234-1234-123456789abc","/index.html?film=1&tick=42"]){
    assert.equal(safeLaunchURL(path,origin),origin+path);
  }
});
