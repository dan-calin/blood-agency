// Deterministic file replay. This test never requests access to a microphone.
import assert from 'node:assert/strict'
import {execFile,spawn} from 'node:child_process'
import {once} from 'node:events'
import {existsSync} from 'node:fs'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join,resolve,dirname} from 'node:path'
import {createInterface} from 'node:readline'
import {promisify} from 'node:util'

const required=process.argv.includes('--require-gpu')
const strict=process.argv.includes('--latency')
const cli=resolve(process.argv[2])
const cwd=join(dirname(cli),'voice')
const home=await mkdtemp(join(tmpdir(),'agency-gpu-test-'))
const env={...process.env,BLOOD_AGENCY_HOME:home,BLOOD_AGENCY_VOICE_DIR:cwd}
const noGpu={...env,GGML_VK_VISIBLE_DEVICES:' '}
const engine=name=>join(cwd,'agency-voice'+name+(process.platform==='win32'?'.exe':''))
const cpu=engine(''),gpu=engine('-vulkan')
const english=resolve('.tools/voice/whisper.cpp-1.9.6/samples/jfk.wav')
const romanian=resolve('.tools/voice/ro1.wav')
const exec=promisify(execFile)
const invoke=async (bin,args,vars=env)=>(await exec(bin,args,{env:vars,cwd,windowsHide:true,timeout:120000})).stdout.trim()
async function replay(path,lang='auto',turbo=false) {
  const start=performance.now()
  const p=spawn(gpu,[lang,'--replay',path,...(turbo?['--turbo']:[])],
    {env,cwd,windowsHide:true,stdio:['ignore','pipe','inherit'],timeout:60000})
  const entries=[]
  const lines=createInterface({input:p.stdout,crlfDelay:Infinity})
  lines.on('line',line=>{
    if (!line.startsWith('LEVEL ')) entries.push({line,ms:Math.round(performance.now()-start)})
  })
  const [status]=await once(p,'close')
  assert.equal(status,0)
  assert.equal(entries[0].line,'READY')
  assert.ok(entries.some(x=>x.line.startsWith('DEVICE GPU ')))
  assert.ok(!entries.some(x=>x.line.startsWith('DEVICE CPU')))
  const drafts=entries.filter(x=>x.line.startsWith('PARTIAL '))
  const end=entries.find(x=>x.line==='THINK')
  assert.equal(entries.filter(x=>x.line.startsWith('OK ')).length,1)
  assert.ok(drafts.length>2 && drafts.every(x=>x.ms<end.ms && /\p{L}/u.test(x.line.slice(8))))
  const ro=path===romanian
  const expected=ro?/mod normal.*curs.*discutate aici/iu:/what you can do for your country/i
  assert.match(entries.at(-1).line,expected)
  const first=drafts[0]
  const correct=drafts.find(x=>ro?/normal.*curs/iu.test(x.line):/and so/i.test(x.line))
  assert.ok(correct,'Missing recognizable live speech before the final pass')
  const latency=first.ms-entries[0].ms
  const final=entries.at(-1).ms-end.ms
  console.log(JSON.stringify({model:turbo?'turbo':'small',language:lang,sample:ro?'ro':'en',
    readyMs:entries[0].ms,firstMs:latency,firstDraft:first.line.slice(8,72).trim(),
    recognizableMs:correct.ms-entries[0].ms,updates:drafts.length,finalMs:final}))
  // A short Romanian phrase once appeared as "and one more mall" and
  // corrected itself one second later. Check the first visible draft, not
  // only the final text or a subsequent preview. Keep this on slow GPUs.
  if (ro) assert.match(first.line.slice(8).trim(),/^(?:în|in|un)\s+m.*(?:normal|curs)/iu,'Wrong language in the first Romanian preview')
  if (strict) {
    assert.ok(latency<(ro?2700:1900),'Warm GPU draft was late')
    assert.ok(final<2000,'Warm final pass was late')
    if (!ro) assert.match(first.line,/and so/iu)
  }
}
try {
  assert.equal(await invoke(cpu,['auto','--probe']),'DEVICE CPU')
  const fallback=await invoke(cli,['transcribe',english,'--language','auto'],noGpu)
  assert.match(fallback,/fellow americans/i)
  const forced=await invoke(cli,['transcribe',english,'--cpu','--small','--language','auto'])
  assert.match(forced,/fellow americans/i)
  await invoke(cli,['set','voice-device','cpu'])
  const saved=JSON.parse(await invoke(cli,['status','--json']))
  assert.equal(saved.settings.voice_cpu,true)
  await invoke(cli,['set','voice-device','auto'])
  assert.equal(JSON.parse(await invoke(cli,['status','--json'])).settings.voice_cpu,false)
  console.log('PASS independent CPU, saved preference, forced CPU and missing-device fallback.')
  if (existsSync(gpu)) {
    await assert.rejects(()=>invoke(gpu,['auto','--probe'],noGpu))
    const found=await invoke(gpu,['auto','--probe']).catch(e=>{
      if (required) throw e
      console.log('No usable Vulkan hardware. Probe status '+e.code+'.')
      return ''
    })
    if (found) {
      assert.match(found,/^DEVICE GPU .+/)
      assert.doesNotMatch(found,/llvmpipe|swiftshader|lavapipe|software/i)
      console.log(found)
      // First-time shader compilation can take longer. Warm it without a mic.
      assert.match(await invoke(gpu,['auto','--file',english]),/fellow americans/i)
      await replay(english)
      if (process.argv.includes('--check-ro')) await replay(romanian)
      if (process.argv.includes('--check-turbo')) {
        assert.match(await invoke(gpu,['auto','--file',english,'--turbo']),/fellow americans/i)
        await replay(process.argv.includes('--check-ro')?romanian:english,'auto',true)
      }
      console.log('PASS hardware-backed Auto replay, live updates and one final transcript.')
    }
  } else if(required) assert.fail('Missing agency-voice-vulkan')
  else console.log('CPU-only package. GPU replay skipped.')
} finally {
  await rm(home,{recursive:true,force:true,maxRetries:3})
}
