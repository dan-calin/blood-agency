// No provider calls. Check the same records viewed by the desktop menus.
import assert from 'node:assert/strict'
import {execFile,spawn} from 'node:child_process'
import {once} from 'node:events'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {promisify} from 'node:util'
const cli=resolve(process.argv[2])
const home=await mkdtemp(join(tmpdir(),'agency-context-'))
const env={...process.env,BLOOD_AGENCY_HOME:home,BLOOD_AGENCY_NO_INTRO:'1'}
const exec=promisify(execFile)
const call=async(...args)=>(await exec(cli,args.map(String),{env,timeout:10000,windowsHide:true})).stdout.trim()
const json=async(...args)=>JSON.parse(await call(...args,'--json'))
try {
  await call('init')
  await assert.rejects(()=>call('archive-project',100))
  await assert.rejects(()=>call('archive-channel',101))
  await call('group','Clients')
  const destination=(await json('groups')).at(-1).id
  await call('rename-group',destination,'Clienți')
  await call('project',destination,'Backup')
  await call('channel',100,'Plans')
  await call('direct',104,'Review')
  const db=await json('status')
  const other=db.projects.at(-1).id
  const plan=db.rooms.at(-2).id
  const dm=db.rooms.at(-1).id
  await call('rename-room',plan,'Releases')
  await call('move-project',100,destination)
  await call('rename-department',db.departments[0].id,'Creative')
  await call('close-chat',dm)
  await call('archive-channel',101)
  assert.deepEqual((await json('rooms','--closed')).map(r=>r.id),[dm])
  assert.deepEqual((await json('rooms','--archived')).map(r=>r.id),[101])
  await assert.rejects(()=>call('rooms','--closed','--archived'))
  await assert.rejects(()=>call('archive-channel',plan))
  await assert.rejects(()=>call('restore-channel',dm))
  await call('archive-project',100)
  assert.deepEqual((await json('projects')).map(p=>p.id),[other])
  assert.deepEqual((await json('projects','--archived')).map(p=>p.id),[100])
  assert.equal((await json('rooms')).some(r=>r.project===100),false)
  await assert.rejects(()=>call('restore-channel',101))
  await assert.rejects(()=>call('channel',100,'Hidden'))
  const child=spawn(cli,['chat'],{env,windowsHide:true,timeout:15000})
  let output=''
  child.stdout.on('data',chunk=>{output+=chunk})
  child.stdin.end('/rooms\n/quit\n')
  assert.equal((await once(child,'close'))[0],0)
  assert.match(output,/Backup|project /)
  await call('restore-project',100)
  await call('restore-channel',101)
  await call('reopen-chat',dm)
  const restored=await json('status')
  assert.equal(restored.rooms.find(r=>r.id===plan).name,'Releases')
  assert.equal(restored.groups.at(-1).name,'Clienți')
  assert.equal(restored.projects[0].group,destination)
  assert.equal(restored.departments[0].name,'Creative')
  assert.equal(restored.rooms.find(r=>r.id===dm).direct,104)
  assert.equal(restored.missions.length,0)
  console.log('PASS context actions, visibility, project moves, room history and interactive launch.')
}finally{
  await rm(home,{recursive:true,force:true,maxRetries:3})
}
