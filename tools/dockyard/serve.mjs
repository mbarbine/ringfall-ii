// Development-only loopback viewer. Never accept uploads or serve user-selected files.
import {createServer} from 'node:http';
import {readFile,realpath} from 'node:fs/promises';
import {realpathSync} from 'node:fs';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {extname,resolve,sep} from 'node:path';

const root=fileURLToPath(new URL('../../',import.meta.url));
const mime={'.mjs':'text/javascript','.js':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json',
  '.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.glb':'model/gltf-binary'};
export function serve(port=4179){
  // pnpm links the package directory. Permit only the two Three module
  // subtrees, with the same real-path containment check as npm installs.
  const three=realpathSync(resolve(root,'node_modules/three'));
  const server=createServer(async(req,res)=>{
    res.setHeader('Cache-Control','no-store');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self' 'nonce-dockyard'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src blob:; connect-src 'self' blob:; frame-ancestors 'none'; form-action 'none'; base-uri 'none'");
    try{
      if(req.method!=='GET'||req.headers.host!=='127.0.0.1:'+server.address().port)throw Error();
      let path=new URL(req.url,'http://127.0.0.1').pathname;
      if(path==='/')path='/tools/dockyard/index.html';
      const ext=extname(path);
      if(!Object.hasOwn(mime,ext)||!/^\/[\w/.\-]+$/.test(path))throw Error();
      if(path.startsWith('/public/'))throw Error();
      if(path==='/kit/canvas-worn-ivory.webp'||/^\/(characters|portraits)\//.test(path))path='/public'+path;
      const prefix=['/tools/dockyard/',...(path==='/tools/segment-triangle-distance.mjs'?['/tools/']:[]),'/src/','/node_modules/three/build/',
        '/node_modules/three/examples/jsm/','/public/'].find(x=>path.startsWith(x));
      if(!prefix||path.includes('/.')||path.startsWith('/tools/dockyard/')&&
        !/^\/tools\/dockyard\/(index\.html|style\.css|(?:surface|support-sweep)\.mjs|(?:interval|shot|showcase|viewer|episode|fit|reference|stage|geometry|skin-volume|guide|grip|retarget|native|quality|alignment|shots|practice|decision|landing-study|take|reconstruct|tracking|take-review)\.js)$/.test(path))throw Error();
      const file=await realpath(resolve(root,'.'+path));
      const modulePath=prefix.startsWith('/node_modules/three/');
      const allowed=modulePath?resolve(three,prefix.slice('/node_modules/three/'.length)):resolve(root,'.'+prefix);
      if((modulePath && ext!=='.js')||!file.startsWith(allowed+sep))throw Error();
      const bytes=await readFile(file);
      res.writeHead(200,{'Content-Type':mime[ext]}).end(bytes);
    }catch{res.writeHead(404).end();}
  });
  return server.listen(port,'127.0.0.1');
}
if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url){
  const server=serve(Number(process.argv[2]??4179));
  server.on('listening',()=>console.log('Dockyard review http://127.0.0.1:'+server.address().port+'/'));
}
