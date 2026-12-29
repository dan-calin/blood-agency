// Isolated native context menu test. No providers or system clipboard.
import assert from 'node:assert/strict'
import { execFile, spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, mkdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { promisify } from 'node:util'

const bin=resolve(process.argv[2]??'out/blood-agency')
const cli=resolve(process.argv[3]??'out/agency')
const destination=resolve(process.argv[4]??'out')
await mkdir(destination,{recursive:true})
const home=await mkdtemp(join(tmpdir(),'agency-menu-'))
const env={...process.env,BLOOD_AGENCY_HOME:home,BLOOD_AGENCY_CODEX:'/absent/codex',BLOOD_AGENCY_CLAUDE:'/absent/claude'}
delete env.WAYLAND_DISPLAY
env.BLOOD_AGENCY_NO_INTRO='1'
const exec=promisify(execFile)
const run=async(command,...args)=>(await exec(command,args.map(String),{env,timeout:8000})).stdout.trim()
const call=(...args)=>run(cli,...args)
const state=async()=>JSON.parse(await call('status','--json'))
const xdo=(...args)=>run('xdotool',...args)
let child,win
async function click(x,y,button=1) {
  await xdo('mousemove','--window',win,x,y,'click',button)
  await delay(270)
}
async function key(...keys){await xdo('key',...keys);await delay(260)}
async function shot(page){
  await delay(170)
  await run('scrot','-o','-u',join(destination,'linux-menu-'+page+'.png'))
}
try {
  assert.ok(process.env.DISPLAY && process.argv.includes('--private-xvfb'),'Run in a dedicated Xvfb display')
  await call('init')
  await call('set','notifications','off')
  await call('channel',100,'Drafts')
  await call('project',10,'Other project')
  await call('direct',104,'Product notes')
  child=spawn(bin,[],{env,stdio:['ignore','ignore','inherit']})
  for(let i=0;i<60 && !win;i++){
    await delay(150)
    try{ win=(await xdo('search','--onlyvisible','--name','^Blood Agency')).split('\n')[0] }catch{}
  }
  assert.ok(win)
  await xdo('windowfocus',win)
  await delay(700)
  await click(105,270,3)
  await shot('group')
  await click(193,432)
  await shot('rename')
  await key('ctrl+a')
  await xdo('type','--delay',28,'Acme Studio')
  await key('Return')
  await shot('renamed')
  assert.equal((await state()).groups[0].name,'Acme Studio')
  await click(105,306,3)
  await shot('project')
  await key('Escape')
  await click(105,344,3)
  await shot('room')
  await click(200,498)
  await delay(380)
  assert.deepEqual((await state()).settings.pins,[101])
  await click(105,344,3)
  await key('Down','Down','Return')
  await shot('tasks')
  assert.equal((await state()).missions.length,0)
  await click(105,378,3)
  await key('Up','Return')
  await shot('archive-confirm')
  await click(833,535)
  await delay(240)
  assert.equal((await state()).rooms.find(r=>r.name==='Drafts').archived,true)
  await shot('archived-channel')
  await click(105,415,3)
  await key('Up','Return')
  await click(833,535)
  await delay(240)
  assert.equal((await state()).projects.find(p=>p.name==='Other project').archived,true)
  await shot('archived-project')
  await click(108,450)
  await shot('restore')
  await click(866,344)
  await delay(230)
  assert.equal((await state()).rooms.find(r=>r.name==='Drafts').archived,false)
  await key('shift+F10')
  await shot('keyboard')
  await key('Escape')
  await click(105,488)
  await shot('restore-second')
  await click(866,344)
  await delay(230)
  assert.equal((await state()).projects.find(p=>p.name==='Other project').archived,false)
  await shot('restored')
  assert.equal((await state()).missions.length,0)
  console.log('PASS X11 context menus, group rename, channel pin, keyboard, project and channel archive and restore.')
}finally {
  if (child && child.exitCode===null) {
    const done=once(child,'exit')
    child.kill()
    await done
  }
  await rm(home,{recursive:true,force:true,maxRetries:3})
}
