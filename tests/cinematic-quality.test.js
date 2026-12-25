// tests/cinematic-quality.test.js
import {test} from "node:test";
import assert from "node:assert/strict";
import {CinematicGovernor,filmicGrade,resolveSelectedTier,tierPixelCap,
  CINEMATIC_PIXELS} from "../src/cinematic-quality.js";
import {immersivePixelRatio} from "../src/venue-radiance.js";

test("cinematic resolves down for phones and reduced motion, never up",()=>{
  assert.equal(resolveSelectedTier("cinematic",{phone:false,reducedMotion:false}),"cinematic");
  assert.equal(resolveSelectedTier("cinematic",{phone:true,reducedMotion:false}),"cinema");
  assert.equal(resolveSelectedTier("cinematic",{phone:false,reducedMotion:true}),"cinema");
  assert.equal(resolveSelectedTier("cinema",{phone:true}),"cinema");
  assert.equal(resolveSelectedTier("performance",{}),"performance");
  assert.equal(resolveSelectedTier("auto",{}),"auto");
});

test("cinematic pixel budget and caps exceed cinema; lower tiers unchanged",()=>{
  assert.equal(CINEMATIC_PIXELS,12441600);
  assert.ok(CINEMATIC_PIXELS>8294400);
  assert.equal(tierPixelCap("cinematic",2),3);
  assert.equal(tierPixelCap("cinema",2),2);
  assert.equal(tierPixelCap("auto",1.65),1.65);
  assert.equal(tierPixelCap("performance",1),1);
  // Existing tiers keep their exact ratios.
  assert.equal(immersivePixelRatio(1280,720,1,2,"cinema",false),1.25);
  assert.equal(immersivePixelRatio(1280,720,1,2,"cinema",true),1);
  assert.equal(immersivePixelRatio(800,600,1,2,"auto",false),1);
  // Cinematic supersamples harder on desktop, budget-capped at 4K-class.
  assert.equal(immersivePixelRatio(1280,720,1,3,"cinematic",false),1.5);
  assert.equal(immersivePixelRatio(3840,2160,3,3,"cinematic",false),Math.sqrt(12441600/(3840*2160)));
  // Phones get no density floor from the new tier.
  assert.equal(immersivePixelRatio(1280,720,1,3,"cinematic",true),1);
});

test("filmic grade is strongest on cinematic and absent below cinema",()=>{
  const c=filmicGrade("cinematic",1),h=filmicGrade("cinema",1),a=filmicGrade("auto",1);
  assert.ok(c.sun>h.sun&&h.sun>0);
  assert.ok(c.grain>h.grain&&h.grain>0);
  assert.ok(c.vignette>h.vignette);
  assert.equal(c.targetCap,6220800);
  assert.equal(h.targetCap,4150000);
  assert.equal(a.sun,0);assert.equal(a.grain,0);assert.equal(a.targetCap,2360000);
  // The player's own grade dial scales the treatment down to nothing.
  assert.equal(filmicGrade("cinematic",0).sun,0);
  assert.equal(filmicGrade("cinematic",0).grain,0);
});

test("governor steps down under sustained pressure and never above selection",()=>{
  const g=new CinematicGovernor("cinematic");
  for(let i=0;i<60;i++)g.observe(1/30);
  assert.equal(g.effective,"cinematic");
  for(let i=0;i<80;i++)g.observe(1/30);
  assert.equal(g.effective,"cinema");
  // Continued pressure walks down to Auto and stops there.
  for(let i=0;i<400;i++)g.observe(1/30);
  assert.equal(g.effective,"auto");
  for(let i=0;i<400;i++)g.observe(1/30);
  assert.equal(g.effective,"auto");
});

test("governor ignores suspension samples and recovers slowly",()=>{
  const g=new CinematicGovernor("cinematic");
  for(let i=0;i<200;i++)g.observe(5); // background suspension: not a sample
  assert.equal(g.effective,"cinematic");
  for(let i=0;i<140;i++)g.observe(1/30);
  assert.equal(g.effective,"cinema");
  for(let i=0;i<899;i++)g.observe(1/120);
  assert.equal(g.effective,"cinema"); // recovery is slower than demotion
  for(let i=0;i<400;i++)g.observe(1/120);
  assert.equal(g.effective,"cinematic");
});

test("governor is inert for every other selected tier",()=>{
  for(const tier of ["performance","auto","cinema"]){
    const g=new CinematicGovernor(tier);
    for(let i=0;i<300;i++)g.observe(1/20);
    assert.equal(g.effective,tier);
    assert.equal(g.enabled,false);
  }
});
