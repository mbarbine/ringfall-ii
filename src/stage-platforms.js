// src/stage-platforms.js
// Collision and rendering consume the same metre-scale top plates. These
// are fixed touring cases, distinct from the small portable equipment case.
const boxes=[[-1.05,0,.65],[0,1.05,.865]];
const lip=[[-1,-.38],[-1,.38],[-.78,.6],[.78,.6],[1,.38],[1,-.38],[.78,-.6],[-.78,-.6]];
function plate(polygons){
  const vertices=[],indices=[];
  for(const polygon of polygons){
    const start=vertices.length/3;
    for(const point of polygon)vertices.push(...point);
    for(let i=1;i<polygon.length-1;i++)indices.push(start,start+i,start+i+1);
  }
  return {vertices,indices};
}
export const platforms={
  cases:plate(boxes.map(([l,r,h])=>[[l,h,-.5],[l,h,.5],[r,h,.5],[r,h,-.5]])),
  tower:plate([lip.map(([x,z])=>[x,1.51,z])])
};
export const cases=boxes;
export const rim=lip;
function sites(x,z,u,v){
  return [
    {kind:'cases',mesh:'cases',name:'Cases',cx:x,cz:z,rx:1.05,rz:.5,height:.865,ticks:26},
    {kind:'tower',mesh:'tower',name:'Tower',cx:u,cz:v,rx:1,rz:.6,height:1.51,ticks:35}
  ];
}
const aisle=sites(-4.51,5.65,1.21,5.68);
const floor=sites(-6.18,-.68,6.24,-.61);
const byVenue={dome:aisle,turkey_dome:aisle,yard:floor,underground:floor,
  backstage:sites(-4.78,1.47,4.93,-.56)};
export const stageSites=id=>byVenue[id]??[];
