// Hold provider responses open until the interactive terminal queues and
// steers from the next lines. Works with Windows pipes and Linux stdin.
import assert from 'node:assert/strict'
import {execFile,spawn} from 'node:child_process'
import {promisify} from 'node:util'
import {mkdtemp,writeFile,rm} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {tmpdir} from 'node:os'
import {once} from 'node:events'
import {setTimeout as delay} from 'node:timers/promises'
import {createServer} from 'node:http'

const bin=resolve(process.argv[2])
const home=await mkdtemp(join(tmpdir(),'agency-input-'))
const env={...process.env,BLOOD_AGENCY_HOME:home,BLOOD_AGENCY_CODEX:'/absent/codex',BLOOD_AGENCY_CLAUDE:'/absent/claude'}
const exec=promisify(execFile)
const call=async(...args)=>(await exec(bin,args,{env,timeout:10000,windowsHide:true})).stdout.trim()
const state=async()=>JSON.parse(await call('status','--json'))
const calls=[]
let output='',child
function reply(res,text) {
  res.writeHead(200,{'Content-Type':'application/json'})
  res.end(JSON.stringify({choices:[{message:{content:JSON.stringify({action:'done',text})}}]}))
}
const server=createServer(async(req,res)=>{
  const data=[]
  for await (const part of req)data.push(part)
  calls.push({prompt:JSON.parse(Buffer.concat(data)).messages[0].content,res})
  if (calls.length>2) reply(res,'Finished queue')
})
server.listen(0,'127.0.0.1')
await once(server,'listening')
async function until(fn,key) {
  for (let i=0;i<105;i++) {
    if(await fn())return
    await delay(105)
  }
  throw new Error('Timeout waiting for '+key+' • '+output.slice(-420))
}
try {
  await call('init')
  await call('provider','3','--endpoint','http://127.0.0.1:'+server.address().port+'/v1/chat/completions','--model','test')
  await call('use','100','3')
  await call('set','notifications','off')
  await call('direct','104','Personal')
  const room=(await state()).rooms.at(-1).id
  const file=join(home,'Launch docs.txt')
  await writeFile(file,'Current update only')
  child=spawn(bin,['chat','101'],{env,windowsHide:true,timeout:42000})
  const closed=once(child,'close')
  child.stdout.on('data',b=>{output+=b})
  child.stderr.on('data',b=>{output+=b})
  child.stdin.write('Plan a launch\n')
  await until(()=>calls.length===1,'initial call')
  const run=(await state()).missions[0].id
  child.stdin.write('Hold this for later\n')
  await until(async()=>(await state()).queue.length===1,'Enter during active call')
  child.stdin.write('/attach "'+file+'"\n/room '+room+'\n/steer '+run+' Prioritize testing\n')
  await until(()=>calls.length===2,'steer')
  assert.match(output,/clear attachments before switching/)
  assert.match(calls[1].prompt,/Prioritize testing/)
  assert.match(calls[1].prompt,/Current update only/)
  assert.doesNotMatch(calls[1].prompt,/Hold this for later/)
  assert.equal((await state()).missions[0].used,2)
  if(!calls[0].res.destroyed)reply(calls[0].res,'Stale reply')
  reply(calls[1].res,'Revised launch plan')
  await until(async()=>calls.length===3 && (await state()).missions[1]?.status==='done','FIFO')
  assert.match(calls[2].prompt,/Hold this for later/)
  assert.match(calls[2].prompt,/Revised launch plan/)
  assert.doesNotMatch(calls[2].prompt,/Current update only|Stale reply/)
  const long='Mesaj lung în română. '.repeat(1150)+'END_OF_INPUT'
  child.stdin.end(long+'\n/quit\n')
  const [code]=await closed
  assert.equal(code,0,output.slice(-300))
  assert.equal(calls.length,4)
  assert.ok(calls[3].prompt.includes(long))
  const db=await state()
  assert.equal(db.missions.length,3)
  assert.equal(db.queue.length,0)
  assert.equal(db.posts.filter(p=>p.files.some(f=>f.name==='Message.txt')).length,1)
  assert.match(output,/Queued/)
  assert.doesNotMatch(output,/\x1b/,'Pipes must never get the terminal animation.')
  console.log('PASS interactive • nonblocking Enter, /attach, protected room change, live /steer, FIFO, >24 KB UTF-8, clean exit')
} finally {
  if(child&&child.exitCode===null&&child.signalCode===null) {child.kill();await once(child,'close')}
  server.closeAllConnections()
  server.close()
  await rm(home,{recursive:true,force:true,maxRetries:3})
}
