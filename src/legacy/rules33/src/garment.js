// src/garment.js
// The archived body atlas has a shared neck island. Remove isolated paint
// teeth along that existing seam, preserving its shape, costume and face art.
export function settleCollar(pixels,width,height) {
  if(!Number.isInteger(width) || !Number.isInteger(height) || width<256 || height<256 ||
      pixels.length!==width*height*4)return 0;
  const original=pixels.slice(), at=(x,y)=>(y*width+x)*4;
  const skin=(x,y)=>{
    const i=at(x,y),r=original[i],g=original[i+1],b=original[i+2];
    return r>65 && r>g*1.065 && r>b*1.18 && g>b*1.05;
  };
  const left=Math.round(width*.215),right=Math.round(width*.565);
  const top=Math.round(height*.023),bottom=Math.round(height*.158);
  const radius=Math.max(2,Math.round(width*.009)), maximum=Math.max(2,Math.round(height*.009));
  const edge=[];
  for(let x=left;x<=right;x++) {
    let found=null;
    for(let y=top+3;y<bottom-4;y++) {
      if(skin(x,y-3) && skin(x,y-2) && !skin(x,y) && !skin(x,y+1) && !skin(x,y+2)){
        found=y;break;
      }
    }
    edge.push(found);
  }
  let changed=0;
  for(let x=left;x<=right;x++) {
    const index=x-left,old=edge[index];
    if(old==null)continue;
    const neighbors=edge.slice(Math.max(0,index-radius),index+radius+1).filter(y=>y!=null && Math.abs(y-old)<maximum*3);
    if(neighbors.length<radius)continue;
    neighbors.sort((a,b)=>a-b);
    const next=neighbors[Math.floor(neighbors.length/2)];
    if(next===old || Math.abs(next-old)>maximum)continue;
    let skinY=Math.min(old,next)-3,clothY=Math.max(old,next)+3;
    while(skinY>top && !skin(x,skinY))skinY--;
    while(clothY<bottom && skin(x,clothY))clothY++;
    if(!skin(x,skinY) || skin(x,clothY))continue;
    const skinAt=at(x,skinY),clothAt=at(x,clothY);
    for(let y=Math.min(old,next)-1;y<=Math.max(old,next)+1;y++) {
      const i=at(x,y),mix=Math.max(0,Math.min(1,(y-next+1)/2));
      for(let c=0;c<3;c++)pixels[i+c]=Math.round(original[skinAt+c]*(1-mix)+original[clothAt+c]*mix);
      changed++;
    }
  }
  return changed;
}

// One preparation per cached texture. No extra images, draw calls or per-frame
// canvas updates are needed, and the source file itself remains untouched.
export function prepareGarment(texture) {
  const image=texture.image,width=image?.width,height=image?.height;
  if(!width || !height || typeof document==="undefined")return texture;
  const canvas=document.createElement("canvas");
  canvas.width=width;canvas.height=height;
  const context=canvas.getContext("2d",{willReadFrequently:true});
  if(!context)return texture;
  try {
    context.drawImage(image,0,0);
    const data=context.getImageData(0,0,width,height);
    const pixels=settleCollar(data.data,width,height);
    if(!pixels)return texture;
    context.putImageData(data,0,0);
    texture.image=canvas;
    texture.needsUpdate=true;
    texture.userData.collarPixels=pixels;
  } catch {
    // A source served without canvas access remains usable as supplied.
  }
  return texture;
}
