// tests/browser/context-layout.mjs
// Inspect actual rendered controls, including panels that previously covered moves.
export const controlLayout=page=>page.evaluate(()=>{
  const selector='.buttons button,#stick,#pause,#more-moves,.fighter-ui,.clock,#hardline,#rough button,#calls button,#moves-tray button,#director button,#gym-bar button,#gym-bar select,#gym-line,#coach';
  const nodes=[...document.querySelectorAll(selector)].filter(node=>node.getClientRects().length &&
    getComputedStyle(node).visibility!=='hidden' && (node.id!=='coach'||node.textContent.trim()));
  const boxes=nodes.map(node=>{
    const b=node.getBoundingClientRect();
    return {id:node.id||node.dataset.control||node.className,label:node.textContent.trim().slice(0,100),
      interactive:node.matches('button,select'),left:b.left,top:b.top,right:b.right,bottom:b.bottom,width:b.width,height:b.height};
  });
  const issues=[];
  for(const [i,b] of boxes.entries()){
    if(b.left<-.01||b.top<-.01||b.right>innerWidth+.01||b.bottom>innerHeight+.01||
      b.interactive&&Math.min(b.width,b.height)<43.99)issues.push('unreachable '+b.id);
    for(const a of boxes.slice(0,i))if(b.right>a.left+.01&&b.left<a.right-.01&&b.top<a.bottom-.01&&b.bottom>a.top+.01)
      issues.push('overlap '+b.id+' / '+a.id);
  }
  return {viewport:{width:innerWidth,height:innerHeight},issues,boxes};
});
