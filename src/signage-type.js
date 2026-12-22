// src/signage-type.js
// Fit lettering at its real glyph widths. Do not squeeze a long custom
// name or a local slogan into unreadable condensed lettering.
import {signageText} from "./arena-signage.js";

export function fitSignageLine(context,value,x,y,width,{size=60,minSize=24,weight="900",family="sans-serif",align="left"}={}){
  let text=signageText(value,100).toUpperCase();
  const font=n=>weight+" "+n+"px "+family;
  context.font=font(size);
  const measured=context.measureText(text).width;
  const fitted=Math.max(minSize,Math.min(size,Math.floor(size*width/Math.max(1,measured))));
  context.font=font(fitted);
  if(context.measureText(text).width>width){
    const letters=Array.from(text.replace(/…$/,""));
    while(letters.length&&context.measureText(letters.join("")+"…").width>width)letters.pop();
    text=letters.join("")+"…";
  }
  context.textAlign=align;
  context.fillText(text,x,y);
  return {text,size:fitted,width:context.measureText(text).width};
}
