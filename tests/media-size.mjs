// Real transport, large valid PNG with an ancillary chunk, no internet.
import assert from 'node:assert/strict'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {mkdtemp, readFile, writeFile, rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'

const bin=resolve(process.argv[2])
const home=await mkdtemp(join(tmpdir(),'agency-large-'))
const env={...process.env,BLOOD_AGENCY_HOME:home}
const png=await readFile('assets/blood-agency.png')
const n=Number(process.argv[3]||4587520)
assert.ok(n>=1024 && n<=5100000)
const chunk=Buffer.alloc(n+12,0x61)
chunk.writeUInt32BE(n)
chunk.write('tEXtData\0',4)
let crc=0xffffffff
for (const v of chunk.subarray(4,-4)) {
  crc^=v
  for(let i=0;i<8;++i) crc=(crc>>>1)^((crc&1)?0xedb88320:0)
}
chunk.writeUInt32BE((~crc)>>>0,n+8)
const bytes=Buffer.concat([png.subarray(0,-12),chunk,png.subarray(-12)])
const path=join(home,'Large.png')
await writeFile(path,bytes)
const invoke=promisify(execFile)
let intact=false,calls=0,resized=false
const server=createServer(async(req,res)=>{
  const pieces=[]
  for await (const b of req) pieces.push(b)
  try {
    const doc=JSON.parse(Buffer.concat(pieces))
    calls++
    const blocks=doc.messages[0].content
    const data=blocks[1].image_url.url
    if(calls<=2) intact=blocks.length===2 && data==='data:image/png;base64,'+bytes.toString('base64')
    if(calls===2) assert.match(blocks[0].text,/use read_attachment to see this image/)
    if(calls===3) resized=blocks.length===2 && /data:image\/(png|jpeg);base64,/.test(data) && data.length<5243000
  } catch { intact=false }
  res.writeHead(intact?200:400,{'Content-Type':'application/json'})
  const content=calls===2?'{"action":"read_attachment","attachment":2}':'{"action":"done","text":"Read the full image."}'
  res.end(JSON.stringify({choices:[{finish_reason:'stop',message:{content}}]}))
})
server.listen(0,'127.0.0.1')
await once(server,'listening')
const call=async(...args)=>(await invoke(bin,args,{env,windowsHide:true,timeout:35000})).stdout
try {
  await call('init')
  await call('provider','3','--endpoint','http://127.0.0.1:'+server.address().port+'/v1/chat/completions','--model','fixture')
  await call('use','100','3')
  await call('set','notifications','off')
  const t=performance.now()
  await call('send','101','Read image','--attach',path)
  const elapsed=Math.round(performance.now()-t)
  assert.ok(intact)
  console.log('PASS media • '+bytes.length+' PNG bytes, complete in '+elapsed+' ms')
  assert.ok(elapsed<20000,'Large payload must not require a full worker tick per 4 KiB.')
  if(n>=4*1024*1024) {
    const extra=join(home,'Larger.png')
    const padded=Buffer.concat([png.subarray(0,-12),chunk,chunk,png.subarray(-12)])
    await writeFile(extra,padded)
    await call('send','101','Read both','--attach',path,'--attach',extra)
    assert.ok(calls===3 && intact && resized,'The second image must be available after the transport window fills.')
    console.log('PASS deferred image • '+padded.length+' PNG bytes, resized and delivered on request')
  }
} finally {
  server.closeAllConnections()
  server.close()
  await rm(home,{recursive:true,force:true})
}
