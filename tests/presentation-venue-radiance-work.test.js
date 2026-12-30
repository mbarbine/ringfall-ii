// tests/presentation-venue-radiance-work.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {venueRadiance} from "../src/venue-radiance.js";

test("analytic probes evaluate each longitude and latitude once",()=>{
  const cos=Math.cos,sin=Math.sin;
  for(const [width,height] of [[4,2],[17,9],[256,128]]){
    let cosine=0,sine=0;
    try{
      Math.cos=x=>{cosine++;return cos(x);};
      Math.sin=x=>{sine++;return sin(x);};
      const map=venueRadiance("dome",width,height);
      assert.equal(map.data.length,width*height*4);
    }finally{
      Math.cos=cos;Math.sin=sin;
    }
    assert.deepEqual([cosine,sine],[width+height,width+height]);
  }
});
