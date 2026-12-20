// tests/prompt-priority.test.js
// The King vs. Queen capture cases, encoded as candidate sets for the
// one-prompt arbiter (src/prompt-priority.js).
import test from "node:test";
import assert from "node:assert/strict";
import { choosePrompt, PROMPT_PRIORITY } from "../src/prompt-priority.js";

test("priority order is defense, queued, move, recovery", () => {
  assert.deepEqual(PROMPT_PRIORITY, ["defense", "queued", "move", "recovery"]);
  const all = [
    { kind: "recovery", text: "Recovering" },
    { kind: "move", text: "Punch now" },
    { kind: "queued", text: "Body hook queued" },
    { kind: "defense", text: "Counter now" },
  ];
  assert.equal(choosePrompt(all).text, "Counter now");
  assert.equal(choosePrompt(all.slice(0, 3)).text, "Body hook queued");
  assert.equal(choosePrompt(all.slice(0, 2)).text, "Punch now");
  assert.equal(choosePrompt(all.slice(0, 1)).text, "Recovering");
});

test("capture case (a): Climb never competes with a live close-quarters read", () => {
  // Both wrestlers in close: an eligible strike and a counter window
  // are live while the corner offers a climb. Defense wins outright.
  const winner = choosePrompt([
    { kind: "move", text: "Climb", eligible: true },
    { kind: "move", text: "Punch or Kick to link" },
    { kind: "defense", text: "Counter now", command: "grapple" },
    { kind: "recovery", text: "Recovering" },
  ]);
  assert.equal(winner.text, "Counter now");
  // Without a defense window, the close-quarters move is the read and
  // the climb (listed first by its producer) still yields within its
  // class only to an earlier move candidate.
  const noDefense = choosePrompt([
    { kind: "move", text: "Punch or Kick to link" },
    { kind: "move", text: "Climb", eligible: true },
  ]);
  assert.equal(noDefense.text, "Punch or Kick to link");
  // In the band where Action would exit or cover instead of climbing,
  // the producer marks Climb ineligible and it cannot surface at all.
  const banded = choosePrompt([
    { kind: "move", text: "Climb", eligible: false },
    { kind: "recovery", text: "Watch the landing" },
  ]);
  assert.equal(banded.text, "Watch the landing");
});

test("capture case (b): the escape countdown and its button stay in one candidate", () => {
  // Break Grip at 0.2 s: the winning candidate carries the countdown
  // text and the command together, so the two can never be split
  // across surfaces or ranked apart.
  const winner = choosePrompt([
    { kind: "move", text: "Punch or Kick to link" },
    { kind: "defense", text: "Grab to escape · 0.2s", command: "grapple", fill: 0.03 },
  ]);
  assert.equal(winner.text, "Grab to escape · 0.2s");
  assert.equal(winner.command, "grapple");
});

test("capture case (c): Recovering yields while Cover and Pin are lit", () => {
  const winner = choosePrompt([
    { kind: "recovery", text: "Recovering" },
    { kind: "move", text: "Cover", command: "action" },
    { kind: "move", text: "Pin", command: "action" },
  ]);
  assert.equal(winner.text, "Cover");
  // Recovery narration still shows when nothing actionable is live.
  assert.equal(choosePrompt([{ kind: "recovery", text: "Recovering" }]).text, "Recovering");
});

test("empty, textless and unknown candidates produce no prompt", () => {
  assert.equal(choosePrompt([]), null);
  assert.equal(choosePrompt(), null);
  assert.equal(choosePrompt([{ kind: "move", text: "" }]), null);
  assert.equal(choosePrompt([{ kind: "spectacle", text: "Look!" }]), null);
  assert.equal(choosePrompt([{ kind: "move", text: "Climb", eligible: false }]), null);
});
