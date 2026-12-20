# Tuned jump-to-flight continuity

The previous continuity pass records the actual configured jump height at attack initiation. This follow-up records the vertical velocity and remaining ascent when a tuned jump becomes an authored aerial strike or flying clinch. A bounded monotone Hermite envelope starts at that height. Descending jumps never gain elevation again; rising jumps may continue toward a bounded apex. The strike settles by the existing end-minus-six-ticks landing window; a flying clinch settles by its existing wind/contact tick. Existing limb choreography, input selection, horizontal travel, damage and contact timing are unchanged. Untuned jumps and ordinary ground launches retain the previous flight-pose curves.

The opt-in gameplay observer counts actual evaluated kinetic air handoffs and retains height, initial velocity and catch status. These measurements describe the evaluated vertical envelope, not the final mesh position or a guarantee of contact. Initial velocity is limited where necessary to preserve monotonicity.

Executed: Node 22.16.0, 2/2 new standalone tests, 1,564 handoff trajectories sampled at tenth-tick intervals. Also reran the previous three continuity tests against hash-matched source. Full checkout retry failed GitHub DNS; integrated Three.js rendering and Playwright remain unexecuted. No live deployment verification is claimed.
