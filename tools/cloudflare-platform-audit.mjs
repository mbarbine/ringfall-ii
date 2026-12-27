// tools/cloudflare-platform-audit.mjs
// Read-only, bounded inventory of FRWF2's delivery and intelligence surfaces.
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const origin = 'https://api.cloudflare.com/client/v4';
const hostname = 'frwf2.ja1.io';
const workerName = 'plathorm-frwf-2';
const maxHostRows = 100;
const hexId = value => typeof value === 'string' && /^[a-f0-9]{32}$/i.test(value);
const uuid = value => typeof value === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(value);
const projectName = value => typeof value === 'string' && /^frwf2(?:[-_][a-z0-9_-]{1,56})?$/i.test(value);
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const count = value => Number.isSafeInteger(value) && value >= 0;
const bool = value => typeof value === 'boolean';
const knownValue = value => bool(value) || (typeof value === 'number' && Number.isFinite(value) && value >= 0) ||
  ['on','off','full','strict','flexible','1.0','1.1','1.2','1.3','standard','aggressive','basic','simplified','low','medium','high','essentially_off','under_attack','lossless','lossy','auto','fixed','sliding','constant','exponential','prepaid','postpaid','Standard','InfrequentAccess','default','eu','fedramp','apac','enam','wnam','weur','eeur','oc','disabled','enabled'].includes(value);
const zoneSettings = ['ssl','min_tls_version','tls_1_3','always_use_https','http2','http3','0rtt','websockets','ipv6','browser_cache_ttl','cache_level','development_mode','security_level','rocket_loader','polish','webp','early_hints','brotli','image_resizing','speed_brain'];
const phases = ['http_request_dynamic_redirect','http_request_transform','http_config_settings','http_request_origin','ddos_l7','http_request_firewall_custom','http_ratelimit','http_request_firewall_managed','http_request_sbfm','http_request_late_transform','http_request_cache_settings','http_response_headers_transform','http_response_compression'];
const limits = Object.freeze({ concurrency: 5, responseBytes: 1024 * 1024, timeoutMs: 10000, nested: 12, depth: 2 });
const absent = reason => ({ status: 'not-run', reason });
const unknown = (reason, httpStatus = null) => ({ status: 'unobserved', reason, httpStatus });
const check = (condition, reason = 'unexpected-shape') => { if (!condition) throw Error(reason); };
const numberOrNull = value => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
const boolOrNull = value => bool(value) ? value : null;
const scalarFields = (row, fields) => Object.fromEntries(fields.map(key => [key, knownValue(row[key]) ? row[key] : null]));
const projected = data => ({ data, partial: Object.values(data).some(value => value === null) });

async function boundedMap(items, fn) {
  let next = 0; const results = new Array(items.length);
  await Promise.all(Array.from({length: Math.min(items.length, limits.concurrency)}, async () => {
    while (next < items.length) { const index = next++; results[index] = await fn(items[index]); }
  }));
  return results;
}

function setting(row, key) {
  check(object(row) && row.id === key && knownValue(row.value));
  return projected({ value: row.value, editable: boolOrNull(row.editable) });
}
function ruleSummary(row) {
  check(object(row) && Array.isArray(row.rules) && row.rules.every(object));
  const enabled = row.rules.filter(rule => rule.enabled === true);
  const execute = enabled.filter(rule => rule.action === 'execute');
  const ids = [...new Set(execute.map(rule => rule.action_parameters?.id).filter(hexId).map(id => id.toLowerCase()))];
  const unresolvedExecuteReferences = execute.filter(rule => !hexId(rule.action_parameters?.id)).length;
  const actions = {};
  for (const rule of enabled) {
    const action = ['execute','skip','block','challenge','js_challenge','managed_challenge','log','rewrite','redirect','set_config','set_cache_settings','compress_response','route','serve_error','allow'].includes(rule.action) ? rule.action : 'other';
    actions[action] = (actions[action] ?? 0) + 1;
  }
  return { data: { rules: row.rules.length, enabled: enabled.length,
    unknownEnabled: row.rules.filter(rule => !bool(rule.enabled)).length,
    literalHostnameMentions: enabled.filter(rule => typeof rule.expression === 'string' && rule.expression.includes(hostname)).length,
    executeReferences: ids.length, unresolvedExecuteReferences, actions }, nestedIds: ids,
    partial: unresolvedExecuteReferences > 0 || row.rules.some(rule => !bool(rule.enabled)) };
}
function rulesCount(row) {
  check(object(row) && Array.isArray(row.rules) && row.rules.every(object));
  return { data: { rules: row.rules.length, enabled: row.rules.filter(rule => rule.enabled === true).length }, partial: row.rules.some(rule => !bool(rule.enabled)) };
}

// Exact-host lists are deliberately bounded. Missing pagination metadata or
// an unfinished page cannot certify the absence of a binding or DNS record.
function completePage(rows, info) {
  return object(info) && info.page === 1 && info.count === rows.length &&
    count(info.total_pages) && info.total_pages <= 1 && (info.total_pages !== 0 || rows.length === 0) && !info.cursor;
}
const sameHost = name => typeof name === 'string' && name.toLowerCase().replace(/\.$/, '') === hostname;
const dnsTypes = new Set(['A','AAAA','CAA','CERT','CNAME','DNSKEY','DS','HTTPS','LOC','MX','NAPTR','NS','OPENPGPKEY','PTR','SMIMEA','SRV','SSHFP','SVCB','TLSA','TXT','URI']);
function dnsSummary(rows, info) {
  check(Array.isArray(rows) && rows.length <= maxHostRows && rows.every(row => object(row) && sameHost(row.name)));
  const types = {};
  let proxied = 0, unproxied = 0, unknownProxy = 0, automaticTtl = 0, unknownTtl = 0, unknownType = 0;
  const fixed = [];
  for (const row of rows) {
    const type = dnsTypes.has(row.type) ? row.type : 'other';
    types[type] = (types[type] ?? 0) + 1;
    if (type === 'other') unknownType++;
    if (row.proxied === true) proxied++;
    else if (row.proxied === false) unproxied++;
    else unknownProxy++;
    if (row.ttl === 1) automaticTtl++;
    else if (count(row.ttl) && row.ttl > 1) fixed.push(row.ttl);
    else unknownTtl++;
  }
  const complete = completePage(rows, info);
  return {data:{records:rows.length,types,proxied,unproxied,unknownProxy,automaticTtl,unknownTtl,unknownType,
    fixedTtlMinSeconds:fixed.length?Math.min(...fixed):null,fixedTtlMaxSeconds:fixed.length?Math.max(...fixed):null,completePage:complete},
    partial:!complete || unknownProxy>0 || unknownTtl>0 || unknownType>0};
}
function workerDomainSummary(rows, info, zoneId, zoneName) {
  check(Array.isArray(rows) && rows.length <= maxHostRows && rows.every(row => object(row) && sameHost(row.hostname) &&
    row.zone_id === zoneId && (row.zone_name === undefined || row.zone_name === zoneName)));
  const expected = rows.filter(row => row.service === workerName);
  const otherWorker = rows.filter(row => typeof row.service === 'string' && row.service.length && row.service !== workerName).length;
  const unknownFields = rows.filter(row => typeof row.service !== 'string' || !row.service.length || !bool(row.enabled) || !bool(row.previews_enabled)).length;
  const complete = completePage(rows, info);
  return {data:{records:rows.length,expectedWorker:expected.length,otherWorker,enabledForExpectedWorker:expected.filter(row => row.enabled===true).length,
    previewsEnabled:rows.filter(row => row.previews_enabled===true).length,certificateIdPresent:expected.filter(row => uuid(row.cert_id)).length,
    unknownFields,completePage:complete},partial:!complete || unknownFields>0};
}

export async function observePlatform({ env = process.env, fetchImpl = fetch, now = () => new Date().toISOString(), timeoutMs = limits.timeoutMs } = {}) {
  check(Number.isInteger(timeoutMs) && timeoutMs > 0 && timeoutMs <= limits.timeoutMs, 'invalid-timeout');
  const account = env.CLOUDFLARE_ACCOUNT_ID, token = env.CLOUDFLARE_API_TOKEN;
  const out = { schema: 1, kind: 'frwf2-platform-metadata', hostname, startedAt: now(), status: 'not-run', observations: {},
    limitations: ['Read-only metadata; no production changes, request-path tests, usage, billing or release qualification.', 'Parent-zone settings can affect unrelated services; account media totals are opt-in and not FRWF2-specific.', 'Rule summaries do not evaluate expressions; hostname mentions are not effective matching. Nested traversal is bounded and limited to the verified zone.', 'Exact-host DNS and Worker domain reads are bounded to one page; certificate metadata is not live TLS proof.', 'No token, raw expressions, prompts, secrets, object names or provider error messages are retained.'] };
  const observations = out.observations;
  if (!hexId(account) || typeof token !== 'string' || !/^[\x21-\x7e]{1,512}$/.test(token)) {
    observations.credentials = absent('missing-or-invalid-credentials'); out.finishedAt = now(); return out;
  }
  const read = async (path, project) => {
    const controller = new AbortController(); let timer, reader, httpStatus = null, completed = false;
    const cancel = () => { controller.abort(); if (reader) void reader.cancel().catch(() => {}); };
    try {
      const result = await Promise.race([(async () => {
        const response = await fetchImpl(origin + path, {method:'GET', redirect:'manual', cache:'no-store', credentials:'omit', headers:{Authorization:'Bearer '+token,Accept:'application/json'},signal:controller.signal});
        if (controller.signal.aborted) { void response.body?.cancel().catch(() => {}); throw Error('timeout'); }
        httpStatus = response.status;
        if (!response.ok) { void response.body?.cancel().catch(() => {}); return unknown(response.status >= 300 && response.status < 400 ? 'redirect-refused' : 'http-error', httpStatus); }
        if (!(response.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json') || Number(response.headers.get('content-length')) > limits.responseBytes) {
          void response.body?.cancel().catch(() => {}); return unknown('invalid-or-oversized-response', httpStatus);
        }
        reader = response.body?.getReader(); if (!reader) return unknown('missing-body',httpStatus);
        const chunks=[]; let size=0;
        while(true) { const {done,value}=await reader.read(); if(done)break; size+=value.byteLength; if(size>limits.responseBytes){cancel();return unknown('oversized-response',httpStatus);} chunks.push(value); }
        const envelope=JSON.parse(Buffer.concat(chunks,size).toString('utf8'));
        if (!object(envelope) || envelope.success !== true) return unknown('api-error',httpStatus);
        const value=project(envelope.result,envelope.result_info);
        return {status:value.partial?'partial':'observed',httpStatus,data:value.data,...(value.nestedIds?{nestedIds:value.nestedIds}:{})};
      })(),new Promise(resolve=>{timer=setTimeout(()=>{cancel();resolve(unknown('timeout',httpStatus));},timeoutMs);})]);
      completed=true;return result;
    } catch { return unknown(controller.signal.aborted?'timeout':'invalid-or-unavailable-response',httpStatus); }
    finally { clearTimeout(timer); if(!completed)cancel(); }
  };
  const put = (key, result) => { const {nestedIds, ...safe} = result; observations[key] = safe; return nestedIds ?? []; };
  const jobs = [];
  const a='/accounts/'+account;
  const zoneId = env.FRWF_CF_ZONE_ID;
  if (hexId(zoneId)) {
    const z = '/zones/' + zoneId;
    const zone = await read(z, row => {check(object(row) && row.id === zoneId && row.account?.id === account && ['ja1.io',hostname].includes(row.name),'zone-mismatch');return {data:{scope:row.name===hostname?'hostname-zone':'parent-zone',active:row.status==='active'}};});
    put('zone',zone);
    if (zone.status==='observed') {
      const zoneName=zone.data.scope==='hostname-zone'?hostname:'ja1.io';
      const dnsQuery=new URLSearchParams({'name.exact':hostname,match:'all',page:'1',per_page:String(maxHostRows)});
      const domainQuery=new URLSearchParams({hostname,zone_id:zoneId});
      jobs.push({key:'zone.dns',path:z+'/dns_records?'+dnsQuery,project:dnsSummary});
      jobs.push({key:'worker.domain',path:a+'/workers/domains?'+domainQuery,project:(rows,info)=>workerDomainSummary(rows,info,zoneId,zoneName)});
      for (const key of zoneSettings) jobs.push({key:'zone.setting.'+key,path:z+'/settings/'+key,project:row=>setting(row,key)});
      for (const key of phases) jobs.push({key:'zone.phase.'+key,path:z+'/rulesets/phases/'+key+'/entrypoint',project:ruleSummary,zone:true});
      for(const [key,path] of [['tiered_cache_smart_topology_enable','tiered_cache_smart_topology_enable'],['cache_reserve','cache_reserve']]) jobs.push({key:'zone.cache.'+key,path:z+'/cache/'+path,project:row=>setting(row,key)});
    } else observations['zone.settings']=absent('zone-identity-not-verified');
  } else observations.zone=absent('explicit-zone-id-required');
  if(observations.zone.status!=='observed') {
    observations['zone.dns']=absent('zone-identity-not-verified');
    observations['worker.domain']=absent('zone-identity-not-verified');
  }
  // Inspect named resources only; never enumerate the account's buckets, DBs or gateways.
  const bucket=env.FRWF_R2_BUCKET;
  if(projectName(bucket)) {
    const b=a+'/r2/buckets/'+encodeURIComponent(bucket);
    jobs.push({key:'r2.bucket',path:b,project:row=>{check(object(row)&&row.name===bucket);return projected(scalarFields(row,['storage_class','jurisdiction','location']));}});
    for(const name of ['lifecycle','lock','cors'])jobs.push({key:'r2.'+name,path:b+'/'+name,project:rulesCount});
    jobs.push({key:'r2.publicAccess',path:b+'/domains/managed',project:row=>{check(object(row));return projected({enabled:boolOrNull(row.enabled)});}});
    jobs.push({key:'r2.localUploads',path:b+'/local-uploads',project:row=>{check(object(row));return projected({enabled:boolOrNull(row.enabled)});}});
  } else observations.r2=absent('explicit-frwf2-bucket-required');
  const database=env.FRWF_D1_DATABASE_ID;
  if(uuid(database))jobs.push({key:'d1.database',path:a+'/d1/database/'+database,project:row=>{check(object(row)&&row.uuid===database&&projectName(row.name));return projected({fileBytes:numberOrNull(row.file_size),tables:numberOrNull(row.num_tables),replication:['auto','disabled'].includes(row.read_replication?.mode)?row.read_replication.mode:null});}});
  else observations.d1=absent('explicit-frwf2-database-id-required');
  const gateway=env.FRWF_AI_GATEWAY_ID;
  if(projectName(gateway))jobs.push({key:'ai.gateway',path:a+'/ai-gateway/gateways/'+encodeURIComponent(gateway),project:row=>{check(object(row)&&row.id===gateway);return projected({...scalarFields(row,['authentication','byok_only','cache_ttl','cache_invalidate_on_update','collect_logs','rate_limiting_interval','rate_limiting_limit','rate_limiting_technique','retry_max_attempts','retry_delay','retry_backoff','zdr','logpush']),spendPolicyEnabled:boolOrNull(row.spend_limits?.enabled),spendPolicyRules:Array.isArray(row.spend_limits?.rules)?row.spend_limits.rules.length:null,dlpEnabled:boolOrNull(row.dlp?.enabled)});}});
  else observations.ai=absent('explicit-frwf2-gateway-required');
  const workflow=env.FRWF_WORKFLOW_NAME;
  if(projectName(workflow))jobs.push({key:'ai.workflow',path:a+'/workflows/'+encodeURIComponent(workflow),project:row=>{check(object(row)&&row.name===workflow);return {data:{configured:true}};}});
  else observations['ai.workflow']=absent('explicit-frwf2-workflow-required');
  const queue=env.FRWF_QUEUE_ID;
  if(hexId(queue))jobs.push({key:'queue',path:a+'/queues/'+queue,project:row=>{check(object(row)&&row.queue_id===queue&&projectName(row.queue_name));return projected({deliveryPaused:boolOrNull(row.settings?.delivery_paused),retentionSeconds:numberOrNull(row.settings?.message_retention_period),consumers:numberOrNull(row.consumers_total_count),producers:numberOrNull(row.producers_total_count)});}});
  else observations.queue=absent('explicit-frwf2-queue-id-required');
  if(env.FRWF_CF_ACCOUNT_MEDIA_SUMMARY==='1') {
    jobs.push({key:'account.images',path:a+'/images/v1/variants',project:row=>{check(object(row)&&object(row.variants));return {data:{variants:Object.keys(row.variants).length,accountWide:true}};}});
    jobs.push({key:'account.stream',path:a+'/stream/storage-usage',project:row=>{check(object(row));return projected({videoCount:numberOrNull(row.videoCount),storageMinutes:numberOrNull(row.totalStorageMinutes),storageLimitMinutes:numberOrNull(row.totalStorageMinutesLimit),accountWide:true});}});
  } else observations['account.media']=absent('account-wide-summary-not-requested');
  const rows=await boundedMap(jobs,async job=>({job,result:await read(job.path,job.project)}));
  let pending=[]; const seen=new Set(), omittedIds=new Set();
  let incompletePhases=0, phaseUnobserved=0, nestedRead=0, nestedPartial=0, nestedUnobserved=0;
  for(const {job,result} of rows){const ids=put(job.key,result);if(job.zone){pending.push(...ids);if(result.status!=='observed')incompletePhases++;if(result.status==='unobserved')phaseUnobserved++;}}
  // Resolve only bounded execute references in the same verified zone. Never emit identifiers or raw rules.
  for(let depth=1;depth<=limits.depth && pending.length;depth++) {
    const unique=[...new Set(pending)].filter(id=>!seen.has(id));const chosen=unique.slice(0,limits.nested-seen.size);for(const id of unique.slice(chosen.length))omittedIds.add(id);pending=[];
    const nested=await boundedMap(chosen,async id=>({id,result:await read('/zones/'+zoneId+'/rulesets/'+id,ruleSummary)}));
    for(const {id,result} of nested){
      seen.add(id);pending.push(...put('zone.nested.'+seen.size,result));
      if(result.status==='observed'||result.status==='partial')nestedRead++;
      if(result.status==='partial')nestedPartial++;
      if(result.status!=='observed'&&result.status!=='partial')nestedUnobserved++;
    }
  }
  for(const id of pending)if(!seen.has(id))omittedIds.add(id);
  for(const id of seen)omittedIds.delete(id);
  const omitted=omittedIds.size;
  observations['zone.nestedCoverage']={status:observations.zone?.status==='observed'?
    (phaseUnobserved===phases.length?'unobserved':omitted||incompletePhases||nestedPartial||nestedUnobserved?'partial':'observed'):'not-run',
    data:{attempted:seen.size,read:nestedRead,partial:nestedPartial,unobserved:nestedUnobserved,omitted,incompletePhases,phaseUnobserved,maximumDepth:limits.depth}};
  const statuses=Object.values(observations).map(row=>row.status);
  out.status=statuses.every(status=>status==='observed')?'observed':statuses.some(status=>status==='observed'||status==='partial')?'partial':'unobserved';
  out.finishedAt=now();return out;
}

if(process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const {values}=parseArgs({options:{output:{type:'string'}},strict:true});
    const file=resolve(values.output??'test-results/cloudflare-platform-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json');
    const result=await observePlatform();await mkdir(dirname(file),{recursive:true});await writeFile(file,JSON.stringify(result,null,2)+'\n',{mode:0o600,flag:'wx'});
    console.log('FRWF2 platform observation: '+result.status+'; receipt: '+file);process.exitCode=result.status==='observed'?0:1;
  } catch {console.error('FRWF2 platform audit failed; no existing receipt overwritten.');process.exitCode=2;}
}
