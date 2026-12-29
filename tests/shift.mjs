// Wall-clock test, ~71 s. A hung provider must not starve another project.
// Uses the same user-facing CLI, OS child processes and 60 s scheduler clock as a real run.
import { once } from 'node:events'
import { execFile } from 'node:child_process'
import { createServer } from 'node:http'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { resolve, join } from 'node:path'
import { promisify } from 'node:util'
import { setTimeout as delay } from 'node:timers/promises'
import assert from 'node:assert/strict'

const cli=resolve(process.argv[2]??'out/agency.exe')
const home=await mkdtemp(join(tmpdir(),'agency shift-'))
const env={...process.env,BLOOD_AGENCY_HOME:home,BLOOD_AGENCY_CODEX:join(home,'absent'),BLOOD_AGENCY_CLAUDE:join(home,'absent')}
const exec=promisify(execFile)
const call=async(...args)=>(await exec(cli,args.map(String),{env,timeout:90000,windowsHide:true})).stdout.trim()
const read=async(...args)=>JSON.parse(await call(...args,'--json'))
let blocked=0,fast=0,closed=false,retryAt=0,failure
const api=createServer(async(req,res)=>{
  try{
    let body=''
    for await(const part of req)body+=part
    const prompt=JSON.parse(body).messages[0].content
    let reply
    if (prompt.includes('Owner request: Slow project')) {
      assert.ok(!prompt.includes('FAST_PROJECT'))
      blocked++
      if (blocked===1) {
        res.once('close',()=>{closed=true})
        return
      }
      assert.ok(prompt.includes('Owner answered') && prompt.includes('extend'))
      if(blocked===2) {
        retryAt=Date.now()
        res.writeHead(503)
        res.end('temporary')
        return
      }
      assert.equal(blocked,3)
      assert.ok(Date.now()-retryAt>=9700)
      reply={action:'done',text:'The slow project recovered.',files:[{name:'report.txt',body:'Single verified handoff.'}]}
    }else{
      assert.ok(prompt.includes('Owner request: FAST_PROJECT'))
      assert.ok(!prompt.includes('Slow project'))
      fast++
      reply={action:'done',text:'Other team finished normally.'}
    }
    res.writeHead(200,{'Content-Type':'application/json'})
    res.end(JSON.stringify({choices:[{message:{content:JSON.stringify(reply)}}]}))
  }catch(e){failure=e;res.writeHead(500).end()}
})
api.listen(0,'127.0.0.1')
await once(api,'listening')
let work
try {
  await call('init')
  await call('set','notifications','off')
  await call('set','parallel',2)
  await call('set','retries',1)
  await call('set','minutes',1)
  await call('set','calls',3)
  await call('provider',3,'--model','shift-test','--endpoint','http://127.0.0.1:'+api.address().port+'/v1/chat/completions')
  await call('use',100,3)
  await call('set','default',3)
  await call('project',10,'Independent','--empty')
  const other=(await read('rooms')).find(r=>r.project!==100)
  await call('send',101,'Slow project','--mode','persistent','--queue')
  await call('send',other.id,'FAST_PROJECT','--mode','persistent','--queue')
  const start=Date.now()
  work=call('work').then(()=>({code:0}),e=>e)
  let snapshot
  for (let i=0;i<30;i++){
    await delay(240)
    snapshot=await read('status')
    if (snapshot.missions[1].status==='done') break
  }
  if (failure) throw failure
  assert.equal(snapshot.missions[1].status,'done')
  assert.equal(snapshot.tasks[0].status,'running')
  assert.equal(snapshot.missions[0].used,1)
  assert.equal(snapshot.inbox.length,0)
  console.log('PASS independent team completes during a blocked call, waiting for the actual one-minute deadline.')
  const ended=await work
  if (failure) throw failure
  assert.equal(ended.code,3)
  assert.ok(Date.now()-start>54000 && Date.now()-start<76000)
  const waiting=await read('status')
  assert.equal(waiting.missions[0].status,'waiting')
  assert.equal(waiting.inbox.length,1)
  const decision=waiting.inbox[0]
  assert.equal(decision.kind,'limit')
  assert.equal(waiting.missions[0].used,1)
  assert.equal(blocked,1)
  assert.ok(closed,'The timed-out HTTP call must close')
  console.log('PASS clock deadline interrupted the blocked provider and wrote one decision.')
  await assert.rejects(call('answer',decision.id,'maybe'),e=>e.code===1)
  assert.equal(blocked,1)
  await call('answer',decision.id,'extend')
  if(failure)throw failure
  const after=await read('status')
  assert.ok(after.missions.every(m=>m.status==='done'))
  assert.equal(after.inbox.length,1)
  assert.ok(after.inbox[0].resolved)
  assert.equal(after.missions[0].used,3)
  assert.equal(blocked,3)
  assert.equal(fast,1)
  assert.equal(after.artifacts.length,1)
  const file=after.artifacts[0]
  const artifact=join(home,'runs',String(after.missions[0].id),String(file.task),file.id+'-'+file.name)
  assert.equal(await readFile(artifact,'utf8'),'Single verified handoff.')
  console.log('PASS explicit extension, one real 503 backoff, 2 projects, 1 draft in '+((Date.now()-start)/1000).toFixed(1)+'s.')
} catch(e){throw failure??e}
finally {
  api.closeAllConnections()
  api.close()
  if(work)await work
  await rm(home,{recursive:true,force:true,maxRetries:3})
}
