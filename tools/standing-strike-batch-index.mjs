// Single catalog consumed by rig tests, the browser audit and atlas.
import original_hits from './standing-strike-audit-cases.json' with {type:'json'};
import next50_hits from './standing-strike-audit-next50.json' with {type:'json'};
import next50_defense from './standing-strike-defense-cases.json' with {type:'json'};
import next50_links from './standing-strike-linked-pairs.json' with {type:'json'};
import next50_named from './standing-strike-named-combos.json' with {type:'json'};
import next24_hits from './standing-strike-audit-next24.json' with {type:'json'};
import next24_defense from './standing-strike-defense-next24.json' with {type:'json'};
import next24_links from './standing-strike-linked-next24.json' with {type:'json'};
import next24_named from './standing-strike-named-next24.json' with {type:'json'};
import batch4_hits from './standing-strike-audit-batch4.json' with {type:'json'};
import batch4_defense from './standing-strike-defense-batch4.json' with {type:'json'};
import batch4_links from './standing-strike-linked-batch4.json' with {type:'json'};
import batch4_named from './standing-strike-named-batch4.json' with {type:'json'};
import batch5_hits from './standing-strike-audit-batch5.json' with {type:'json'};
import batch5_defense from './standing-strike-defense-batch5.json' with {type:'json'};
import batch5_links from './standing-strike-linked-batch5.json' with {type:'json'};
import batch5_named from './standing-strike-named-batch5.json' with {type:'json'};

import batch6_hits from './standing-strike-audit-batch6.json' with {type:'json'};
import batch6_defense from './standing-strike-defense-batch6.json' with {type:'json'};
import batch6_links from './standing-strike-linked-batch6.json' with {type:'json'};
import batch6_named from './standing-strike-named-batch6.json' with {type:'json'};

export const standingAuditBatches=Object.freeze({
 original:Object.freeze({count:20,hits:original_hits}),
 next50:Object.freeze({count:50,hits:next50_hits,defense:next50_defense,links:next50_links,named:next50_named}),
 next24:Object.freeze({count:24,hits:next24_hits,defense:next24_defense,links:next24_links,named:next24_named}),
 batch4:Object.freeze({count:20,hits:batch4_hits,defense:batch4_defense,links:batch4_links,named:batch4_named}),
 batch5:Object.freeze({count:16,hits:batch5_hits,defense:batch5_defense,links:batch5_links,named:batch5_named}),
 batch6:Object.freeze({count:12,hits:batch6_hits,defense:batch6_defense,links:batch6_links,named:batch6_named}),
});
export const standingStrikeBatches=Object.freeze(Object.fromEntries(Object.entries(standingAuditBatches).map(([id,b])=>[id,b.hits])));
export const standingDefenseBatches=Object.freeze(Object.fromEntries(Object.entries(standingAuditBatches).filter(([,b])=>b.defense).map(([id,b])=>[id,b.defense])));
export const standingLinkCases=Object.freeze(Object.assign({},...Object.values(standingAuditBatches).map(b=>b.links)));
