// tools/capture-cloudflare-build-status.mjs
// Distinguish exact provider build identities, not newest check per commit.
const sha = v => typeof v === 'string' && /^[0-9a-f]{40}$/i.test(v);
const uuid = v => typeof v === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v);
const status = r => r.status === 'completed' ? (r.conclusion === 'success' ? 'passed' : r.conclusion === 'failure' ? 'failed' : 'other') : ['queued','in_progress','pending','requested','waiting'].includes(r.status) ? 'pending' : 'unknown';
// Require an independent terminal provider outcome before accepting a check as success.
function providerStatus(build) {
  if (build.status === 'stopped') {
    if (build.buildOutcome === 'success') return 'passed';
    if (build.buildOutcome === 'fail') return 'failed';
    if (['skipped','cancelled','terminated'].includes(build.buildOutcome)) return 'other';
  }
  if (['queued','initializing','running'].includes(build.status) && build.buildOutcome == null) return 'pending';
  return 'unknown';
}
export function summarizeBuildChecks({head, checkFilter, checkPages, providerBuilds, activeVersions = null} = {}) {
  const unknown = reason => ({status:'unverified',reason,production:[],preview:[],unclassified:[],activeDeployment:'unverified',serving:'unverified'});
  if (checkFilter !== 'all') return unknown('all-checks-required');
  if (!sha(head) || !Array.isArray(checkPages) || checkPages.length === 0 || !Array.isArray(providerBuilds)) return unknown('missing-evidence');
  const checks = checkPages.flatMap(p => Array.isArray(p?.check_runs) ? p.check_runs : []);
  if (!checkPages.every(p => Array.isArray(p?.check_runs) && Number.isSafeInteger(p.total_count) && p.total_count === checks.length)) return unknown('incomplete-check-pages');
  if (new Set(checks.map(c=>c?.id)).size !== checks.length) return unknown('duplicate-check-id');
  const byBuild = new Map();
  for (const p of providerBuilds) {
    if (!uuid(p?.buildId) || !sha(p?.commitSha) || !['production','preview'].includes(p?.environment) || byBuild.has(p.buildId)) return unknown('ambiguous-provider-metadata');
    byBuild.set(p.buildId,p);
  }
  const output={status:'observed',head,production:[],preview:[],unclassified:[],activeDeployment:'unverified',serving:'unverified'};
  for(const c of checks) {
    if(c?.app?.slug!=='cloudflare-workers-and-pages') continue;
    if(c.head_sha!==head || !Number.isSafeInteger(c.id) || !uuid(c.external_id)) return unknown('invalid-check-identity');
    const p=byBuild.get(c.external_id);
    const githubOutcome=status(c);
    const row={checkId:c.id,buildId:c.external_id,outcome:'unverified',githubOutcome,providerOutcome:'unknown',versionId:null};
    if(!p || p.commitSha!==head) {output.unclassified.push(row);continue;}
    row.providerOutcome=providerStatus(p);
    if(row.providerOutcome!=='unknown' && row.providerOutcome===githubOutcome) row.outcome=githubOutcome;
    if(p.environment==='production' && row.outcome==='passed' && uuid(p.versionId)) row.versionId=p.versionId;
    output[p.environment].push(row);
  }
  if(Array.isArray(activeVersions) && activeVersions.length && activeVersions.every(v=>uuid(v?.versionId) && typeof v.percentage==='number' && Number.isFinite(v.percentage) && v.percentage>0 && v.percentage<=100) && new Set(activeVersions.map(v=>v.versionId)).size===activeVersions.length && Math.abs(activeVersions.reduce((sum,v)=>sum+v.percentage,0)-100)<1e-9){
    const known=new Set(output.production.filter(r=>r.outcome==='passed' && r.versionId).map(r=>r.versionId));
    output.activeDeployment=activeVersions.every(v=>known.has(v.versionId))?'active-version-matched':'active-version-unmatched';
  }
  // Active deployment metadata is not proof that custom-domain assets or health passed.
  return output;
}
