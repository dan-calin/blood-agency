// Small deterministic, compressed Word and two-page PDF fixtures. No copies
// of the input document or its unselected parts should reach a provider.
import assert from 'node:assert/strict'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {mkdtemp,writeFile,readFile,rm,readdir} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {tmpdir} from 'node:os'
import {word,pdf} from './fixtures.mjs'
import {once} from 'node:events'
import {createServer} from 'node:http'

const ns='http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const body='<w:p><w:r><w:t>Ședință &amp; </w:t></w:r><w:r><w:t>design</w:t><w:br/><w:t>Plan</w:t></w:r></w:p>'+
  '<w:p><w:del><w:r><w:delText>DELETED_WORDS</w:delText></w:r></w:del><w:r><w:rPr><w:vanish/></w:rPr><w:t>HIDDEN_WORDS</w:t></w:r></w:p>'+
  '<w:tbl><w:tr><w:tc><w:p><w:r><w:t>Budget</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>42</w:t></w:r></w:p></w:tc></w:tr></w:tbl>'
const docx=content=>word({
  '[Content_Types].xml':'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>',
  'word/document.xml':'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="'+ns+'"><w:body>'+content+'</w:body></w:document>',
  'word/comments.xml':'COMMENT_PRIVATE',
  'docProps/core.xml':'PRIVATE_METADATA'
})
const home=await mkdtemp(join(tmpdir(),'agency-docs-'))
const bin=resolve(process.argv[2])
const env={...process.env,BLOOD_AGENCY_HOME:home,BLOOD_AGENCY_CODEX:'/absent/codex',BLOOD_AGENCY_CLAUDE:'/absent/claude'}
const invoke=promisify(execFile)
const call=async(...args)=>(await invoke(bin,args,{env,timeout:25000,windowsHide:true,maxBuffer:1000000})).stdout.trim()
let calls=[]
const server=createServer(async(req,res)=>{
  let body=''
  for await (const b of req)body+=b
  calls.push(JSON.parse(body).messages[0].content)
  res.writeHead(200,{'Content-Type':'application/json'})
  res.end(JSON.stringify({choices:[{message:{content:'{"action":"done","text":"Reviewed."}'}}]}))
})
server.listen(0,'127.0.0.1')
await once(server,'listening')
try {
  const p=join(home,'Prima ședință.PDF'),d=join(home,'Design.docx')
  await writeFile(p,pdf())
  await writeFile(d,docx(body))
  const one=await call('extract',p)
  const two=await call('extract',d)
  assert.match(one,/Roadmap Q4\s+Ședință/)
  assert.match(two,/Ședință & design\s+Plan\s+Budget\t42/)
  assert.doesNotMatch(two,/HIDDEN_WORDS|DELETED_WORDS|PRIVATE|METADATA/)
  assert.equal(calls.length,0)
  await call('init')
  await call('provider','3','--endpoint','http://127.0.0.1:'+server.address().port+'/v1/chat/completions','--model','test')
  await call('set','notifications','off')
  await call('use','100','3')
  await call('send','101','Compare','--attach',p,'--attach',d)
  assert.equal(calls.length,1)
  assert.ok(calls[0].includes('Roadmap Q4') && calls[0].includes('Ședință & design'))
  assert.doesNotMatch(calls[0],/%PDF-|HIDDEN_WORDS|DELETED_WORDS|PRIVATE|METADATA|word\/document.xml/)
  const snapshots=await readdir(join(home,'attachments'))
  assert.ok(snapshots.length===2 && snapshots.every(x=>x.endsWith('.txt')))
  for(const file of snapshots)assert.ok([one,two].includes(await readFile(join(home,'attachments',file),'utf8')))
  const state=await call('status','--json')
  await writeFile(p,pdf(true))
  await assert.rejects(()=>call('send','101','Scan','--attach',p),e=>e.code===1 && /No text/.test(e.stderr))
  const big='x'.repeat(200000)
  await writeFile(d,docx('<w:p><w:r><w:t>'+big+'</w:t></w:r></w:p>'))
  assert.equal(await call('extract',d),big)
  for(const bad of [Buffer.from('fake data'),docx('<w:p><w:r><w:t>bad</w:p>'),docx('<w:p><w:r><w:t>'+'x'.repeat(20*1024*1024+1)+'</w:t></w:r></w:p>')]) {
    await writeFile(d,bad)
    await assert.rejects(()=>call('send','101','Check','--attach',d),e=>e.code===1)
  }
  assert.equal(await call('status','--json'),state)
  assert.equal(calls.length,1)
  console.log('PASS documents • PDF Unicode map and pages, Word paragraphs and tables, local text-only copies, empty and invalid files refused')
} finally {
  server.closeAllConnections()
  server.close()
  await rm(home,{recursive:true,force:true})
}
