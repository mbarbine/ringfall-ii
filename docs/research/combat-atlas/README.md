# FRWF2 worldwide combat research atlas

## Current semantic reconciliation

[Human-readable CSV review queue](semantic-review.csv) · [Detailed JSON ledger](semantic-review.json) · [Curated family reference rules](semantic-review-rules.json).

Comparison revision: `0b8a645686635cde7896fbf7ccd07b297398ea12`; quality-register Git blob: `f98b6ac06af6a70824b8cade70033a87f18d1aa7`. The 539 IDs/names/categories are unchanged from the atlas baseline, although evidence status has evolved.

| Review status | Count | Meaning |
|---|---:|---|
| Exact name/ID reference | 9 | Existing name match; route and authored motion still require inspection |
| Related-family review | 223 | Curated existing registry anchors; no claim of semantic equivalence |
| Unresolved semantic gap | 436 | No curated link yet; inspect runtime paths and practitioner terminology |

All 668 remain research-only; zero newly confirmed missing mechanics or implemented moves. Every row has category-specific source/test inspection paths and existing evidence details where available. Regenerate the ledger independently of artwork with `node tools/combat-research-reconcile.mjs --write <actual-quality-register-commit-sha>`. Check with --check and the exact recorded revision. The catalogue itself stays pinned until an intentional new research edition.

**Research-only design library.** Pinned comparison: current 539-entry move-quality register at the baseline in [spec.json](spec.json). The new index contains proposed names, virtual game route labels, style associations and conceptual silhouettes. None of these research IDs has been registered in live combat by this work. No new runtime features or rule epochs; 0.5.1 feature freeze remains binding.

[Open the searchable offline viewer](index.html) · [Move index CSV](index.csv) · [Move index JSON](index.json) · [Source model](spec.json) · [Integrity manifest](manifest.json) · [Style packs](style-packs.json) · [Extension contracts](../../COMBAT-EXTENSIBILITY.md).

![First research candidate: 40 scenario panels](preview.svg)

The preview shows the full body-pair and arena matrix for one research candidate. Original schematic vector drawings, not authored motion capture, verified contact, or instructions for real-life fighting. Teal actor / rust receiver. Each panel has its own stable research-case identity, scene, body-pair, planned outcome and contextual reference.

## Inventory

| Dimension | Count |
|---|---:|
| Existing quality register comparison IDs | 539 |
| Research candidates | 668 |
| No exact normalized name/ID match | 659 |
| Exact normalized name/ID overlap | 9 |
| Style profiles (including fictional game design) | 53 |
| Combat categories | 19 |
| Existing arena representations | 5 |
| Proposed custom layout representations | 3 |
| Ordered body-pair profiles | 5 |
| Contextual fixture labels referenced | 26 |
| Scenario panels per candidate | 40 |
| Total distinct scenario-panel IDs | 26,720 |
| Vector SVG sheets | 67 |

Every candidate × every arena × every ordered body pair is represented. Five planned outcomes (eligible, guarded, miss, interrupted, refused) and five situations (neutral, moving, boundary, recovery, contested) use a balanced schedule, **not** the full Cartesian product of every dimension. Every move receives 8 of each planned outcome. Negative capability and invalid-context probes can change the schematic result to refused. Actual runtime validity must be checked independently; no claims that every proposed action is suitable in every current venue.

Existing arena representations: FRWF Arena, Turkey Dome, Backyard Fight Pit, Backstage Fight Club and FRWF Underground. Proposed custom layouts: compact, open and vertical. Body studies: balanced, compact vs tall (both ordered directions), heavyweight vs mobile (both ordered directions). Body heights, independent limb proportions, shoulder width and mass indicators are illustrative; they do not describe real people or approved runtime character limits.

## Read the evidence correctly

- 668 research candidates are a broad working index, not an exhaustive or globally authoritative list of every fighting technique.
- 659 no-exact-name candidates are **not** 659 confirmed missing mechanics. Named synonyms, transliterations, game-specific aliases and existing animation profiles require semantic reconciliation against the actual authority, input resolver and rig.
- Nine exact name/ID matches are retained as cross-reference candidates; they are not counted as new moves.
- The 26,720 panels are category-level schematic scenarios with body/scene/pose variations. They are not 26,720 unique authored techniques or animation clips. The renderer uses reusable pose families, not authentic technique-specific choreography. Individual moves must later be mapped to actual validated FRWF capture, authored clips, or qualified procedural motion.
- Styles include real martial arts traditions and fictional game design. Region and style labels are research directions; practitioner terminology, rules, context, cultural provenance and licensing must be reviewed. Do not assume sport rules transfer across disciplines.

## Worldwide reference sources

The source specification contains reference links and scope. Use original terminology and practitioner review rather than copying explanatory text or media. References: [Kodokan](https://www.kodokan.org/en/techniques/names-of-judo-techniques/), [IJF](https://judo.ijf.org/), [UWW](https://uww.org/disciplines), [IFMA](https://muaythai.sport/about-muaythai/muaythai-rules/), [WKF](https://www.wkf.net/documents), [FIAS](https://www.sambo.sport/en/fias/about/), [IWUF Sanda](https://iwuf.org/en/sport-wushu/competitive-wushu/sanda/), [IBJJF](https://ibjjf.com/), [UNESCO Capoeira](https://ich.unesco.org/en/RL/capoeira-circle-00892), [Taekkyeon](https://ich.unesco.org/en/RL/taekkyon-a-traditional-korean-martial-art-00452), [Ssireum](https://ich.unesco.org/en/RL/traditional-korean-wrestling-ssirum-ssireum-01533), [Chidaoba](https://ich.unesco.org/en/RL/chidaoba-wrestling-in-georgia-01371), [Pencak Silat](https://ich.unesco.org/en/RL/traditions-of-pencak-silat-01391), [Silat](https://ich.unesco.org/en/RL/silat-01504), [Dambe](https://www.unescoicm.org/en/global_arts/view/130), [Glima](https://www.unescoicm.org/en/global_arts/view/24), and [UNESCO ICM global martial arts encyclopedia announcement](https://www.unescoicm.org/en/newsletter/view/261-ICM-launches-the-online-Martial-Arts-Encyclopedia). The latter documents a much larger research universe; respect its licensing and use only as a discovery reference. Sources do not individually verify every candidate label or silhouette. No third-party images copied.

## Reproduce from repository root

```sh
node tools/combat-research-atlas.mjs
node tools/combat-research-atlas.mjs --check
node --test tools/tests/combat-research-atlas.test.mjs
mkdir -p test-results
node tools/combat-research-atlas.mjs --cases > test-results/research-cases.jsonl
```

No external generator dependency. The 67 SVG sheets each group up to ten candidates and embed named SVG views; use the offline HTML viewer for an individual candidate and case. The viewer regenerates the selected schematic locally using the same renderer/spec, and also links the committed vector sheet. All SVG sheet bytes are recorded with SHA-256 and Git blob identity. The complete checkout is needed for the actual files. The generator supports appended moves and additional body/arena pairs within an explicit page budget; validate source before regenerating. Stale sheets are not automatically deleted.

## Future promotion path

Select candidate → resolve alias / missing mechanics → confirm actual fighting style terminology and performer rights → design legal action/phase/defense contract → capture or author distinct motion → pair/body/arena fit → actual input/authority/rig/browser/device/replay and human review → owner approval. The library is a research backlog, not automatic code generation into gameplay. [Repertoire strategy](../../COMBAT-REPERTOIRE-STRATEGY.md) · [Capture production](../../FRWF-CAPTURE-PRODUCTION.md) · [Quality bar](../../CINEMATIC-QUALITY-BAR.md) · [Current gaps](../../CURRENT-STATE.md).
