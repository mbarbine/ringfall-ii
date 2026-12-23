# Current route accounting for 32 existing IDs

This reconciliation updates only **Status**, **Input** and **Next** for 32 rows in
[move-quality.csv](move-quality.csv). The three ground actions and nine held
actions have exact recorded command routes. The other 20 IDs are conditional
surface outcomes belonging to an initiating action. None receives engineering
acceptance, visual approval or user signoff from this accounting change.

The underlying route records already existed in the reviewed source tree
`692afc48988cbd96139c389920be06b891aec1f9`. This step joins those records into the
current register; it does not claim a new gameplay, browser, physical-device or
rendered-quality run.

## Preserved evidence boundary

The previous quality register is now retained byte-for-byte as
[quality-baseline.csv](../research/combat-atlas/quality-baseline.csv):

- **416,904 bytes**; Git blob `d8af8f236b52f554f93f41c7e527a39d751f98fb`.
- SHA-256 `009926104ab6c96c4512f9ceb8761b7f71d132ef180ecb323e2aaf26c69fc5b2`.
- The historical semantic ledger already identifies these bytes at source
  revision `e851ddd61febfa30aa1b16b210bf2c268e6c064f`. The same bytes were present
  in `docs/evidence/move-quality.csv` at the reviewed `692afc48` source tree.

Historical semantic and motion reproduction now read that explicit snapshot.
Their source revision, hashes, generated CSV/JavaScript, old route dispositions
and archived pose samples remain unchanged. This preserves the distinction
between baseline cards and the later `ringside-v1` local-singles inventory.

The two source ledgers are also unchanged:

| Source | SHA-256 | Scope used here |
|---|---|---|
| [route-audit.csv](../research/combat-atlas/route-audit.csv) | `e5e99a73bef058cea3f67a6a00a6a72bbc5e3594749b87fe891dda11a7fa7e5c` | Three exact `observed-mat` rows, both seats |
| [ringside-routes.csv](../research/combat-atlas/ringside-routes.csv) | `d3969f3e016f65aba967706b0dd0cfec98098adcedca6a312e699685fdea8409` | Nine held actions and 20 conditional outcomes, both seats |

All **539 IDs**, row ordering and non-route cells remain identical to the
snapshot. In particular, 422 `Starts` cells remain `Unmeasured`, 312 `Defense`
cells remain `Open`, and 266 `Reactions` cells remain `Open`. The 521 broad open
signoffs and 18 `Visual review open` signoffs are preserved exactly. A recorded
command does not establish input latency, a complete defense matrix, fitted
contact, live recovery quality, frame pacing or approval on physical devices.

## Exact reconciled routes

Ticks below are the source fixtures' recorded event ticks, with the same value
in both seat orders. They are not input-to-photon measurements or a promise that
every live match reaches contact on that absolute tick.

### Three ground actions

These require local singles with `throw-mat-v1`, a settled downed opponent in
reach, and the directional Throw selection. The source audit records each
original ID directly.

| ID | Recorded command | Event tick, P1 / P2 |
|---|---|---:|
| `ground_head_bop` | Up + Throw · Double fist | 25 / 25 |
| `ground` | Right + Throw · Heel stomp | 18 / 18 |
| `ground_punch` | Neutral + Throw · Hammerfist | 20 / 20 |

Their current status is **Recorded ground route · quality open**. Review
support, contact, defender guard/roll and both recoveries separately.

### Nine held actions

These are `ringside-v1` local-singles fixtures. **Gear > Headbutt** acquires the
listed loose piece and resolves the exact `gear-hit` action at tick **37 / 37**.
The loose sections below do not establish pickup of a fixed arena structure.

| ID | Recorded physical piece | Venue |
|---|---|---|
| `env_chair_thrust` | `chair` | Yard |
| `env_bin_thrust` | `bin` | Yard |
| `env_ladder_thrust` | `ladder` | Yard |
| `env_rail_thrust` | `railPanel` | Yard |
| `env_steps_thrust` | `stepTread` | Yard |
| `env_case_thrust` | `case` | Yard |
| `env_pallet_thrust` | `slats` | Yard |
| `env_door_thrust` | `door` | Yard |
| `env_speaker_thrust` | `monitor` | Yard |

Their current status is **Recorded held route · quality open**. Pickup custody,
hand contact, guarded and missed takes, equipment clearance and recovery remain
independent review requirements.

### Twenty conditional surface outcomes

For every family below, `env_<family>_drop` is a **break** associated with the
initiating `takedown`, reached by **Grab > Guard + Throw onto fixture**.
`env_<family>_leap` is a **scenery-hit** associated with the initiating
`split_boot_kick`, reached by **Right + Fly into fixture**. The surface tag is
not an independent selectable move or a new Drop/Leap button.

| Family: both `_drop` and `_leap` IDs | Physical piece | Venue | Drop tick, both seats | Leap tick, both seats |
|---|---|---|---:|---:|
| `env_chair` | `chair` | Yard | 85 | 20 |
| `env_bin` | `bin` | Yard | 85 | 18 |
| `env_ladder` | `ladder` | Yard | 85 | 21 |
| `env_rail` | `rail` | Yard | 85 | 17 |
| `env_steps` | `steps` | Dome | 85 | 17 |
| `env_case` | `case` | Yard | 85 | 21 |
| `env_pallet` | `pallet` | Yard | 85 | 17 |
| `env_door` | `door` | Yard | 85 | 21 |
| `env_speaker` | `speakerLeft` | Yard | 85 | 17 |
| `env_table` | `table` | Yard | 64 | 17 |

Their current status is **Recorded conditional event · quality open**. Review
the initiating hit, the exact surface event, defense, equipment state and
recovery in one continuous sequence. Saved cards, rooms, lessons and formats
without the recorded policy retain their own route and inventory boundaries.

## Reproduce and check

The scoped generator reads the pinned quality snapshot and the two existing
route ledgers. It changes only the current CSV. It rejects missing/duplicate
IDs, incomplete seat evidence, comparison-only records and incorrect
action/event identities. It does not regenerate the historical research
artifacts or promote any signoff.

```sh
# tools/move-route-reconciliation.mjs
node tools/move-route-reconciliation.mjs --check
node tools/move-route-reconciliation.mjs --write
node --test tools/tests/combat-route-reconciliation.test.mjs
```

The broader `tools/build-quality.mjs` also applies the same reconciliation after
its other evidence builders. Its inventory check uses the existing validated
catalog, so `ground`, `ground_head_bop`, `ground_punch` and `leg_drag` count once
when mat combat implements the corresponding league ID. The frozen total stays
539; missing, additional, replaced or duplicate identities still fail. This
change does not claim to refresh those other builders' historical inputs. The
focused tests prove the exact 32-row change,
all 539 preserved identities, every unchanged non-route cell and byte identity
of the original semantic, route and motion artifacts.
