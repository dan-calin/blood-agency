// Route real snapshots through a loopback-only provider. Request more than
// the first text window, a single zipped member, and a binary byte range.
import assert from 'node:assert/strict'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {word} from './fixtures.mjs'

const bin=resolve(process.argv[2])
const home=await mkdtemp(join(tmpdir(),'agency-inspection-'))
const env={...process.env,BLOOD_AGENCY_HOME:home,BLOOD_AGENCY_CODEX:'/absent/codex',BLOOD_AGENCY_CLAUDE:'/absent/claude'}
const invoke=promisify(execFile)
const call=async(...args)=>(await invoke(bin,args,{env,windowsHide:true,timeout:80000,maxBuffer:2000000})).stdout.trim()
const actions=[
  {action:'read_attachment',attachment:1,entry:'src/hello.txt',text:'Found a source file.'},
  {action:'read_attachment',attachment:2,offset:8192,text:'Read the ZIP.'},
  {action:'read_attachment',attachment:3,search:'INDEX_KEY',text:'Read the binary.'},
  {action:'read_attachment',attachment:2,search:'CROSS_BLOCK',text:'Read the text.'},
  {action:'done',text:'All four windows verified.'},
  {action:'done',text:'Visible to second agent.'},
  {action:'done',text:'Defaults restored.'}
]
const requests=[]
const server=createServer(async(req,res)=>{
  const data=[]
  for await (const b of req) data.push(b)
  const body=JSON.parse(Buffer.concat(data))
  const result=actions[requests.length]||{action:'done',text:'Unexpected call'}
  requests.push(body)
  res.writeHead(200,{'Content-Type':'application/json'})
  res.end(JSON.stringify({choices:[{finish_reason:'stop',message:{content:JSON.stringify(result)}}]}))
})
server.listen(0,'127.0.0.1')
await once(server,'listening')
try {
  await call('init')
  await call('provider','3','--endpoint','http://127.0.0.1:'+server.address().port+'/v1/chat/completions','--model','shared-default')
  await call('use','100','3')
  await call('edit-agent','102','--model','first-agent','--effort','high')
  await call('set','notifications','off')
  const args=[]
  async function add(name,data) {
    const path=join(home,name)
    await writeFile(path,data)
    args.push('--attach',path)
  }
  await add('Test.zip',word({'src/hello.txt':'Bună ziua ZIP_MEMBER_41','.env':'DO_NOT_READ','../outside':'DO_NOT_READ'}))
  await add('Test.bin',Buffer.concat([Buffer.alloc(8192),Buffer.from('AGENCY_BINARY_42'),Buffer.alloc(1048576-8192-16-4),Buffer.from('CROSS_BLOCK_44')]))
  await add('Test.md','abc '.repeat(210000)+'INDEX_KEY MORE_TEXT_43.')
  const png=await readFile('assets/blood-agency.png')
  for(let i=0;i<18;i++) await add('Photo '+i+'.png',png)
  await call('send','101','Inspect my attachments.','--mode','direct','--agent','102',...args)
  assert.equal(requests.length,5)
  const text=requests.map(doc=>{
    assert.equal(doc.model,'first-agent')
    assert.equal(doc.reasoning_effort,'high')
    let c=doc.messages[0].content
    if(typeof c!=='string')c=c[0].text
    assert.ok(!c.includes(home) && !c.includes('DO_NOT_READ') && !c.includes('../outside'))
    return c
  })
  const images=requests[0].messages[0].content.slice(1)
  assert.equal(images.length,18)
  assert.ok(images.every(image=>image.image_url.url==='data:image/png;base64,'+png.toString('base64')))
  assert.match(text[0],/src\/hello.txt/)
  assert.doesNotMatch(text[0],/ZIP_MEMBER_41|AGENCY_BINARY_42|MORE_TEXT_43/)
  assert.match(text[1],/ZIP_MEMBER_41/)
  assert.match(text[2],/AGENCY_BINARY_42/)
  assert.match(text[3],/MORE_TEXT_43/)
  assert.match(text[3],/Read the ZIP/)
  assert.match(text[4],/CROSS_BLOCK_44/)
  assert.match(text[4],/Binary bytes 1048572/)
  await call('send','101','Second agent.','--mode','direct','--agent','104')
  assert.equal(requests[5].model,'shared-default')
  assert.equal(requests[5].reasoning_effort,undefined)
  assert.doesNotMatch(requests[5].messages[0].content,/ZIP_MEMBER_41|AGENCY_BINARY_42|MORE_TEXT_43/)
  await call('edit-agent','102','--model','default','--effort','default')
  await call('send','101','Restored.','--mode','direct','--agent','102')
  assert.equal(requests[6].model,'shared-default')
  assert.equal(requests[6].reasoning_effort,undefined)
  const state=JSON.parse(await call('status','--json'))
  assert.equal(state.missions[0].used,5)
  assert.ok(!JSON.stringify(state).includes(home))
  console.log('PASS 18 images, ZIP member, binary offset, text search, per-agent HTTP model and effort, restored defaults')
} finally {
  server.closeAllConnections()
  server.close()
  await rm(home,{recursive:true,force:true})
}
