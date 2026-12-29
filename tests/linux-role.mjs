// Run under Xvfb. Exercise the native editor and async provider process without a live account.
import assert from 'node:assert/strict'
import { execFile, spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, mkdir, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { promisify } from 'node:util'

const bin=resolve(process.argv[2]??'out/blood-agency')
const cli=resolve(process.argv[3]??'out/agency')
const destination=resolve(process.argv[4]??'out')
await mkdir(destination,{recursive:true})
const home=await mkdtemp(join(tmpdir(),'agency-role-'))
const env={...process.env,BLOOD_AGENCY_HOME:home,BLOOD_AGENCY_CODEX:'/absent/codex',BLOOD_AGENCY_CLAUDE:'/absent/claude'}
delete env.WAYLAND_DISPLAY
env.BLOOD_AGENCY_NO_INTRO='1'
const exec=promisify(execFile)
const run=async(command,...args)=>(await exec(command,args.map(String),{env,timeout:8000})).stdout.trim()
const call=(...args)=>run(cli,...args)
const state=async()=>JSON.parse(await call('status','--json'))
const xdo=(...args)=>run('xdotool',...args)
let count=0, failure, child, win
const result='Verify launch copy and attach technical evidence for the lead.'
const server=createServer(async(req,res)=>{
  try {
    count++
    let body=''
    for await(const part of req)body+=part
    const data=JSON.parse(body)
    assert.equal(data.model,'job-helper')
    assert.equal(data.reasoning_effort,'high')
    assert.equal(data.messages.length,1)
    const text=data.messages[0].content
    assert.ok(text.startsWith('Draft concise working instructions'))
    assert.match(text,/Job title: Team lead/)
    assert.match(text,/Job description: Review public launch copy/)
    assert.ok(!text.includes('Mara') && !text.includes('Own delivery') && !text.includes('PRIVATE_TEST_MARKER'))
    await delay(400)
    res.writeHead(200,{'Content-Type':'application/json'})
    res.end(JSON.stringify({choices:[{message:{content:result}}]}))
  }catch(e){failure=e;res.writeHead(500).end()}
})
server.listen(0,'127.0.0.1')
await once(server,'listening')
async function click(x,y) {
  await xdo('mousemove','--window',win,x,y,'click',1)
  await delay(350)
}
async function shot(page){
  await delay(240)
  await run('scrot','-o','-u',join(destination,'linux-role-'+page+'.png'))
}
try {
  assert.ok(process.env.DISPLAY && process.argv.includes('--private-xvfb'),'Run in a dedicated Xvfb display')
  await call('init')
  await call('set','notifications','off')
  await call('provider',3,'--model','test-local','--endpoint','http://127.0.0.1:'+server.address().port+'/v1/chat/completions')
  await call('use',100,3)
  await call('edit-agent',102,'--model','job-helper','--effort','high')
  await call('note',100,'PRIVATE_TEST_MARKER')
  const before=await state()
  child=spawn(bin,[],{env,stdio:['ignore','ignore','inherit']})
  for(let i=0;i<60 && !win;i++){
    await delay(150)
    try{ win=(await xdo('search','--onlyvisible','--name','^Blood Agency')).split('\n')[0] }catch{}
  }
  assert.ok(win)
  await xdo('windowfocus',win)
  await delay(700)
  await click(1160,147)
  await click(481,430)
  await xdo('type','--delay',40,'Review public launch copy')
  await shot('profile')
  await click(894,430)
  await shot('confirm')
  assert.equal(count,0)
  await click(858,761)
  for(let i=0;i<25 && count===0;i++)await delay(120)
  await delay(1100)
  await shot('preview')
  if(failure)throw failure
  assert.equal(count,1)
  assert.equal((await state()).agents[0].instructions,before.agents[0].instructions)
  await click(860,761)
  await shot('draft')
  assert.equal((await state()).agents[0].instructions,before.agents[0].instructions)
  await click(868,761)
  await delay(500)
  const after=await state()
  assert.equal(after.agents[0].instructions,result)
  assert.equal(after.missions.length,0)
  assert.equal(count,1)
  console.log('PASS X11 job description, confirmation, one local provider turn, draft review, explicit save.')
}finally {
  if (child && child.exitCode===null) {
    const done=once(child,'exit')
    child.kill()
    await done
  }
  server.closeAllConnections()
  server.close()
  await rm(home,{recursive:true,force:true,maxRetries:3})
}
