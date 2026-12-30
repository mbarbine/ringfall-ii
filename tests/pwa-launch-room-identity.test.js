// tests/pwa-launch-room-identity.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {safeLaunchURL} from "../src/pwa-launch-url.js";

const origin="https://frwf2.ja1.io";
for(const [label,room] of [
  ["all separators","-".repeat(36)],
  ["unseparated hex","a".repeat(36)],
  ["shifted separator","1234567-81234-1234-1234-123456789abc"],
  ["encoded malformed separators","%2D".repeat(36)],
])test(`rejects ${label} as a room identity`,()=>{
  assert.equal(safeLaunchURL(`/?room=${room}`,origin),null);
});

test("provider-generated UUID and historical canonical identities retain their routes",()=>{
  for(const room of [randomUUID(),"12345678-1234-1234-1234-123456789abc"]){
    const path=`/?room=${room}&source=pwa`;
    assert.equal(safeLaunchURL(path,origin),origin+path);
  }
});

test("encoded canonical separators remain valid and fragments are stripped",()=>{
  const path="/index.html?room=12345678%2D1234%2D1234%2D1234%2D123456789abc";
  assert.equal(safeLaunchURL(path+"#old",origin),origin+path);
});
