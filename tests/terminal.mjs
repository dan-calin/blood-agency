// Linux util-linux script allocates a fresh PTY. No personal shell or model calls.
import assert from 'node:assert/strict'
import {execFileSync, spawn} from 'node:child_process'
import {once} from 'node:events'
import {mkdtemp,readdir,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'

const home=await mkdtemp(join(tmpdir(),'agency-tty-'))
const bin=resolve(process.argv[2])
const env={...process.env,AGENCY_TEST_BIN:bin,BLOOD_AGENCY_HOME:home,TERM:'xterm-256color'}
for (const key of ['NO_COLOR','FORCE_COLOR','CLICOLOR','CLICOLOR_FORCE','BLOOD_AGENCY_NO_INTRO']) delete env[key]
const call=(...args)=>execFileSync(bin,args,{env,encoding:'utf8',timeout:8000})

async function terminal({vars={},tiny=false,animated=false,early=false}={}) {
  const size=tiny?'rows 9 cols 32':'rows 24 cols 80'
  const p=spawn('script',['-qefc','stty '+size+' && exec "$AGENCY_TEST_BIN" chat','/dev/null'],
                {env:{...env,...vars},timeout:8000})
  let out='',err='',stage=0
  p.stderr.on('data',chunk=>{err+=chunk})
  p.stdout.setEncoding('utf8')
  p.stdout.on('data',chunk=>{
    out+=chunk
    if (stage===0 && out.includes('[team] > ') && (!animated || out.includes('█'))) {
      // Partial input must remain at the prompt while the animation runs.
      p.stdin.write('/he')
      stage=1
    }
    if(stage===1 && out.slice(out.indexOf('[team] > ')).includes('/he') && (!animated || early || out.includes('\x1b[2K'))) {
      p.stdin.write('lp\n')
      stage=2
    }
    if(stage===2 && out.includes('Enter sends a brief')) {
      stage=3
      p.stdin.write('/quit\n')
    }
  })
  const [code]=await once(p,'close')
  assert.equal(code,0,err+out.slice(-100))
  assert.equal(stage,3)
  assert.equal(out.split('Blood Agency  ·').length-1,1)
  assert.match(out,/Enter sends a brief/)
  if (!animated) {
    assert.doesNotMatch(out,/\x1b/)
    return
  }
  assert.ok(out.indexOf('[team] > ') < out.indexOf('\x1b[38;2;'))
  assert.doesNotMatch(out,/\x1b\[\?25l|\x1b\[\?1049h|\x1b\[2J/)
  assert.equal(out.split('\x1b7').length,out.split('\x1b8').length)
  assert.equal(out.split('\x1b[15A').length,2)
  assert.ok(out.indexOf('\x1b[2K') < out.indexOf('Enter sends a brief'))
  assert.doesNotMatch(out.slice(out.indexOf('Enter sends a brief')),/\x1b/)
  if (!early) {
    const unique=new Set([...out.matchAll(/\x1b7(.*?)\x1b8/gs)].map(x=>x[1]))
    assert.ok(unique.size>=8,'Expected multiple distinct frames')
    assert.ok(out.includes('/he') && out.includes('▀') && out.includes('▄'))
  }
}

async function tour(quit) {
  const p=spawn('script',['-qefc','exec "$AGENCY_TEST_BIN" tour','/dev/null'],{env,timeout:10000})
  let out='',stage=0
  const replies=quit?['q']:['wrong','','b','n','','','','','','']
  p.stdout.setEncoding('utf8')
  p.stdout.on('data',chunk=>{
    out+=chunk
    if(stage<replies.length && out.split('q quit > ').length===stage+2) p.stdin.write(replies[stage++]+'\n')
  })
  const [code]=await once(p,'close')
  assert.equal(code,0,out)
  assert.equal(stage,replies.length,out)
  assert.equal(out.split('1/7  Projects').length,quit?2:3)
  assert.equal(out.includes('7/7  Providers'),!quit)
  assert.equal(out.includes('Enter finish'),!quit)
  assert.deepEqual(await readdir(home),[],'The tour must not initialize a workspace')
}

try {
  await tour(true)
  await tour(false)
  console.log('PASS guided tour PTY · back, next, finish, invalid input, quit, no store')
  call('init')
  await terminal({animated:true})
  await terminal({animated:true,early:true})
  await terminal({tiny:true})
  await terminal({vars:{TERM:'dumb'}})
  await terminal({vars:{NO_COLOR:'1'}})
  await terminal({vars:{BLOOD_AGENCY_NO_INTRO:'1'}})
  call('set','startup-motion','off')
  await terminal()
  assert.equal(JSON.parse(call('settings','--json')).welcome_motion,true)
  console.log('PASS interactive PTY · single startup, partial and early input, cleanup, tiny window, TERM, NO_COLOR, motion settings')
} finally {
  await rm(home,{recursive:true,force:true})
}
