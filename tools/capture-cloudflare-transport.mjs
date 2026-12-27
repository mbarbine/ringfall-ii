// tools/capture-cloudflare-transport.mjs
// One read-only transport for the capacity, build metadata and log collectors.
import {createHash} from 'node:crypto';

export const isAccountId = value => typeof value === 'string' && /^[a-f0-9]{32}$/i.test(value);
export const isCount = value => Number.isSafeInteger(value) && value >= 0;
export const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
export const unverified = reason => ({status:'unverified',reason});
export const accountScope = account => createHash('sha256').update(account.toLowerCase()).digest('hex');
export const successfulEnvelope = body => isRecord(body) && body.success === true && Array.isArray(body.errors) && body.errors.length === 0;

const endpoint = /^\/(?:workers\/durable_objects\/namespaces|builds\/account\/limits|builds\/builds\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}(?:\/logs)?)$/i;
export function readCredentials(env) {
  const account=env.CLOUDFLARE_ACCOUNT_ID, token=env.CLOUDFLARE_API_TOKEN;
  if (!account || !token) return unverified('missing-credentials');
  if (!isAccountId(account) || typeof token !== 'string' || !/^[\x21-\x7e]{1,512}$/.test(token)) return unverified('invalid-credentials');
  return {account,token};
}

// Keep credentials and raw response bodies inside the collector boundary.
export async function readProviderJson(path,{credentials,query,fetchImpl=fetch,timeoutMs,maxBytes}={}) {
  if (!endpoint.test(path) || !isAccountId(credentials?.account) || typeof credentials.token !== 'string' || !/^[\x21-\x7e]{1,512}$/.test(credentials.token)) return unverified('invalid-request');
  if (!isCount(timeoutMs) || timeoutMs<1 || timeoutMs>30000 || !isCount(maxBytes) || maxBytes<1 || maxBytes>16*1024*1024) return unverified('invalid-bounds');
  try {
    const url=new URL(`https://api.cloudflare.com/client/v4/accounts/${credentials.account}${path}`);
    if(query)url.search=new URLSearchParams(query);
    const response=await fetchImpl(url,{method:'GET',redirect:'error',credentials:'omit',signal:AbortSignal.timeout(timeoutMs),headers:{Authorization:`Bearer ${credentials.token}`,Accept:'application/json'}});
    if(!response.ok)return unverified(Number.isInteger(response.status)&&response.status>=400&&response.status<=599?`http-${response.status}`:'http-error');
    const reader=response.body?.getReader();
    if(!reader)return unverified('invalid-response');
    const chunks=[];let bytes=0;
    try {
      while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>maxBytes){await reader.cancel();return unverified('response-too-large');}chunks.push(value);}
    }finally{reader.releaseLock();}
    return {body:JSON.parse(Buffer.concat(chunks).toString('utf8')),bytes};
  }catch{return unverified('request-or-response-failed');}
}
