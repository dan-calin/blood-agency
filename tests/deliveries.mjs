// Reproduce a long owner brief, Theo's file and the follow-up asking where it is.
// Only an isolated local responder sees this fictional project.
import {createServer} from 'node:http'
import {execFile} from 'node:child_process'
import {once} from 'node:events'
import {promisify} from 'node:util'
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import assert from 'node:assert/strict'

const cli=resolve(process.argv[2])
const home=await mkdtemp(join(tmpdir(),'agency-deliveries-'))
const keep=process.argv.includes('--keep')
const env={...process.env,BLOOD_AGENCY_HOME:home,BLOOD_AGENCY_CODEX:'/absent/codex',BLOOD_AGENCY_CLAUDE:'/absent/claude'}
const exec=promisify(execFile)
const call=async(...args)=>(await exec(cli,args.map(String),{env,timeout:25000,windowsHide:true,maxBuffer:4000000})).stdout.trim()
const state=async()=>JSON.parse(await call('status','--json'))
const db=join(home,'agency.json')
const title='Atlas Studio | Visual workflow editor'
const brief=title+'\n\n'+Array.from({length:72},(_,i)=>'Check '+(i+1)+'. Inspect the saved example and confirm the editor layout.').join('\n')
const page=`<!doctype html>
<html><head><title>Atlas Studio</title><style>
body{margin:0;padding:56px;background:#101218;color:#f3f5ff;font:22px sans-serif}
header{display:flex;justify-content:space-between;align-items:center;color:#b7c9e0}
b{color:#82dfbe} h1{font-size:50px;margin:98px 0 8px}p{color:#94a8c6}
main{display:flex;align-items:center;gap:12px;margin-top:62px}
section{padding:26px 26px 34px;width:180px;background:#1b2230;border:1px solid #414960;border-radius:20px}
small{display:block;margin-bottom:40px;color:#91aff9;font-size:16px}
footer{margin-top:72px;color:#9eb2c8;border-top:1px solid #414960;padding:24px 0}
</style></head><body>
<header>ATLAS &nbsp; / &nbsp; STUDIO <b>Saved</b></header>
<h1>Welcome flow</h1><p>Connect a first visit to a useful next step.</p>
<main><section><small>01 &nbsp; TRIGGER</small>First visit</section>→<section><small>02 &nbsp; CONDITION</small>New member?</section>→<section><small>03 &nbsp; ACTION</small>Show guide</section></main>
<footer>3 steps &nbsp; · &nbsp; <b>Ready for review</b></footer>
<script>document.body.innerText='SCRIPT RAN'</script></body></html>`
const answer='**Atlas Studio is ready for review.** Open [Atlas.html](Atlas.html) from Theo’s task #132.\n\n## What changed\n| Area | Status |\n| --- | --- |\n| Welcome flow | Three connected steps |\n| Layout | Dark theme, compact cards |\n\n- Inspect the saved page.\n- Check the steps before publishing.'
let count=0,failure
const server=createServer(async(req,res)=>{
  try {
    let data=''
    for await(const b of req)data+=b
    const body=JSON.parse(data), prompt=body.messages[0].content
    assert.equal(body.model,'local-fixture')
    assert.equal(req.headers.authorization,undefined)
    count++
    let result
    if(prompt.startsWith('You are Theo'))result={action:'done',text:'I saved Atlas.html with the three steps and a status line.',files:[{name:'Atlas.html',body:page}]}
    else if(prompt.startsWith('You are Iris'))result={action:'done',text:'I checked the layout brief. Keep the step labels visible and use a contrasting status.'}
    else if(prompt.includes('Owner request: Where is Atlas.html?')){
      assert.match(prompt,/Recorded deliveries in this chat[\s\S]*Atlas\.html · task #132 · run #128/)
      result={action:'done',text:'Here is [Atlas.html](Atlas.html) from Theo’s task #132.'}
    } else if(prompt.includes('returned:'))result={action:'done',text:answer}
    else {
      assert.ok(prompt.startsWith('You are Mara') && prompt.includes(title))
      result={action:'delegate',text:'Theo will build the example. Iris will review the layout.',tasks:[{target:104,task:'Build the Welcome flow page and save it as Atlas.html.'},{target:106,task:'Review step labels and contrast against the design brief.'}]}
    }
    res.writeHead(200,{'Content-Type':'application/json'})
    res.end(JSON.stringify({choices:[{finish_reason:'stop',message:{content:JSON.stringify(result)}}]}))
  } catch(e) {failure=e;res.writeHead(500).end()}
})
server.listen(0,'127.0.0.1')
await once(server,'listening')
try {
  await call('init')
  await call('set','notifications','off')
  await call('set','retries',0)
  await call('provider',3,'--model','local-fixture','--endpoint','http://127.0.0.1:'+server.address().port+'/v1/chat/completions')
  await call('set','default',3)
  await call('use',100,3)
  const seed=await state()
  seed.next_id=128
  await writeFile(db,JSON.stringify(seed))
  await call('send',101,brief)
  if(failure)throw failure
  const first=await state()
  const file=first.artifacts[0]
  assert.equal(first.missions[0].id,128)
  assert.equal(first.posts[0].files[0].owner_text,true)
  assert.equal(first.posts[0].files[0].name,'Message.txt')
  assert.equal(first.artifacts.length,1)
  assert.equal(file.task,132)
  assert.equal(first.tasks.find(t=>t.id===132).agent,104)
  assert.equal(await readFile(join(home,'runs','128','132',file.id+'-Atlas.html'),'utf8'),page)
  assert.equal(first.posts.at(-1).body,answer)
  for(const post of [first.posts.at(-1),first.posts.find(p=>p.kind==='handoff'&&p.agent===104)]){
    assert.deepEqual(post.deliveries,[file.id])
    assert.ok(post.task>0)
  }
  await call('send',101,'Where is Atlas.html?')
  if(failure)throw failure
  const next=await state()
  assert.equal(next.missions.length,2)
  assert.equal(next.artifacts.length,1)
  assert.deepEqual(next.posts.at(-1).deliveries,[file.id])
  assert.equal(count,5)
  if(process.argv.includes('--legacy')){
    for(const post of next.posts){delete post.task;delete post.deliveries}
    await writeFile(db,JSON.stringify(next))
    assert.equal((await state()).posts.at(-1).task,0)
  }
  console.log(keep?home:'OK local team · long brief · run #128 / task #132 · saved file · follow-up')
} catch(e){throw failure??e}
finally{
  server.close()
  if(!keep)await rm(home,{recursive:true,force:true})
}
