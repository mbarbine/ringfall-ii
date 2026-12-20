# Grapple and movement follow-up

Current rules: the authored rear switch owns root positions only during ticks 0–19. Afterward, the pair's settled root positions belong to normal clearance and subsequent inputs, not the original switch anchor. Earlier rules retain their existing path. This removes a plausible contributor to repeated circular corrections; the user-reported screenshot remains un-reproduced in a live browser.

The concurrent main commit f03278e7 already exposes the named slam in the contextual action row and More tray, bounds speed- and traction-dependent heading changes, and adds actual authority and browser journeys for slams, lock expiry, and running jumps. Preserve those changes. Evidence now keeps cumulative kinetic jump, skid and landing solver counts even after the rolling frame window expires.

Executed on Node 22.16.0: 3/3 standalone grip-movement-polish tests, including 3,240 headings, 486,000 pivot updates and the rear-turn boundary. Added both-seat authority regression for a settled rear switch translated after completion. The full authenticated checkout is unavailable in the current runner (GitHub DNS), so simulation integration and browser tests remain unexecuted. No live screenshot or deployment verification is claimed.
