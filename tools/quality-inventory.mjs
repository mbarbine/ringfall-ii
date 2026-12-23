// tools/quality-inventory.mjs
// Validate the frozen register against the catalog's explicit league/mat identity rules.
import assert from 'node:assert/strict';
import {currentCatalog} from './combat-motion-review.mjs';

export function assertQualityInventory(ids,catalog=currentCatalog()) {
  assert.ok(Array.isArray(ids),'Quality inventory must list IDs');
  assert.ok(catalog instanceof Map,'Quality inventory requires a validated catalog');
  assert.equal(catalog.size,539,'The frozen registry must contain 539 identities');
  assert.equal(new Set(ids).size,ids.length,'Duplicate quality inventory ID');
  assert.deepEqual([...ids].sort(),[...catalog.keys()].sort(),'Quality inventory differs from the actual registry');
  return ids.length;
}
