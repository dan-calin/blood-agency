// Real CLI processes, separate store, loopback-only provider.
import assert from 'node:assert/strict'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {createHash} from 'node:crypto'

const bin=resolve(process.argv[2])
const home=await mkdtemp(join(tmpdir(),'agency-composer-'))
const env={...process.env,BLOOD_AGENCY_HOME:home}
const invoke=promisify(execFile)
const calls=[]
const server=createServer(async(req,res)=>{
  const parts=[]
  for await (const b of req) parts.push(b)
  const wire=JSON.parse(Buffer.concat(parts))
  calls.push(wire.messages[0].content)
  const reply={action:'done',text:'Receipt '+calls.length}
  res.writeHead(200,{'Content-Type':'application/json'})
  res.end(JSON.stringify({choices:[{finish_reason:'stop',message:{content:JSON.stringify(reply)}}]}))
})
server.listen(0,'127.0.0.1')
await once(server,'listening')
const call=async(...args)=>(await invoke(bin,args,{env,windowsHide:true,timeout:45000,maxBuffer:16000000})).stdout.trim()
const state=async()=>JSON.parse(await call('status','--json'))
const fail=async(...args)=>assert.rejects(()=>call(...args),e=>e.code===1)
try {
  await call('init')
  await call('provider','3','--endpoint','http://127.0.0.1:'+server.address().port+'/v1/chat/completions','--model','fixture')
  await call('use','100','3')
  await call('set','notifications','off')
  const doc=join(home,'Cerințe 1.md')
  const image=join(home,'UI mock.png')
  const bytes=await readFile('assets/blood-agency.png')
  await writeFile(doc,'Specificații locale.\nUse "navy".')
  await writeFile(image,bytes)
  await call('send','101','Review these','--attach',doc,'--attach',image,'--queue')
  const first=(await state()).missions[0]
  await call('steer',String(first.id),'Keep the footer','--queue')
  await call('send','101','FUTURE_BRIEF','--queue')
  await call('send','101','REMOVE_ME','--queue')
  const waiting=JSON.parse(await call('queue','--json'))
  assert.equal(waiting.length,2)
  assert.equal(waiting[0].text,'FUTURE_BRIEF')
  await call('unqueue',String(waiting[1].id))
  await call('pause',String(first.id))
  await call('work')
  assert.equal(calls.length,0)
  await writeFile(doc,'Original changed after selection')
  await rm(image)
  await call('resume',String(first.id))
  assert.equal(calls.length,2)
  const [content,later]=calls
  assert.equal(content[0].type,'text')
  assert.match(content[0].text,/Specificații locale/)
  assert.match(content[0].text,/Keep the footer/)
  assert.doesNotMatch(content[0].text,/FUTURE_BRIEF|REMOVE_ME|Original changed/)
  assert.ok(!content[0].text.includes(home))
  assert.equal(content[1].type,'image_url')
  assert.equal(content[1].image_url.url,'data:image/png;base64,'+bytes.toString('base64'))
  assert.match(later,/FUTURE_BRIEF/)
  assert.match(later,/Receipt 1/)
  assert.doesNotMatch(later,/Specificații locale|REMOVE_ME/)
  const after=await state()
  assert.equal(after.queue.length,0)
  assert.equal(after.missions.length,2)
  assert.ok(!JSON.stringify(after).includes(bytes.toString('base64')))
  assert.ok(!JSON.stringify(after).includes(home))
  const long='Cerințe și control.\n'.repeat(200)+'END_OF_LONG_TEXT'
  await call('send','101',long)
  const post=(await state()).posts.find(p=>p.files.some(f=>f.name==='Message.txt'))
  assert.ok(post && post.body.length<100)
  assert.equal(post.files[0].digest,createHash('sha256').update(long).digest('hex'))
  assert.equal(await readFile(join(home,'attachments',post.files[0].digest+'.txt'),'utf8'),long)
  assert.ok(calls.at(-1).includes(long))
  const old=await state()
  await writeFile(doc,Buffer.from([0,1,0,1,0]))
  await fail('send','101','Bad file','--attach',doc)
  await fail('send','101','Missing file','--attach',image)
  await fail('send','101','Bad command','--attch',doc)
  await fail('steer',String(first.id),'Too late')
  await fail('unqueue',String(waiting[1].id))
  assert.deepEqual(await state(),old)
  assert.equal(calls.length,3)
  await writeFile(doc,'same length')
  await call('send','101','Verify snapshot','--attach',doc,'--queue')
  const f=(await state()).posts.at(-1).files[0]
  await writeFile(join(home,'attachments',f.digest+'.txt'),'new version')
  await assert.rejects(()=>call('work'),e=>e.code===3)
  assert.match((await state()).inbox.at(-1).question,/missing or has changed/)
  assert.equal(calls.length,3)
  console.log('PASS messages • UTF-8, image bytes, isolated snapshots, Message.txt, queue, steer, pause, restart, failure without sending')
} finally {
  server.closeAllConnections()
  server.close()
  await rm(home,{recursive:true,force:true})
}
