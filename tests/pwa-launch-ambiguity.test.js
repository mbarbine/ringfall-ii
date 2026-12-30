// tests/pwa-launch-ambiguity.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {safeLaunchURL} from "../src/pwa-launch-url.js";

const origin="https://frwf2.ja1.io";
const room="12345678-1234-1234-1234-123456789abc";
const cases=[
  ["conflicting mode","/?mode=training&mode=quick"],
  ["valid room followed by invalid room",`/?room=${room}&room=bad`],
  ["percent-encoded duplicate key","/?quick=1&%71uick=0"],
  ["repeated identical values","/?seed=42&seed=42"],
];
for(const [name,url] of cases)test(`rejects ${name}`,()=>assert.equal(safeLaunchURL(url,origin),null));

test("unique quick-match arguments remain unchanged",()=>{
  assert.equal(safeLaunchURL("/?quick=1&source=pwa",origin),`${origin}/?quick=1&source=pwa`);
});
test("unique training arguments remain unchanged",()=>{
  const path="/?mode=training&drill=kick&format=standard&source=pwa-shortcut";
  assert.equal(safeLaunchURL(path,origin),origin+path);
});
test("unique room and replay arguments preserve the route and strip the fragment",()=>{
  assert.equal(safeLaunchURL(`/?room=${room}#old`,origin),`${origin}/?room=${room}`);
  assert.equal(safeLaunchURL("/index.html?film=1&tick=42&seed=12",origin),`${origin}/index.html?film=1&tick=42&seed=12`);
});
test("existing origin, path, value and unknown-key restrictions remain intact",()=>{
  for(const value of ["https://other.example/?quick=1","https://user@frwf2.ja1.io/","/api/rooms","/?redirect=https://other.example","/?room=bad","javascript:alert(1)","/?source=%00","/?source="+"x".repeat(121)])assert.equal(safeLaunchURL(value,origin),null,value);
});
