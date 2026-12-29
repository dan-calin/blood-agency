// No workers. Default checks use sparse invalid files. --large also admits
// exactly full messages and exercises real disk reads and extraction.
import assert from 'node:assert/strict'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {mkdtemp,open,writeFile,stat,rm,truncate} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {word,pdf} from './fixtures.mjs'

const bin=resolve(process.argv[2])
const home=await mkdtemp(join(tmpdir(),'agency-boundaries-'))
const env={...process.env,BLOOD_AGENCY_HOME:home,BLOOD_AGENCY_CODEX:'/absent/codex',BLOOD_AGENCY_CLAUDE:'/absent/claude'}
const invoke=promisify(execFile)
const call=async(...args)=>(await invoke(bin,args,{env,windowsHide:true,timeout:240000,maxBuffer:4000000})).stdout.trim()
const send=(...files)=>call('send','101','Boundary','--queue',...files.flatMap(f=>['--attach',f]))
const mb=1024*1024
const total=1024*mb,doc=500*mb,text=20*mb
const file=key=>join(home,'test.'+key)
async function sparse(path,len,front=Buffer.alloc(0),tail=Buffer.alloc(0)) {
  const stream=await open(path,'w')
  try {
    await stream.truncate(len)
    if(front.length)await stream.write(front,0,front.length,0)
    if(tail.length)await stream.write(tail,0,tail.length,len-tail.length)
  } finally {await stream.close()}
}
async function timed(label,fn) {
  const t=performance.now()
  await fn()
  console.log('PASS',label,Math.round(performance.now()-t)+' ms')
}
try {
  await call('init')
  await call('set','notifications','off')
  const empty=await call('status','--json')
  for(const [ext,max,pattern] of [['bin',total,/1 GB/],['png',total,/1 GB/],['docx',doc,/500 MB/],['pdf',doc,/500 MB/],['txt',text,/20 MB/],['js',text,/20 MB/]]) {
    const p=file(ext)
    await sparse(p,max+1)
    await assert.rejects(()=>send(p),e=>e.code===1 && pattern.test(e.stderr))
    await truncate(p,0)
  }
  await writeFile(file('log'),'a')
  await sparse(file('bin'),total)
  await assert.rejects(()=>send(file('log'),file('bin')),e=>e.code===1 && /1 GB/.test(e.stderr))
  assert.equal(await call('status','--json'),empty)
  console.log('PASS all file types 1 byte over and message 1 byte over, no changes')
  if(process.argv.includes('--large')) {
    await timed('1 GiB binary, verified atomic snapshot',()=>send(file('bin')))
    const state=JSON.parse(await call('status','--json'))
    const snapshot=state.posts.find(p=>p.files?.length).files[0]
    assert.equal(snapshot.size,total)
    assert.equal((await stat(join(home,'attachments',snapshot.digest+'.bin'))).size,total)
    await writeFile(file('txt'),Buffer.alloc(text,97))
    await writeFile(file('md'),Buffer.alloc(text,98))
    await timed('two 20 MiB text files',()=>send(file('txt'),file('md')))
    // Valid PDF with a large whitespace region before the cross-reference.
    const bytes=pdf().toString()
    const i=bytes.indexOf('xref\n')
    const end=bytes.slice(i).replace(/startxref\n\d+/, 'startxref\n000000000')
    const tail=Buffer.from(end.replace('000000000\n%%EOF',String(doc-end.length)+'\n%%EOF'))
    assert.equal(tail.length,end.length)
    await sparse(file('pdf'),doc,Buffer.from(bytes.slice(0,i)),tail)
    // Valid DOCX with space before the central directory.
    const zip=word({'[Content_Types].xml':'<Types/>','word/document.xml':'<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Exactly five hundred.</w:t></w:r></w:p></w:body></w:document>'})
    const pos=zip.readUInt32LE(zip.length-6)
    const directory=zip.subarray(pos)
    directory.writeUInt32LE(doc-directory.length,directory.length-6)
    await sparse(file('docx'),doc,zip.subarray(0,pos),directory)
    await timed('500 MiB PDF and 500 MiB DOCX with 20 MiB text',()=>send(file('pdf'),file('docx'),file('txt')))
    const saved=JSON.parse(await call('status','--json'))
    const files=saved.queue.at(-1).files
    assert.equal(files[0].source_size,doc)
    assert.equal(files[1].source_size,doc)
    assert.equal(files[2].size,text)
    assert.equal(files[1].size,'Exactly five hundred.'.length)
    await assert.rejects(()=>send(file('pdf'),file('docx'),file('txt'),file('md')),e=>e.code===1 && /1 GB/.test(e.stderr))
    console.log('PASS combined budget uses document source sizes')
  }
} finally {
  await rm(home,{recursive:true,force:true})
}
