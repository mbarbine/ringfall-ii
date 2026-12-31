// src/context-control-layout.js
// Reserve measured HUD and optional-panel space without polling the combat loop.
export function liveControlFraming({screen,paused,replay,showing,intro,celebration,ground}) {
  return screen==='game'&&!paused&&!replay&&!showing&&!intro&&!celebration&&!ground;
}

// Canvas coordinates matter on portrait phones, where the primary pad sits
// below the rendered surface. Empty and non-overlapping boxes reserve nothing.
export function lowerControlLimit(canvas,rects,padding=8) {
  if(!canvas || !(canvas.width>0) || !(canvas.height>0))return null;
  let top=Infinity;
  for(const box of rects){
    if(!(box.width>0) || !(box.height>0) || box.right<=canvas.left || box.left>=canvas.right ||
      box.top>=canvas.bottom || box.bottom<=canvas.top+canvas.height/2)continue;
    top=Math.min(top,box.top-padding);
  }
  const limit=2*(top-canvas.top)/canvas.height-1;
  return limit<.79?limit:null;
}

// In short singles games two score boxes often leave a gap below the clock.
// Measure the actual glyph boxes. A long name, a wrapped outcome or another
// fighter must retain the full-width row below the existing controls.
export function scoreRowTop(scores,labels,height,clockBottom,nextRow){
  if(scores.length!==2||!labels.length||!(height>0))return null;
  const [a,b]=scores;
  if(labels.some(r=>r.left<a.right+5||r.right>b.left-5))return null;
  const top=Math.ceil(Math.max(a.top,b.top,clockBottom+3));
  // attachContextLayout rounds the shortcut offset up to a CSS pixel.
  return top+height<=Math.ceil(nextRow)-1?top:null;
}

function attachScoreRow(root,view,compact){
  const row=root.querySelector('#match-calls'),call=root.querySelector('#broadcast-call');
  const feed=root.querySelector('#feed'),clock=root.querySelector('.clock');
  const fighters=root.querySelector('#fighters-hud');
  if(!view.ResizeObserver||!row||!call||!clock||!feed||!fighters)return ()=>{};
  let scores=[];
  const key='--score-call-top';
  const box=node=>node.getBoundingClientRect();
  function arrange(){
    let top=null;
    if(compact.matches&&view.innerHeight<=480&&view.innerWidth>520&&!call.hidden&&
      !root.hidden&&!root.classList.contains('expanded')){
      const labels=[call,feed].map(box).filter(r=>r.width&&r.height);
      // The shortcut row starts six pixels below the HUD. Move only the
      // text overlay, so this write cannot resize any measured element.
      top=scoreRowTop(scores.map(box),labels,box(row).height,box(clock).bottom,box(fighters).bottom+6);
      if(top!==null)top-=box(root).top;
    }
    const value=top===null?'':top+'px';
    if(row.style.getPropertyValue(key)!==value)row.style.setProperty(key,value);
  }
  const resize=new view.ResizeObserver(arrange);
  for(const n of [root,row,feed,call,clock,fighters])resize.observe(n);
  function roster(){
    for(const score of scores)resize.unobserve(score);
    scores=[...fighters.querySelectorAll('.live-score')];
    for(const score of scores)resize.observe(score);
  }
  roster();
  const changes=new view.MutationObserver(roster);
  changes.observe(fighters,{childList:true});
  compact.addEventListener?.('change',arrange);
  return ()=>{
    changes.disconnect();resize.disconnect();
    compact.removeEventListener?.('change',arrange);
    row.style.removeProperty(key);
  };
}

export function attachContextLayout(root,onClearance=()=>{}) {
  const view=root.ownerDocument.defaultView;
  const find=id=>root.querySelector('#'+id);
  const fighters=find('fighters-hud'),clock=root.querySelector('.clock');
  const gym=find('gym-bar'),tray=find('moves-tray'),calls=find('calls');
  const director=find('director'),more=find('more-moves'),pause=find('pause');
  const canvas=find('arena'),rough=find('rough'),coach=find('coach'),stick=find('stick');
  const buttons=root.querySelector('.buttons'),hardline=find('hardline'),meter=find('match-meter');
  const intro=find('intro'),replay=find('replay-strip'),overlay=find('overlay');
  const compact=view.matchMedia('(pointer:coarse), (max-width:750px)');
  const releaseScore=attachScoreRow(root,view,compact);
  let frame=0,closed=false,published;
  let coachHasText=Boolean(coach?.textContent.trim());
  const shown=node=>{
    if(!node || !node.getClientRects().length)return false;
    const style=view.getComputedStyle(node);
    return style.display!=='none'&&style.visibility!=='hidden';
  };
  const publish=lower=>{
    if(lower!==published){published=lower;onClearance(lower);}
  };
  const write=(key,value)=>{
    const next=Math.ceil(value)+'px';
    if(root.style.getPropertyValue(key)===next)return false;
    root.style.setProperty(key,next);return true;
  };
  const measure=()=>{
    frame=0;
    if(closed)return;
    if(root.hidden){publish(null);return;}
    let changed=false;
    if(!compact.matches){
      for(const key of ['--context-start','--context-calls-top','--context-director-top']){
        if(root.style.getPropertyValue(key)){root.style.removeProperty(key);changed=true;}
      }
    }else{
      const origin=root.getBoundingClientRect().top;
      const bottom=node=>shown(node)?node.getBoundingClientRect().bottom-origin:0;
      const height=node=>shown(node)?node.getBoundingClientRect().height:0;
      const start=Math.max(bottom(fighters),bottom(clock),bottom(more),bottom(pause))+6;
      const expanded=root.classList.contains('expanded');
      const panel=expanded?height(tray):height(gym);
      const callTop=start+(panel?panel+6:0);
      const callsHeight=height(calls);
      changed=write('--context-start',start)||changed;
      changed=write('--context-calls-top',callTop)||changed;
      changed=write('--context-director-top',callTop+(callsHeight?callsHeight+6:0))||changed;
    }
    // Read the final boxes on the following scheduled frame when the compact
    // CSS offsets changed; never force a layout immediately after these writes.
    if(changed){schedule();return;}
    if(root.classList.contains('clean-feed') || [intro,replay,overlay].some(node=>node&&!node.hidden)){
      publish(null);return;
    }
    const rects=[];
    for(const node of root.querySelectorAll('.touch button,#stick,#director button,#pause,#coach')){
      // These compact panels are anchored above the fight. The existing HUD
      // fit owns their side of the lens; they are not a lower control band.
      if(compact.matches&&node.closest('#calls,#moves-tray,#director'))continue;
      if(node===coach&&!node.textContent.trim() || !shown(node))continue;
      rects.push(node.getBoundingClientRect());
    }
    publish(shown(canvas)?lowerControlLimit(canvas.getBoundingClientRect(),rects):null);
  };
  const schedule=()=>{
    if(!closed&&!frame)frame=view.requestAnimationFrame(measure);
  };
  const resize=view.ResizeObserver && new view.ResizeObserver(schedule);
  for(const node of [root,canvas,fighters,clock,gym,tray,calls,director,rough,buttons,coach,stick,hardline,more,pause])
    if(node)resize?.observe(node);
  const changes=new view.MutationObserver(records=>{
    let changed=records.some(record=>record.type==='attributes'&&
      record.oldValue!==record.target.getAttribute(record.attributeName));
    // Short desktop layouts retain an empty coach's fixed-height box. Only
    // an empty/nonempty transition changes the space the camera must reserve.
    if(records.some(record=>record.type==='childList'||record.type==='characterData')){
      const occupied=Boolean(coach?.textContent.trim());
      if(occupied!==coachHasText){coachHasText=occupied;changed=true;}
    }
    if(changed)schedule();
  });
  changes.observe(root,{attributes:true,attributeFilter:['class','hidden','data-floor','data-clutch'],attributeOldValue:true});
  for(const node of [gym,director,coach,hardline,more,pause,stick,meter,intro,replay,overlay])if(node)
    changes.observe(node,{attributes:true,attributeFilter:['hidden','class'],attributeOldValue:true});
  if(coach)changes.observe(coach,{attributes:true,attributeFilter:['hidden','class'],attributeOldValue:true,
    childList:true,characterData:true,subtree:true});
  for(const node of [tray,calls,rough,buttons])if(node)
    changes.observe(node,{attributes:true,subtree:true,attributeOldValue:true,
      attributeFilter:['hidden','data-resting','data-floor-alias','data-landing','data-live-context']});
  compact.addEventListener?.('change',schedule);
  view.addEventListener('resize',schedule);
  schedule();
  return ()=>{
    closed=true;
    releaseScore();
    if(frame)view.cancelAnimationFrame(frame);
    resize?.disconnect();changes.disconnect();
    compact.removeEventListener?.('change',schedule);
    view.removeEventListener('resize',schedule);
  };
}
