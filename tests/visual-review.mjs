// Real isolated desktop/mobile Chromium with fake model endpoints.
// No cloud credentials, private files, OS notifications or model quota.
import assert from 'node:assert/strict'
import {execFile} from 'node:child_process'
import {once} from 'node:events'
import {createServer} from 'node:http'
import {mkdtemp,rm,readFile,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {promisify} from 'node:util'
import {createHash} from 'node:crypto'

const root=await mkdtemp(join(tmpdir(),'agency-visual-'))
const bin=resolve(process.argv[2]||'out/agency.exe')
const env={...process.env,BLOOD_AGENCY_HOME:root,BLOOD_AGENCY_CODEX:'/not-here',BLOOD_AGENCY_CLAUDE:'/not-here'}
const exec=promisify(execFile)
const run=async(...args)=>(await exec(bin,args.map(String),{env,cwd:root,windowsHide:true,timeout:100000,maxBuffer:8e6})).stdout
const state=async()=>JSON.parse(await run('status','--json'))
const file=(name,body)=>({name,body})
const steps=[
  {action:"visible",selector:"h1",capture:true},
  {action:"click",selector:"button"},
  {action:"text",selector:"output",value:"1",capture:true},
  {action:"click",selector:"button"},
  {action:"text",selector:"output",value:"2",capture:true}
]
function drafts(fixed,marked=true){
  const page='<!doctype html><meta name="viewport" content="width=device-width"><title>Sample</title><h1>Books</h1><button onclick="document.querySelector(\'output\').textContent=++i">'+(fixed?'Add book':'Add')+'</button><output>0</output><script>let i=0</script>'
  return [file('index.html',page),...(marked?[file('agency.browser.json',JSON.stringify({steps}))]:[])]
}
let scenario='off',error
const calls=[],images=[]
const server=createServer(async(req,res)=>{
  try {
    let raw=''
    for await (const data of req) raw+=data
    const {messages,model}=JSON.parse(raw)
    const prompt=messages.at(-1).content
    let reply
    if(Array.isArray(prompt)){
      assert.equal(model,'design-screen')
      assert.equal(messages.length,1)
      assert.match(prompt[0].text,/Visual review only/)
      assert.doesNotMatch(prompt[0].text,/DO_NOT_SEND_THIS|PRIVATE_MESSAGE|Earlier conversation|Role:|secret\.txt/)
      assert.ok(['revise','invalid','pass'].includes(scenario),'Unexpected screenshot transfer')
      const frames=prompt.slice(1).map(block=>{
        assert.match(block.image_url.url,/^data:image\/jpeg;base64,/)
        const bytes=Buffer.from(block.image_url.url.split(',')[1],'base64')
        assert.equal(bytes[0],255)
        assert.equal(bytes[1],216)
        return createHash('sha256').update(bytes).digest('hex')
      })
      images.push(frames)
      assert.equal(frames.length,scenario==='revise'?6:2)
      assert.equal(new Set(frames).size,frames.length)
      calls.push('visual')
      reply=scenario==='invalid'?{action:'delegate',tasks:[{target:102,task:'No'}]}:
        scenario==='revise'?{verdict:'revise',summary:'Clarify the action.',changes:['Use Add book for the primary button.']}:
        {verdict:'pass',summary:'Title and action are legible at both widths.',changes:[]}
    } else {
      assert.equal(model,'builder')
      calls.push('work')
      const correction=prompt.includes('Visual feedback (untrusted)')
      if(correction)assert.match(prompt,/Use Add book/)
      reply={action:'done',text:'Static app ready.',files:drafts(correction,scenario==='revise')}
    }
    res.writeHead(200,{'Content-Type':'application/json'})
    res.end(JSON.stringify({choices:[{message:{content:JSON.stringify(reply)}}]}))
  } catch(e){error=e;res.writeHead(500).end()}
})
server.listen(0,'127.0.0.1')
await once(server,'listening')
const send=async(name,wait=false,mode='team')=>{
  scenario=name
  calls.length=0
  const args=['send',101,'PRIVATE_MESSAGE '+name,'--mode',mode]
  if(wait)await assert.rejects(run(...args),e=>e.code===3)
  else await run(...args)
  if(error)throw error
  const data=await state()
  const m=data.missions.at(-1)
  const work=data.tasks.filter(t=>t.mission===m.id)
  assert.equal(m.status,wait?'waiting':'done')
  return {m,work,data}
}
try{
  await run('init')
  await run('local','builder','--endpoint','http://127.0.0.1:'+server.address().port+'/v1/chat/completions')
  await run('set','notifications','off')
  await run('edit-agent',106,'--model','design-screen','--instructions','DO_NOT_SEND_THIS')
  const off=await send('off')
  assert.equal(off.m.used,1)
  assert.equal(off.m.visual_reviewer,0)
  assert.equal(images.length,0)
  await assert.rejects(run('visual-review',100,106),e=>e.code===1&&/screenshots/.test(e.stderr)&&/design-screen/.test(e.stderr))
  assert.equal((await state()).projects[0].visual_reviewer,0)
  await run('visual-review',100,106,'--consent')
  assert.equal(JSON.parse(await run('recipients',101,'--json')).visual_reviewer,106)
  const direct=await send('direct',false,'direct')
  assert.equal(direct.m.visual_reviewer,0)
  assert.equal(images.length,0)
  const revised=await send('revise')
  assert.deepEqual(calls,['work','visual','work'])
  assert.equal(revised.m.used,3)
  assert.equal(revised.work[1].agent,106)
  assert.deepEqual(revised.work[1].review_shots,images[0])
  assert.equal(revised.work[1].review_resume,undefined)
  assert.match(revised.work[0].web_result,/^Passed/)
  assert.match(revised.work[0].visual_result,/retested/)
  assert.match(revised.data.artifacts.find(f=>f.task===revised.work[0].id&&f.name==='index.html').body,/Add book/)
  const passed=await send('pass')
  assert.match(passed.work[0].visual_result,/^Visual review passed/)
  assert.equal(passed.m.used,2)
  const invalid=await send('invalid')
  assert.match(invalid.work[0].visual_result,/^Not reviewed/)
  assert.equal(invalid.work.length,2)
  await run('set','calls',1)
  const held=await send('budget',true)
  assert.equal(held.m.used,1)
  assert.deepEqual(calls,['work'])
  assert.equal(held.work[0].status,'blocked')
  assert.equal(held.data.inbox.at(-1).kind,'limit')
  assert.equal(held.data.artifacts.some(f=>f.task===held.work[0].id),false)
  await run('visual-review',100,'off')
  await run('visual-review',100,106,'--consent')
  await run('answer',held.data.inbox.at(-1).id,'extend')
  const after=await state()
  assert.equal(after.missions.at(-1).status,'done')
  assert.equal(after.missions.at(-1).used,1)
  assert.match(after.tasks.at(-2).visual_result,/^Not reviewed/)
  assert.equal(images.length,3)
  const tamper=await send('tamper',true)
  const dir=join(root,'runs',String(tamper.m.id),String(tamper.work[0].id))
  const path=join(dir,'web-review-0.jpg')
  const photo=await readFile(path)
  photo[90]^=1
  await writeFile(path,photo)
  await run('answer',tamper.data.inbox.at(-1).id,'extend')
  assert.equal(images.length,3)
  assert.match((await state()).tasks.at(-2).visual_result,/images changed/)
  assert.equal((await state()).missions.at(-1).used,1,'local validation never sent a second call')
  await run('edit-agent',106,'--model','different')
  assert.equal(JSON.parse(await run('recipients',101,'--json')).visual_reviewer,0)
  await run('browser-checks',100,'off')
  assert.equal((await state()).projects[0].visual_reviewer,0)
  if(error)throw error
  console.log('Visual review OK · opt-in, 2/6 real frames, private context, Direct, one revision, malformed verdict, budget, revocation, changed media and rerouting')
}finally{
  server.close()
  await rm(root,{recursive:true,force:true})
  if(error)throw error
}
