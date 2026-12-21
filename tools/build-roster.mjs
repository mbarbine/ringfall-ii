// tools/build-roster.mjs
import fs from 'node:fs';
import {fighters,moves} from '../src/league.js';
import {actions} from '../src/mat-exchange.js';
import {catalog} from './render-grips.js';
const root='docs/evidence/',dir=root+'rendered/';
const read=p=>fs.readFileSync(p,'utf8');
const rows=['roster','exits'].flatMap(id=>JSON.parse(read(dir+id+'.json')));
const names=Object.fromEntries(Object.entries(fighters).map(([id,f])=>[id,[f.name,Math.round(f.physics.standingHeightM*100),Math.round(f.physics.massKg)]]));
const registry=Object.entries({...moves,...actions}).map(([id,m])=>[id,m.displayName??m.name,m.category??'mat',m.damage,catalog.includes(id)]);
const scripts=fs.readdirSync(dir).filter(p=>/^(pairs|exits|impact)-\d+\.js$/.test(p)).sort((a,b)=>a.localeCompare(b,'en',{numeric:true}));
const page=read('tools/roster.html').replace('/*DATA*/',()=>JSON.stringify({names,registry,rows}).replaceAll('<','\\u003c'))
 .replace('<!--scripts-->',scripts.map(p=>'<script src="rendered/'+p+'"></script>').join('\n'));
fs.writeFileSync(root+'roster.html',page);
