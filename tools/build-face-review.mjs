// tools/build-face-review.mjs
// Package only game renders. Optional same-lens reference captures belong
// in their own directory and must identify their original revision.
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {roster} from '../src/league.js';
import {families,deliveries} from '../src/face-performance.js';

const dir='test-results/expressions';
const [baseline,revision]=process.argv.slice(2);
if(baseline&&!/^[0-9a-f]{40}$/.test(revision))throw Error('Supply the full baseline commit');
const image=async (key,folder=dir)=>'data:image/webp;base64,'+(await readFile(join(folder,key+'.webp'))).toString('base64');
const json=async name=>JSON.parse(await readFile(join(dir,name+'.json'),'utf8'));
const data={revision,deliveries,profiles:[],studies:[],bout:await json('bout'),shots:{}};
data.rematches=await json('rematches');
for(const row of data.rematches)for(const key of ['fresh','worn','loss'])
  row[key]={family:row[key],image:await image('rematch-'+row.seed+'-'+key)};
for(const key of ['entrance','ready','finish','reduced'])data.shots[key]=await image('bout-'+key);
for(const {id,name} of roster){
  const profile={id,name};
  for(const key of ['intro','bell','side','pin','loss'])profile[key]=await image(id+'-'+key);
  if(baseline)try{
    const before=await image(id+'-bell',baseline),pin=await image(id+'-pin',baseline);
    Object.assign(profile,{before,previous:pin});
  }catch(error){if(error.code!=='ENOENT')throw error;}
  data.profiles.push(profile);
}
const recipes=await json('recipes');
for(const family of families){
  const rows=recipes.filter(row=>row.family===family);
  if(rows.length!==40||rows.some((r,i)=>r.variant!==i))throw Error('Incomplete bank for '+family);
  data.studies.push({family,rows,sheet:await image('bank-'+family)});
}
const html=await readFile(new URL('./face-review.html',import.meta.url),'utf8');
await writeFile(join(dir,'FRWF2-Faces.html'),html.replace('/*CAPTURES*/null',()=>JSON.stringify(data).replaceAll('<','\\u003c')));
