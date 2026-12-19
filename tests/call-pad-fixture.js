function element(){
 const attrs=new Map();
 return {hidden:false,disabled:false,textContent:"",dataset:{},
   setAttribute:(k,v)=>attrs.set(k,v),removeAttribute:k=>attrs.delete(k),
   hasAttribute:k=>attrs.has(k),toggleAttribute:(k,yes)=>yes?attrs.set(k,""):attrs.delete(k)};
}
export function callPanel(hidden=false){
  const buttons=Array.from({length:4},element);
  return {...element(),hidden,buttons,querySelectorAll:()=>buttons};
}
