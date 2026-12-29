// Mixed-provider test and optional UI screenshots. These are deterministic fixture replies.
import { createServer } from 'node:http'
import { execFile } from 'node:child_process'
import { once } from 'node:events'
import { promisify } from 'node:util'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join,resolve } from 'node:path'
import assert from 'node:assert/strict'

const cli=resolve(process.argv[2]??'out/agency.exe')
const ui=process.argv[3] && resolve(process.argv[3])
const dir=await mkdtemp(join(tmpdir(),'agency team-'))
const env={...process.env,BLOOD_AGENCY_HOME:dir}
const exec=promisify(execFile)
const call=async(...args)=>(await exec(cli,args.map(String),{env,timeout:20000,windowsHide:true,maxBuffer:3000000})).stdout.trim()
const read=async(...args)=>JSON.parse(await call(...args,'--json'))
const id=async(...args)=>Number((await call(...args)).split('·').at(-1).trim())
const counts={local:0,custom:0}
let roleDrafts=0
let failure
const server=createServer(async (req,res)=>{
  try {
    let body=''
    for await(const part of req) body+=part
    const payload=JSON.parse(body)
    const text=payload.messages[0].content
    assert.equal(req.headers.authorization,undefined)
    if (text.startsWith('Connectivity test')) {
      assert.equal(text,'Connectivity test only. Reply with exactly AGENCY_OK. Do not use tools or inspect files.')
      assert.equal(payload.messages.length,1)
      res.writeHead(200,{'Content-Type':'application/json'})
      res.end(JSON.stringify({choices:[{message:{content:'AGENCY_OK'}}]}))
      return
    }
    if (text.startsWith('Draft concise working instructions')) {
      roleDrafts++
      assert.equal(payload.messages.length,1)
      assert.equal(payload.model,'test-general')
      assert.ok(text.includes('Job title: QA engineer') && text.includes('Verifică lansarea.'))
      for (const privateText of ['Pilot group','Onboarding','Mara','two-minute setup','Lead','Project brief:']) {
        assert.ok(!text.includes(privateText))
      }
      res.writeHead(200,{'Content-Type':'application/json'})
      res.end(JSON.stringify({choices:[{message:{content:'Verifică versiunea, raportează problemele și păstrează dovezile.'}}]}))
      return
    }
    const alt=req.url==='/specialist'
    assert.equal(payload.model,alt?'test-specialist':'test-general')
    counts[alt?'custom':'local']++
    assert.equal(alt,text.includes('You are Iris')||text.includes('You are Leo'))
    let result
    if (text.includes('Owner request: Choose a launch window')) {
      result={action:'owner',text:'The pilot overlaps the design review. Should we invite the first customers on Tuesday or wait until Thursday?'}
    } else if (text.includes('Owner request: Draft a launch plan') && text.includes('You are Mara')) {
      assert.ok(text.includes('two-minute setup'))
      if (!text.includes('returned:')) {
        result={action:'delegate',text:'I’ll ask the team to check the flow, agree on evidence and draft the invitation. I’ll bring back one plan.',tasks:[
          {target:104,task:'Identify the smallest change needed for onboarding.'},
          {target:106,task:'Map the path to the first shared board.'},
          {target:108,task:'Write the pilot invitation and define success.'}
        ]}
      } else {
        for (const evidence of ['one-click invite','Keep three steps','pilot invitation']) assert.ok(text.includes(evidence))
        result={action:'done',text:'Start with a 12-person pilot. Keep the first board prefilled, offer a one-click invite, and measure time to the first shared board. The invitation is ready for review. Nothing has been sent.',files:[{name:'launch-plan.md',body:'# Pilot launch\n\n1. Check onboarding.\n2. Review copy.\n3. Measure sharing in the first two minutes.'}]}
      }
    } else if (text.includes('You are Theo')) {
      result={action:'done',text:'Use a one-click invite for the pilot. Keep the existing project permissions and add a test for expired links.'}
    } else if (text.includes('You are Iris')) {
      result={action:'done',text:'Keep three steps. Choose a template, edit the first card, then invite a teammate. Move profile setup to Settings.',memory:{topic:'Onboarding',fact:'Profile setup can wait until after the first shared board.'}}
    } else if (text.includes('You are Leo')) {
      if (!text.includes('June (task')) result={action:'ask',target:110,text:'Which outcome should the invitation promise, and how will we measure it?'}
      else result={action:'done',text:'The pilot invitation promises a shared board in two minutes. Track the share rate and median completion time.',files:[{name:'invitation.md',body:'Bring a teammate. Your first shared board is two minutes away.'}]}
    } else if (text.includes('You are June')) {
      result={action:'done',text:'Use time to first shared board. Treat two minutes as a goal until the pilot confirms it.'}
    } else throw new Error('Unexpected local request')
    res.writeHead(200,{'Content-Type':'application/json'})
    res.end(JSON.stringify({choices:[{message:{content:JSON.stringify(result)}}]}))
  } catch (e) { failure=e;res.writeHead(500).end() }
})
server.listen(0,'127.0.0.1')
await once(server,'listening')
try {
  await call('init')
  const host='http://127.0.0.1:'+server.address().port
  await call('set','notifications','off')
  await call('provider',3,'--model','test-general','--endpoint',host+'/lead')
  assert.match(await call('test',3),/response verified/)
  await call('set','default',3)
  await call('use',100,3)
  const provider=await id('connect','Desk','test-specialist',host+'/specialist')
  for (const agent of [106,108]) await call('edit-agent',agent,'--provider',provider)
  const feature=await id('topic',100,'Onboarding','--kind','Experience')
  const users=await id('topic',100,'Pilot group','--kind','Audience')
  const measure=await id('topic',100,'First share','--kind','Metric')
  await call('link',100,feature,'tested with',users)
  await call('link',100,feature,'measured by',measure)
  await call('note',100,'Design for a two-minute setup. Defer optional questions.','--topic',feature)
  await call('note',100,'Invite twelve small teams for the first pilot.','--topic',users)
  await call('note',100,'Start the clock when the invitation is accepted.','--topic',measure)
  const before=await read('status')
  assert.ok((await call('autofill','QA engineer','Verifică lansarea.')).includes('QA engineer'))
  await assert.rejects(call('autofill','QA engineer','password=example','--provider',3))
  assert.equal(roleDrafts,0)
  assert.match(await call('autofill','QA engineer','Verifică lansarea.','--provider',3),/păstrează dovezile/)
  assert.equal(roleDrafts,1)
  assert.deepEqual(await read('status'),before)
  await call('channel',100,'Design review')
  await call('channel',100,'Launch notes')
  await call('direct',104,'Engineering')
  const other=await id('project',10,'Fieldwork','--empty')
  const room=(await read('rooms')).find(r=>r.project===other).id
  assert.ok((await read('agents')).filter(a=>a.project===other).every(a=>a.provider===3))
  await call('send',101,'Draft a launch plan for the new onboarding flow. Include the smallest product change, a pilot invitation and a metric.','--mode','persistent')
  const db=await read('status')
  assert.equal(db.missions[0].status,'done')
  assert.equal(db.missions[0].used,7)
  assert.equal(db.artifacts.length,2)
  assert.equal(db.notes.at(-1).review,'pending')
  assert.equal(db.tasks.filter(t=>t.kind==='question').length,1)
  assert.deepEqual(counts,{local:4,custom:3})
  await assert.rejects(call('send',room,'Choose a launch window for the pilot.'),e=>e.code===3)
  const brief=await read('brief')
  assert.equal(brief.length,2)
  assert.equal(brief[0].name,'Fieldwork')
  assert.equal(brief[0].decisions,1)
  assert.equal(brief[1].files,2)
  assert.equal(brief[1].proposals,1)
  assert.ok((await call('brief')).includes('12-person pilot'))
  assert.equal(counts.local,5)
  if (ui) {
    const out=resolve('out','preview')
    await mkdir(out,{recursive:true})
    for (const [page,index] of [['chat',0],['memory',feature],['inbox',0],['brief',0],['team',0],['run',db.missions[0].id],['board',0]]) {
      await exec(ui,['--snapshot',join(out,page+'.png'),page,'1320','850',String(index),'--current'],{env,timeout:15000,windowsHide:true})
    }
  }
  console.log('PASS 2 projects, 2 transports, 5 roles, Lead review, specialist question, pending memory and owner digest.')
} catch(e) { throw failure??e }
finally {
  server.closeAllConnections()
  server.close()
  await rm(dir,{recursive:true,force:true,maxRetries:3})
}
