// tools/preview-retention-plan.mjs
// Rank exact historical preview matches for review while retaining every remote resource.
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {argumentPairs, canonical, digest, evidenceSchema, fail, fingerprint, hasValidSeal, integer,
  inventoryCoverage, inventorySchema, object, planSchema, previewLimits, previewTarget, publicError,
  readBoundedJson, refName, repositoryName, resourceId, seal, sha, symbolName, timestamp, validPreview,
  writeReceipt} from './preview-retention-common.mjs';

const day = 24 * 60 * 60 * 1000;
const unique = rows => [...new Set(rows)];
const positive = value => integer(value) && value > 0;
const arrayOf = (value, check) => Array.isArray(value) && value.length <= previewLimits.evidenceRecords && value.every(check);
const uniqueArray = (value, check) => arrayOf(value, check) && new Set(value).size === value.length;
const dated = value => timestamp(value) !== null;
const validHead = row => object(row) && positive(row.number) && repositoryName(row.headRepository) && refName(row.headRef) && sha(row.headSha);
const validPullRequest = row => validHead(row) && ['open', 'closed'].includes(row.state) && typeof row.merged === 'boolean' &&
  refName(row.baseRef) && dated(row.observedAt) && (row.closedAt === null || dated(row.closedAt)) && (row.mergedAt === null || dated(row.mergedAt));
const validBranch = row => object(row) && repositoryName(row.headRepository) && refName(row.headRef) && typeof row.exists === 'boolean' &&
  typeof row.protected === 'boolean' && dated(row.observedAt) && (row.exists ? sha(row.headSha) : row.headSha === null);
const exclusionKeys = ['protectedRefs', 'activeRefs', 'protectedPreviewIds', 'activePreviewIds', 'protectedNamespaceIds', 'activeNamespaceIds'];
const reviewGates = ['fresh-resource-identity-and-ownership-review', 'active-room-show-and-build-review',
  'stored-data-retention-or-backup-decision', 'cross-worker-and-preview-dependency-review',
  'resource-specific-owner-approval'];

function fresh(value, nowMs) {
  const parsed = timestamp(value);
  return parsed !== null && nowMs - Date.parse(parsed) <= previewLimits.freshnessMs && Date.parse(parsed) <= nowMs + 5 * 60 * 1000;
}
function safeFingerprint(value) { try { return fingerprint(value); } catch { return null; } }
function observedAfterInventory(value, inventory, evidence, nowMs) {
  return fresh(value, nowMs) && Date.parse(value) >= Date.parse(inventory?.finishedAt) && Date.parse(value) <= Date.parse(evidence?.observedAt);
}
function evidenceProblems(evidence, inventory, nowMs) {
  const problems = [];
  if (!object(evidence) || evidence.schema !== evidenceSchema || evidence.repository !== previewTarget.repository) return ['github-evidence-missing-or-unrecognized'];
  if (!digest(evidence.inventorySha256) || evidence.inventorySha256 !== inventory?.integrity?.sha256) problems.push('github-evidence-inventory-mismatch');
  if (!fresh(evidence.observedAt, nowMs) || Date.parse(evidence.observedAt) < Date.parse(inventory?.finishedAt)) problems.push('github-evidence-stale-or-predates-inventory');
  const open = evidence.openPullRequests;
  if (!object(open) || open.complete !== true || open.state !== 'open' || open.repository !== previewTarget.repository ||
      !positive(open.pagesRead) || open.pagesRead > previewLimits.evidenceRecords ||
      !arrayOf(open.records, row => validHead(row) && row.state === 'open') || open.totalCount !== open.records.length ||
      new Set(open.records.map(row => row.number)).size !== open.records.length ||
      !observedAfterInventory(open.observedAt, inventory, evidence, nowMs)) problems.push('open-pull-request-coverage-incomplete');
  if (!arrayOf(evidence.pullRequests, validPullRequest) ||
      new Set(evidence.pullRequests.map(row => row.number)).size !== evidence.pullRequests.length) problems.push('pull-request-evidence-ambiguous');
  if (!arrayOf(evidence.branches, validBranch) || new Set(evidence.branches.map(row => `${row.headRepository}:${row.headRef}`)).size !== evidence.branches.length)
    problems.push('branch-evidence-ambiguous');
  const retention = evidence.retention;
  if (!object(retention) || retention.complete !== true || retention.defaultBranch !== 'main' ||
      !observedAfterInventory(retention.observedAt, inventory, evidence, nowMs) ||
      exclusionKeys.some(key => !uniqueArray(retention[key], key.endsWith('Refs') ? refName : resourceId))) problems.push('retention-exclusions-incomplete');
  return problems;
}

export function planPreviewRetention({inventory, evidence, now = new Date().toISOString(), minimumAgeDays = 7} = {}) {
  if (!Number.isSafeInteger(minimumAgeDays) || minimumAgeDays < 0 || minimumAgeDays > 365 || !dated(now)) fail('invalid-options');
  const nowMs = Date.parse(now), globalHoldReasons = [];
  const validIdentity = object(inventory) && inventory.schema === inventorySchema && object(inventory.target) && canonical(inventory.target) === canonical(previewTarget);
  if (!validIdentity) globalHoldReasons.push('inventory-target-or-schema-invalid');
  if (!hasValidSeal(inventory)) globalHoldReasons.push('inventory-integrity-invalid');
  const coverage = inventoryCoverage(inventory);
  if (!coverage.complete) globalHoldReasons.push('inventory-pagination-incomplete');
  if (coverage.stability !== 'unchanged') globalHoldReasons.push(coverage.stability === 'changed' ? 'inventory-changed' : 'inventory-stability-unknown');
  if (!fresh(inventory?.startedAt, nowMs) || !fresh(inventory?.finishedAt, nowMs) || Date.parse(inventory?.startedAt) > Date.parse(inventory?.finishedAt))
    globalHoldReasons.push('inventory-stale-or-time-unknown');
  if (!Array.isArray(inventory?.deployments) || inventory.deployments.length > previewLimits.previews ||
      inventory.deployments.some(row => !object(row) || !resourceId(row.previewId)) ||
      new Set(inventory.deployments.map(row => row.previewId)).size !== inventory.deployments.length) globalHoldReasons.push('deployment-evidence-ambiguous');
  globalHoldReasons.push(...evidenceProblems(evidence, inventory, nowMs));

  // Include resources seen on either pass so a changed snapshot cannot silently omit a row.
  const previews = new Map();
  for (const stage of ['before', 'after']) {
    const records = inventory?.[stage]?.previews?.records;
    if (Array.isArray(records)) for (const row of records.slice(0, previewLimits.previews)) if (validPreview(row)) previews.set(row.id, row);
  }
  const namespaceRows = coverage.complete ? inventory.after.namespaces.records : [];
  const deployments = Array.isArray(inventory?.deployments) ? inventory.deployments.slice(0, previewLimits.previews).filter(row => object(row) && resourceId(row.previewId)) : [];
  const pullRequests = arrayOf(evidence?.pullRequests, validPullRequest) ? evidence.pullRequests : [];
  const branches = arrayOf(evidence?.branches, validBranch) ? evidence.branches : [];
  const openRows = arrayOf(evidence?.openPullRequests?.records, row => validHead(row) && row.state === 'open') ? evidence.openPullRequests.records : [];
  const retention = object(evidence?.retention) ? evidence.retention : {};
  const excluded = (key, value) => Array.isArray(retention[key]) && retention[key].includes(value);
  const rows = [];
  for (const preview of [...previews.values()].sort((a, b) => a.id.localeCompare(b.id))) {
    const reasons = [...globalHoldReasons];
    const deployment = deployments.find(row => row.previewId === preview.id);
    const data = object(deployment?.data) ? deployment.data : null;
    const provenance = object(data?.provenance) ? data.provenance : {};
    const owned = namespaceRows.filter(row => row.previewOwner.state === 'observed' && row.previewOwner.id === preview.id);
    const namespaceIds = owned.map(row => row.id).sort();
    const pr = pullRequests.find(row => row.number === provenance.pullRequestNumber);
    const branch = pr ? branches.find(row => row.headRepository === pr.headRepository && row.headRef === pr.headRef) : null;
    if (preview.name === 'main' || excluded('protectedRefs', preview.name) || excluded('protectedPreviewIds', preview.id)) reasons.push('protected-preview-or-ref');
    if (excluded('activeRefs', preview.name) || excluded('activePreviewIds', preview.id)) reasons.push('active-preview-or-ref');
    if (namespaceIds.some(id => excluded('protectedNamespaceIds', id))) reasons.push('protected-namespace');
    if (namespaceIds.some(id => excluded('activeNamespaceIds', id))) reasons.push('active-namespace');
    if (preview.deploymentState === 'never-deployed') reasons.push('never-deployed-retain');
    else if (preview.deploymentState !== 'deployed') reasons.push('deployment-state-unknown');
    if (!preview.name || !preview.slug || !preview.createdAt || !preview.updatedAt || !preview.deployedAt) reasons.push('preview-metadata-unknown');
    if (deployment?.state !== 'observed' || !resourceId(data?.id) || !dated(data?.createdAt) || !dated(deployment?.observedAt) ||
        Date.parse(deployment?.observedAt) < Date.parse(inventory?.startedAt) || Date.parse(deployment?.observedAt) > Date.parse(inventory?.finishedAt)) reasons.push('latest-deployment-unverified');
    if (provenance.repository !== previewTarget.repository || !positive(provenance.pullRequestNumber) || !sha(provenance.commitSha) ||
        ![null, true, false].includes(provenance.pullRequestUrlMatches) || provenance.pullRequestUrlMatches === false)
      reasons.push('deployment-provenance-unknown-or-conflicting');
    if (!pr) reasons.push('pull-request-evidence-missing');
    else {
      if (!observedAfterInventory(pr.observedAt, inventory, evidence, nowMs)) reasons.push('pull-request-evidence-stale');
      if (pr.state !== 'closed') reasons.push('pull-request-open');
      if (pr.merged !== true || !dated(pr.closedAt) || !dated(pr.mergedAt)) reasons.push('merged-pull-request-required');
      if (pr.headRepository !== previewTarget.repository || pr.headSha !== provenance.commitSha || pr.headRef !== preview.name || pr.baseRef !== 'main') reasons.push('pull-request-identity-conflict');
      if (pr.headRef === 'main' || excluded('protectedRefs', pr.headRef)) reasons.push('protected-preview-or-ref');
      if (excluded('activeRefs', pr.headRef)) reasons.push('active-preview-or-ref');
      if (openRows.some(row => row.headRepository === pr.headRepository && row.headRef === pr.headRef)) reasons.push('open-pull-request-on-branch');
      if (pullRequests.some(row => row.number !== pr.number && row.headRepository === pr.headRepository && row.headRef === pr.headRef &&
          (row.state === 'open' || (dated(row.closedAt) && Date.parse(row.closedAt) > Date.parse(pr.closedAt))))) reasons.push('branch-reuse-evidence');
    }
    if (!branch) reasons.push('current-branch-unverified');
    else {
      if (!observedAfterInventory(branch.observedAt, inventory, evidence, nowMs)) reasons.push('current-branch-stale');
      if (branch.protected) reasons.push('protected-current-branch');
      if (branch.exists && branch.headSha !== provenance.commitSha) reasons.push('branch-tip-changed');
    }
    if (!owned.length) reasons.push('namespace-ownership-unknown');
    if (owned.some(row => row.workerScope !== 'target' || !symbolName(row.className) || row.storage === 'unknown')) reasons.push('namespace-ownership-conflict-or-incomplete');
    const bindings = data?.durableObjectBindings;
    if (!Array.isArray(bindings) || bindings.length > 256 || bindings.some(binding => !object(binding) || !symbolName(binding.name) || !symbolName(binding.className) ||
        !['omitted', 'self', 'external', 'unknown'].includes(binding.scriptScope) || !(binding.namespaceId === null || resourceId(binding.namespaceId)))) reasons.push('namespace-bindings-unknown');
    else {
      if (new Set(bindings.map(binding => binding.name)).size !== bindings.length) reasons.push('namespace-bindings-ambiguous');
      for (const binding of bindings) {
        if (['external', 'unknown'].includes(binding.scriptScope)) reasons.push('external-or-unknown-namespace-binding');
        if (binding.namespaceId ? !owned.some(row => row.id === binding.namespaceId && row.className === binding.className)
          : owned.filter(row => row.className === binding.className).length !== 1) reasons.push('namespace-binding-owner-unresolved');
      }
    }
    if (deployments.some(other => other.previewId !== preview.id && Array.isArray(other.data?.durableObjectBindings) &&
        other.data.durableObjectBindings.some(binding => namespaceIds.includes(binding?.namespaceId)))) reasons.push('namespace-referenced-by-another-preview');
    const activityTimes = [preview.createdAt, preview.updatedAt, preview.deployedAt, data?.createdAt, pr?.closedAt, pr?.mergedAt];
    const lastRelevantAt = activityTimes.every(dated) ? new Date(Math.max(...activityTimes.map(value => Date.parse(value)))).toISOString() : null;
    if (!lastRelevantAt) reasons.push('retention-age-unknown');
    else if (Date.parse(lastRelevantAt) > nowMs || nowMs - Date.parse(lastRelevantAt) < minimumAgeDays * day) reasons.push('retention-age-not-met');
    if (preview.createdAt && ((preview.updatedAt && Date.parse(preview.updatedAt) < Date.parse(preview.createdAt)) ||
        (preview.deployedAt && Date.parse(preview.deployedAt) < Date.parse(preview.createdAt)))) reasons.push('preview-timestamps-conflict');
    const holdReasons = unique(reasons).sort();
    rows.push({previewId: preview.id, name: preview.name, slug: preview.slug,
      latestDeploymentId: resourceId(data?.id) ? data.id : null,
      pullRequestNumber: positive(provenance.pullRequestNumber) ? provenance.pullRequestNumber : null,
      observedOwnedNamespaceIds: namespaceIds, currentBranchExists: branch?.exists ?? null, lastRelevantAt,
      classification: holdReasons.length ? 'held' : 'manual-review-candidate', disposition: 'retain', holdReasons,
      activityAssessment: 'unobserved', storedDataAssessment: 'unobserved', dependencyExclusivity: 'unverified',
      reviewRequired: [...reviewGates], deletionAuthorized: false});
  }
  return seal({schema: planSchema, target: {...previewTarget}, observedAt: timestamp(now),
    status: globalHoldReasons.length ? 'blocked' : 'review-only',
    source: {inventorySha256: digest(inventory?.integrity?.sha256) ? inventory.integrity.sha256 : null,
      githubEvidenceSha256: evidence === undefined ? null : safeFingerprint(evidence), coverage},
    policy: {minimumAgeDays, mergedOnly: true, maximumEvidenceAgeHours: 24, immutableProtectedRefs: ['main'],
      inventoryMustBeUnchanged: true, evidenceMustFollowInventory: true, deletionAuthorized: false},
    globalHoldReasons: unique(globalHoldReasons).sort(), records: rows,
    summary: {observedPreviews: rows.length, retained: rows.length,
      manualReviewCandidates: rows.filter(row => row.classification === 'manual-review-candidate').length,
      guaranteedNamespaceSavings: null, appliedChanges: 0},
    limitations: ['This offline plan never connects to Cloudflare or GitHub and cannot authenticate supplied evidence.',
      'Every resource remains retained. A manual-review classification is not permission to delete a Preview, namespace or branch.',
      'Merged/closed PRs, an unchanged branch and no open PR do not establish inactive rooms, disposable data or exclusive dependencies.',
      'A surviving branch can recreate its Preview on a future push. Current-tip evidence does not prove the complete history of branch reuse.',
      'GitHub coverage and active/protected exclusions are explicit assertions from the evidence collector, not independent live checks.',
      'Namespace IDs are observed ownership metadata, not a guaranteed capacity recovery or a data-loss assessment.',
      'The default seven-day review threshold is a tool policy, not an existing Cloudflare retention setting.'],
    exitCode: globalHoldReasons.length ? 1 : 0});
}

export function parsePlanArgs(args) {
  const options = argumentPairs(args, ['--inventory', '--github-evidence', '--output', '--minimum-age-days']);
  if (!options['--inventory'] || !options['--output']) fail('inventory-and-output-required');
  const rawAge = options['--minimum-age-days'];
  if (rawAge !== undefined && !/^(?:0|[1-9][0-9]{0,2})$/.test(rawAge)) fail('invalid-options');
  const minimumAgeDays = rawAge === undefined ? 7 : Number(rawAge);
  if (minimumAgeDays > 365) fail('invalid-options');
  return {inventoryPath: resolve(options['--inventory']), evidencePath: options['--github-evidence'] ? resolve(options['--github-evidence']) : null,
    output: resolve(options['--output']), minimumAgeDays};
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const {inventoryPath, evidencePath, output, minimumAgeDays} = parsePlanArgs(process.argv.slice(2));
    const receipt = await writeReceipt(output, async () => planPreviewRetention({inventory: await readBoundedJson(inventoryPath),
      evidence: evidencePath ? await readBoundedJson(evidencePath) : undefined, minimumAgeDays}));
    console.log(`Preview retention: ${receipt.status}; retained ${receipt.summary.retained}; manual-review candidates ${receipt.summary.manualReviewCandidates}; changes 0.`);
    process.exitCode = receipt.exitCode;
  } catch (error) { console.error(`Preview retention: ${publicError(error)}.`); process.exitCode = 1; }
}
