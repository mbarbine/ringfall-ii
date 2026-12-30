// tests/presentation-match-cinema-work.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createMatchCinema} from '../src/match-cinema.js';

test('authored frame progression avoids redundant range clamps', () => {
  const cinema=createMatchCinema();
  let clamps=0,frames=0;
  const original=Math.max;
  try {
    Math.max=(...args)=>{clamps++;return original(...args);};
    for(const start of ['startIntro','startFinish']) {
      cinema[start]();
      while(cinema.update(1/60)?.done===false)frames++;
      frames++;
    }
  } finally { Math.max=original; }
  assert.equal(frames,390);
  assert.equal(clamps,0,`redundant range clamps across ${frames} frame updates: ${clamps}`);
});

test('presentation state stays bounded with invalid and irregular frame samples', () => {
  for(const settings of [{},{reduced:true},{entrances:false}]) {
    const cinema=createMatchCinema(settings);
    for(const start of ['startIntro','startFinish']) {
      const started=cinema[start]();
      assert.equal(started,!settings.reduced&&(start==='startFinish'||settings.entrances!==false));
      for(let i=0;i<500;i++) {
        const dt=[0,NaN,-1,Infinity,1/144,1/30,.5][i%7];
        const state=cinema.update(dt);
        if(!state) {assert.equal(cinema.active,false);break;}
        assert.ok(state.local>=0&&state.local<=1);
        assert.ok(state.letterbox>=0&&state.letterbox<=1);
        assert.equal(cinema.active,!state.done);
        assert.equal(cinema.letterbox(),state.letterbox);
      }
      cinema.skip();
      assert.equal(cinema.active,false);
      assert.equal(cinema.letterbox(),0);
    }
  }
});
