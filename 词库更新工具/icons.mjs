// Draw a folded street map at multiple resolutions without dependencies.
import {writeFileSync} from 'node:fs';
import {deflateSync} from 'node:zlib';
const u32 = n => {const b=Buffer.alloc(4); b.writeUInt32BE(n>>>0); return b;};
function block(name, data) {
  const bytes=Buffer.concat([Buffer.from(name),data]);
  let crc=-1;
  for(const b of bytes) {
    crc^=b;
    for(let j=0;j<8;j++) crc=(crc>>>1)^((crc&1)?0xedb88320:0);
  }
  return Buffer.concat([u32(data.length),bytes,u32(~crc)]);
}
function pixel(x,y){
  if(Math.hypot(Math.max(0, Math.abs(x-32)-20),Math.max(0,Math.abs(y-32)-20))>12) return null;
  const dx=x-33,dy=y-22,r=Math.hypot(dx,dy);
  if(r<=11 || (dy>0 && dy<20 && Math.abs(dx)<(20-dy)*.62)) return r<=4?[255,246,223]:[226,79,60];
  const fold=Math.abs((x-8)%32-16);
  if(x>=8 && x<56 && y>=15+fold*.35 && y<=48+fold*.35){
    if(Math.abs(y-(31+.18*x))<1.8||Math.abs(x-(y*.42+2))<1.5) return [255,253,233];
    return x<24?[181,215,175]:x<40?[119,177,148]:[204,226,183];
  }
  return [24,55,53];
}
for(const size of [16,32,48,128]){
  const buf=Buffer.alloc((size*4+1)*size);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    let rgb=[0,0,0], n=0;
    for(let a=0;a<4;a++)for(let b=0;b<4;b++){
      const color=pixel((x+(a+.5)/4)*64/size,(y+(b+.5)/4)*64/size);
      if(color){ n++; for(let i=0;i<3;i++)rgb[i]+=color[i]; }
    }
    buf.set([...rgb.map(v=>Math.round(v/(n||1))),Math.round(255*n/16)],1+y*(size*4+1)+4*x);
  }
  writeFileSync(new URL('../浏览器扩展/icon'+size+'.png',import.meta.url),Buffer.concat([
    Buffer.from('89504e470d0a1a0a','hex'),
    block('IHDR',Buffer.concat([u32(size),u32(size),Buffer.from([8,6,0,0,0])])),
    block('IDAT',deflateSync(buf)),block('IEND',Buffer.alloc(0))
  ]));
}
