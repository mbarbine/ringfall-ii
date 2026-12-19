# Unleashed — paired motion and native GPU polish

Base `d910cde10ec871cf3ca0df27ad5f21b8c63e0a89` includes the merged playable GPU arena. Correct camera ownership so benchmark orbit never overwrites player camera tracking; restore arena focus after Start and Resume; digital movement overrides the whole analog vector instead of combining axes from two devices. Handle resize failures explicitly.

Production rules39 turnbuckle presentation uses six authored procedural key poses over the existing twenty-tick climb: reaching, lead foot placement, weight transfer, trailing foot placement and balanced perch. It preserves the old terminal height and authoritative takeoff timing. This is authored procedural choreography, not captured motion matching.

Paired lift support now uses weighted reach-sphere errors and a cumulative .34 m times support weight correction budget, rather than allowing six independent .14 m shifts. It stops on nonconvergence and measures the final support residual. Existing crown projection remains independent and may add its own clearance. The root and outcomes remain authoritative; no new rigid-body constraints or mesh collision are claimed.

Pure climb and two-hand projection assertions executed while authoring; added regression tests. Run `node --test tests/paired-motion.test.js tests/gpu-arena-clock.test.js`, full rig, browser and repository gates. Validate different wrestler heights, both climbing sides, all posts, grapples and release continuity on physical devices. Native GPU gameplay remains an opt-in simplified arena and production custom shader parity remains unverified.
