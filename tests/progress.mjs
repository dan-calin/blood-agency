// Reproduce a developer cycling through the same seven paths after a patch.
// No model credentials or actual project data. A legacy binary is an optional control.
import {execFile} from 'node:child_process'
import {once} from 'node:events'
import {createServer} from 'node:http'
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {tmpdir} from 'node:os'
import {promisify} from 'node:util'
import assert from 'node:assert/strict'

const dir=await mkdtemp(join(tmpdir(),'agency loop-'))
const original=join(dir,'original')
const exec=promisify(execFile)
const env={...process.env,BLOOD_AGENCY_CODEX:join(dir,'missing'),BLOOD_AGENCY_CLAUDE:join(dir,'missing'),
  GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:process.platform==='win32'?'NUL':'/dev/null'}
const run=async(file,args,cwd=dir)=>(await exec(file,args.map(String),{cwd,env,windowsHide:true,timeout:65000,maxBuffer:8000000})).stdout.trim()
const git=(...args)=>run('git',args,original)
const list=[[],['game.js','index.html','style.css'],['renderer.js','engine.js'],[],
  ['agency.browser.json','game.js','engine.test.js','index.html'],['game.js'],[],['engine.js'],
  ['engine.test.js','agency.browser.json','index.html','style.css'],[],['game.js','engine.js','renderer.js'],
  ['agency.browser.json','engine.test.js','index.html'],['renderer.js'],['engine.js','game.js']]
const paths=new Set(list.flat())
let calls,finish,warned,failure,legacy,missing
const api=createServer(async(req,res)=>{
  try{
    let raw=''
    for await(const part of req)raw+=part
    const prompt=JSON.parse(raw).messages[0].content
    calls++
    if(prompt.includes('Loop protection: change strategy'))warned=true
    if(!legacy && calls>1)assert.match(prompt,/Last Git change #\d+ touched game\.js/)
    let reply
    if(calls===1)reply={action:'change',files:[{name:'game.js',body:'export const build = 2\n'}]}
    else if(finish||calls>30)reply={action:'done',text:'Saved the changed file.'}
    else reply={action:'inspect',paths:missing?['nonexistent-'+calls+'.txt']:list[(calls-2)%list.length]}
    res.writeHead(200,{'content-type':'application/json'})
    res.end(JSON.stringify({choices:[{message:{content:JSON.stringify(reply)}}]}))
  }catch(e){failure=e;res.writeHead(500).end()}
})
api.listen(0,'127.0.0.1')
await once(api,'listening')
async function probe(path,control,absent=false){
  calls=0;finish=false;warned=false;legacy=control
  missing=absent
  const label=control?'control':missing?'missing':'candidate'
  env.BLOOD_AGENCY_HOME=join(dir,label)
  const cli=resolve(path)
  const call=(...args)=>run(cli,args)
  await call('init')
  await call('set','notifications','off')
  await call('set','retries',0)
  if(control)await call('set','calls',100)
  await call('provider',3,'--model','fixture','--endpoint','http://127.0.0.1:'+api.address().port+'/v1/chat/completions')
  await call('use',100,3)
  await call('repo',100,original,'--developer',102,'--checks','git')
  await call('browser-checks',100,'off')
  const started=performance.now()
  let code=0
  try{await call('send',101,'Inspect once then finish.','--mode','persistent')}catch(e){if(e.code!==3)throw e;code=3}
  if(failure)throw failure
  const db=JSON.parse(await call('status','--json'))
  const m=db.missions[0]
  const reads=db.tasks.filter(t=>t.kind==='inspect').length
  console.log(label,{reads,calls,used:m.used,status:m.status,warned,ms:Math.round(performance.now()-started)})
  assert.equal(await git('status','--porcelain'),'')
  assert.equal(db.tasks.filter(t=>t.kind==='change'&&t.status==='done').length,1)
  if(control){
    assert.equal(code,0)
    assert.equal(reads,29)
    assert.equal(calls,31)
    assert.equal(m.used,calls+reads+1)
    return
  }
  assert.equal(code,3)
  assert.equal(m.used,calls)
  assert.equal(m.budget,0)
  assert.equal(m.deadline,0)
  assert.equal(warned,true)
  if(missing)assert.equal(reads,4)
  else assert.ok(reads<14 && reads>4)
  assert.equal(m.status,'waiting')
  assert.equal(db.inbox.length,1)
  assert.equal(db.inbox[0].kind,'loop')
  assert.match(db.inbox[0].question,/Your work is saved/)
  await assert.rejects(call('work'),{code:3})
  assert.equal(calls,m.used)
  finish=true
  await call('answer',db.inbox[0].id,'Finish with the patch.')
  const saved=JSON.parse(await call('status','--json'))
  assert.equal(saved.missions[0].status,'done')
  assert.equal(saved.missions[0].used,m.used+1)
  assert.equal(saved.missions[0].checkout,m.checkout)
  assert.equal(saved.inbox[0].resolved,true)
  assert.equal(await git('status','--porcelain'),'')
  console.log('PASS loop warning, saved patch, pause across restart, explicit resume, original clean')
}
try{
  await mkdir(original)
  await git('init','-b','main')
  for(const path of paths)await writeFile(join(original,path),path.endsWith('.json')?'{}\n':'fixture\n')
  await git('-c','core.autocrlf=false','add','.')
  await git('-c','user.name=QA','-c','user.email=qa@example.invalid','-c','commit.gpgsign=false','commit','-m','Fixture')
  if(process.argv[3])await probe(process.argv[3],true)
  await probe(process.argv[2]||'out/agency.exe',false)
  await probe(process.argv[2]||'out/agency.exe',false,true)
}finally{
  api.closeAllConnections()
  api.close()
  await rm(dir,{recursive:true,force:true,maxRetries:5})
}
