// A local streaming HTTP fixture. --long crosses the old CLI and curl limits.
// Optional third argument to --long supplies a pre-0.7 executable as control.
import {once} from 'node:events'
import {execFile} from 'node:child_process'
import {createServer} from 'node:http'
import {mkdtemp, rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {resolve, join} from 'node:path'
import {promisify} from 'node:util'
import assert from 'node:assert/strict'

const cli=resolve(process.argv[2]??'out/agency.exe')
const long=process.argv[3]==='--long'
const defaults=process.argv[3]==='--default'
const idleMs=defaults?900000:60000
const total=defaults?922000:long?251000:73000
const tmp=await mkdtemp(join(tmpdir(),'agency idle-'))
const exec=promisify(execFile)
const requests=new Map()
const api=createServer(async(req,res)=>{
  let body=''
  for await(const chunk of req)body+=chunk
  const name=JSON.parse(body).model
  const state={start:performance.now(),chunks:0,ended:false}
  requests.set(name,state)
  res.writeHead(200,{'Content-Type':'application/json'})
  if(name==='silent')return
  res.write('{"choices": [')
  const timer=setInterval(()=>{res.write(' ');state.chunks++},15000)
  const end=setTimeout(()=>{
    state.ended=true
    res.end(JSON.stringify({message:{content:JSON.stringify({action:'done',text:'Kept alive.'})}})+']}')
  },total)
  res.on('close',()=>{clearInterval(timer);clearTimeout(end)})
})
api.listen(0,'127.0.0.1')
await once(api,'listening')
const test=async(name,binary=cli)=>{
  const home=join(tmp,name)
  const env={...process.env,BLOOD_AGENCY_HOME:home,BLOOD_AGENCY_CODEX:join(tmp,'absent'),BLOOD_AGENCY_CLAUDE:join(tmp,'absent')}
  const call=async(...args)=>(await exec(binary,args.map(String),{env,cwd:tmp,timeout:total+30000,windowsHide:true})).stdout
  await call('init')
  await call('provider',3,'--model',name,'--endpoint','http://127.0.0.1:'+api.address().port+'/v1/chat/completions')
  await call('use',100,3)
  await call('set','notifications','off')
  await call('set','retries',0)
  if(!defaults && name!=='control')await call('set','idle-minutes',1)
  if(name==='deadline')await call('set','minutes',1)
  const started=performance.now()
  let code=0
  try{await call('send',101,'Confirm.','--mode','persistent')}catch(e){if(e.code!==3)throw e;code=e.code}
  const elapsed=performance.now()-started
  const state=JSON.parse(await call('status','--json'))
  const m=state.missions[0]
  const req=requests.get(name)
  assert.ok(req)
  assert.equal(m.used,1)
  assert.equal(elapsed>=58000,true)
  if(name==='live'){
    assert.equal(code,0)
    assert.equal(m.status,'done')
    assert.equal(m.result,'Kept alive.')
    assert.ok(req.chunks>=4 && req.ended)
  }else{
    assert.equal(code,3)
    assert.equal(m.status,'waiting')
    assert.equal(state.inbox[0].kind,name==='deadline'?'limit':'provider')
    if(name==='silent'){
      assert.match(state.inbox[0].question,defaults?/No provider output for 15 minutes/:/No provider output for 1 minute/)
      assert.ok(elapsed>=idleMs-1500 && elapsed<idleMs+11000)
    }
    if(name==='control')assert.ok(elapsed>=225000 && elapsed<total)
    else if(name==='deadline')assert.ok(elapsed<71000)
    assert.equal(req.ended,false)
  }
  console.log('PASS',name,Math.round(elapsed/1000)+'s',req.chunks,'updates',m.status,state.inbox[0]?.kind??'')
}
try{
  const tests=['live','silent','deadline'].map(name=>test(name))
  if(long && process.argv[4])tests.push(test('control',resolve(process.argv[4])))
  const results=await Promise.allSettled(tests)
  for(const result of results)if(result.status==='rejected')throw result.reason
}finally{
  api.closeAllConnections()
  api.close()
  await rm(tmp,{recursive:true,force:true,maxRetries:5})
}
