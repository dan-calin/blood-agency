// Rebuild the application icon from the same drop geometry as desktop/art.blood.
import { deflateSync } from 'node:zlib'
import { writeFileSync } from 'node:fs'
function uint(n) {
  const b = Buffer.alloc(4)
  b.writeUInt32BE(n>>>0)
  return b
}
function chunk(type, body) {
  const data = Buffer.concat([Buffer.from(type),body])
  let crc = ~0
  for (const b of data) {
    crc ^= b
    for(let i=0; i<8; i++) crc=(crc>>>1)^((crc&1)?0xedb88320:0)
  }
  return Buffer.concat([uint(body.length),data,uint(~crc)])
}
const outside = (x,y) => (Math.max(Math.abs(x-13)-8,0)**2+Math.max(Math.abs(y-15)-8,0)**2)>8**2
function pixel(x,y) {
  if (outside(x,y)) return [0,0,0,0]
  const inside = y<=17.5 ? Math.abs(x-13)<10.8*(y-0.8)/16.7 : (x-13)**2/10.8**2 + (y-17.5)**2/121 < 1
  if(inside && !(x>4.5+(24.3-y)*12.4/15.1 && x<16.9-(y-9.2)*6.7/17.6 && y<24.3+(x-4.5)*2.5/5.7)){
    const t=Math.max(0,Math.min(1,(x+y*.3-6)/24))
    return [255-t*88,66-t*64,90-t*53,255]
  }
  return [25,24,28,255]
}
function render(size) {
  const raw=Buffer.alloc((size*4+1)*size)
  let k=0
  for(let y=0;y<size;y++){
    k++
    for(let x=0;x<size;x++){
      const sum=[0,0,0,0]
      for(let a=0;a<4;a++)for(let b=0;b<4;b++){
        const p=pixel((x+(a+.5)/4)*32/size-3,(y+(b+.5)/4)*32/size-1)
        for(let c=0;c<4;c++)sum[c]+=p[c]
      }
      for(let c=0;c<4;c++)raw[k++]=Math.round(sum[c]/16)
    }
  }
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',Buffer.concat([uint(size),uint(size),Buffer.from([8,6,0,0,0])])),chunk('IDAT',deflateSync(raw,{level:9})),chunk('IEND',Buffer.alloc(0))])
}
const sizes=[16,24,32,48,64,128,256]
const header=Buffer.alloc(6+sizes.length*16)
header.writeUInt16LE(1,2)
header.writeUInt16LE(sizes.length,4)
let pos=header.length
const files=sizes.map((size,i)=>{
  const png=render(size), k=6+i*16
  header[k]=header[k+1]=size%256
  header.writeUInt16LE(1,k+4)
  header.writeUInt16LE(32,k+6)
  header.writeUInt32LE(png.length,k+8)
  header.writeUInt32LE(pos,k+12)
  pos+=png.length
  return png
})
writeFileSync('desktop/agency.ico',Buffer.concat([header,...files]))
writeFileSync('assets/blood-agency.png',files.at(-1))
