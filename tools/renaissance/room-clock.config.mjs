import base from '../../playwright.config.js';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
if(!process.env.FRWF_ROOM_CLOCK_OUT||process.env.FRWF_STATIC_PREVIEW==='1')
  throw Error('Use a fresh external FRWF_ROOM_CLOCK_OUT directory and the local Worker');
const root=fileURLToPath(new URL('../../',import.meta.url));
const url='http://127.0.0.1:4197';
export default {...base,testDir:join(root,'tests/browser'),testMatch:'**/multiplayer-input.spec.js',
  use:{...base.use,baseURL:url},webServer:{url,cwd:root,reuseExistingServer:false,timeout:120_000,
    command:'npm run build && node tools/renaissance/room-clock-host.mjs'}};
