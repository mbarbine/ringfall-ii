// Self-owned, silent digital controls. Render a different fitted pair,
// project explicit skeleton annotations and deliberately withhold evidence.
// No outside media, person imagery, capture model, or training labels.
import {once} from 'node:events';
import {execFileSync} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {launch,silentClip} from './media.mjs';
import {serve} from '../../tools/dockyard/serve.mjs';

const dir=resolve(process.argv[2]);
const width=800,height=450;
const write=(file,data)=>writeFile(file,JSON.stringify(data)+'\n',{flag:'wx',mode:0o600});
const names=JSON.parse(execFileSync(process.env.PYTHON??'python3',
  ['-B','-c',"import sys,json; sys.path.insert(0,'tools/refinement-video'); from motion import JOINTS;print(json.dumps(JOINTS))"]));
await mkdir(dir,{mode:0o700});
const server=serve(0);
let browser;
try{
  await once(server,'listening');
  const origin='http://127.0.0.1:'+server.address().port;
  browser=await launch();
  for(const event of ['slam','reversal']){
    const out=join(dir,event),id=event==='slam'?'DEMO_SLAM':'DEMO_COUNTER';
    const page=await browser.newPage({viewport:{width,height}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>{if(!r.url().startsWith(origin+'/')&&!r.url().startsWith('blob:'))errors.push(r.url());});
    // Use the normal origin and import map without starting the interactive UI.
    await page.route(origin+'/',async route=>{
      const response=await route.fetch();
      const html=(await response.text()).replace(/<script type="module"[^>]*><\/script>/,'');
      await route.fulfill({response,body:html});
    });
    await page.goto(origin);
    const near=['left','right'];
    const {ticks,marks}=await page.evaluate(async ({event,near})=>{
      const {createStage}=await import('/tools/dockyard/stage.js');
      const {simulate}=await import('/tools/dockyard/episode.js');
      const {stuntPair,mapping}=await import('/tools/dockyard/guide.js');
      const {bakeFrame}=await import('/tools/dockyard/fit.js');
      const {Vector3}=await import('three');
      const canvas=document.createElement('canvas');
      canvas.style.cssText='position:fixed;inset:0;width:100vw;height:100vh;';
      document.body.replaceChildren(canvas);
      const ep=simulate({ids:stuntPair,reversal:event==='reversal'}),stage=await createStage(canvas,stuntPair);
      let next=0;
      window.sample=(frame)=>{
        const row=ep.frames[frame*2];
        let players;
        while(next<=row.match.tick)players=bakeFrame(ep.frames[next++],stage.actors);
        stage.draw(row,ep,{angle:'side',mesh:true,floor:true},players,[],null);
        if(!frame)stage.zoom(1.18);
        const actors=players.map((p,i)=>{
          const xyz=mapping(near[i]).map(k=>p.bones[k]);
          const xy=xyz.map(v=>{
            const q=new Vector3(...v).project(stage.camera);
            const x=(q.x+1)*canvas.width/2,y=(1-q.y)*canvas.height/2;
            if(Math.abs(q.x)>1||Math.abs(q.y)>1)throw Error('Synthetic subject clipped');
            return [x,y];
          });
          const mask=Array(15).fill('interpolated_visible');
          // Known occlusion in a high-motion section, plus a long blank span.
          if((i===0&&frame===8)||(i===1&&frame>=27&&frame<31)){
            xy[4]=null;mask[4]='estimated_occluded';
          }
          return {actor:i?'B':'A',xyz,image_xy_455x256:xy,image_status:mask};
        });
        return {image:canvas.toDataURL('image/jpeg',.96).split(',')[1],
          row:{frame,time_s:frame/30,source_frame:frame,actors,telemetry:{phase:row.phase}}};
      };
      return {ticks:ep.frames.length,marks:ep.marks};
    },{event,near});
    await mkdir(join(out,'reference','clips'),{recursive:true,mode:0o700});
    const video=join(out,'source.mp4');
    const frames=[];
    const {sha256:source}=await silentClip(video,30,async writeFrame=>{
      for(let i=0;i*2<ticks;i++){
        const {image,row}=await page.evaluate(i=>window.sample(i),i);
        await writeFrame(image);
        frames.push(row);
      }
    });
    if(errors.length)throw Error('Synthetic capture failed '+errors.join(', '));
    const expires=new Date(Date.now()+86400000).toISOString();
    const provenance='Synthetic game projection. All image points inferred. Occlusion masks are deliberate test inputs.';
    await write(join(out,'reference','clips',id+'.json'),{
      schema:'frwf2.motion-reference.clip.v1',id,kind:'source_guided',label:'Synthetic '+event,provenance,
      joint_order:names,fps:30,source_start_frame:0,source_end_frame_exclusive:frames.length,frames,training_eligible:false});
    await write(join(out,'reference','manifest.json'),{
      schema:'frwf2.motion-reference.bundle.v1',source:{sha256:source,resolution:[width,height],
        annotation_resolution:[width,height]},private_raw_reference_delete_no_later_than_utc:expires,
      clips:[{id,kind:'source_guided',clip_path:'clips/'+id+'.json'}],provenance});
    await write(join(out,'binding.json'),{
      schema:'frwf2.dockyard.binding.v1',clip:id,event,seat:0,approach:true,actors:['A','B'],near,
      yaw_degrees:0,rights_ref:'synthetic-fitted-roster-control',source_kind:'synthetic',source_sha256:source,
      source_frames:Object.fromEntries(marks.map(m=>[m.label,Math.round(m.tick/2)]))});
    console.log(event,frames.length,'frames',source);
    await page.close();
  }
}finally{await browser?.close();server.close();}
