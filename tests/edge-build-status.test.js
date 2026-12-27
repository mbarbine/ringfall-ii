// tests/edge-build-status.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {summarizeBuildChecks} from '../tools/capture-cloudflare-build-status.mjs';
const head='2330240de378df3fb636b395a4ed9650dd781626';
const prod='9bf17a3c-7686-4a63-9907-9ab0e4081245',preview='ef3e7617-6776-4c7f-a447-c1a825d98344',version='affad1a4-1f7b-4dbf-8bd8-db1a1ab09e9a';
const check=(id,build,conclusion)=>({id,external_id:build,head_sha:head,status:'completed',conclusion,app:{slug:'cloudflare-workers-and-pages'}});
const rows=[check(161015537373,preview,'failure'),check(161014763717,prod,'success')];
const providerBuilds=[{buildId:prod,commitSha:head,environment:'production',versionId:version},{buildId:preview,commitSha:head,environment:'preview'}];
const run=(overrides={})=>summarizeBuildChecks({head,checkFilter:'all',checkPages:[{total_count:2,check_runs:rows}],providerBuilds,...overrides});
test('incident receipt: failed preview does not override successful production',()=>{const r=run();assert.equal(r.production[0].outcome,'passed');assert.equal(r.preview[0].outcome,'failed');assert.equal(r.serving,'unverified');});
test('latest-only or truncated pages cannot establish complete evidence',()=>assert.equal(run({checkPages:[{total_count:2,check_runs:[rows[0]]}]}).reason,'incomplete-check-pages'));
test('missing branch metadata is unknown, never inferred from link or version',()=>{const r=run({providerBuilds:[]});assert.equal(r.unclassified.length,2);assert.equal(r.production.length,0);});
test('wrong head metadata is unclassified',()=>assert.equal(run({providerBuilds:[{...providerBuilds[0],commitSha:'0'.repeat(40)}]}).unclassified.length,2));
test('duplicate IDs fail closed',()=>assert.equal(run({checkPages:[{total_count:2,check_runs:[rows[0],rows[0]]}]}).reason,'duplicate-check-id'));
test('ambiguous provider metadata fails closed',()=>assert.equal(run({providerBuilds:[providerBuilds[0],{...providerBuilds[0],environment:'preview'}]}).reason,'ambiguous-provider-metadata'));
test('all active versions must match, including gradual deployments',()=>{assert.equal(run({activeVersions:[{versionId:version,percentage:100}]}).activeDeployment,'active-version-matched');assert.equal(run({activeVersions:[{versionId:version,percentage:90},{versionId:preview,percentage:10}]}).activeDeployment,'active-version-unmatched');});
test('partial or malformed traffic allocation is unverified',()=>assert.equal(run({activeVersions:[{versionId:version,percentage:99}]}).activeDeployment,'unverified'));
test('default latest-only filter must never be accepted even when totals match',()=>assert.equal(run({checkFilter:'latest',checkPages:[{total_count:1,check_runs:[rows[0]]}]}).reason,'all-checks-required'));
