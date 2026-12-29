// Linux fixture executables stand in for both coding CLIs. No actual account
// is used, even if a developer already has Codex and Claude on PATH.
import assert from 'node:assert/strict'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {mkdtemp,readFile,writeFile,rm,copyFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join,resolve,dirname} from 'node:path'
import {createHash} from 'node:crypto'

const bin=resolve(process.argv[2])
const home=await mkdtemp(join(tmpdir(),'agency-fake-cli-'))
const codex=join(home,'mock-codex')
const claude=join(home,'mock-claude')
const env={PATH:dirname(process.execPath),HOME:home,CODEX_HOME:home,BLOOD_AGENCY_HOME:home,BLOOD_AGENCY_CODEX:codex,BLOOD_AGENCY_CLAUDE:claude}
const invoke=promisify(execFile)
const call=async(...args)=>(await invoke(bin,args,{env,timeout:25000})).stdout
const source=[
  '#!/usr/bin/env node',
  "const {readFileSync,writeFileSync}=require('node:fs')",
  "const input=readFileSync(0,'utf8')",
  "const args=process.argv.slice(2)",
  "const codex=process.argv[1].endsWith('-codex')",
  "writeFileSync(process.argv[1]+'.json',JSON.stringify({input,args,cwd:process.cwd()}))",
  "const answer=JSON.stringify({action:'done',text:codex?'Codex fixture':'Claude fixture'})",
  "if(codex) console.log(answer)",
  "else {",
  "  console.log(JSON.stringify({type:'system',subtype:'init'}))",
  "  console.log(JSON.stringify({type:'assistant',result:'INCOMPLETE'}))",
  "  console.log(JSON.stringify({type:'result',subtype:'success',is_error:false,result:answer}))",
  "}"
].join('\n')
try {
  for (const file of [codex,claude]) await writeFile(file,source,{mode:0o700})
  const image=join(home,'My original image.png')
  const png=await readFile('assets/blood-agency.png')
  await copyFile('assets/blood-agency.png',image)
  const other=join(home,'One more.png')
  await copyFile(image,other)
  const digest=createHash('sha256').update(png).digest('hex')
  const snapshot=join(home,'attachments',digest+'.png')
  await writeFile(join(home,'models_cache.json'),JSON.stringify({models:[{
    slug:'gpt-6.3-astra',visibility:'list',supported_reasoning_levels:['low','medium','high'].map(effort=>({effort}))
  }]}))
  await call('init')
  await call('set','notifications','off')
  for(const [role,expected] of [['Gameplay engineer','high'],['UX designer','high'],['UX researcher','high'],['Researcher','medium'],['Copywriter','low']]){
    await call('edit-agent','102','--role',role)
    await call('send','101','Confirm role','--mode','persistent')
    const {args}=JSON.parse(await readFile(codex+'.json','utf8'))
    assert.equal(args[args.indexOf('--model')+1],'gpt-6.3-astra')
    assert.ok(args.includes('model_reasoning_effort="'+expected+'"'))
  }
  await call('set','astra-roles','off')
  await call('send','101','No model override')
  const inherited=JSON.parse(await readFile(codex+'.json','utf8')).args
  assert.ok(!inherited.includes('--model') && !inherited.some(arg=>arg.startsWith('model_reasoning_effort=')))
  await call('set','astra-roles','on')
  console.log('PASS Astra catalogue and real CLI arguments for engineering, design, research, editing and explicit opt-out')
  for (const [provider,file] of [['1',codex],['2',claude]]) {
    await call('use','100',provider)
    const model=provider==='1'?'test-codex':'sonnet'
    await call('edit-agent','102','--model',model,'--effort','high')
    const sent=await call('send','101','Help with graphic #'+provider,'--attach',image,'--attach',other)
    assert.match(sent,provider==='1'?/Codex fixture/:/Claude fixture/)
    assert.doesNotMatch(sent,/INCOMPLETE/)
    const {args,input,cwd}=JSON.parse(await readFile(file+'.json','utf8'))
    assert.equal(args[args.indexOf('--model')+1],model)
    if (provider==='1') assert.ok(args.includes('model_reasoning_effort="high"'))
    else assert.equal(args[args.indexOf('--effort')+1],'high')
    assert.ok(cwd.startsWith(home+'/') && cwd!==home)
    assert.ok(!args.includes(image) && !input.includes(image))
    assert.ok(input.includes('Help with graphic #'+provider))
    assert.ok(args.every(item=>!item.includes('Help with graphic')))
    if (provider==='1') {
      assert.equal(args[0],'exec')
      assert.ok(args.includes('read-only') && args.includes('--ephemeral'))
      assert.deepEqual(args.slice(-7),['--image',snapshot,'--image',snapshot,'--color','never','-'])
      assert.deepEqual(await readFile(snapshot),png)
    } else {
      assert.ok(args.includes('--strict-mcp-config')&&args.includes('--no-session-persistence'))
      for (const key of ['--input-format','--output-format']) assert.equal(args[args.indexOf(key)+1],'stream-json')
      const envelope=JSON.parse(input)
      assert.equal(envelope.type,'user')
      const blocks=envelope.message.content
      assert.equal(blocks[0].type,'text')
      assert.equal(blocks.length,3)
      for (const item of blocks.slice(1)) assert.deepEqual(item,{type:'image',source:{type:'base64',media_type:'image/png',data:png.toString('base64')}})
    }
  }
  console.log('PASS CLI media • Codex paths and stdin, Claude stream JSON, final event only, two image blocks, isolated accounts')
} finally {
  await rm(home,{recursive:true,force:true})
}
