// Test the HTTPS webhook with a one-day loopback certificate trusted by this child only.
// Linux build test. No external service or system trust store modification.
import {createServer as https} from 'node:https'
import {createServer as http} from 'node:http'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {mkdtemp,readFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {resolve,join} from 'node:path'
import {once} from 'node:events'
import assert from 'node:assert/strict'
const invoke=promisify(execFile)
const dir=await mkdtemp(join(tmpdir(),'agency hook-'))
const crt=join(dir,'localhost.crt'),key=join(dir,'localhost.key')
const cli=resolve(process.argv[2]??'out/agency')
const messages=[],requests=[]
let receiver
const api=http(async (req,res)=>{
  let buf=''
  for await (const chunk of req) buf+=chunk
  requests.push(JSON.parse(buf).messages[0].content)
  res.writeHead(200,{'Content-Type':'application/json'})
  res.end(JSON.stringify({choices:[{message:{content:JSON.stringify({action:'owner',text:'Sensitive project question'})}}]}))
})
try {
  await invoke('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj','/CN=localhost','-addext','subjectAltName=IP:127.0.0.1','-keyout',key,'-out',crt])
  receiver=https({cert:await readFile(crt),key:await readFile(key)},async (req,res)=>{
    let text=''
    for await (const chunk of req) text+=chunk
    messages.push({url:req.url,method:req.method,body:JSON.parse(text)})
    res.writeHead(messages.length===2?503:204).end()
  })
  for(const server of [receiver,api]) {
    server.listen(0,'127.0.0.1')
    await once(server,'listening')
  }
  const env={...process.env,BLOOD_AGENCY_HOME:join(dir,'state'),CURL_CA_BUNDLE:crt,
    NO_PROXY:'127.0.0.1',no_proxy:'127.0.0.1',BLOOD_AGENCY_WEBHOOK:'https://127.0.0.1:'+receiver.address().port+'/notice/only-here'}
  const cmd=async(...args)=>(await invoke(cli,args,{env,timeout:20000})).stdout
  await cmd('init')
  await cmd('set','notifications','off')
  await cmd('set','webhook','on')
  await cmd('provider','3','--model','test','--endpoint','http://127.0.0.1:'+api.address().port+'/v1/chat/completions')
  await cmd('use','100','3')
  // Independent rooms may need simultaneous decisions. Follow-ups in the
  // same room wait for the current decision and must not trigger an alert.
  for (const title of ['Design','Owner','Opt out']) await cmd('channel','100',title)
  const rooms=JSON.parse(await cmd('rooms','--json')).map(r=>String(r.id))
  assert.equal(rooms.length,4)
  for (const [room,id] of [[rooms[0],'104'],[rooms[1],'106']]) {
    await cmd('send',room,'Hidden launch details','--agent',id,'--queue')
    await cmd('edit-agent',id,'--active','off')
  }
  await cmd('send',rooms[0],'Wait until the first decision','--queue')
  await assert.rejects(cmd('work'),e=>e.code===3 && e.stdout.includes('webhook delivery failed'))
  const first=JSON.parse(await cmd('inbox','--json'))
  assert.equal(first.length,2)
  assert.equal(JSON.parse(await cmd('queue','--json')).length,1)
  assert.equal(requests.length,0)
  assert.deepEqual(messages.map(m=>m.body.id).sort(),first.map(q=>q.id).sort())
  await assert.rejects(cmd('send',rooms[2],'Hidden launch details'),e=>e.code===3)
  const log=JSON.parse(await cmd('inbox','--json'))
  assert.equal(log.length,3)
  assert.equal(messages.length,3)
  assert.equal(requests.length,1)
  for(const event of messages) {
    assert.equal(event.method,'POST')
    assert.equal(event.url,'/notice/only-here')
    assert.deepEqual(Object.keys(event.body).sort(),['content','event','id'])
    assert.equal(event.body.event,'decision.required')
    assert.equal(event.body.content,'Blood Agency needs your input. Open Inbox item #'+event.body.id+'.')
  }
  assert.ok(!(await readFile(join(dir,'state/agency.json'),'utf8')).includes('/notice/only-here'))
  await cmd('set','webhook','off')
  await assert.rejects(cmd('send',rooms[3],'Private'),e=>e.code===3)
  assert.equal(requests.length,2)
  assert.equal(JSON.parse(await cmd('inbox','--json')).length,4)
  assert.equal(JSON.parse(await cmd('queue','--json')).length,1)
  assert.equal(messages.length,3)
  console.log('PASS HTTPS webhook, 2 simultaneous rooms, same-room FIFO, generic payloads, 503 fallback and opt-out.')
} finally {
  for(const server of [receiver,api]) if(server){server.closeAllConnections();server.close()}
  await rm(dir,{recursive:true,force:true,maxRetries:3})
}
