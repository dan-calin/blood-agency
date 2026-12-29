// Run on a dedicated virtual X display with isolated home and fixture server.
import assert from 'node:assert/strict'
import {execFile,spawn} from 'node:child_process'
import {once} from 'node:events'
import {mkdtemp,mkdir,copyFile,readFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
import {promisify} from 'node:util'
import {createServer} from 'node:http'

const bin=resolve(process.argv[2])
const cli=resolve(process.argv[3])
const dest=resolve(process.argv[4])
const doVoice=process.argv.includes('--virtual-voice')
const ro=doVoice && process.argv.includes('--virtual-ro')
assert.ok(process.env.DISPLAY && process.argv.includes('--private-xvfb'),'Run under private Xvfb only')
const home=await mkdtemp(join(tmpdir(),'blood-composer-'))
const env={...process.env,HOME:join(home,'samples'),BLOOD_AGENCY_HOME:home,XDG_RUNTIME_DIR:join(home,'run'),BLOOD_AGENCY_CODEX:'/absent/codex',BLOOD_AGENCY_CLAUDE:'/absent/claude'}
delete env.WAYLAND_DISPLAY
env.BLOOD_AGENCY_NO_INTRO='1'
delete env.BLOOD_AGENCY_VOICE_DIR
const exec=promisify(execFile)
const run=async(file,...args)=>(await exec(file,args.map(String),{env,timeout:20000})).stdout.trim()
const call=(...args)=>run(cli,...args)
const state=async()=>JSON.parse(await call('status','--json'))
const xdo=(...args)=>run('xdotool',...args)
const reply=(response,text)=>{
  response.writeHead(200,{'Content-Type':'application/json'})
  response.end(JSON.stringify({choices:[{finish_reason:'stop',message:{content:JSON.stringify({action:'done',text})}}]}))
}
let win,child,pulse,clip,failure
const calls=[]
const server=createServer(async(req,res)=>{
  try {
    let data=''
    for await (const b of req) data+=b
    const body=JSON.parse(data)
    assert.equal(body.model,'local-fixture')
    calls.push({res,prompt:body.messages[0].content})
    if (doVoice || calls.length>2) reply(res,'Delivered '+calls.length)
  } catch (e) {failure=e;res.writeHead(500).end()}
})
server.listen(0,'127.0.0.1')
await once(server,'listening')
async function until(fn,label,max=9500) {
  const start=Date.now()
  while(Date.now()-start<max){
    if(failure)throw failure
    if(await fn())return
    await delay(130)
  }
  throw new Error('Timed out waiting for '+label)
}
async function click(x,y) {
  await xdo('mousemove','--window',win,x,y,'click',1)
  await delay(310)
}
async function shot(name) {
  await delay(270)
  await run('scrot','-o','-u',join(dest,'composer-'+name+'.png'))
}
async function key(key) {await xdo('key',key);await delay(290)}
async function type(text) {await xdo('type','--delay','26',text);await delay(180)}
async function expectClipboard(expected) {
  // The X11 selection owner may still be serving the previous target.
  await until(async()=>await run('xclip','-selection','clipboard','-out').catch(()=>'')===expected,
    'the exact text from the selection',3000)
}
async function stop(proc) {
  if(proc && proc.exitCode===null && proc.signalCode===null) {
    const dead=once(proc,'exit')
    proc.kill()
    await dead
  }
}
async function virtualMic() {
  // Never open a host device. Only run inside the disposable WSL fixture
  // with an explicit opt-in, a private PulseAudio server and a single null sink.
  assert.equal(process.env.AGENCY_VIRTUAL_AUDIO,'private-null-sink')
  const socket=join(env.XDG_RUNTIME_DIR,'pulse')
  await mkdir(socket,{mode:0o700})
  Object.assign(env,{PULSE_RUNTIME_PATH:socket,PULSE_SERVER:'unix:'+socket+'/native',PULSE_SOURCE:'virtagency.monitor',PULSE_SINK:'virtagency'})
  pulse=spawn('pulseaudio',['--daemonize=no','--disable-shm=yes','--exit-idle-time=-1','--disallow-exit','--log-level=error','-n','-L','module-native-protocol-unix socket='+socket+'/native auth-anonymous=1','-L','module-null-sink sink_name=virtagency rate=16000 channels=1'],{env,stdio:['ignore','ignore','inherit']})
  await until(async()=>{try {return (await run('pactl','list','short','sources')).includes('virtagency.monitor')} catch{return false}},'isolated PulseAudio')
  assert.equal((await run('pactl','list','short','sources')).split('\n').length,1)
  assert.match(await run('pactl','info'),/virtagency.monitor/)
}
try {
  await mkdir(dest,{recursive:true})
  await mkdir(env.HOME)
  await mkdir(env.XDG_RUNTIME_DIR,{mode:0o700})
  await copyFile('assets/blood-agency.png',join(env.HOME,'Logo.png'))
  // A missing clipboard utility used to look like a slow Whisper transcript.
  if (ro) await run('xclip','-version')
  if (doVoice) await virtualMic()
  await call('init')
  await call('set','notifications','off')
  await call('provider',3,'--model','local-fixture','--endpoint','http://127.0.0.1:'+server.address().port+'/v1/chat/completions')
  await call('use',100,3)
  await call('set','default',3)
  async function launch() {
  child=spawn(bin,[],{env,stdio:['ignore','ignore','inherit']})
  await until(async()=>{
    try {win=(await xdo('search','--onlyvisible','--name','^Blood Agency')).split('\n')[0];return !!win} catch{return false}
  },'Blood window')
  await xdo('windowfocus',win)
  await delay(700)
  }
  await launch()
  if (doVoice) {
    const voicePrefs=async()=>JSON.parse(await call('settings','--json'))
    assert.equal((await voicePrefs()).voice_language,'')
    await click(968,773)
    await shot('voice-setup')
    await click(ro?654:820,419)
    await click(853,597)
    await until(async()=>(await voicePrefs()).voice_language===(ro?'ro':'en'),'persisted choice')
    await key('Escape')
    assert.equal((await state()).missions.length,0)
    await stop(child)
    await launch()
    await click(412,723)
    await type(ro?'Note:':'Draft')
    await click(968,773)
    await delay(720)
    assert.equal(pulse.exitCode,null)
    const audio=run('paplay','--device=virtagency',resolve(ro?'.tools/voice/ro1.wav':'.tools/voice/whisper.cpp-1.9.6/samples/jfk.wav'))
    await delay(ro?6100:4650)
    await shot(ro?'voice-ro-live':'voice-listen')
    await audio
    await delay(510)
    assert.equal(calls.length,0)
    assert.equal((await state()).missions.length,0)
    if(ro) {
      await click(910,773) // Edit first
      await until(async()=>{
        await key('ctrl+a')
        await key('ctrl+c')
        const text=await run('xclip','-selection','clipboard','-out').catch(()=>'')
        return /Note.*mod normal.*curs/i.test(text)
      },'Romanian transcript in the editable field',40000)
      assert.equal(calls.length,0)
      await shot('voice-ro-review')
      await key('End')
    }
    await key('Return')
    await shot('voice-thinking')
    await until(()=>calls.length===1,'one-Enter voice delivery',40000)
    assert.match(calls[0].prompt,ro?/Note.*mod normal.*curs/i:/Draft .*what you can do for your country/i)
    await until(async()=>(await state()).missions[0]?.status==='done','transcript accepted')
    await shot('voice-sent')
    assert.equal(calls.length,1)
    assert.equal((await state()).missions.length,1)
    console.log('PASS X11 virtual voice • setup once, Esc discards, restart, one click to record, one Enter sends draft and local transcript once')
  } else {
    await click(396,722)
    await type('Select these words')
    // Let the first software-rendered text layout finish before starting the drag.
    await delay(740)
    // Press past the last character and move left, as a user would.
    await xdo('mousemove','--window',win,533,722,'mousedown',1,'sleep','0.4','mousemove','--window',win,357,722,'sleep','0.15','mousemove','--window',win,279,722)
    await shot('selected')
    await xdo('mouseup',1)
    await key('ctrl+c')
    await expectClipboard('Select these words')
    await key('BackSpace')
    await key('ctrl+b')
    await until(async()=>(await state()).settings.sidebar_hidden===true,'hide sidebar from composer')
    await shot('collapsed')
    await key('ctrl+b')
    await until(async()=>(await state()).settings.sidebar_hidden===false,'restore sidebar')
    await click(396,722)
    await type('Sketch a launch plan')
    await key('Return')
    await until(()=>calls.length===1,'first model call')
    await click(415,718)
    await type('Then write a short summary')
    await key('Return')
    await until(async()=>(await state()).queue.length===1,'Enter queued')
    await click(420,722)
    await type('Focus on accessibility')
    await shot('steer')
    await click(927,775)
    await until(()=>calls.length===2,'Steer restarted request')
    assert.match(calls[1].prompt,/Focus on accessibility/)
    assert.doesNotMatch(calls[1].prompt,/Then write a short summary/)
    const pending=await state()
    assert.equal(pending.missions.length,1)
    assert.equal(pending.missions[0].used,2)
    assert.equal(pending.queue.length,1)
    if(!calls[0].res.destroyed)reply(calls[0].res,'Stale response')
    reply(calls[1].res,'Updated plan')
    await until(async()=>calls.length===3 && (await state()).missions[1]?.status==='done','FIFO delivered')
    assert.match(calls[2].prompt,/Then write a short summary/)
    assert.match(calls[2].prompt,/Updated plan/)
    assert.ok(!(await state()).posts.some(p=>p.body.includes('Stale response')))
    await click(294,775)
    await click(469,275)
    await click(477,310)
    await shot('image')
    await click(395,721)
    const long='Access review from the team.\n\tReview Ședință, then test.\n'.repeat(48)+'END_FIXTURE'
    clip=spawn('xclip',['-selection','clipboard','-in','-quiet'],{env,stdio:['pipe','ignore','ignore']})
    clip.stdin.end(long)
    await delay(300)
    await key('ctrl+v')
    await type('Review both files')
    await shot('attachments')
    await key('Return')
    await until(()=>calls.length===4,'files handed off')
    const blocks=calls[3].prompt
    assert.match(blocks[0].text,/END_FIXTURE/)
    assert.ok(blocks[0].text.includes(long),'Multiline text must arrive with its exact spaces, accents, tabs and line breaks.')
    assert.match(blocks[0].text,/Review both files/)
    assert.equal(blocks[1].image_url.url,'data:image/png;base64,'+(await readFile('assets/blood-agency.png')).toString('base64'))
    await until(async()=>(await state()).missions[2]?.status==='done','attachment response')
    const posted=(await state()).posts.find(p=>p.files.length===2)
    assert.ok(posted && posted.files.some(f=>f.owner_text && f.name.endsWith('.txt')))
    // Finish the transcript scroll before targeting a specific post.
    await xdo('mousemove','--window',win,620,461,'click','--repeat','4','5')
    await delay(550)
    await shot('posted')
    await click(1026,399)
    await expectClipboard('Review both files\n\n'+long)
    await click(205,469)
    await click(520,412)
    await click(862,709)
    await until(async()=>(await state()).rooms.some(r=>r.direct===104),'private room')
    await click(209,507)
    await until(async()=>(await state()).rooms.some(r=>r.direct===104 && r.archived),'close DM')
    await click(89,507)
    await shot('closed')
    await click(865,365)
    await until(async()=>(await state()).rooms.some(r=>r.direct===104 && !r.archived),'reopen DM')
    await click(1112,30)
    await click(1107,379)
    await shot('department')
    await key('Escape')
    assert.equal((await state()).departments.length,4)
    await click(1107,379)
    await click(865,579)
    await until(async()=>(await state()).departments.length===3,'delete after confirmation')
    const moved=await state()
    assert.equal(moved.agents.find(a=>a.id===104).dept,0)
    assert.equal(moved.agents.length,5)
    assert.ok(moved.rooms.some(r=>r.direct===104 && !r.archived))
    await click(205,235)
    await click(430,181)
    await type('Night Racer')
    await click(480,259)
    await type('Build a playable kart racing prototype.')
    await key('Return')
    await type('Keep it offline.')
    // The project brief has three visible lines. The check toggle and
    // Game development preset are directly below it on the 1320x850 fixture.
    await click(917,363)
    await click(492,517)
    await shot('presets')
    await click(887,762)
    await until(async()=>(await state()).projects.length===2,'Game development preset')
    const db=await state()
    assert.equal(db.projects[1].preset,'game')
    assert.equal(db.projects[1].name,'Night Racer')
    assert.equal(db.projects[1].brief,'Build a playable kart racing prototype.\nKeep it offline.')
    assert.equal(db.projects[0].web_checks,true)
    assert.equal(db.projects[1].web_checks,false)
    const team=db.agents.filter(a=>a.project===db.projects[1].id)
    assert.equal(team.length,5)
    assert.equal(team[0].role,'Game director')
    assert.ok(team.every(a=>a.provider===3))
    assert.equal(calls.length,4)
    console.log('PASS X11 • Enter, queue, in-flight Steer, next delivery, native image picker, large paste, close and reopen, department transfer, game preset')
  }
} catch(e) {
  if (win) await shot('failed').catch(()=>{})
  throw e
} finally {
  await stop(child)
  await stop(clip)
  await stop(pulse)
  server.closeAllConnections()
  server.close()
  await rm(home,{recursive:true,force:true,maxRetries:3})
}
