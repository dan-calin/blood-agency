// Black-box tests. The server is loopback-only and never calls a model service.
import assert from 'node:assert/strict'
import { execFile,spawn } from 'node:child_process'
import { promisify } from 'node:util'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const invoke = promisify(execFile)
const bin = resolve(process.argv[2] ?? 'out/agency.exe')
const dir = await mkdtemp(join(tmpdir(), 'agency e2e-'))
const env = { ...process.env, BLOOD_AGENCY_HOME: dir, AGENCY_TEST_KEY: 'fixture-placeholder' }
const turns = []
let active = 0, peak = 0
const service = createServer(async (req,res) => {
  try {
    assert.equal(req.method,'POST')
    assert.equal(req.url,'/v1/chat/completions')
    assert.equal(req.headers.authorization,'Bearer fixture-placeholder')
    let data = ''
    for await (const chunk of req) data += chunk
    const {messages,model} = JSON.parse(data)
    assert.equal(model,'local-test')
    const prompt = messages.map(message=>message.content).join('\n')
    turns.push(prompt)
    active++
    peak = Math.max(peak, active)
    await new Promise(r => setTimeout(r, 125))
    let reply
    if (prompt.includes('Owner request: Incomplete response')) {
      // The embedded JSON can be valid even when the provider has cut its turn short.
      const partial = {action:'done',text:'Partial output',files:[{name:'partial.txt',body:'unfinished'}]}
      const content=JSON.stringify(partial)
      const reason=prompt.includes('Owner request: Incomplete response filtered')?'content_filter':'length'
      res.writeHead(200,{'content-type':'application/json'})
      res.end(JSON.stringify({choices:[{message:{content},finish_reason:reason}]}))
      active--
      return
    }
    if (prompt.includes('Owner request: Direct întrebare')) {
      assert.equal(messages.at(-1).role,'user')
      assert.match(messages.at(-1).content,/Owner request: Direct întrebare/)
      assert.ok(!prompt.includes('Team members in this project'))
      assert.ok(!prompt.includes('Project memory'))
      reply={action:'done',text:'Răspuns direct.'}
    } else if (prompt.includes('Owner request: Read public example')) {
      if (!prompt.includes('(untrusted page excerpt)')) {
        reply = {action:'browse',url:'https://blood-lang.org/'}
      } else {
        assert.match(prompt,/native UI library|typed effects|memory-safe/i)
        reply = {action:'done',text:'Verified Blood homepage in browser.'}
      }
    } else if (prompt.includes('Owner request: Need decision') && !prompt.includes('Owner answered')) {
      reply = {action:'owner',text:'Which market?'}
    } else if (prompt.includes('Owner request: Need decision')) {
      reply = {action:'done',text:'Market selected.'}
    } else if (prompt.includes('Owner request: Malformed')) {
      reply = {action:'tool_not_allowed',text:'Stop'}
    } else if (prompt.includes('You are Mara') && !prompt.includes('returned:')) {
      reply = {action:'delegate',text:'Split the work.',tasks:[{target:104,task:'Build a prototype'},{target:106,task:'Design a mockup'}]}
    } else if (prompt.includes('You are Theo') && !prompt.includes('June (task')) {
      reply = {action:'ask',target:110,text:'What was the finding?'}
    } else if (prompt.includes('You are June')) {
      reply = {action:'done',text:'Interviews suggest a simpler flow.'}
    } else if (prompt.includes('You are Iris')) {
      reply = {action:'done',text:'Designed the screen.'}
    } else if (prompt.includes('You are Theo')) {
      reply = {action:'done',text:'Prototype follows research.',files:[{name:'spec.json',body:JSON.stringify({ready:true})}]}
    } else {
      assert.match(prompt,/Designed the screen/)
      assert.match(prompt,/Prototype follows research/)
      reply = { action:'done', text:'Consolidated report.' }
    }
    res.setHeader('content-type','application/json')
    res.end(JSON.stringify({ choices: [{message:{content:JSON.stringify(reply)},finish_reason:'stop'}] }))
    active--
  } catch (e) {
    console.error(e)
    res.writeHead(500).end()
  }
})
service.listen(0,'127.0.0.1')
await once(service,'listening')
async function call(...args) {
  const expected = typeof args.at(-1) === 'number' ? args.pop() : 0
  try {
    const result = await invoke(bin,args,{env,timeout:60000,windowsHide:true,maxBuffer:5e6})
    assert.equal(expected,0,JSON.stringify(args))
    return result.stdout.trim()
  } catch(e) {
    if(e.code !== expected) {
      console.error(args, e.stdout, e.stderr)
      throw e
    }
    return e.stdout + e.stderr
  }
}
const state = async () => JSON.parse(await call('status','--json'))
try {
  await call('init')
  assert.match(await call('doctor'),/Blood Browser · found/)
  const endpoint = 'http://127.0.0.1:' + service.address().port + '/v1/chat/completions'
  await call('set','notifications','off')
  await call('provider','3','--model','local-test','--endpoint',endpoint,'--key-env','AGENCY_TEST_KEY')
  await call('use','100','3')
  assert.ok((await state()).agents.every(a=>a.provider===3))
  const mockHome=join(dir,'skill-home')
  const skill=join(mockHome,'.agents','skills','press-kit','SKILL.md')
  await mkdir(join(mockHome,'.agents','skills','press-kit'),{recursive:true})
  await writeFile(skill,'# Press kit\nWrite a short launch story.\n')
  const found=await invoke(bin,['discover','--json'],{env:{...env,HOME:mockHome,USERPROFILE:mockHome},windowsHide:true})
  assert.equal(JSON.parse(found.stdout)[0].name,'press-kit')
  assert.equal((await state()).skills.length,8)
  await call('skill','Press kit',skill)
  assert.equal((await state()).skills.at(-1).name,'Press kit')
  await writeFile(skill,'x'.repeat(65537))
  await call('skill','Oversized',skill,1)
  await call('project','10','Another workspace','--empty')
  const id = (await state()).projects.at(-1).id
  await call('department',String(id),'Operations')
  await call('agent',String(id),String((await state()).departments.at(-1).id),'Pat','QA','--summary','Verify outputs','--provider','3','--skills','16')
  await call('note',String(id),'DO_NOT_SHARE_THIS_PROJECT')
  await call('direct','104','Personal')
  const chatId=(await state()).rooms.at(-1).id
  const pristine=await state()
  // A typo may never change a recipient or send what the owner meant to queue.
  await call('send','101','Addressed to nobody','--agent','abc','--queue',1)
  await call('send','101','Addressed to nobody','--agent','--queue',1)
  await call('send',String(chatId),'Wrong person','--agent','102','--queue',1)
  await call('send','101','Mistyped mode','--mode','--queue',1)
  await call('send','101','Repeated','--agent','104','--agent','106','--queue',1)
  await call('send','101','Should stay offline','--queu',1)
  await call('send','101','Not a valid provider selector','--provider','3',1)
  await call('edit-agent','104','--active','nope',1)
  await call('provider','3','--enabled','yes',1)
  await call('provider','3','--endpont','https://invalid.example/',1)
  await call('agent','100','103','Name','Role','--privider','1',1)
  await call('set','default','3','extra',1)
  assert.deepEqual(await state(),pristine)
  assert.equal(turns.length,0)
  const chat=spawn(bin,['chat','101'],{env,windowsHide:true,timeout:30000})
  let terminal=''
  chat.stdout.setEncoding('utf8')
  chat.stdout.on('data',data=>terminal+=data)
  chat.stderr.on('data',data=>terminal+=data)
  chat.stdin.end('/rooms\n/mode persistent\n/room '+chatId+'\nDirect întrebare\n/history\n/quit\n')
  const [exit]=await once(chat,'close')
  assert.equal(exit,0,terminal)
  assert.match(terminal,/Răspuns direct/)
  assert.equal((await state()).missions.at(-1).mode,'direct')
  await call('channel','100','Launch')
  await call('send','101','Launch "ș" with a full team.','--mode','persistent','--queue')
  const run = (await state()).missions.at(-1)
  assert.equal(run.status,'active')
  await call('pause',String(run.id))
  assert.equal((await state()).missions.at(-1).status,'paused')
  const work = await call('resume',String(run.id))
  assert.match(work,/Consolidated report/)
  const db = await state()
  assert.equal(db.missions.at(-1).used,6)
  assert.equal(db.missions.at(-1).status,'done')
  assert.ok(turns.every(t=>!t.includes('DO_NOT_SHARE_THIS_PROJECT')))
  assert.ok(peak>=2,'independent tasks should overlap')
  assert.ok(!JSON.stringify(db).includes('fixture-placeholder'))
  const file = db.artifacts[0]
  const disk = join(dir,'runs',String(run.id),String(file.task),file.id+'-'+file.name)
  assert.deepEqual(JSON.parse(await readFile(disk,'utf8')),{ready:true})
  await call('export',String(run.id),join(dir,'run.md'))
  assert.match(await readFile(join(dir,'run.md'),'utf8'),/JSON parsed/)
  await call('send','101','Need decision',3)
  const decision = (await state()).inbox.at(-1)
  assert.equal(decision.resolved,false)
  await call('answer',String(decision.id),'Europe')
  assert.equal((await state()).missions.at(-1).result,'Market selected.')
  await call('answer',String(decision.id),'Europe',1)
  await call('send','101','Malformed',3)
  await call('stop',String((await state()).missions.at(-1).id))
  assert.equal((await state()).inbox.at(-1).resolved,true)
  await call('send','101','Read public example',3)
  const blocked = await state()
  assert.equal(blocked.inbox.at(-1).kind,'policy')
  assert.ok(!blocked.tasks.some(t=>t.kind==='browser'))
  await call('stop',String(blocked.missions.at(-1).id))
  if (process.env.AGENCY_LIVE_PAGE==='1') {
    await call('set','browser','on')
    await call('set','domains','blood-lang.org')
    await call('edit-agent','102','--web','on')
    await call('send','101','Read public example')
    const after = await state()
    assert.equal(after.missions.at(-1).result,'Verified Blood homepage in browser.')
    assert.equal(after.tasks.at(-1).kind,'browser')
    assert.match(after.tasks.at(-1).result,/native UI library|typed effects|memory-safe/i)
    console.log('PASS live HTTPS GET, domain policy and Blood Browser extraction')
  }
  await writeFile(join(dir,'new.md'),'Check requirements.')
  await call('skill','Test skill',join(dir,'new.md'))
  assert.ok((await state()).skills.some(s=>s.name==='Test skill'))
  assert.match(await call('autofill','Designer','Review concepts'),/Review concepts/)
  for(const reason of ['length','filtered']){
    const before=await state()
    const calls=turns.length
    await call('send','101','Incomplete response '+reason,'--mode','persistent',3)
    const stopped=await state()
    assert.equal(stopped.missions.at(-1).status,'waiting')
    assert.equal(stopped.inbox.at(-1).kind,'provider')
    assert.match(stopped.inbox.at(-1).question,reason==='length'?/length/i:/filter/i)
    assert.equal(stopped.artifacts.length,before.artifacts.length)
    assert.equal(turns.length,calls+1)
    await call('stop',String(stopped.missions.at(-1).id))
  }
  console.log('PASS length and content_filter each stop before delivery, with no extra chargeable attempt')
  const presets=JSON.parse(await call('presets','--json'))
  assert.deepEqual(presets.map(p=>p.key),['mixed','software','game','marketing','design','research','content','lead'])
  const old=await state()
  await call('project','10','Oops','--preset','typo',1)
  await call('project','10','Oops','--preset','game','--empty',1)
  await call('delete-department','103','--move-to','103',1)
  await call('delete-department','103','--move-to',String(old.departments.at(-1).id),1)
  await call('close-chat','101',1)
  assert.deepEqual(await state(),old)
  await call('set','default','3')
  await call('set','welcome-motion','off')
  await call('project','10','Night racer','--preset','game')
  const racing=await state()
  const project=racing.projects.at(-1)
  const staff=racing.agents.filter(a=>a.project===project.id)
  assert.equal(staff.length,5)
  assert.equal(staff[0].role,'Game director')
  assert.ok(staff.every(a=>a.provider===3 && !a.browser))
  assert.equal(racing.settings.welcome_motion,false)
  await call('delete-department',String(staff[1].dept),'--move-to',String(staff[2].dept))
  assert.equal((await state()).agents.find(a=>a.id===staff[1].id).dept,staff[2].dept)
  await call('department',String(project.id),'Empty')
  await call('delete-department',String((await state()).departments.at(-1).id))
  const beforeClose=await call('history',String(chatId),'--json')
  await call('close-chat',String(chatId))
  assert.ok(JSON.parse(await call('rooms','--closed','--json')).some(r=>r.id===chatId))
  assert.ok(!JSON.parse(await call('rooms','--json')).some(r=>r.id===chatId))
  await call('send',String(chatId),'No new work','--queue',1)
  await call('reopen-chat',String(chatId))
  assert.equal(await call('history',String(chatId),'--json'),beforeClose)
  console.log('PASS 8 presets, default provider, department transfer, close/reopen with history')
  await writeFile(join(dir,'agency.json'),'{bad')
  await call('init',1)
  assert.equal(await readFile(join(dir,'agency.json'),'utf8'),'{bad')
  console.log('PASS CLI • '+turns.length+' local calls • peak '+peak+' simultaneous • team, handoff, review, approval, draft, report, isolation, failure recovery')
} finally {
  service.closeAllConnections()
  service.close()
  if (process.env.KEEP_AGENCY_TEST) console.log('Test state:',dir)
  else await rm(dir,{recursive:true,force:true})
}
