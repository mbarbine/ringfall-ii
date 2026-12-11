// Rebuild the pinned Git tree ID from the full inventory using Git's native tree serialization.
import { createHash } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
const pin = "7b11c651b4d881f51f0581bfc4b0b412e327d2b7";
const treeId = "7ea89ff24b109c988fe3afce9edde899d7d955c2";
const modes = JSON.parse(readFileSync("preservation/file-modes.json")),
  root = new Map();
const rows = readFileSync("preservation/source-tree.tsv", "utf8")
  .trimEnd()
  .split("\n");
for (const row of rows) {
  const [sha, size, path] = row.split("\t"),
    parts = path.split("/");
  let dir = root;
  if (!/^[0-9a-f]{40}$/.test(sha) || !/^\d+$/.test(size))
    throw Error("Invalid inventory row");
  for (const name of parts.slice(0, -1)) {
    if (!dir.has(name)) dir.set(name, new Map());
    dir = dir.get(name);
  }
  dir.set(parts.at(-1), { sha, mode: modes[path] ?? "100644" });
}
function tree(entries) {
  const objects = [...entries]
    .map(([name, value]) => ({
      name,
      sortKey: Buffer.from(name + (value instanceof Map ? "/" : "")),
      ...(value instanceof Map ? { mode: "40000", sha: tree(value) } : value),
    }))
    .sort((a, b) => Buffer.compare(a.sortKey, b.sortKey));
  const raw = Buffer.concat(
    objects.flatMap((o) => [
      Buffer.from(o.mode + " " + o.name + "\0"),
      Buffer.from(o.sha, "hex"),
    ]),
  );
  return createHash("sha1")
    .update("tree " + raw.length + "\0")
    .update(raw)
    .digest("hex");
}
if (tree(root) !== treeId)
  throw Error("Inventory differs from the pinned source tree");
if (existsSync("heritage/.git")) {
  const read = (args) =>
    execFileSync("git", ["-C", "heritage", ...args], {
      encoding: "utf8",
    }).trim();
  if (
    read(["rev-parse", "HEAD"]) !== pin ||
    read(["rev-parse", "HEAD^{tree}"]) !== treeId
  )
    throw Error("Unexpected heritage checkout");
  if (process.argv.includes("--bytes"))
    execFileSync("git", ["-C", "heritage", "fsck", "--full", "--no-dangling"], {
      stdio: "inherit",
    });
} else if (process.argv.includes("--bytes"))
  throw Error(
    "Initialize the heritage submodule before checking archived object bytes",
  );
console.log(
  rows.length + " original file entries verified against tree " + treeId,
);
