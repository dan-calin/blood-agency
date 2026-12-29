// No microphone access. Use the public speech sample from the verified
// whisper.cpp archive, a silent PCM clip and deliberately malformed inputs.
import assert from 'node:assert/strict'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {mkdtemp,writeFile,copyFile,readdir,rm} from 'node:fs/promises'
import {join,resolve,dirname} from 'node:path'
import {tmpdir} from 'node:os'
const bin=resolve(process.argv[2])
const home=await mkdtemp(join(tmpdir(),'agency-voice-'))
const env={...process.env,BLOOD_AGENCY_HOME:home,BLOOD_AGENCY_VOICE_DIR:join(dirname(bin),'voice')}
const invoke=promisify(execFile)
async function call(...args) {
  return (await invoke(bin,['transcribe',...args],{env,windowsHide:true,timeout:120000})).stdout.trim()
}
const bad=(reason,...args)=>assert.rejects(()=>call(...args),e=>e.code===1&&reason.test(e.stderr))
function silence(seconds) {
  const data=Buffer.alloc(44+32000*seconds)
  data.write('RIFF')
  data.writeUInt32LE(data.length-8,4)
  data.write('WAVEfmt ',8)
  data.writeUInt32LE(16,16)
  data.writeUInt16LE(1,20)
  data.writeUInt16LE(1,22)
  data.writeUInt32LE(16000,24)
  data.writeUInt32LE(32000,28)
  data.writeUInt16LE(2,32)
  data.writeUInt16LE(16,34)
  data.write('data',36)
  data.writeUInt32LE(data.length-44,40)
  return data
}
try {
  const audio=join(home,'Înregistrare test.wav')
  await copyFile('.tools/voice/whisper.cpp-1.9.6/samples/jfk.wav',audio)
  await bad(/Choose auto, ro or en/,audio,'--language','es')
  await bad(/local WAV/i,join(home,'missing.wav'))
  const words=await call(audio,'--language','en')
  assert.match(words,/fellow americans/i)
  assert.match(words,/what you can do for your country/i)
  // Test the same incremental decoder as the microphone, using file samples.
  const adapter=join(env.BLOOD_AGENCY_VOICE_DIR,process.platform==='win32'?'agency-voice.exe':'agency-voice')
  const {stdout}=await invoke(adapter,['en','--replay',audio],{cwd:env.BLOOD_AGENCY_VOICE_DIR,env,windowsHide:true,timeout:120000})
  const lines=stdout.trim().split(/\r?\n/)
  const partials=lines.filter(line=>line.startsWith('PARTIAL '))
  assert.equal(lines[0],'READY')
  assert.ok(partials.length>=2,'Expected multiple in-progress hypotheses')
  assert.ok(partials.every(line=>/[^\s.?!…,-]/u.test(line.slice(8))),'A live draft must contain more than punctuation')
  assert.ok(partials.some(line=>/fellow americans/i.test(line)))
  assert.ok(lines.indexOf(partials.at(-1))<lines.indexOf('THINK'))
  assert.equal(lines.filter(line=>line.startsWith('OK ')).length,1)
  assert.match(lines.at(-1),/^OK .*what you can do for your country/i)
  if (process.argv.includes('--check-ro')) {
    // Optional FLEURS test clip 10079749733289859357.wav, supplied locally.
    const ro=resolve('.tools/voice/ro1.wav')
    for(const language of ['ro','auto']) {
      const result=await invoke(adapter,[language,'--replay',ro],{cwd:env.BLOOD_AGENCY_VOICE_DIR,env,windowsHide:true,timeout:120000})
      const drafts=result.stdout.split(/\r?\n/).filter(line=>line.startsWith('PARTIAL ')).map(line=>line.slice(8).trim())
      assert.ok(drafts.length>=2 && drafts.every(value=>/\p{L}/u.test(value)))
      if(language==='auto')assert.match(drafts[0],/normal.*curs/iu)
      assert.match(result.stdout,/^OK .*mod normal.*curs.*discutate aici/imu)
    }
  }
  if (process.argv.includes('--check-turbo')) {
    const quality=await call(audio,'--language','en','--turbo')
    assert.match(quality,/what you can do for your country/i)
  }
  await writeFile(audio,'Bad file')
  await bad(/readable WAV/i,audio)
  await writeFile(audio,silence(1))
  await bad(/no speech/i,audio,'--language','ro')
  await writeFile(audio,silence(121))
  await bad(/two minutes/i,audio)
  env.BLOOD_AGENCY_VOICE_DIR=join(home,'missing')
  await bad(/voice files are missing/i,audio)
  assert.ok(!(await readdir(home)).some(name=>name.endsWith('.json')||name==='attachments'))
  console.log('PASS voice • offline speech, Unicode paths, invalid file, language, silence, two-minute cap, missing model, no saved messages')
} finally {
  await rm(home,{recursive:true,force:true})
}
