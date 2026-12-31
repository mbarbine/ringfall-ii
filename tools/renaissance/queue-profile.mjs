// Local policy candidate for new matches only. The current command queue,
// recordings and protocols do not select this profile.
export const queueProfile='grip-overflow-v1';

export function restoreButtons(physical,mapped,controls){
  if(mapped.requestedAct!==physical.act||!mapped.clinch)return;
  // The queued strike needed a synthetic Guard modifier to select its
  // inside arc. Once denied, only the actual physical buttons remain.
  controls.guard=!!physical.guard;
  controls.run=!!physical.run;
}

export function queueTrialSource(source,name,helper){
  if(name!=='src/command-queue.js')return null;
  const receipt='inputReceipt(f,tick,direct,"rejected","queue-full");';
  const target='if(queue.length>=limit)'+receipt;
  const setup='const controls={...direct,act:null};';
  if(source.split(target).length!==2||source.split(setup).length!==2||
     source.indexOf(target)<source.indexOf(setup)||source.includes('__physicalButtons'))
    throw Error('Changed grip queue binding.');
  const binding='import {restoreButtons as __physicalButtons} from '+JSON.stringify(helper)+';\n';
  return binding+source.replace(target,'if(queue.length>=limit){'+receipt+
    'if(tying&&f.rules===39)__physicalButtons(input,direct,controls);}');
}
