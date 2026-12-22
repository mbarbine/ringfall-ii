// src/context-control-layout.js
// Reserve measured HUD and optional-panel space without polling the combat loop.
export function attachContextLayout(root) {
  const view=root.ownerDocument.defaultView;
  const find=id=>root.querySelector('#'+id);
  const fighters=find('fighters-hud'),clock=root.querySelector('.clock');
  const gym=find('gym-bar'),tray=find('moves-tray'),calls=find('calls');
  const director=find('director'),more=find('more-moves'),pause=find('pause');
  const compact=view.matchMedia('(pointer:coarse), (max-width:750px)');
  let frame=0,closed=false;
  const shown=node=>node && node.getClientRects().length && view.getComputedStyle(node).display!=='none';
  const write=(key,value)=>{
    const next=Math.ceil(value)+'px';
    if(root.style.getPropertyValue(key)!==next)root.style.setProperty(key,next);
  };
  const measure=()=>{
    frame=0;
    if(closed || root.hidden)return;
    if(!compact.matches){
      for(const key of ['--context-start','--context-calls-top','--context-director-top'])
        root.style.removeProperty(key);
      return;
    }
    const origin=root.getBoundingClientRect().top;
    const bottom=node=>shown(node)?node.getBoundingClientRect().bottom-origin:0;
    const height=node=>shown(node)?node.getBoundingClientRect().height:0;
    const start=Math.max(bottom(fighters),bottom(clock),bottom(more),bottom(pause))+6;
    const expanded=root.classList.contains('expanded');
    const panel=expanded?height(tray):height(gym);
    const callTop=start+(panel?panel+6:0);
    const callsHeight=height(calls);
    write('--context-start',start);
    write('--context-calls-top',callTop);
    write('--context-director-top',callTop+(callsHeight?callsHeight+6:0));
  };
  const schedule=()=>{
    if(!closed&&!frame)frame=view.requestAnimationFrame(measure);
  };
  const resize=view.ResizeObserver && new view.ResizeObserver(schedule);
  for(const node of [root,fighters,clock,gym,tray,calls,director])if(node)resize?.observe(node);
  const changes=new view.MutationObserver(records=>{
    if(records.some(record=>record.oldValue!==record.target.getAttribute(record.attributeName)))schedule();
  });
  changes.observe(root,{attributes:true,attributeFilter:['class','hidden'],attributeOldValue:true});
  for(const node of [gym,tray,calls,director])if(node)
    changes.observe(node,{attributes:true,attributeFilter:['hidden','class'],attributeOldValue:true});
  compact.addEventListener?.('change',schedule);
  view.addEventListener('resize',schedule);
  schedule();
  return ()=>{
    closed=true;
    if(frame)view.cancelAnimationFrame(frame);
    resize?.disconnect();changes.disconnect();
    compact.removeEventListener?.('change',schedule);
    view.removeEventListener('resize',schedule);
  };
}
