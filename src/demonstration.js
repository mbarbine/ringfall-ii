// Reconstruct the directed replay from ordinary inputs on the selected rigs.
export function switchTape(options){
  return {v:5,demo:true,options:{...options,mode:"training",drill:"switch",venue:"dome",rules:5},
    changes:[[0,{act:"grapple"}],[1,{}],[8,{act:"dodge"}],[9,{}],[31,{act:"punch"}],[32,{}]]};
}
