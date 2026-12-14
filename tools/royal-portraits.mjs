// tools/royal-portraits.mjs
// Render both roster tiles through the same WebGL material and posed rig
// as the game. The desk can display these before it loads Three.js.
import {chromium} from "@playwright/test";
import {writeFile} from "node:fs/promises";
import {createServer} from "vite";
const server=await createServer({server:{port:4197,host:"127.0.0.1",strictPort:true}});
await server.listen();
let browser;
try{
  browser=await chromium.launch({executablePath:process.env.FRWF_CHROMIUM||undefined,
    args:["--use-angle=swiftshader","--disable-gpu-compositing","--enable-unsafe-swiftshader"]});
  const page=await browser.newPage();
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.on("console",e=>{if(e.type()==="error" && /GLSL|shader|WebGLProgram/i.test(e.text()))errors.push(e.text());});
  await page.goto(server.resolvedUrls.local[0]);
  const output=await page.evaluate(async()=>{
    const {royals,blockParty}=await import("/src/royal-card.js");
    const {loadActor}=await import("/src/actors.js");
    const {poseCard}=await import("/src/ensemble.js");
    const {stageMoment}=await import("/src/performance.js");
    const {createMatch}=await import("/src/simulation.js");
    const {Portrait}=await import("/src/portrait.js");
    const T=await import("/node_modules/three/build/three.module.js");
    const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
    renderer.setSize(392,488);
    renderer.toneMapping=T.ACESFilmicToneMapping;
    renderer.toneMappingExposure=1.03;
    const bg=new T.Scene(),lens=new Portrait();
    const actors=await Promise.all(Object.values(royals).map(d=>loadActor(d.base,d)));
    actors.forEach(a=>bg.add(a.root));
    const match=createMatch(blockParty({seed:250}));
    poseCard(actors,stageMoment(match,1.50,false));
    const out={};
    for(const [i,a] of actors.entries()){
      const role=i?"queen":"king";
      a.fibres?.(a,null,90,false,true);
      lens.studio.background=new T.Color(i?0x0b3c44:0x53152c);
      lens.camera.fov=43;
      lens.key.intensity=i?2.53:3.35;
      lens.rim.intensity=5.25;
      lens.render({renderer,camera:{aspect:392/488}},a,i?1.68:-1.68);
      out[role]=renderer.domElement.toDataURL("image/webp",.91);
    }
    return out;
  });
  if(errors.length)throw Error(errors.join("\n"));
  for(const [role,uri] of Object.entries(output)){
    if(!uri.startsWith("data:image/webp;base64,"))throw Error("WebP encoding unavailable");
    await writeFile("public/portraits/royal-"+role+".webp",Buffer.from(uri.split(",")[1],"base64"));
  }
}finally{await browser?.close();await server.close();}
