// Offline browser contract exercised against the actual packaged companion.
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {createServer} from 'node:http'
import {dirname,join,resolve} from 'node:path'
const runner=join(dirname(resolve(process.argv[2]||'out/agency.exe')),'browser-checks','runner.cjs')
const file=(name,body)=>({name,body})
const scenario=steps=>file('agency.browser.json',JSON.stringify({steps}))
async function perform(files,mode='check',entry='index.html'){
  const proc=spawn(process.execPath,[runner],{windowsHide:true,timeout:56000})
  const output=[],error=[]
  proc.stdout.on('data',b=>output.push(b))
  proc.stderr.on('data',b=>error.push(b))
  proc.stdin.end(JSON.stringify({files,mode,entry}))
  const [code,signal]=await once(proc,'close')
  assert(!signal,'Unexpected termination '+signal)
  const body=Buffer.concat(output)
  assert(body.length,Buffer.concat(error).toString().slice(0,400))
  if(mode!=='check'&&code===0) return body
  const result=JSON.parse(body.toString())
  assert.equal(code,result.ok?0:1)
  return result
}
const page=body=>file('index.html','<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">'+body)
const html=page('<main><input id="v"><input id="read" type="file"><output>Ready</output><button>Download</button></main><script type="module" src="app.js"></script>')
const js=file('app.js',[
  'const out=document.querySelector("output")',
  'document.querySelector("#read").onchange=async e=>{out.textContent=await e.target.files[0].text()}',
  'document.querySelector("button").onclick=()=>{const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([out.textContent]));a.download="saved.json";a.click()}'
].join('\n'))
const steps=[
 {action:'fill',selector:'#v',value:'Răspuns'},
 {action:'value',selector:'#v',value:'Răspuns'},
 {action:'upload',selector:'#read',name:'data.json',value:'[42]'},
 {action:'text',selector:'output',value:'[42]'},
 {action:'download',selector:'button',value:'saved.json'},
 {action:'visible',selector:'output'}
]
const good=await perform([html,js,scenario(steps)])
assert.equal(good.ok,true,good.summary)
assert.equal(good.steps,steps.length)
assert.match(good.summary,/desktop 1366x768 \+ mobile 390x844/)
const screenshot=await perform([html,js],'mobile')
assert.equal(screenshot.readUInt32BE(0),0x89504e47)
assert.equal(screenshot.readUInt32BE(16),390)
assert.equal(screenshot.readUInt32BE(20),844)
assert.match((await perform([html,js,scenario([{action:'download',selector:'button',value:'wrong.json'}])])).summary,/expected name/)
assert.match((await perform([page('<button onclick="window.open()">New</button>'),scenario([{action:'click',selector:'button'},{action:'visible',selector:'button'}])])).summary,/Unexpected pop-up/)
assert.match((await perform([page('<p>Ready</p><script>throw Error("fixture error")</script>')])).summary,/fixture error/)
assert.match((await perform([page('<div style="min-width:641px">Wide on phone</div>')])).summary,/^mobile 390px.*horizontally/)
assert.match((await perform([page('<div></div>')])).summary,/No visible content/)
assert.match((await perform([page('<p>Ready</p><script src="missing.js"></script>')])).summary,/missing.js/)
assert.match((await perform([html,scenario([{action:'click',selector:'button'}])])).summary,/assertion/)
assert.match((await perform([html],'check','../index.html')).summary,/Invalid HTML/)
let hits=0
const canary=createServer((_req,res)=>{hits++;res.end('unexpected')})
canary.listen(0,'127.0.0.1')
await once(canary,'listening')
try{
  const blocked=await perform([page('<p>Offline</p><img src="http://127.0.0.1:'+canary.address().port+'/test">')])
  assert.equal(blocked.ok,false)
  assert.equal(hits,0)
}finally{canary.close()}
console.log('OK real browser · JS module, form, local upload, download, screenshot · errors, popups, missing files, mobile overflow, offline isolation')
