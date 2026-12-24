// tests/cloth-sweep-program.test.js
// Preserve original collision order and output bytes without vendoring a second solver.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';

const once=(source,old,value)=>{assert.equal(source.split(old).length,2,old);return source.replace(old,value);};
function trace(source){
  source=once(source,"import {Matrix4} from 'three';","import {Matrix4} from "+JSON.stringify(import.meta.resolve('three'))+";");
  source=once(source,'  const feature=movingFeatures(previous,proposal,accept);',
    "  const rawFeature=movingFeatures(previous,proposal,accept);\n  const feature=(...args)=>{__record?.('feature',args);return rawFeature(...args);};");
  source=once(source,'    collisions++;',"    __record?.('contact',[t,a,b,c,d,u,v,w,r,x,y,z]);\n    collisions++;");
  source=once(source,'  function check(i,j){',"  function check(i,j){\n    __record?.('leaf',[i,j]);");
  source=once(source,'  function visit(i,j){',"  function visit(i,j){\n    __record?.('visit',[i,j]);");
  source=once(source,'    for(let pass=0;pass<(paired?5:3);pass++){',
    "    for(let pass=0;pass<(paired?5:3);pass++){\n      __record?.('pass',[paired,pass,...world]);");
  source=once(source,'export function volumeRoots(a,b,c,d,visit){',
    "export function volumeRoots(a,b,c,d,visit){\n  const originalVisit=visit;visit=t=>{__record?.('root',[t]);originalVisit(t);};");
  source=once(source,'      const offset=3*pc,i=code[offset],j=code[offset+1],after=code[offset+2];',
    "      const offset=3*pc,i=code[offset],j=code[offset+1],after=code[offset+2];\n      __record?.('programVisit',[i,j]);");
  return 'let __record=null;\nexport const observe=callback=>{__record=callback;};\n'+source+
    '\nexport {selfPrograms as inspectPrograms};\n';
}

const reference=JSON.parse(await readFile(new URL('./fixtures/cloth-sweep-program-reference.json',import.meta.url),'utf8'));
const source=trace(await readFile(new URL('../src/cloth-sweep.js',import.meta.url),'utf8'));
const module=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
// Preserve signed zero and numeric bits in the fixed baseline receipts.
function fingerprint(value){
  const hash=createHash('sha256'),number=Buffer.allocUnsafe(8);
  function visit(item){
    if(item===null){hash.update('null;');return;}
    if(item===undefined){hash.update('undefined;');return;}
    if(typeof item==='number'){number.writeDoubleLE(item);hash.update('number;').update(number);return;}
    if(typeof item==='boolean'){hash.update(item?'true;':'false;');return;}
    if(typeof item==='string'){
      const bytes=Buffer.from(item);hash.update('string:'+bytes.length+':').update(bytes);return;
    }
    if(Buffer.isBuffer(item)){hash.update('bytes:'+item.length+':').update(item);return;}
    if(Array.isArray(item)){hash.update('array:'+item.length+':');for(const child of item)visit(child);return;}
    const keys=Object.keys(item).sort();hash.update('object:'+keys.length+':');
    for(const key of keys){visit(key);visit(item[key]);}
  }
  visit(value);return hash.digest('hex');
}
const first=[-.06,-.011,-.06,.06,-.011,-.06,0,-.011,.06];
const second=[-.02,.011,-.02,.02,.011,-.02,0,.011,.02];
function outfit(module,faces,reps,{inside,index}={}){
  const world=Float32Array.from(faces.flat()),vertices=world.length/3;
  const mesh={world,rest:world.slice(),inside:inside??new Uint8Array(vertices),
    graph:{rep:reps??Uint32Array.from({length:vertices},(_,i)=>i)}};
  mesh.sweep=module.sweepShell(mesh,{index:{array:index??Uint32Array.from({length:vertices},(_,i)=>i)}});
  mesh.sweep(7,true);return mesh;
}
const sewn=n=>Uint32Array.from({length:n*3},(_,i)=>i%3);
const copies=(face,n)=>Array.from({length:n},()=>face.slice());
const bytes=array=>Buffer.from(new Uint8Array(array.buffer,array.byteOffset,array.byteLength));
const snapshot=(mesh,hits)=>({hits,world:bytes(mesh.world),boxes:bytes(mesh.sweep.tree.boxes),
  from:bytes(mesh.sweep.from),last:bytes(mesh.sweep.last),prior:mesh.sweep.prior});
function compare(name,run){
  const semantic=[],counts={visit:0,programVisit:0,leaf:0},expected=reference.references[name];
  assert.ok(expected,'Missing fixed baseline case '+name);
  module.observe((kind,row)=>{if(kind in counts)counts[kind]++;else semantic.push([kind,...row]);});
  let result;
  try{result=run(module);}finally{module.observe(null);}
  assert.equal(fingerprint(semantic),expected.semanticSha256,name+' original feature/root/contact/pass sequence');
  assert.equal(fingerprint(result),expected.outputSha256,name+' complete numeric output bytes');
  return [{counts:expected.counts},{semantic,counts,result}];
}

test('small welded-only subtrees remove work before dynamic traversal',()=>{
  for(const n of [1,2,7,16,17,33]){
    const results=compare('sewn-'+n,module=>{
      const mesh=outfit(module,copies(first,n),sewn(n)),out=[];
      for(const time of [8,8,9])out.push(snapshot(mesh,mesh.sweep(time)));
      return out;
    });
    assert.equal(results[1].semantic.filter(row=>row[0]==='feature').length,0);
    if(n>1)assert.ok(results[1].counts.leaf<results[0].counts.leaf);
  }
});
test('mixed sewn/crossing meshes preserve nonzero accepted CCD and all float bytes',()=>{
  for(const n of [4,9,17]){
    const faces=[...copies(first,n),...copies(second,2)];
    const reps=Uint32Array.from({length:(n+2)*3},(_,i)=>i<n*3?i%3:n*3+i%3);
    const results=compare('mixed-'+n,module=>{
      const mesh=outfit(module,faces,reps),start=mesh.world.slice(),out=[];
      for(const time of [8,8,9]){
        mesh.world.set(start);for(let i=1;i<mesh.world.length;i+=3)mesh.world[i]*=-1;
        out.push(snapshot(mesh,mesh.sweep(time)));
      }
      return out;
    });
    assert.ok(results[1].semantic.some(row=>row[0]==='contact'));
  }
});
test('disconnected overlapping faces preserve every oriented feature and root',()=>{
  for(const n of [3,7,16,17])compare('disconnected-'+n,module=>{
    const faces=Array.from({length:n},(_,i)=>(i%2?first:second).slice());
    const mesh=outfit(module,faces),out=[];
    for(const time of [8,9]){
      for(let i=1;i<mesh.world.length;i+=3)mesh.world[i]*=-1;
      out.push(snapshot(mesh,mesh.sweep(time)));
    }
    return out;
  });
});
test('coplanar and edge crossings retain the original callback sequence',()=>{
  for(const [name,a,b,axis] of [
    ['edge',[-.08,-.01,-.006,.08,-.01,-.006,.065,-.01,.006],[-.006,.01,-.08,-.006,.01,.08,.006,.01,.065],1],
    ['coplanar',[-.014,0,0,-.01,0,.004,-.006,0,0],[.006,0,.003,.014,0,.003,.01,0,-.001],0],
  ]){
    const results=compare(name,module=>{
      const mesh=outfit(module,[a,a,b,b],Uint32Array.of(0,1,2,0,1,2,6,7,8,6,7,8));
      for(let i=axis;i<mesh.world.length;i+=3)mesh.world[i]*=-1;
      return snapshot(mesh,mesh.sweep(8));
    });
    assert.ok(results[1].semantic.some(row=>row[0]==='contact'));
  }
});
test('asymmetric self/pair/self reuse preserves pairing and refreshed endpoint boxes',()=>{
  for(const [n,m] of [[1,1],[3,5],[9,17]])compare('pair-'+n+'-'+m,module=>{
    const a=outfit(module,copies(first,n),sewn(n)),b=outfit(module,copies(second,m),sewn(m));
    const solve=module.sweepPair(a,b),out=[];
    for(const time of [8,9]){
      for(const mesh of [a,b]){
        for(let i=1;i<mesh.world.length;i+=3)mesh.world[i]=.1-mesh.world[i];
        mesh.sweep(time,true);
      }
      out.push({a:snapshot(a,solve()),b:snapshot(b,0)});
      a.sweep(time);b.sweep(time);
      out.push({a:snapshot(a,solve()),b:snapshot(b,0)});
    }
    return out;
  });
});
test('same tick, rewind, large gaps and quiet transitions preserve lifecycle',()=>{
  compare('history',module=>{
    const mesh=outfit(module,[first,second]),out=[];
    for(const [time,free] of [[8,true],[9,true],[10,false],[10,false],[20,false],[9,false],[10,false]]){
      for(let i=1;i<mesh.world.length;i+=3)mesh.world[i]*=-1;
      out.push(snapshot(mesh,mesh.sweep(time,free)));
    }
    return out;
  });
});
test('compiled programs are bounded and omit only the original welded leaf guard',()=>{
  const mesh=outfit(module,[first,first,second,second],Uint32Array.of(0,1,2,0,1,2,6,7,8,6,7,8));
  const {tree,index,selfPrograms:plan}=mesh.sweep.tree;
  assert.ok(plan&&plan.stats.removedLeaves>0&&plan.stats.entries>0);
  assert.ok(plan.stats.bytes<=1048576);
  for(let pc=0;pc<plan.code.length/3;pc++){
    const i=plan.code[3*pc],j=plan.code[3*pc+1],after=plan.code[3*pc+2];
    assert.ok(after>pc&&after<=plan.code.length/3);
    if(tree[2*i]<0&&tree[2*j]<0){
      const a=~tree[2*i],b=~tree[2*j];
      const left=[0,1,2].map(k=>mesh.graph.rep[index[a+k]]),right=[0,1,2].map(k=>mesh.graph.rep[index[b+k]]);
      assert.ok(!left.some(value=>right.includes(value)));
    }
  }
});
test('entry-budget overflow falls back before executing any collision pass',()=>{
  const faces=8192,nodes=faces*2-1;
  const tree=new Int32Array(nodes*2),index=Uint32Array.from({length:faces*3},(_,i)=>i);
  const rep=Uint32Array.from(index);let next=0;
  function build(first,count){
    const node=next++;
    if(count===1)tree[2*node]=~(first*3);
    else{
      const half=count/2;
      tree[2*node]=build(first,half);
      tree[2*node+1]=build(first+half,half);
    }
    return node;
  }
  assert.equal(build(0,faces),0);assert.equal(next,nodes);
  assert.ok(nodes<=32767&&rep.length<=65536,'Exercise the entry budget, not the earlier size guards');
  assert.equal(module.inspectPrograms(tree,index,rep),null);
});
test('unsupported or oversized topology uses unchanged baseline traversal',()=>{
  assert.equal(module.inspectPrograms(new Int32Array(65536),new Uint32Array(),new Uint32Array()),null);
  assert.equal(module.inspectPrograms(Int32Array.of(-1,0),Uint32Array.of(0,1,2),new Uint32Array(65537)),null);
  compare('invalid-rep-fallback',module=>{
    const mesh=outfit(module,[first,second],Int32Array.of(-1,1,2,3,4,5));
    for(let i=1;i<mesh.world.length;i+=3)mesh.world[i]*=-1;
    if(module.inspectPrograms)assert.equal(mesh.sweep.tree.selfPrograms,null);
    return snapshot(mesh,mesh.sweep(8));
  });
});
