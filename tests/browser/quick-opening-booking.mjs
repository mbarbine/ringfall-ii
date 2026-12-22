// tests/browser/quick-opening-booking.mjs
// Pin only the synchronous Quick Match card seed; leave all other entropy native.
export const openingCard=Object.freeze({seed:424,ids:Object.freeze(['chad','dale']),designs:Object.freeze([null,null]),
  mode:'singles',venue:'dome',format:'standard',difficulty:'normal',opening:'space',closeStart:true});

export function pinQuickOpeningSeed(seed){
  const quick=document.querySelector('#quick');
  if(!quick)throw new Error('Quick Match launcher missing');
  const entropy=globalThis.crypto;
  quick.addEventListener('click',()=>{
    const original=entropy.getRandomValues;
    const descriptor=Object.getOwnPropertyDescriptor(entropy,'getRandomValues');
    let restored=false;
    const restore=()=>{
      if(restored)return;
      restored=true;
      if(descriptor)Object.defineProperty(entropy,'getRandomValues',descriptor);
      else delete entropy.getRandomValues;
    };
    Object.defineProperty(entropy,'getRandomValues',{configurable:true,writable:true,value:function(array){
      if(array instanceof Uint32Array && array.length===1){
        restore();array[0]=seed;return array;
      }
      return original.call(this,array);
    }});
    setTimeout(restore,0);
  },{capture:true,once:true});
}

export function readQuickOpeningBooking(){
  const selected=document.querySelector('#seed-book select')?.value;
  if(!selected?.startsWith('#booking='))return null;
  return JSON.parse(decodeURIComponent(selected.slice(9)));
}
