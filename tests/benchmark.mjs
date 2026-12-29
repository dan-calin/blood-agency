// Wall-clock CLI timings for local fixtures. Includes process creation and JSON I/O.
// No model invocation, external traffic or access to the owner's state.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { performance } from 'node:perf_hooks'
const bin=resolve(process.argv[2]??'out/agency.exe')
const dir=mkdtempSync(join(tmpdir(),'agency bench-'))
const json=join(dir,'agency.json')
const env={...process.env,BLOOD_AGENCY_HOME:dir}
function command(...args) {
  const start=performance.now()
  const child=spawnSync(bin,args,{env,encoding:'utf8',maxBuffer:2e6,timeout:15000,windowsHide:true})
  const duration=performance.now()-start
  assert.equal(child.status,0,child.stderr||child.error?.message)
  return duration
}
function run(...args){
  command(...args)
  const times=Array.from({length:11},()=>command(...args)).sort((a,b)=>a-b)
  return +times[5].toFixed(1)
}
try {
  command('init')
  const db=JSON.parse(readFileSync(json,'utf8'))
  for(const count of [0,1000,5000]) {
    while(db.notes.length<count) {
      const i=db.notes.length
      const id=db.next_id++
      db.notes.push({id,project:100,topic:0,review:'accepted',at:10000+i,agent:0,mission:0,proposed_topic:'',
        body:'Agency decision '+i+' on '+(i%23===0?'checkout':'content')+'. '+('This is a representative fixture. '.repeat(3))})
      db.posts.push({id:db.next_id++,room:101,agent:0,mission:0,target:0,at:10000+i,kind:'message',body:'Message '+i+' for this local project. '+('Content. '.repeat(18))})
    }
    const text=JSON.stringify(db)
    writeFileSync(json,text)
    const status=run('status'),recall=run('recall','100','checkout')
    console.log(JSON.stringify({platform:process.platform,notes:count,posts:count,kib:Math.ceil(Buffer.byteLength(text)/1024),statusMs:status,recallMs:recall,medianOf:11}))
  }
} finally { rmSync(dir,{recursive:true,force:true,maxRetries:3}) }
