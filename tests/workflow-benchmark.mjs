// Transport and scheduling cost ONLY. Every reply is scripted and identical
// across trials. These timings tell us nothing about the quality of a model.
import assert from 'node:assert/strict'
import {execFile} from 'node:child_process'
import {once} from 'node:events'
import {mkdtemp,rm,stat} from 'node:fs/promises'
import {createServer} from 'node:http'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
import {promisify} from 'node:util'

const cli=resolve(process.argv[2]??'out/agency.exe')
const base=await mkdtemp(join(tmpdir(),'agency-flow-'))
const exec=promisify(execFile)
const env={...process.env,BLOOD_AGENCY_CODEX:join(base,'absent'),BLOOD_AGENCY_CLAUDE:join(base,'absent'),CODEX_HOME:base}
const call=async(...args)=>(await exec(cli,args.map(String),{cwd:base,env,timeout:20000,windowsHide:true,maxBuffer:4000000})).stdout
const tasks=[{target:104,task:'Define the implementation scope.'},{target:106,task:'Describe the onboarding flow.'},{target:108,task:'Name one success metric.'}]
const evidence=['Invite by link.','Show three steps.','Measure time to first invite.']
const output={action:'done',text:evidence.join(' ')}
const prompt='Write a three-line onboarding plan covering implementation, user flow and measurement.'
const ms=300
let sample,error
const api=createServer(async(req,res)=>{
  try{
    let body=''
    for await(const chunk of req)body+=chunk
    const text=JSON.parse(body).messages[0].content
    sample.requests++
    sample.bytes+=Buffer.byteLength(text)
    sample.peak=Math.max(++sample.current,sample.peak)
    let reply
    if(sample.mode==='direct')reply=output
    else if(text.startsWith('You are Mara')){
      if(sample.requests===1)reply={action:'delegate',tasks}
      else{
        for(const part of evidence)assert.ok(text.includes(part))
        reply=output
      }
    }else{
      const index=['Theo','Iris','Leo'].findIndex(name=>text.startsWith('You are '+name))
      assert.ok(index>=0,'Unexpected assignment')
      reply={action:'done',text:evidence[index]}
    }
    await delay(ms)
    sample.current--
    res.writeHead(200,{'content-type':'application/json'})
    res.end(JSON.stringify({choices:[{message:{content:JSON.stringify(reply)}}]}))
  }catch(e){error=e;res.writeHead(500).end()}
})
api.listen(0,'127.0.0.1')
await once(api,'listening')
const variants=[['direct',3],['team',1],['team',3],['persistent',3]]
const results=variants.map(()=>[])
const median=values=>[...values].sort((a,b)=>a-b)[Math.floor(values.length/2)]
try{
  const n=7
  for(let k=0;k<=n;k++){
    for(let j=0;j<variants.length;j++){
      const i=(j+k)%variants.length
      const [mode,parallel]=variants[i]
      const dir=join(base,'trial-'+k+'-'+i)
      env.BLOOD_AGENCY_HOME=dir
      await call('init')
      await call('provider',3,'--endpoint','http://127.0.0.1:'+api.address().port+'/v1/chat/completions','--model','timer')
      await call('set','retries',0)
      await call('set','notifications','off')
      await call('set','parallel',parallel)
      await call('use',100,3)
      sample={mode,parallel,requests:0,peak:0,current:0,bytes:0}
      const t=performance.now()
      await call('send',101,prompt,'--mode',mode)
      sample.wallMs=Math.round(performance.now()-t)
      const db=JSON.parse(await call('status','--json'))
      const m=db.missions[0]
      assert.equal(m.status,'done')
      assert.equal(m.result,output.text)
      assert.equal(m.used,mode==='direct'?1:5)
      assert.equal(sample.requests,m.used)
      assert.equal(sample.current,0)
      assert.equal(sample.peak,mode==='direct'?1:parallel)
      sample.stateBytes=(await stat(join(dir,'agency.json'))).size
      if(k>0)results[i].push(sample)
    }
  }
  for(const [i,series] of results.entries()){
    const [mode,parallel]=variants[i]
    const row={platform:process.platform,mode,parallel,delayMs:ms,medianOf:n}
    for(const key of ['wallMs','requests','bytes','peak','stateBytes'])row[key]=median(series.map(s=>s[key]))
    console.log(JSON.stringify(row))
  }
}catch(e){throw error??e}
finally{
  api.closeAllConnections()
  api.close()
  await rm(base,{recursive:true,force:true,maxRetries:4})
}
