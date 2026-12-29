// End-to-end test of the real local Git transport and a trusted fixture's test suite.
// The model is a local deterministic server. No project data is sent off this host.
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { mkdtemp,mkdir,readFile,writeFile,rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join,resolve } from 'node:path'
const exec=promisify(execFile)
const cli=resolve(process.argv[2]??'out/agency.exe')
const mode=process.argv[3]??'node'
const mutate=mode==='node' && process.argv[4]==='--mutate'
const unchanged=mode==='node' && process.argv[4]==='--unchanged'
const empty=mode==='node' && process.argv[4]==='--empty'
const testFile="const test = require('node:test')\nconst assert = require('node:assert/strict')\nconst sum = require('./src/sum.cjs')\ntest('must add numbers',()=>{assert.equal(process.env.FIXTURE_STRIP_ME,undefined);assert.equal(sum(7,3),10)})\n"
const tmp=await mkdtemp(join(tmpdir(),'agency repo-'))
const origin=join(tmp,'source repository'), home=join(tmp,'saved state')
const env={...process.env,BLOOD_AGENCY_HOME:home,FIXTURE_STRIP_ME:'should not reach tests',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:process.platform==='win32'?'NUL':'/dev/null'}
const run=async(command,args,cwd=tmp)=>(await exec(command,args,{cwd,env,windowsHide:true,timeout:90000,maxBuffer:4e6})).stdout.trim()
const git=(...args)=>run('git',args,origin)
const agency=(...args)=>run(cli,args)
let n=0
const turns=[]
const source=mode==='blood'?'src/sum.blood':'src/sum.cjs'
const code=op=>mode==='blood'?'namespace sample\npub fn add(a:u64,b:u64)->u64 { a'+op+'b }\n':'module.exports = (a,b) => a'+op+'b\n'
const bad=code('-')
const poor=code('*')
const fixed=code('+')
const fixture=createServer(async (req,res)=>{
  try{
    let data=''
    for await(const chunk of req)data+=chunk
    const text=JSON.parse(data).messages[0].content
    turns.push(text)
    assert.ok(!text.includes('PRIVATE_WORKTREE') && !text.includes('FIXTURE_FAKE_VALUE'))
    assert.ok(!text.includes(origin))
    let reply
    if(text.includes('You are Mara')){
      if(!text.includes('returned:')){
        assert.match(text,/Only Theo/)
        reply={action:'delegate',tasks:[{target:104,task:'Fix sum and run tests'}]}
      }else{
        assert.match(text,/Passed · /)
        assert.match(text,/Sum verified/)
        reply={action:'done',text:'Change checked. Review the patch.',memory:{topic:'Billing',fact:'Sum accepts two numeric inputs.'}}
      }
    }else{
      assert.match(text,/assigned developer/)
      n++
      if(n===1)reply={action:'inspect',paths:[]}
      else if(n===2){
        assert.ok(text.includes(source))
        assert.ok(!text.includes('.env'))
        reply={action:'inspect',paths:[source]}
      }else if(n===3){
        assert.ok(text.includes(bad.trim()))
        reply={action:'change',files:[{name:source,body:unchanged?bad:mode!=='git'?poor:fixed}]}
      }else if(empty && n===4){
        assert.match(text,/Failed · No tests discovered/)
        reply={action:'change',files:[{name:source,body:fixed},{name:'sum.test.cjs',body:testFile}]}
      }else if(mode!=='git' && n===4){
        assert.match(text,mode==='node'?/Failed · Node tests/:/Failed · Blood tests/)
        if(mode==='node')assert.match(text,/must add numbers/)
        if(unchanged)assert.match(text,/No staged changes/)
        reply={action:'change',files:[{name:source,body:fixed}]}
      }else if(mutate && n===5){
        assert.match(text,/Failed · Tests changed tracked files/)
        reply={action:'change',files:[{name:source,body:fixed}]}
      }else{
        assert.match(text,mode==='node'?/Passed · Node tests/:mode==='blood'?/Passed · Blood tests/:/Passed · Git diff check/)
        reply={action:'done',text:'Sum verified in the isolated checkout.'}
      }
    }
    res.setHeader('content-type','application/json')
    res.end(JSON.stringify({choices:[{message:{content:JSON.stringify(reply)}}]}))
  }catch(e){ console.error(e.message.slice(0,180));res.writeHead(500).end() }
})
fixture.listen(0,'127.0.0.1')
await once(fixture,'listening')
try{
  await mkdir(join(origin,'src'),{recursive:true})
  await git('init','-b','main')
  await writeFile(join(origin,source),bad)
  if(mode==='blood'){
    await writeFile(join(origin,'package.blood'),'Package { name: "sample", version: "0.1.0" }\n')
    await writeFile(join(origin,'src/sum_tests.blood'),'namespace sample\ntest "must add numbers" { assert add(7,3)==10 }\n')
  }else if(!empty) await writeFile(join(origin,'sum.test.cjs'),testFile)
  if(mutate) {
    const file=join(origin,'sum.test.cjs')
    const original=await readFile(file,'utf8')
    await writeFile(file,original+"const fs=require('node:fs')\ntest('side effect',()=>{ if(sum(7,3)===10 && !fs.existsSync('marker.txt')){fs.writeFileSync('marker.txt','seen');fs.appendFileSync('src/sum.cjs','// changed by test\\n')}})\n")
  }
  await writeFile(join(origin,'.env'),'FIXTURE_FAKE_VALUE=0\n')
  await git('-c','core.autocrlf=false','add','.')
  await git('-c','user.name=Agency QA','-c','user.email=fixture@example.invalid','-c','commit.gpgsign=false','commit','-m','Sample')
  const head=await git('rev-parse','HEAD')
  const dirty='// PRIVATE_WORKTREE\n'+bad
  await writeFile(join(origin,source),dirty)
  const before=await git('status','--porcelain')
  await agency('init')
  await agency('set','notifications','off')
  await agency('provider','3','--endpoint','http://127.0.0.1:'+fixture.address().port+'/v1/chat/completions','--model','mock')
  for(const id of [102,104])await agency('edit-agent',String(id),'--provider','3')
  await agency('repo','100',origin,'--developer','104','--checks',mode)
  await agency('send','101','Repair the addition utility.','--mode','persistent')
  const db=JSON.parse(await agency('status','--json'))
  const m=db.missions[0]
  assert.equal(m.status,'done')
  assert.equal(m.base,head)
  assert.match(m.verification,/Passed/)
  if (empty) assert.ok(db.artifacts.some(f=>f.verified==='Failed · No tests discovered'))
  if (mutate) assert.ok(db.artifacts.some(f=>f.verified==='Failed · Tests changed tracked files'))
  assert.equal(db.notes[0].review,'pending')
  assert.equal(await agency('recall','100','Billing'),'')
  await agency('accept-note',String(db.notes[0].id))
  assert.match(await agency('recall','100','Billing'),/Sum accepts/)
  const copy=await agency('checkout',String(m.id))
  assert.equal(await run('git',['remote'],copy),'')
  assert.equal(await readFile(join(copy,source),'utf8'),fixed)
  assert.equal(await readFile(join(origin,source),'utf8'),dirty)
  assert.equal(await git('status','--porcelain'),before)
  assert.equal(await git('rev-parse','HEAD'),head)
  const file=db.artifacts.at(-1)
  const path=join(home,'runs',String(m.id),String(file.task),file.id+'-'+file.name)
  assert.equal(await readFile(path,'utf8'),file.body)
  assert.ok(file.body.includes('+'+fixed.trim().split('\n').at(-1)))
  await run('git',['apply','--cached','--check',path],origin)
  assert.equal(await git('status','--porcelain'),before)
  await agency('detach','100')
  console.log('PASS isolated Git copy • '+mode+(unchanged?' (unchanged, failing baseline)':empty?' (empty suite)':mutate?' (mutating suite)':'')+' • '+turns.length+' local provider turns • '+db.artifacts.length+(db.artifacts.length===1?' reviewable patch':' reviewable patches')+' • uncommitted change untouched')
}catch(e){
  console.error('Repository test:',e.code, e.stdout?.slice(-1200),e.stderr?.slice(-300))
  if(process.env.KEEP_AGENCY_TEST)console.error(tmp)
  throw e
}finally{
  fixture.closeAllConnections()
  fixture.close()
  if(!process.env.KEEP_AGENCY_TEST)await rm(tmp,{recursive:true,force:true})
  else console.log('Test state:',home)
}
