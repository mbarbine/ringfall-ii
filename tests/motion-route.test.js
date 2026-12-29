// tests/motion-route.test.js
import test from "node:test";
import assert from "node:assert/strict";
import worker from "../edge/worker.js";

// The Motion Lab's canonical address is /motion-lab; /motion is the short
// address visitors were handed, so the edge Worker redirects it there.
function assets() {
  const seen = [];
  return { seen, env: { ASSETS: { fetch: async (request) => {
    seen.push(new URL(request.url).pathname);
    return new Response("asset", { status: 200 });
  } } } };
}

test("/motion redirects permanently to the Motion Lab", async () => {
  for (const path of ["/motion", "/motion/"]) {
    const { env, seen } = assets();
    const res = await worker.fetch(new Request("https://frwf2.ja1.io" + path), env);
    assert.equal(res.status, 301, path);
    assert.equal(new URL(res.headers.get("location")).pathname, "/motion-lab", path);
    assert.deepEqual(seen, [], path);
  }
});

test("/motion keeps its query string across the redirect", async () => {
  const { env } = assets();
  const res = await worker.fetch(new Request("https://frwf2.ja1.io/motion?drill=slam"), env);
  assert.equal(res.status, 301);
  const location = new URL(res.headers.get("location"));
  assert.equal(location.pathname, "/motion-lab");
  assert.equal(location.search, "?drill=slam");
});

test("the lab itself and other pages still pass through to assets", async () => {
  for (const path of ["/motion-lab", "/motion-lab.html", "/index.html"]) {
    const { env, seen } = assets();
    const res = await worker.fetch(new Request("https://frwf2.ja1.io" + path), env);
    assert.equal(res.status, 200, path);
    assert.equal(await res.text(), "asset", path);
    assert.deepEqual(seen, [path], path);
  }
});
