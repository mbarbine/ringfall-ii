import {openDeskSection} from "./desk-navigation.mjs";
// tests/browser/quick-match-opening.spec.js
import {test,expect} from "@playwright/test";
import {appendFile,writeFile} from 'node:fs/promises';
import {readSourceIdentity} from './source-identity.mjs';
import {openingCard,pinQuickOpeningSeed,readQuickOpeningBooking} from './quick-opening-booking.mjs';
import {observeNativeTouch,readNativeTouch,withinTouchDeadline,tapPrimary} from './native-touch-observer.mjs';

// Native timing evidence must not include per-action capture load.
test.use({trace:{mode:'on',screenshots:false,snapshots:false,sources:true,attachments:true}});

const tapTimeoutMs=5000;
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
          nativeTouch:window.frwfNativeTouchEvidence?.()??null,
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
    let finalClock=null,diagnostic=null,nativeTouch=null,pendingInput=null,completedNativeInputs=0,effectiveBooking=null;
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
        overallTimeoutMs:180000,tapTimeoutMs,clockTimeoutMs:18000});
      context=await browser.newContext({baseURL,hasTouch:touch,isMobile:touch,
        viewport:touch?{width:390,height:844}:{width:960,height:540}});
      page=await context.newPage();
      if(touch)await page.addInitScript(observeNativeTouch);
      page.on("pageerror",e=>errors.push(e.message));
      await page.goto("/");
      await expect(page.locator(".hero-actions").getByRole("button")).toHaveCount(2);
      await expect(page.locator(".hero-links").getByRole("link")).toHaveCount(2);
      await page.locator("#controls").click();
      await page.locator("#graphics").selectOption("performance");
      await page.locator("#entrances").uncheck();
      await page.locator("#close-help").click();
      // Quick Match intentionally ignores advanced desk format, venue and difficulty.
      await openDeskSection(page,"custom-match");
      await page.locator("#player").selectOption(openingCard.ids[0]);
      await page.locator("#opponent").selectOption(openingCard.ids[1]);
      await page.evaluate(pinQuickOpeningSeed,openingCard.seed);
      await page.locator("#quick").click();
      stage='opening';await record('stage');
      await expect(page.locator("#overlay")).toBeHidden({timeout:60000});
      await expect(page.locator("#intro")).toBeHidden();
      stage="opening configuration";
      effectiveBooking=await page.evaluate(readQuickOpeningBooking);
      await record("effective-booking",{expectedBooking:openingCard,effectiveBooking});
      expect(effectiveBooking).toMatchObject(openingCard);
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
          // A lift, grip or painted strike can retire both standing targets
          // between the center read and OS delivery. Breakfalls and escape
          // taps have their own controls. Do not retry an off-button tap.
          // Driver polling backs off to hundreds of milliseconds. Observe
          // the first painted opening without missing short recovery windows.
          if(touch)await page.waitForFunction(()=>{
            if(!document.getElementById('overlay').hidden)throw Error('Match overlay before the next native touch');
            const game=document.getElementById('game');
            return !game.hidden&&!game.matches('[data-floor],[data-windup],[data-pair]');
          },null,{polling:'raf',timeout:18000});
          const requestedAtMs=performance.now()-began,action=i%2?'punch':'kick';
          pendingInput={batch,index:i,action,requestedAtMs};
          // Record the attempt before reading the target, even on an early result screen.
          await record('native-input-requested');
          let point;
          if(touch)point=await tapPrimary(page,action,tapTimeoutMs);
          else await page.keyboard.press(i%2?"j":"k");
          const completed={action,requestedAtMs,completedAtMs:performance.now()-began,...(point?{point}:{})};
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
      if(touch){
        nativeTouch=await readNativeTouch(page);
        const down=nativeTouch.events.filter(event=>event.type==='pointerdown'&&event.trusted);
        const up=nativeTouch.events.filter(event=>event.type==='pointerup'&&event.trusted);
        const actions=Array.from({length:32},(_,index)=>index%2?'punch':'kick');
        const phases=nativeTouch.events.filter(event=>event.trusted&&
          (event.type==='pointerdown'||event.type==='pointerup'));
        expect(phases.map(event=>[event.type,event.action])).toEqual(actions.flatMap(action=>
          [['pointerdown',action],['pointerup',action]]));
        expect(down.map(event=>event.action)).toEqual(actions);
        expect(up.map(event=>event.action)).toEqual(actions);
        expect(up.map(event=>event.pointerId)).toEqual(down.map(event=>event.pointerId));
        expect(nativeTouch.events.filter(event=>event.type==='pointercancel'||event.type==='touchcancel')).toEqual([]);
        expect(nativeTouch.transitions.length).toBeGreaterThan(0);
        expect(nativeTouch.activePointers).toEqual([]);
        expect(nativeTouch.outside.filter(event=>event.trusted)).toEqual([]);
      }
      expect(errors).toEqual([]);
      stage='complete';await record('complete',{finalClock,errors});
    }catch(error){
      primaryFailed=true;failure=error;
      try{await record('failure',{error:describeError(error)});}catch(secondary){retainSecondary('failure log',secondary);}
      try{diagnostic=page?await readFailureState(page):{unavailable:'Page was not created'};}
      catch(secondary){diagnostic={unavailable:describeError(secondary)};retainSecondary('failure diagnosis',secondary);}
      nativeTouch??=diagnostic?.nativeTouch??null;
      try{await record('failure-state',{diagnostic});}catch(secondary){retainSecondary('diagnostic log',secondary);}
      throw error;
    }finally{
      // The incremental file survives even if a global timeout prevents these attachments.
      try{
        await withinTouchDeadline(()=>info.attach('quick-opening-progress-log',{
          path:progressPath,contentType:'application/x-ndjson'}),'Progress-log attachment');
        await withinTouchDeadline(()=>info.attach('quick-opening-progress',{body:JSON.stringify({
          ...source,browser:browser.version(),device,softwareCompositor:software,
          durationMs:performance.now()-began,stage,progress,finalClock,errors,pendingInput,completedNativeInputs,
          expectedBooking:openingCard,effectiveBooking,
          failure:failure?describeError(failure):null,diagnostic,nativeTouch,secondaryErrors,
          scope:'32 native inputs with four 18-second batch clock checks and the original final clock target. Touch requires 32 trusted down/up pairs without cancellation or a held pointer. Delivery and native call completion do not prove attack acceptance. An early result is not a passing substitute.'
        },null,2),contentType:'application/json'}),'Progress-summary attachment');
      }catch(error){retainSecondary('progress attachment',error);}
      try{await withinTouchDeadline(()=>context?.close(),'Touch context close',5000);}
      catch(error){retainSecondary('context close',error);}
      if(secondaryErrors.length){
        try{await record('secondary-errors',{secondaryErrors});}catch{}
      }
      if(!primaryFailed&&info.status==='passed'&&secondaryFailure)throw secondaryFailure;
    }
  });
}
