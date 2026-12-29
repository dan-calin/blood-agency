// First contact must work even when the real workspace is inaccessible.
import assert from 'node:assert/strict'
import {promisify} from 'node:util'
import {execFile} from 'node:child_process'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {mkdtemp,writeFile,rm,readdir} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {tmpdir} from 'node:os'
const cli=resolve(process.argv[2]||'out/agency.exe')
const temp=await mkdtemp(join(tmpdir(),'agency-first-'))
const env={...process.env,BLOOD_AGENCY_HOME:join(cli,'blocked'),BLOOD_AGENCY_CODEX:'/missing/codex',BLOOD_AGENCY_CLAUDE:'/missing/claude'}
const execute=promisify(execFile)
const call=async(...args)=>(await execute(cli,args.map(String),{windowsHide:true,cwd:temp,env,timeout:30000})).stdout
const json=async(...args)=>JSON.parse(await call(...args,'--json'))
const calls=[]
const lookups=[]
const server=createServer(async(req,res)=>{
  let raw=''
  for await(const data of req) raw+=data
  if(req.method==='GET'){
    lookups.push([req.url,raw,req.headers.authorization])
    if(req.url==='/redirect/models')return res.writeHead(302,{Location:'/v1/models'}).end()
    return res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({data:[{id:'builder'},{id:'extra'},{id:'builder'}]}))
  }
  calls.push(JSON.parse(raw))
  res.writeHead(200,{'Content-Type':'application/json'})
  res.end(JSON.stringify({choices:[{message:{content:'The answer is 41.'}}]}))
})
server.listen(0,'127.0.0.1')
await once(server,'listening')
try {
  assert.match(await call('help'),/agency tour/)
  assert.match(await call('help','all'),/agency recipients/)
  const tour=await json('tour')
  assert.deepEqual(tour.map(t=>t.area),['Projects','Team','Chat','Inbox','Board','Memory','Providers'])
  const full=await call('tour')
  for(const [i,t] of tour.entries()){
    assert.ok(full.includes((i+1)+'/'+tour.length+'  '+t.area))
    assert.ok(t.title && t.body && t.command.startsWith('agency ') && full.includes(t.command))
  }
  assert.deepEqual(await readdir(temp),[])
  assert.equal(calls.length,0)
  await assert.rejects(call('demo'),/agency tour/)
  await assert.rejects(call('tour','--out',join(temp,'tour.zip')))
  await assert.rejects(call('tour','--json','--json'))
  const endpoint='http://127.0.0.1:'+server.address().port+'/v1/chat/completions'
  assert.equal(lookups.length,0)
  await assert.rejects(call('local-models','--endpoint','https://example.org/v1/chat/completions'))
  await assert.rejects(call('local-models','--endpoint',endpoint.replace('v1','redirect')))
  assert.deepEqual(lookups,[['/redirect/models','',undefined]])
  assert.deepEqual(await json('local-models','--endpoint',endpoint),['builder','extra'])
  assert.equal(lookups.length,2)
  assert.equal(calls.length,0)
  env.BLOOD_AGENCY_HOME=join(temp,'new user')
  await call('init')
  await assert.rejects(call('local','fake','--endpoint','https://example.org/v1/chat/completions'))
  const original=await json('status')
  assert.equal(original.settings.welcome_pending,true)
  assert.equal(original.projects[0].visual_reviewer,0)
  await call('local','fixture-local','--endpoint',endpoint,'--default')
  assert.equal(lookups.length,2)
  const studio=await json('status')
  assert.equal(studio.projects.length,1)
  assert.ok(studio.agents.every(a=>a.provider===3))
  assert.equal(studio.settings.default_provider,3)
  assert.equal(studio.settings.welcome_pending,false)
  await call('edit-agent',106,'--provider',1)
  const text=join(temp,'private contents.txt')
  await writeFile(text,'PRIVATE_BODY')
  const receipt=await json('recipients',101,'--attach',text)
  assert.equal(receipt.providers,2)
  assert.equal(receipt.files.length,1)
  assert.doesNotMatch(JSON.stringify(receipt),/PRIVATE_BODY|v1\/chat\/completions/)
  const direct=await json('recipients',101,'--mode','direct')
  assert.equal(direct.people.length,1)
  assert.equal(direct.loopback,1)
  assert.equal(calls.length,0)
  env.HTTP_PROXY=env.http_proxy=env.HTTPS_PROXY=env.https_proxy='http://127.0.0.1:1'
  env.NO_PROXY=env.no_proxy=''
  assert.deepEqual(await json('local-models','--endpoint',endpoint),['builder','extra'])
  await call('send',101,'What is 26 plus 15?','--mode','direct')
  assert.equal(calls.length,1)
  assert.deepEqual(calls[0].messages.map(m=>m.role),['system','user'])
  assert.doesNotMatch(calls[0].messages[0].content,/26 plus 15|agency.browser.json|Team members in this project/)
  assert.equal(calls[0].messages[1].content,'Owner request: What is 26 plus 15?')
  assert.match((await json('status')).posts.at(-1).body,/41/)
  assert.match(await call('send',101,'Saved','--queue'),/agency runs.*agency work/)
  assert.match(await call('send',101,'Follow-up','--queue'),/agency queue.*agency unqueue/)
  assert.equal(calls.length,1)
  const data=await json('status')
  assert.deepEqual(await json('tour'),tour)
  assert.equal(calls.length,1)
  assert.deepEqual(await json('status'),data)
  console.log('Onboarding OK · offline tour, local Direct, routing, queue, unchanged workspace')
}finally{
  server.close()
  await rm(temp,{recursive:true,force:true})
}
