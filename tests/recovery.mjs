// Abrupt interruption, rerun policy and a durable limit decision. No user data or credentials.
import assert from 'node:assert/strict'
import { spawn, execFile } from 'node:child_process'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { resolve, join } from 'node:path'
import { promisify } from 'node:util'

const bin=resolve(process.argv[2] ?? 'out/agency.exe')
const home=await mkdtemp(join(tmpdir(),'agency recovery-'))
const env={...process.env,BLOOD_AGENCY_HOME:home}
const turns=[]
let interrupt, lingering, worker, reviewOnly=false
const api=createServer(async (req,res) => {
  let payload=''
  for await (const chunk of req) payload+=chunk
  const text=JSON.parse(payload).messages[0].content
  turns.push(text)
  const leadReview=text.includes('You are Mara') && text.includes('returned: Evidence ready.')
  if (interrupt && (!reviewOnly || leadReview)) {
    lingering=res
    const signal=interrupt
    interrupt=null
    signal()
    return
  }
  let action={action:'done',text:'Resumed and checked'}
  if (reviewOnly) {
    if (leadReview) action.files=[{name:'release.md',body:'Reviewed draft.'}]
    else if (text.includes('You are Mara')) action={action:'delegate',tasks:[{target:104,task:'Gather technical evidence'}]}
    else action={action:'done',text:'Evidence ready.'}
  }
  res.writeHead(200,{'Content-Type':'application/json'})
  res.end(JSON.stringify({choices:[{message:{content:JSON.stringify(action)}}]}))
})
api.listen(0,'127.0.0.1')
await once(api,'listening')
const invoke=promisify(execFile)
const cli=async (...args)=>(await invoke(bin,args.map(String),{env,timeout:20000,windowsHide:true})).stdout
const data=async()=>JSON.parse(await cli('status','--json'))
async function crash(mode,label) {
  let timeout
  const ready=new Promise((resolve,reject)=>{
    interrupt=resolve
    timeout=setTimeout(()=>reject(new Error('No request reached the local fixture')),12000)
  })
  worker=spawn(bin,['send','101',label,'--mode',mode],{env,windowsHide:true,stdio:'ignore'})
  try {
    await ready
    const before=await data()
    assert.equal(before.tasks.find(t=>t.mission===before.missions.at(-1).id).status,'running')
    assert.equal(before.missions.at(-1).used,reviewOnly ? 3 : 1)
    if (reviewOnly) {
      assert.equal(before.tasks.at(-1).status,'done')
      assert.equal(before.artifacts.length,0)
    }
    await assert.rejects(cli('group','Concurrent'),/writer/)
    const ended=once(worker,'exit')
    assert.ok(worker.kill('SIGKILL'))
    await ended
    lingering.end('{}')
    const snapshot=await data()
    assert.equal(snapshot.tasks.find(t=>t.mission===before.missions.at(-1).id).attempts,reviewOnly ? 2 : 1)
    assert.equal(snapshot.missions.at(-1).status,'active')
    return snapshot.missions.at(-1).id
  } finally { clearTimeout(timeout) }
}
try {
  await cli('init')
  await cli('set','notifications','off')
  await cli('set','retries',0)
  await cli('provider',3,'--model','test','--endpoint','http://127.0.0.1:'+api.address().port+'/v1/chat/completions')
  await cli('edit-agent',102,'--provider',3)
  await crash('persistent','Resume the shift')
  await cli('work')
  let state=await data()
  assert.equal(state.missions[0].status,'done')
  assert.equal(state.missions[0].used,2)
  assert.equal(state.tasks[0].attempts,2)
  assert.equal(state.posts.filter(p=>p.kind==='result').length,1)
  assert.equal(turns.length,2)
  const manual=await crash('team','Pause the shift')
  await cli('work')
  assert.equal((await data()).missions.at(-1).status,'paused')
  assert.equal(turns.length,3)
  await cli('resume',manual)
  assert.equal((await data()).missions.at(-1).status,'done')
  await cli('set','auto-resume','off')
  const optedOut=await crash('persistent','Only on demand')
  await cli('work')
  assert.equal((await data()).missions.at(-1).status,'paused')
  assert.equal(turns.length,5)
  await cli('stop',optedOut)
  await cli('set','auto-resume','on')
  await cli('set','calls',1)
  await crash('persistent','Do not exceed the budget')
  await assert.rejects(cli('work'),e=>e.code===3)
  state=await data()
  assert.equal(state.missions.at(-1).status,'waiting')
  assert.equal(state.inbox.at(-1).kind,'limit')
  assert.equal(turns.length,6)
  await cli('answer',state.inbox.at(-1).id,'extend')
  state=await data()
  assert.equal(state.missions.at(-1).status,'done')
  assert.equal(state.missions.at(-1).used,2)
  assert.equal(state.inbox.filter(q=>!q.resolved).length,0)
  assert.equal(turns.length,7)
  await cli('set','calls',5)
  await cli('use',100,3)
  reviewOnly=true
  await crash('persistent','Review this release')
  await cli('work')
  const after=await data()
  assert.equal(after.missions.at(-1).used,4)
  assert.equal(after.missions.at(-1).status,'done')
  assert.equal(after.tasks.filter(t=>t.mission===after.missions.at(-1).id).length,2)
  assert.equal(after.artifacts.length,1)
  assert.equal(after.artifacts[0].body,'Reviewed draft.')
  assert.equal(turns.length,11)
  assert.equal(turns.filter(x=>x.includes('returned: Evidence ready.')).length,2)
  console.log('PASS 5 abrupt exits, durable limits, opt-out, interrupted lead review and exactly one delivery.')
} finally {
  if (worker && worker.exitCode===null && !worker.killed) worker.kill('SIGKILL')
  api.closeAllConnections()
  api.close()
  await rm(home,{recursive:true,force:true,maxRetries:3})
}
