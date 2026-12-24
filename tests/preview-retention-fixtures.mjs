// tests/preview-retention-fixtures.mjs
// Fixtures use synthetic resource metadata and never borrow local credentials.
import assert from 'node:assert/strict';
import {observePreviews} from '../tools/cloudflare-preview-inventory.mjs';
import {evidenceSchema, previewTarget, seal} from '../tools/preview-retention-common.mjs';

export const account = 'f1ac50e4b31352abecc790ae1cde443a';
export const token = 'synthetic-read-only-token-' + 't'.repeat(24);
export const env = {CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_API_TOKEN: token};
export const collectedAt = '2026-12-24T12:00:00.000Z';
export const githubAt = '2026-12-24T12:15:00.000Z';
export const plannedAt = '2026-12-24T12:30:00.000Z';
export const oldAt = '2026-12-02T12:00:00.000Z';
export const commit = 'a'.repeat(40);
export const id = number => number.toString(16).padStart(32, '0');
export const previewId = id(1), namespaceId = id(1001), deploymentId = id(2001);
export function preview(overrides = {}) {
  return {id: previewId, name: 'upgrade/old-match', slug: 'upgrade-old-match',
    created_on: '2026-12-01T12:00:00.000Z', updated_on: oldAt, deployed_on: oldAt,
    tags: ['private-tag-' + token], urls: ['https://preview.example.invalid/?token=' + token], ...overrides};
}
export function namespace(overrides = {}) {
  return {id: namespaceId, name: 'private-namespace-name', class: 'FightLab', script: previewTarget.worker,
    use_sqlite: true, preview: {id: previewId, name: 'upgrade/old-match'}, ...overrides};
}
export function deployment(overrides = {}) {
  return {id: deploymentId, created_on: oldAt,
    annotations: {'workers/commit_sha': commit, 'workers/pull_request_number': '40',
      'workers/repository_url': 'https://github.com/' + previewTarget.repository,
      'workers/pull_request_url': `https://github.com/${previewTarget.repository}/pull/40`,
      'workers/message': 'private-message-' + token},
    bindings: [{type: 'durable_object_namespace', name: 'LAB', class_name: 'FightLab', namespace_id: namespaceId},
      {type: 'secret_text', name: 'PRIVATE_TOKEN', text: token}, {type: 'plain_text', name: 'PRIVATE_ACCOUNT', text: account}],
    env: {PRIVATE: {type: 'secret_text', text: token}}, author_email: 'private@example.invalid',
    modules: [{name: 'private-module', content_base64: token}], assets: {jwt: 'private-jwt'},
    urls: ['https://preview.example.invalid/?token=' + token], ...overrides};
}
export function transport({previews = [preview()], namespaces = [namespace()], deploymentFor = () => deployment(), override} = {}) {
  const calls = [], passes = {previews: 0, namespaces: 0};
  const fetchImpl = async (url, options) => {
    assert.equal(url.origin, 'https://api.cloudflare.com');
    assert.ok(url.pathname.startsWith(`/client/v4/accounts/${account}/workers/`));
    assert.equal(options.method, 'GET'); assert.equal(options.redirect, 'manual');
    assert.equal(options.cache, 'no-store'); assert.equal(options.credentials, 'omit');
    assert.equal(options.body, undefined); assert.deepEqual(options.headers, {Authorization: `Bearer ${token}`, Accept: 'application/json'});
    let kind, envelope, page = 0, pass = 0;
    if (url.pathname.endsWith('/previews') || url.pathname.endsWith('/namespaces')) {
      kind = url.pathname.endsWith('/previews') ? 'previews' : 'namespaces';
      page = Number(url.searchParams.get('page'));
      const perPage = Number(url.searchParams.get('per_page'));
      if (page === 1) passes[kind]++;
      pass = passes[kind];
      const source = kind === 'previews' ? previews : namespaces;
      const records = typeof source === 'function' ? source(pass) : source;
      const result = records.slice((page - 1) * perPage, page * perPage);
      envelope = {success: true, result, result_info: {page, per_page: perPage, count: result.length,
        total_count: records.length, total_pages: Math.ceil(records.length / perPage)}};
    } else {
      kind = 'deployment';
      assert.match(url.pathname, /\/workers\/plathorm-frwf-2\/previews\/[a-f0-9]{32}\/deployments\/latest$/);
      assert.equal(url.search, '', 'Do not request module or source-map bodies');
      envelope = {success: true, result: deploymentFor(url.pathname.split('/').at(-3))};
    }
    const call = {url, options, kind, page, pass}; calls.push(call);
    if (override) {
      const replaced = await override({...call, envelope: structuredClone(envelope), calls});
      if (replaced !== undefined) return replaced;
    }
    return Response.json(envelope);
  };
  return {fetchImpl, calls};
}
export async function fixtureInventory(options = {}, observation = {}) {
  const {fetchImpl, calls} = transport(options);
  return {inventory: await observePreviews({env, fetchImpl, now: () => collectedAt, ...observation}), calls};
}
export function githubEvidence(inventory) {
  return {schema: evidenceSchema, repository: previewTarget.repository,
    inventorySha256: inventory.integrity.sha256, observedAt: githubAt,
    openPullRequests: {repository: previewTarget.repository, state: 'open', complete: true, pagesRead: 1,
      totalCount: 0, observedAt: githubAt, records: []},
    pullRequests: [{number: 40, state: 'closed', merged: true, headRepository: previewTarget.repository,
      headRef: 'upgrade/old-match', headSha: commit, baseRef: 'main', observedAt: githubAt,
      closedAt: '2026-12-03T12:00:00.000Z', mergedAt: '2026-12-03T12:00:00.000Z'}],
    branches: [{headRepository: previewTarget.repository, headRef: 'upgrade/old-match', exists: true,
      headSha: commit, protected: false, observedAt: githubAt}],
    retention: {complete: true, defaultBranch: 'main', observedAt: githubAt, protectedRefs: ['main'], activeRefs: [],
      protectedPreviewIds: [], activePreviewIds: [], protectedNamespaceIds: [], activeNamespaceIds: []}};
}
export function reseal(receipt) {
  const {integrity, ...payload} = structuredClone(receipt);
  return seal(payload);
}
