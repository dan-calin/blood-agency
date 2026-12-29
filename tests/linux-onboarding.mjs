// Use a private display, HOME, clipboard and project. No configured account or model.
import assert from 'node:assert/strict'
import {execFile,spawn} from 'node:child_process'
import {once} from 'node:events'
import {mkdtemp,mkdir,readdir,readFile,rm} from 'node:fs/promises'
import {createServer} from 'node:http'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {setTimeout as wait} from 'node:timers/promises'
import {promisify} from 'node:util'

assert.ok(process.env.DISPLAY && process.argv.includes('--private-xvfb'),'Use a dedicated Xvfb display')
const app=resolve(process.argv[2]??'out/blood-agency')
const cli=resolve(process.argv[3]??'out/agency')
const target=resolve(process.argv[4]??'out')
await mkdir(target,{recursive:true})
const home=await mkdtemp(join(tmpdir(),'agency-welcome-'))
const env={...process.env,HOME:home,BLOOD_AGENCY_HOME:join(home,'guest'),BLOOD_AGENCY_CODEX:'/missing/codex',
  BLOOD_AGENCY_CLAUDE:'/missing/claude',BLOOD_AGENCY_NO_INTRO:'1'}
delete env.WAYLAND_DISPLAY
const run=async(bin,...args)=>(await promisify(execFile)(bin,args.map(String),{env,timeout:7500})).stdout.trim()
const state=async()=>JSON.parse(await run(cli,'status','--json'))
const x=(...args)=>run('xdotool',...args)
const find=async title=>{try{return (await x('search','--onlyvisible','--name',title)).split('\n')[0]}catch{return ''}}
async function until(test,message,tries=80){
  for(let i=0;i<tries;i++){
    const result=await test()
    if(result)return result
    await wait(160)
  }
  throw new Error(message)
}
let client,windowId,clip,problem
// The seven progress marks are 13x4 at 1x with a four-pixel gap.
// Match only the solid centers, independent of the location of the tour card.
function tourProgress(pixels) {
  const active=Buffer.from('ff6176'.repeat(7),'hex')
  const rest=Buffer.from('47474d'.repeat(7),'hex')
  const gap=Buffer.from('1d1d21','hex')
  for(let start=pixels.indexOf(active);start!==-1;start=pixels.indexOf(active,start+3)){
    if(!pixels.subarray(start+7*3,start+17*3).includes(gap))continue
    let count=0, index=0
    for(;index<7;index++){
      const offset=start+index*17*3
      const sample=pixels.subarray(offset,offset+active.length)
      if(index===count && sample.equals(active))count++
      else if(!sample.equals(rest))break
    }
    if(index===7)return count
  }
  return 0
}
async function expectStep(expected){
  const path=join(home,'tour.ppm')
  let seen
  await until(async()=>{
    await run('scrot','-o','-u',path)
    seen=tourProgress(await readFile(path))
    return seen===expected
  },'Tour progress did not reach step '+expected,18).catch(error=>{
    throw new Error(error.message+' (last visible step '+seen+')',{cause:error})
  })
}
async function shot(page,step){
  await wait(240)
  if(step!==undefined)await expectStep(step)
  await run('scrot','-o','-u',join(target,'linux-welcome-'+page+'.png'))
}
const click=async(xpos,ypos)=>{await x('mousemove','--window',windowId,xpos,ypos,'click',1);await wait(300)}
const key=async(...keys)=>{await x('key','--clearmodifiers',...keys);await wait(200)}
const type=async text=>{await x('type','--delay',14,text);await wait(140)}
async function start(...args){
  client=spawn(app,args,{env,stdio:['ignore','ignore','inherit']})
  windowId=await until(()=>find('^Blood Agency'),'No window')
  await x('windowfocus',windowId)
  await wait(650)
}
async function stop(){
  if(client?.exitCode===null && client.signalCode===null){
    const done=once(client,'exit')
    client.kill()
    await done
  }
}
const hits=[]
const server=createServer(async(req,res)=>{
  try{
    hits.push(req.method+' '+req.url)
    assert.equal(req.headers.authorization,undefined)
    let data=''
    for await(const chunk of req)data+=chunk
    res.setHeader('Content-Type','application/json')
    if(req.method==='GET'){
      assert.equal(req.url,'/v1/models')
      assert.equal(data,'')
      res.end(JSON.stringify({data:[{id:'offline-fixture'}]}))
      return
    }
    assert.equal(req.url,'/v1/chat/completions')
    const payload=JSON.parse(data)
    assert.equal(payload.model,'offline-fixture')
    assert.equal(payload.messages.at(-1).content,'Owner request: What is 26 plus 15?')
    res.end(JSON.stringify({choices:[{message:{content:'The answer is 41.'}}]}))
  }catch(error){problem=error;res.writeHead(500).end()}
})
server.listen(0,'127.0.0.1')
await once(server,'listening')
try{
  await start('--tour')
  await shot('standalone',1)
  const skipped=once(client,'exit')
  await key('Escape')
  await until(()=>client.exitCode!==null,'Standalone tour did not exit')
  assert.equal((await skipped)[0],0)
  assert.ok(!(await readdir(home)).includes('guest'))
  await start()
  await shot('first')
  await key('Tab')
  await key('Return')
  await shot('projects',1)
  await key('Right')
  await shot('team',2)
  await key('Left')
  await expectStep(1)
  await key('Return')
  await expectStep(2)
  let step=2
  for (const page of ['chat','inbox','board','memory','providers']){
    await key('Right')
    await shot(page,++step)
  }
  await key('Return')
  await shot('finish',0)
  await key('F1')
  await expectStep(1)
  await key('Escape')
  await shot('replay-exit',0)
  await click(100,340)
  await shot('exit')
  const after=await state()
  assert.equal(after.settings.welcome_pending,false)
  for (const key of ['missions','posts','inbox','tasks','artifacts'])assert.equal(after[key].length,0,key)
  assert.equal(after.projects.length,1)
  assert.equal(hits.length,0)

  // A real text selection, line break and clipboard in the native agent editor.
  await click(1160,147)
  await click(515,541)
  await key('ctrl+a')
  await type('Lead role')
  await key('Return')
  const lines='Verifică marcajul\nLuni și marți\nSâmbătă'
  clip=spawn('xclip',['-selection','clipboard','-i','-quiet'],{env,stdio:['pipe','ignore','ignore']})
  clip.stdin.end(lines)
  await wait(200)
  await key('ctrl+v')
  await key('ctrl+a')
  await shot('multiline')
  await key('ctrl+c')
  const expected='Lead role\n'+lines
  assert.equal(await run('xclip','-selection','clipboard','-o'),expected)
  await click(868,761)
  await until(async()=>(await state()).agents[0].instructions===expected,'Edited role not saved')
  await stop()

  // A separate new user explicitly discovers a local model, then sends a real Direct request.
  env.BLOOD_AGENCY_HOME=join(home,'local')
  await start()
  await key('Tab','Tab')
  await key('Return')
  await click(508,330)
  await key('ctrl+a')
  await type('http://127.0.0.1:'+server.address().port+'/v1/chat/completions')
  assert.equal(hits.length,0)
  await click(860,405)
  await until(()=>hits.length===1,'No model lookup')
  await wait(450)
  await shot('models')
  await click(492,447)
  await click(837,670)
  await wait(320)
  assert.deepEqual(hits,['GET /v1/models'])
  assert.ok((await state()).agents.every(a=>a.provider===3))
  await click(415,716)
  await type('What is 26 plus 15?')
  await key('Return')
  await until(async()=>{
    if(problem)throw problem
    return (await state()).posts.at(-1)?.body.includes('41')
  },'No response from local fixture')
  await shot('answer')
  assert.deepEqual(hits,['GET /v1/models','POST /v1/chat/completions'])
  assert.equal((await state()).missions[0].mode,'direct')
  console.log('PASS X11 first launch, guided tour, replay, workspace isolation, multiline role and local Direct')
}finally{
  await stop()
  if(clip?.exitCode===null)clip.kill()
  server.closeAllConnections()
  server.close()
  await rm(home,{recursive:true,force:true,maxRetries:3})
}
