// A real Git copy, real browsers and a deterministic local responder. No paid calls.
import assert from 'node:assert/strict'
import {execFile} from 'node:child_process'
import {once} from 'node:events'
import {mkdtemp, mkdir, readFile, writeFile, rm} from 'node:fs/promises'
import {createServer} from 'node:http'
import {tmpdir} from 'node:os'
import {join, resolve, dirname} from 'node:path'
import {promisify} from 'node:util'
import {inflateRawSync} from 'node:zlib'

const exec = promisify(execFile)
const cli = resolve(process.argv[2] || 'out/agency.exe')
const tmp = await mkdtemp(join(tmpdir(), 'agency-web-'))
const home = join(tmp, 'lab'), origin = join(tmp,'original repo')
const env = {...process.env,BLOOD_AGENCY_HOME:home,BLOOD_AGENCY_CODEX:'/absent/codex',BLOOD_AGENCY_CLAUDE:'/absent/claude',
  GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:process.platform==='win32'?'NUL':'/dev/null'}
const run = async (file,args,cwd=tmp)=> (await exec(file,args.map(String),{env, cwd, windowsHide:true, timeout:85000, maxBuffer:8e6})).stdout.trim()
const call = (...args)=>run(cli,args)
const git = (...args)=>run('git',args,origin)
const db = async()=>JSON.parse(await call('status','--json'))
const file=(name,body)=>({name,body})
const html = '<!doctype html><meta name="viewport" content="width=device-width"><title>Agency QA</title><button id="run">Test</button><output>Waiting</output><script src="app.js"></script>\n'
const script = result => 'document.querySelector("button").onclick=()=>{document.querySelector("output").textContent="'+result+'"}\n'
const steps = JSON.stringify({steps:[{action:'click',selector:'#run'},{action:'text',selector:'output',value:'Ready'}]})+'\n'
const drafts = result => [file('index.html',html),file('app.js',script(result)),file('agency.browser.json',steps)]
const zipFiles=async path=>{
  const data=await readFile(path)
  const eocd=data.lastIndexOf(Buffer.from('504b0506','hex'))
  assert(eocd>=0)
  const files=new Map()
  for(let p=data.readUInt32LE(eocd+16);p<eocd && data.readUInt32LE(p)===0x02014b50;){
    const n=data.readUInt16LE(p+28),len=data.readUInt32LE(p+20)
    const name=data.toString('utf8',p+46,p+46+n)
    const h=data.readUInt32LE(p+42)
    const start=h+30+data.readUInt16LE(h+26)+data.readUInt16LE(h+28)
    const bytes=data.subarray(start,start+len)
    files.set(name,(data.readUInt16LE(p+10)===8?inflateRawSync(bytes):bytes).toString('utf8'))
    p+=46+n+data.readUInt16LE(p+30)+data.readUInt16LE(p+32)
  }
  return files
}

let scenario='repair',dev=0,lead=0,fixtureError
const fixture=createServer(async (req,res)=>{
  try{
    let data=''
    for await (const part of req) data+=part
    const prompt=JSON.parse(data).messages.at(-1).content
    let reply
    if(scenario==='visual-git'){
      if(Array.isArray(prompt)){
        assert.equal(prompt.length,3)
        assert.match(prompt[0].text,/Visual review only/)
        assert.doesNotMatch(prompt[0].text,/Private worktree|TEST_ONLY|Test visual-git/)
        reply={verdict:'revise',summary:'Name the action.',changes:['Use Run test for the button.']}
      }else if(prompt.startsWith('You are Mara')){
        lead++
        reply=lead===1?{action:'delegate',tasks:[{target:104,task:'Make the interaction work.'}]}:
          {action:'done',text:'Revised web project ready.'}
      }else{
        assert.match(prompt,/You are Theo/)
        dev++
        if(dev===1)reply={action:'change',files:[file('app.js',script('Ready')),file('agency.browser.json',steps)]}
        else if(dev===3){
          assert.match(prompt,/Visual feedback \(untrusted\)/)
          assert.match(prompt,/Use Run test/)
          reply={action:'change',files:[file('index.html',html.replace('>Test<','>Run test<'))]}
        }else reply={action:'done',text:'Ready to test.'}
      }
    }else if(scenario==='empty'){
      dev++
      assert.match(prompt,/You are Mara/)
      assert.match(prompt,/You are the assigned developer/)
      assert.match(prompt,/Node 24 --test/)
      if(dev===1)reply={action:'inspect',paths:[]}
      else if(dev===2)reply={action:'change',files:[...drafts('Ready'),file('basic.test.mjs',"import {test} from 'node:test'\nimport assert from 'node:assert/strict'\ntest('fixture',()=>assert.equal(1+1,2))\n")]}
      else{
        assert.match(prompt,/Passed · Node tests/)
        reply={action:'done',text:'Ready from an empty commit.'}
      }
    }else if(scenario==='draft'){
      dev++
      if(dev===2)assert.match(prompt,/Offline browser verification failed/)
      reply={action:'done',text:'A complete draft.',files:drafts(dev===1?'Broken':'Ready')}
    }else if(scenario==='infra'){
      reply={action:'done',text:'Draft',files:drafts('Ready')}
    }else if(prompt.startsWith('You are Mara')){
      lead++
      if(lead===1)reply={action:'delegate',tasks:[{target:104,task:'Repair the interaction.'}]}
      else{
        if(scenario==='repair')assert.match(prompt,/Local browser verification for the latest Git snapshot .*Passed · desktop 1366x768 \+ mobile 390x844 · 2 scenario steps/)
        else if(scenario==='off')assert.match(prompt,/Automatic browser checks are off/)
        else assert.fail('The lead must not receive a failed handoff')
        reply={action:'done',text:'The updated project is ready.'}
      }
    }else{
      dev++
      assert.match(prompt,/You are Theo/)
      if(dev===1)reply={action:'change',files:[file('app.js',script('Broken')),file('agency.browser.json',steps)]}
      else if(dev===3){
        assert.equal(scenario,'repair')
        assert.match(prompt,/Offline browser verification failed/)
        assert.match(prompt,/Step 2 text output/)
        reply={action:'change',files:[file('app.js',script('Ready'))]}
      }else reply={action:'done',text:'Developer handoff.'}
    }
    res.writeHead(200,{'content-type':'application/json'})
    res.end(JSON.stringify({choices:[{message:{content:JSON.stringify(reply)}}]}))
  }catch(e){fixtureError=e;res.writeHead(500).end()}
})
fixture.listen(0,'127.0.0.1')
await once(fixture,'listening')
const send=async (name,mode='persistent',exit=0)=>{
  scenario=name;dev=0;lead=0
  try{
    const text=await call('send',101,'Test '+name,'--mode',mode)
    assert.equal(exit,0,text)
  }catch(e){if(fixtureError)throw fixtureError;if(e.code!==exit)throw e}
  if(fixtureError)throw fixtureError
  return await db()
}
try{
  await mkdir(origin)
  await git('init','-b','main')
  await writeFile(join(origin,'index.html'),html)
  await writeFile(join(origin,'app.js'),script('Original'))
  await writeFile(join(origin,'.env'),'TEST_ONLY=1\n')
  await writeFile(join(origin,'notes with spaces.txt'),'Original notes\n')
  await git('-c','core.autocrlf=false','add','.')
  await git('-c','user.name=QA','-c','user.email=qa@example.invalid','-c','commit.gpgsign=false','commit','-m','Fixture')
  await writeFile(join(origin,'app.js'),script('Private worktree'))
  const before=await git('status','--porcelain')
  await call('init')
  await call('set','notifications','off')
  await call('set','retries',0)
  await call('provider',3,'--model','web-fixture','--endpoint','http://127.0.0.1:'+fixture.address().port+'/v1/chat/completions')
  await call('use',100,3)
  await call('repo',100,origin,'--developer',104,'--checks','git')
  await call('set','calls',6)
  const first=await send('repair')
  const m=first.missions[0],changes=first.tasks.filter(t=>t.kind==='change')
  assert.equal(m.status,'done')
  assert.equal(m.used,6)
  assert.equal(dev,4);assert.equal(lead,2)
  assert.equal(m.web_checks,true)
  assert.equal(changes.length,2)
  assert.equal(changes[0].web_entry,'index.html')
  assert.match(changes[0].web_result,/Failed .*Step 2/)
  assert.match(changes[1].web_result,/Passed .*2 scenario steps/)
  assert.notEqual(changes[0].test_tree,changes[1].test_tree)
  assert.equal(first.posts.filter(p=>p.kind==='result').length,1)
  assert.equal(first.posts.filter(p=>p.kind==='handoff' && p.body==='Developer handoff.').length,1)
  assert.match(await call('show',m.id),/Browser · index.html · Passed/)
  const final=first.artifacts.at(-1)
  assert(first.posts.at(-1).deliveries.includes(final.id))
  for(const viewport of ['desktop','mobile']){
    const png=await readFile(join(home,'runs',String(m.id),String(final.task),'web-'+viewport+'.png'))
    assert.equal(png.readUInt32BE(16),viewport==='desktop'?1366:390)
  }
  assert.equal(await git('status','--porcelain'),before)
  assert.equal(await readFile(join(origin,'app.js'),'utf8'),script('Private worktree'))
  const copy=await call('checkout',m.id)
  await writeFile(join(copy,'app.js'),script('Later edit'))
  await writeFile(join(copy,'untracked.txt'),'Not in project')
  const dest=join(tmp,'complete project.zip')
  await call('bundle',final.id,dest)
  const files=await zipFiles(dest)
  assert.deepEqual([...files.keys()].sort(),['agency.browser.json','app.js','index.html','notes with spaces.txt'])
  assert.equal(files.get('app.js'),script('Ready'))
  await assert.rejects(call('bundle',final.id,dest),/Existing files/)
  const previous=join(tmp,'previous.zip')
  await call('bundle',first.artifacts[0].id,previous)
  assert.equal((await zipFiles(previous)).get('app.js'),script('Broken'))
  console.log('OK Git · failed step → developer correction → passed twice · six model calls · exact ZIP snapshots')

  await call('set','calls',7)
  await call('visual-review',100,106,'--consent')
  const screened=await send('visual-git')
  const lastVisual=screened.missions.at(-1)
  const reviewed=screened.tasks.filter(t=>t.mission===lastVisual.id)
  const revisions=reviewed.filter(t=>t.kind==='change')
  assert.equal(lastVisual.status,'done')
  assert.equal(lastVisual.used,7)
  assert.equal(reviewed.filter(t=>t.kind==='visual').length,1)
  assert.equal(revisions.length,2)
  assert.match(revisions[0].visual_result,/^Changes requested/)
  assert.match(revisions[1].visual_result,/retested/)
  assert.match(revisions[1].web_result,/^Passed/)
  assert.equal(await git('status','--porcelain'),before)
  assert.equal(await readFile(join(origin,'app.js'),'utf8'),script('Private worktree'))
  console.log('OK Git · one visual review after browser checks · updated copy retested · original unchanged')

  await call('browser-checks',100,'off')
  assert.equal((await db()).projects[0].visual_reviewer,0)
  const off=await send('off')
  assert.equal(off.missions.at(-1).status,'done')
  assert.equal(off.missions.at(-1).web_checks,false)
  assert.equal(off.missions[0].web_checks,true)
  assert.equal(off.tasks.at(-1).web_result??'','')
  assert.equal(off.missions.at(-1).used,4)
  await call('browser-checks',100,'on')
  await call('set','calls',3)
  const limited=await send('budget','persistent',3)
  const last=limited.missions.at(-1)
  assert.equal(last.status,'waiting')
  assert.equal(last.used,last.budget)
  assert.equal(limited.inbox.at(-1).kind,'limit')
  assert.equal(limited.posts.some(p=>p.mission===last.id&&p.kind==='result'),false)
  assert.equal(lead,1)
  await call('stop',last.id)
  console.log('OK opt out per project · budget exhausted → Inbox · no unverified result')

  const draft=await send('draft','direct')
  assert.equal(dev,2)
  assert.equal(draft.missions.at(-1).status,'done')
  const entry=draft.artifacts.find(f=>f.name==='index.html')
  assert.match(entry.verified,/Browser · Passed/)
  const draftPath=join(tmp,'draft.zip')
  await call('bundle',entry.id,draftPath)
  const siblings=await zipFiles(draftPath)
  assert.equal(siblings.get('index.html'),html)
  assert.equal(siblings.get('app.js'),script('Ready'))
  assert.equal(siblings.size,3)
  env.BLOOD_AGENCY_CHROMIUM=join(tmp,'not-installed')
  const infra=await send('infra','direct',3)
  assert.equal(infra.missions.at(-1).status,'waiting')
  assert.equal(infra.inbox.at(-1).kind,'verification')
  assert.match(infra.inbox.at(-1).question,/Install Edge/)
  assert.equal(infra.missions.at(-1).used,1)
  console.log('OK draft repair and original filenames · missing browser pauses for setup')
  await call('stop',infra.missions.at(-1).id)
  delete env.BLOOD_AGENCY_CHROMIUM
  if(process.env.BLOOD_AGENCY_CHROMIUM)env.BLOOD_AGENCY_CHROMIUM=process.env.BLOOD_AGENCY_CHROMIUM
  const empty=join(tmp,'blank')
  await mkdir(empty)
  const base=(...args)=>run('git',args,empty)
  await base('init','--template=','-b','main')
  await base('-c','user.name=QA','-c','user.email=qa@example.invalid','commit','--allow-empty','-m','Empty')
  await call('set','drafts','off')
  await call('set','delegation','off')
  await call('set','calls',3)
  await call('repo',100,empty,'--developer',first.projects[0].lead,'--checks','node')
  const clean=await send('empty')
  assert.equal(clean.missions.at(-1).status,'done')
  assert.equal(clean.missions.at(-1).used,3)
  assert.match(clean.missions.at(-1).verification,/Passed · Node tests/)
  assert.match(clean.tasks.at(-1).web_result,/Passed .*2 scenario steps/)
  assert.equal(await base('ls-tree','-r','--name-only','HEAD'),'')
  assert.equal(await base('status','--porcelain'),'')
  console.log('OK one developer · empty commit → inspect → code plus tests → Node and both viewports · original empty')
}finally{
  fixture.close()
  if(process.argv.includes('--keep')) console.log(home)
  else if(dirname(tmp)===resolve(tmpdir()) && tmp.startsWith(join(tmpdir(),'agency-web-'))) await rm(tmp,{recursive:true,force:true})
}
