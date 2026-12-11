// Check the bytes of every imported original used in a standalone game checkout.
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
const paths = JSON.parse(readFileSync("preservation/runtime-assets.json"));
for (const [path, expected] of Object.entries(paths)) {
  const bytes = readFileSync(path);
  const hash = createHash("sha1")
    .update("blob " + bytes.length + "\0")
    .update(bytes)
    .digest("hex");
  if (hash !== expected) throw Error("Artwork mismatch: " + path);
}
console.log(Object.keys(paths).length + " original runtime files verified.");
