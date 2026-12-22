// tests/browser/quick-match-opening.spec.js
import {test,expect} from "@playwright/test";
import {appendFile,writeFile} from 'node:fs/promises';
import {readSourceIdentity} from './source-identity.mjs';

const software=process.env.FRWF_SOFTWARE_COMPOSITOR==='1';
const describeError=error=>({name:error?.name??'Error',message:error?.message??String(error),stack:error?.stack??null});

async function readFailureState(page){
  let timer;
  try{
    return await Promise.race([
      page.evaluate(()=>{
        const overlay=document.querySelector('#overlay');
        const scorecard=document.querySelector('#scorecard');
        const touch=document.querySelector('.touch');
        const state=element=>{
          if(!element)return null;
          const rect=element.getBoundingClientRect(),style=getComputedStyle(element);
          const x=rect.x+rect.width/2,y=rect.y+rect.height/2;
          const hit=document.elementFromPoint(x,y);
          return {text:element.textContent,hidden:element.hidden,disabled:!!element.disabled,
            inert:!!element.closest('[inert]'),display:style.display,visibility:style.visibility,
            pointerEvents:style.pointerEvents,rect:{x:rect.x,y:rect.y,width:rect.width,height:rect.height},
            hit:hit?{tag:hit.tagName,id:hit.id,control:hit.closest('[data-control]')?.dataset.control??null,
              insideTarget:element.contains(hit)}:null};
        };
        return {clock:document.querySelector('#clock')?.textContent??null,
          overlay:{hidden:overlay?.hidden??null,title:document.querySelector('#overlay-title')?.textContent??null,
            kicker:document.querySelector('#overlay-kicker')?.textContent??null,
            description:document.querySelector('#overlay-text')?.textContent??null},
          result:{scorecardHidden:scorecard?.hidden??null,scorecard:scorecard?.textContent??null},
          touch:state(touch),buttons:Object.fromEntries(['punch','kick'].map(action=>
            [action,state(document.querySelector('.buttons [data-control="'+action+'"]'))]))};
      }),
      new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Failure-state read exceeded 3000ms')),3000);}),
    ]);
  }finally{clearTimeout(timer);}
}

for(const device of ["keyboard","touch"]){
  test("quick match "+device+" opening remains live past the reported five-second stall",async({browser,baseURL},info)=>{
    test.setTimeout(180000);
    const touch=device==="touch",source=readSourceIdentity();
    const progressPath=info.outputPath('quick-opening-progress.ndjson');
    const errors=[],progress=[],secondaryErrors=[],began=performance.now();
    let context=null,page=null,stage='setup',failure=null,primaryFailed=false,secondaryFailure=null;
    let finalClock=null,diagnostic=null,pendingInput=null,completedNativeInputs=0;
    const retainSecondary=(operation,error)=>{
      secondaryErrors.push({operation,...describeError(error)});
      secondaryFailure??=error;
    };
    const record=async(kind,detail={})=>appendFile(progressPath,JSON.stringify({
      kind,atMs:performance.now()-began,stage,completedNativeInputs,pendingInput,...detail,
    })+'\n');
    try{
      await writeFile(progressPath,'');
      await record('started',{...source,browser:browser.version(),device,softwareCompositor:software,
        overallTimeoutMs:180000,tapTimeoutMs:5000,clockTimeoutMs:18000});
      context=await browser.newContext({baseURL,hasTouch:touch,isMobile:touch,
        viewport:touch?{width:390,height:844}:{width:960,height:540}});
      page=await context.newPage();
      page.on("pageerror",e=>errors.push(e.message));
      await page.goto("/");
      await expect(page.locator(".hero-actions").getByRole("button")).toHaveCount(1);
      await expect(page.locator(".hero-actions").getByRole("link")).toHaveCount(2);
      await page.locator("#controls").click();
      await page.locator("#graphics").selectOption("performance");
      await page.locator("#entrances").uncheck();
      await page.locator("#close-help").click();
      await page.locator("#format").selectOption("brawl");
      await page.locator("#difficulty").selectOption("hard");
      await page.locator("#venue").selectOption("backstage");
      await page.locator("#quick").click();
      stage='opening';await record('stage');
      await expect(page.locator("#overlay")).toBeHidden({timeout:60000});
      await expect(page.locator("#intro")).toBeHidden();
      const clock=page.locator("#clock");
      await expect(clock).not.toHaveText("5:00",{timeout:18000});
      await record('automatic-clock-start-passed');
      const seconds=async()=>{
        const text=await clock.innerText(),[m,s]=text.split(":").map(Number),value=m*60+s;
        await record('clock-read',{text,seconds:value});
        return value;
      };
      for(let batch=0;batch<4;batch++){
        stage=`batch ${batch} start`;
        const before=await seconds();
        const batchRecord={batch,before,inputs:[],after:null};progress.push(batchRecord);
        for(let i=0;i<8;i++){
          stage=`batch ${batch} input ${i}`;
          const requestedAtMs=performance.now()-began,action=i%2?'punch':'kick';
          pendingInput={batch,index:i,action,requestedAtMs};
          // Persist the request before actionability can wait on a hidden result-screen control.
          await record('native-input-requested');
          if(touch)await page.locator('.buttons [data-control="'+(i%2?"punch":"kick")+'"]').tap({timeout:5000});
          else await page.keyboard.press(i%2?"j":"k");
          const completed={action,requestedAtMs,completedAtMs:performance.now()-began};
          batchRecord.inputs.push(completed);completedNativeInputs++;pendingInput=null;
          await record('native-input-completed',{batch,index:i,...completed});
          await page.waitForTimeout(250);
        }
        stage=`batch ${batch} clock progress`;
        await record('stage');
        await expect.poll(async()=>batchRecord.after=await seconds(),{timeout:18000,message:"Combat clock stalled"}).toBeLessThan(before);
        await record('batch-clock-passed',{batch,before,after:batchRecord.after});
        await expect(page.locator("#overlay")).toBeHidden();
      }
      stage='final clock progress';await record('stage');
      await expect.poll(async()=>finalClock=await seconds(),{timeout:18000}).toBeLessThan(294);
      expect(errors).toEqual([]);
      stage='complete';await record('complete',{finalClock,errors});
    }catch(error){
      primaryFailed=true;failure=error;
      try{await record('failure',{error:describeError(error)});}catch(secondary){retainSecondary('failure log',secondary);}
      try{diagnostic=page?await readFailureState(page):{unavailable:'Page was not created'};}
      catch(secondary){diagnostic={unavailable:describeError(secondary)};retainSecondary('failure diagnosis',secondary);}
      try{await record('failure-state',{diagnostic});}catch(secondary){retainSecondary('diagnostic log',secondary);}
      throw error;
    }finally{
      // The incremental file survives even if a global timeout prevents these attachments.
      try{
        await info.attach('quick-opening-progress-log',{path:progressPath,contentType:'application/x-ndjson'});
        await info.attach('quick-opening-progress',{body:JSON.stringify({
          ...source,browser:browser.version(),device,softwareCompositor:software,
          durationMs:performance.now()-began,stage,progress,finalClock,errors,pendingInput,completedNativeInputs,
          failure:failure?describeError(failure):null,diagnostic,secondaryErrors,
          scope:'32 native inputs with four 18-second batch clock checks and the original final clock target. Native tap completion does not prove attack acceptance. An early result is not a passing substitute.'
        },null,2),contentType:'application/json'});
      }catch(error){retainSecondary('progress attachment',error);}
      try{await context?.close();}catch(error){retainSecondary('context close',error);}
      if(secondaryErrors.length){
        try{await record('secondary-errors',{secondaryErrors});}catch{}
      }
      if(!primaryFailed&&info.status==='passed'&&secondaryFailure)throw secondaryFailure;
    }
  });
}
