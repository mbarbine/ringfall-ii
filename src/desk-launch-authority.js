// src/desk-launch-authority.js
// Do not silently reinterpret abbreviated, hexadecimal or octal IPv4 authorities.
export function preservesIPv4Authority(authority,url){
  if(authority===undefined||!/^\d+\.\d+\.\d+\.\d+$/.test(url.hostname))return true;
  return authority.split(':',1)[0]===url.hostname;
}
