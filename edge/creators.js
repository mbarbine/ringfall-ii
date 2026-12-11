import { design } from "../src/creations.js";
const reply = (body, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
export class WrestlerRegistry {
  constructor(ctx) {
    this.db = ctx.storage.sql;
    this.db.exec(
      "CREATE TABLE IF NOT EXISTS roster (seq INTEGER PRIMARY KEY, id TEXT UNIQUE NOT NULL, design TEXT NOT NULL UNIQUE)",
    );
    this.db.exec(
      "CREATE TABLE IF NOT EXISTS publish_limits (source TEXT PRIMARY KEY, window INTEGER NOT NULL, tally INTEGER NOT NULL)",
    );
  }
  async fetch(request) {
    const url = new URL(request.url),
      id = url.searchParams.get("id");
    if (request.method === "GET") {
      if (id) {
        const row = this.db
          .exec("SELECT design FROM roster WHERE id=?", id)
          .toArray()[0];
        return row
          ? reply({ id, ...JSON.parse(row.design) })
          : reply({ error: "Wrestler not found" }, 404);
      }
      const before = Number(
        url.searchParams.get("before") || Number.MAX_SAFE_INTEGER,
      );
      if (!Number.isSafeInteger(before) || before <= 0)
        return reply({ error: "Invalid page" }, 400);
      const rows = this.db
        .exec(
          "SELECT id,seq,design FROM roster WHERE seq<? ORDER BY seq DESC LIMIT 25",
          before,
        )
        .toArray();
      return reply({
        items: rows.map((r) => ({ id: r.id, ...JSON.parse(r.design) })),
        next: rows.length === 25 ? rows.at(-1).seq : null,
      });
    }
    if (request.method !== "POST")
      return reply({ error: "Unsupported method" }, 405);
    let data;
    try {
      data = design(await request.json());
    } catch {}
    if (!data)
      return reply(
        {
          error:
            "Choose a valid ring name, colors, base wrestler, motion and build.",
        },
        400,
      );
    const encoded = JSON.stringify(data);
    const existing = this.db
      .exec("SELECT id FROM roster WHERE design=?", encoded)
      .toArray()[0];
    if (existing) return reply({ id: existing.id, ...data });
    const window = Math.floor(Date.now() / 3600000);
    const bytes = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(
        window + ":" + (request.headers.get("CF-Connecting-IP") || "local"),
      ),
    );
    const source = Array.from(new Uint8Array(bytes), (n) =>
      n.toString(16).padStart(2, "0"),
    ).join("");
    // Recheck after the digest yields to other publishes.
    const same = this.db
      .exec("SELECT id FROM roster WHERE design=?", encoded)
      .toArray()[0];
    if (same) return reply({ id: same.id, ...data });
    this.db.exec("DELETE FROM publish_limits WHERE window<?", window);
    const recent = this.db
      .exec("SELECT tally FROM publish_limits WHERE source=?", source)
      .toArray()[0];
    if (recent?.tally >= 8)
      return reply({ error: "Hourly publish limit reached" }, 429);
    const key = crypto.randomUUID();
    this.db.exec("INSERT INTO roster(id,design) VALUES (?,?)", key, encoded);
    this.db.exec(
      "INSERT INTO publish_limits VALUES(?,?,1) ON CONFLICT(source) DO UPDATE SET tally=tally+1",
      source,
      window,
    );
    return reply({ id: key, ...data }, 201);
  }
}
