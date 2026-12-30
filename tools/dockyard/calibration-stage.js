// A photographic reference is never needed for this lane. Render the
// original donor bodies independently of the fitted targets. A fixed side
// camera shares the film calibration. The detector receives video pixels only.
import {Color,DirectionalLight,HemisphereLight,OrthographicCamera,Scene,
  WebGLRenderer} from 'three';
import {loadActor} from '../../src/actors.js';
import {bakeFrame} from './fit.js';
import {simulate} from './episode.js';
import {stuntPair} from './guide.js';

export async function calibrationStage(ep,view){
  const {size:[w,h],origin:[cx,cy],pixelsPerMetre:s,yawRadians:yaw}=view;
  const scene=new Scene(),actors=[];
  const camera=new OrthographicCamera(-cx/s,(w-cx)/s,cy/s,(cy-h)/s,.05,20);
  camera.position.set(7*Math.sin(yaw),0,7*Math.cos(yaw));
  camera.rotation.y=yaw;
  const demo=simulate({ids:stuntPair,seat:ep.seat,approach:ep.approach});
  const renderer=new WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:false});
  const plate=document.createElement('canvas');
  plate.width=w;plate.height=h;
  const ctx=plate.getContext('2d',{willReadFrequently:true});
  let at=-1,closed=false;
  const release=()=>{
    if(closed)return;
    closed=true;
    for(const actor of actors){scene.remove(actor.root);actor.release();}
    scene.clear();renderer.dispose();renderer.forceContextLoss();
    plate.width=0;
  };
  try{
    renderer.setSize(w,h,false);renderer.setClearColor(new Color(0),0);
    const key=new DirectionalLight(0xfff7e4,2.2),rim=new DirectionalLight(0xe4f4ff,3.2);
    key.position.set(-2,4,4);rim.position.set(2,3,-2);
    scene.add(new HemisphereLight(0xfffaff,0xaaaabb,1.1),key,rim);
    for(const id of stuntPair){
      const a=await loadActor(id);
      actors.push(a);a.qualification={};scene.add(a.root);
    }
    const wall=ctx.createLinearGradient(0,0,0,h);
    wall.addColorStop(0,'#101010');wall.addColorStop(.8,'#636363');
    wall.addColorStop(cy/h,'#414141');wall.addColorStop(1,'#909090');
    return {release,frame(index){
      if(closed||!Number.isSafeInteger(index)||index<at||!demo.frames[index]||
         renderer.getContext().isContextLost())throw Error('Calibration camera interrupted.');
      // Every intervening donor pose advances the performance, even when
      // source-to-target phase alignment skips a camera sample.
      while(at<index)bakeFrame(demo.frames[++at],actors);
      renderer.render(scene,camera);
      ctx.fillStyle=wall;ctx.fillRect(0,0,w,h);ctx.drawImage(renderer.domElement,0,0);
      return ctx.getImageData(0,0,w,h).data;
    }};
  }catch(error){release();throw error;}
}
