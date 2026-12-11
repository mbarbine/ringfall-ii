import { roster } from "./league.js";
import { motion } from "./motion.js";
import { builds } from "./creations.js";

const $ = (id) => document.getElementById(id);
export function installCreator(customs, fillRoster, updateCard) {
  let cursor = null,
    loading = null;
  const select = (c) => {
    customs.set(c.id, c);
    fillRoster();
    $("player").value = c.id;
    updateCard();
  };
  const share = (c) => {
    const url = new URL(location.href);
    url.search = "";
    url.searchParams.set("wrestler", c.id);
    const a = $("share-fighter");
    a.href = url.href;
    a.textContent = "Play or share " + c.name;
    a.hidden = false;
  };
  const row = (c) => {
    if ($("community").querySelector('[data-id="' + c.id + '"]')) return;
    const button = document.createElement("button");
    button.dataset.id = c.id;
    button.textContent = c.name + " · " + c.build;
    button.onclick = () => {
      select(c);
      share(c);
      $("creator-status").textContent = c.name + " selected.";
    };
    $("community").append(button);
  };
  async function list(more = false) {
    if (loading) return loading;
    loading = (async () => {
      try {
        const r = await fetch(
          "/api/wrestlers" + (more ? "?before=" + cursor : ""),
        );
        if (!r.ok) throw Error();
        const page = await r.json();
        if (!more) $("community").replaceChildren();
        for (const c of page.items) {
          customs.set(c.id, c);
          row(c);
        }
        fillRoster();
        cursor = page.next;
        $("more-designs").hidden = !cursor;
      } catch {
        $("creator-status").textContent =
          "Community roster unavailable. Try opening the studio again.";
      }
    })();
    try {
      await loading;
    } finally {
      loading = null;
    }
  }
  for (const f of roster) {
    $("base-rig").add(new Option(f.name, f.id));
    $("custom-motion").add(
      new Option(f.name + " · " + motion[f.id].name, f.id),
    );
  }
  for (const [name, stats] of Object.entries(builds))
    $("custom-build").add(
      new Option(
        name +
          " · " +
          Object.entries(stats)
            .filter(([, n]) => n !== 0)
            .map(([k, n]) => k + " " + (n > 0 ? "+" : "") + n)
            .join(", "),
        name,
      ),
    );
  $("open-creator").onclick = () => {
    $("creator").showModal();
    list();
  };
  $("more-designs").onclick = () => list(true);
  $("close-studio").onclick = () => $("creator").close();
  $("designer").onsubmit = async (e) => {
    e.preventDefault();
    const button = e.submitter;
    button.disabled = true;
    try {
      const body = {
        name: $("ring-name").value,
        base: $("base-rig").value,
        motion: $("custom-motion").value,
        build: $("custom-build").value,
        color: $("gear-color").value,
        trim: $("trim-color").value,
      };
      const r = await fetch("/api/wrestlers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const c = await r.json();
      if (!r.ok) throw Error(c.error);
      select(c);
      row(c);
      share(c);
      $("creator-status").textContent = c.name + " published and selected.";
    } catch (err) {
      $("creator-status").textContent = err.message || "Unable to publish.";
    } finally {
      button.disabled = false;
    }
  };
  const id = new URLSearchParams(location.search).get("wrestler");
  if (id && /^[a-f0-9-]{36}$/.test(id)) {
    fetch("/api/wrestlers?id=" + id)
      .then(async (r) => {
        if (!r.ok) throw Error();
        const c = await r.json();
        select(c);
        share(c);
      })
      .catch(() => {
        $("setup-message").textContent =
          "This shared wrestler could not be loaded.";
      });
  }
}
