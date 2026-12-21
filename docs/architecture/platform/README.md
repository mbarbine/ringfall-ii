# FRWF2 supplemental platform architecture atlas

Eight proposed platform extension flows, distinct from original phases 0–20. The A-series labels identify design annexes, not new release phases. [Expanded charter](../../COMBAT-SIMULATION-PLATFORM.md) · [Original atlas](../README.md) · [Source specification](spec.json) · [Integrity manifest](png-manifest.json). Existing feature freeze remains binding. Regenerate: `node tools/platform-atlas.mjs`; verify: `node tools/platform-atlas.mjs --check`.

## Annex A0 — Portable combat simulation

![Proposed Portable combat simulation architecture](png/A0-combat-platform.png)

**Recommendation:** Extract a versioned core after FRWF2 parity; share typed command, event, pose and replay contracts.

**Guardrail:** Host, renderer, network and XR do not decide damage. Preserve the original rules and feature freeze.

**Acceptance:** Two independent host prototypes reproduce the same deterministic command tape.

**Dependency:** POST-FREEZE / SDK

## Annex A1 — Cinematic realism acceptance

![Proposed Cinematic realism acceptance architecture](png/A1-cinematic-realism.png)

**Recommendation:** Compare original FRWF footage to real-input normal-speed captures under matched composition and settings.

**Guardrail:** No staged pose or edited footage substitutes for interactive quality. No unsupported competitor claims.

**Acceptance:** Human and technical approval with sample size, exact SHA, defects and physical-device evidence.

**Dependency:** 0.7-1.0 / REVIEW

## Annex A2 — Complete combat repertoire

![Proposed Complete combat repertoire architecture](png/A2-repertoire-completeness.png)

**Recommendation:** Use stable IDs and a category census; each move has legal input, contact phases, defense, asset and recovery.

**Guardrail:** A label, proxy or alias is not a distinct playable move. New families gated.

**Acceptance:** Full evidence layers for every approved existing route; explicit gaps and applicability.

**Dependency:** F02-F07 / CATALOG

## Annex A3 — Living world and arena

![Proposed Living world and arena architecture](png/A3-living-world.png)

**Recommendation:** Connect world activity, stable identities, event-led crowd reactions and persistent objects within bounded budgets.

**Guardrail:** Ambient randomness cannot change match RNG or hide actual contact. New districts gated.

**Acceptance:** Readable arena, all current venues and routes, persistence, frame and audio proof.

**Dependency:** 0.8-1.1+ / WORLD

## Annex A4 — Aerial and climbing expansion

![Proposed Aerial and climbing expansion architecture](png/A4-vertical-combat.png)

**Recommendation:** Build phase-aware vertical interaction graph; qualify existing ropes, posts and dives before new structures.

**Guardrail:** No teleport, forced hit or unsafe real-world instruction. Preserve defense and return of control.

**Acceptance:** All sides and corners, valid and failed entry, interruption, contact or miss, recovery.

**Dependency:** F06 / 0.7+ / GATED

## Annex A5 — Augmented reality architecture

![Proposed Augmented reality architecture architecture](png/A5-spatial-ar.png)

**Recommendation:** Feature-detect AR, use a virtual ring anchored to safe surfaces; retain normal 3D fallback.

**Guardrail:** No real people as targets, no real physical fighting, no default camera data retention.

**Acceptance:** Actual supported device, permissions, tracking loss, session exit and replay equality.

**Dependency:** 1.1+ / OWNER GATE

## Annex A6 — Fictional impact and injury quality

![Proposed Fictional impact and injury quality architecture](png/A6-fictional-impact.png)

**Recommendation:** Tie impact weight, regional reaction, sound, wear and optional graphic intensity to actual resolved contact.

**Guardrail:** No additional damage or fake hit from VFX. Respect blood, reduced motion and safe staged capture.

**Acceptance:** Event, HP and cost reconciliation; reaction and effects sync; player preferences verified.

**Dependency:** F05-F08 / QUALITY

## Annex A7 — Platform integration and scale

![Proposed Platform integration and scale architecture](png/A7-platform-integration.png)

**Recommendation:** Qualify flagship first, then SDK facade, second host and optional spatial adapter under independent gates.

**Guardrail:** No new runtime scope while freeze holds; do not claim native-engine or AR portability without tests.

**Acceptance:** Exact release evidence, shared conformance tapes, hardware, asset rights and owner approval.

**Dependency:** 1.0+ / CONFORMANCE
