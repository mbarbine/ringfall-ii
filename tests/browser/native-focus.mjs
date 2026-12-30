// The main Playwright session forces focus on every page. Sending 'false'
// from a second session leaves the first session's override active. Disable
// the initial override itself on a dedicated browser. No input, page state,
// frames, responses, timeouts or browser-to-client events are substituted.
// The only control channel is this test child's anonymous pipe.
import {chromium} from '@playwright/test';
import {spawn} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';

export async function nativeFocus(options,operation){
  const profile=await mkdtemp(join(tmpdir(),'frwf-room-focus-'));
  let child,browser,exited,stopped=false;
  try{
    child=spawn(options.executablePath||chromium.executablePath(),[
      '--user-data-dir='+profile,'--remote-debugging-pipe','--no-first-run','--no-default-browser-check',
      '--no-startup-window','--disable-background-networking','--disable-component-update','--disable-sync',
      '--disable-extensions','--disable-default-apps','--disable-breakpad','--disable-dev-shm-usage',
      '--password-store=basic','--use-mock-keychain',
      ...(options.headless===false?[]:['--headless=new']),...(options.args??[])
    ],{stdio:['ignore','ignore','ignore','pipe','pipe']});
    let partial='',overrides=0;
    const transport={
      send(msg){
        if(msg.method==='Emulation.setFocusEmulationEnabled'&&msg.params?.enabled===true){
          msg={...msg,params:{enabled:false}};
          overrides++;
        }
        child.stdio[3].write(JSON.stringify(msg)+'\0');
      },
      close(){child.stdio[3].end();}
    };
    const close=reason=>{
      if(stopped)return;
      stopped=true;transport.onclose?.(reason);
    };
    exited=new Promise(resolve=>child.once('close',()=>{close();resolve();}));
    child.on('error',()=>close('Unable to start isolated Chromium.'));
    child.stdio[3].on('error',()=>close('Chromium input closed.'));
    child.stdio[4].on('error',()=>close('Chromium output closed.'));
    child.stdio[4].setEncoding('utf8').on('data',data=>{
      const messages=(partial+data).split('\0');
      partial=messages.pop();
      for(const json of messages)if(json)transport.onmessage?.(JSON.parse(json));
    });
    browser=await chromium.connectOverCDP(transport,{timeout:15000});
    return await operation(browser,()=>overrides);
  }finally{
    if(child){
      const timeout=setTimeout(()=>child.kill('SIGTERM'),2000);
      const stop=setTimeout(()=>child.kill('SIGKILL'),5000);
      try{
        if(!stopped&&browser?.isConnected())await browser.newBrowserCDPSession().then(s=>s.send('Browser.close')).catch(()=>{});
        await exited;
      }finally{clearTimeout(timeout);clearTimeout(stop);}
      await browser?.close().catch(()=>{});
    }
    await rm(profile,{recursive:true,force:true,maxRetries:2});
  }
}
