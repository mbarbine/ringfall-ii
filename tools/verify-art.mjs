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

const kit = Object.values(JSON.parse(readFileSync("public/kit/sources.json")));
for (const item of kit) {
  const hash = createHash("sha256")
    .update(readFileSync("public/kit/" + item.file))
    .digest("hex");
  if (hash !== item.sha256) throw Error("Venue kit mismatch: " + item.file);
}
console.log(
  kit.length + " selected venue assets verified against the release manifest.",
);

const venues=JSON.parse(readFileSync("src/data/venue-images.json"));
let delivery=0;
for(const variants of Object.values(venues)){
  for(const path of Object.values(variants)){
    const hash=createHash("sha256").update(readFileSync("public"+path)).digest("hex").slice(0,12);
    if(!path.includes("."+hash+"."))throw Error("Responsive image mismatch: "+path);
    delivery++;
  }
}
console.log(delivery+" responsive venue images verified.");
