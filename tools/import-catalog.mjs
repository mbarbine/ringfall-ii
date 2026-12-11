// Regenerate the authored game data from the immutable heritage checkout.
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { stripTypeScriptTypes } from "node:module";
const source = resolve(process.argv[2] || "heritage");
const temp = mkdtempSync(join(tmpdir(), "frwf-catalog-"));
const modules = {
  types: "packages/game-protocol/src/types",
  fighterMoves: "packages/game-protocol/src/fighterMoves",
  moveTiming: "packages/game-protocol/src/moveTiming",
  baseBalance: "packages/game-protocol/src/baseBalance",
  fighters: "src/game/data/fighters",
  wrestlingStyles: "src/game/data/wrestlingStyles",
  moves: "src/game/data/moves",
  portraits: "src/game/data/fighterPortraits",
  roster: "src/game/data/rosterSelection",
};
try {
  writeFileSync(join(temp, "package.json"), '{"type":"module"}');
  for (const [name, path] of Object.entries(modules)) {
    const js = stripTypeScriptTypes(
      readFileSync(join(source, path + ".ts"), "utf8"),
      { mode: "transform" },
    )
      .replaceAll("'@frwf/game-protocol'", "'./protocol.js'")
      .replace(/from '(\.\/(fighters|wrestlingStyles))'/g, "from '$1.js'");
    writeFileSync(join(temp, name + ".js"), js);
  }
  writeFileSync(
    join(temp, "protocol.js"),
    ["types", "fighterMoves", "moveTiming", "baseBalance"]
      .map((n) => "export * from './" + n + ".js';")
      .join("\n"),
  );
  const get = (name) => import(pathToFileURL(join(temp, name + ".js")));
  const { selectableWrestlers } = await get("roster");
  const { FIGHTER_PORTRAITS } = await get("portraits");
  const { FIGHTER_KICK_CHAINS, BASE_BALANCE } = await get("protocol");
  const { WRESTLING_STYLES } = await get("wrestlingStyles");
  const { MOVES } = await get("moves");
  const roster = selectableWrestlers({ young: true, mike: true }).map((f) => ({
    ...f,
    portrait: FIGHTER_PORTRAITS[f.id] || null,
    style: WRESTLING_STYLES[f.id],
    kicks: FIGHTER_KICK_CHAINS[f.id],
  }));
  writeFileSync(
    "src/data/catalog.json",
    JSON.stringify({ roster, moves: MOVES, balance: BASE_BALANCE }, null, 2) +
      "\n",
  );
  console.log(
    roster.length +
      " fighters, " +
      Object.keys(MOVES).length +
      " move definitions",
  );
} finally {
  rmSync(temp, { recursive: true, force: true });
}
