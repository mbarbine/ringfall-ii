// edge/sql-indexes.js
// Index only existing request-path predicates; no schema or authority changes.
const indexes = Object.freeze({
  admission: Object.freeze([
    'CREATE INDEX IF NOT EXISTS admission_windows_expiry ON admission_windows(expires)',
  ]),
  ladder: Object.freeze([
    'CREATE INDEX IF NOT EXISTS standings_ranked_order ON standings(rating DESC,wins DESC,player) WHERE played>0',
    'CREATE INDEX IF NOT EXISTS entrants_unassigned_order ON entrants(rules,expires) WHERE room IS NULL',
    'CREATE INDEX IF NOT EXISTS entrants_room_seat ON entrants(room,seat) WHERE room IS NOT NULL',
  ]),
  registry: Object.freeze([
    'CREATE INDEX IF NOT EXISTS publish_limits_window ON publish_limits(window)',
  ]),
});
export function ensureSqlIndexes(sql, scope) {
  if (!Object.hasOwn(indexes, scope)) throw Error('Unknown SQL index scope');
  for (const statement of indexes[scope]) sql.exec(statement);
}
