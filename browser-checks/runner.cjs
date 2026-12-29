'use strict'
// One request on stdin, one JSON receipt (or one PNG) on stdout. The project
// cannot supply a server command, browser path, URL, evaluation code or disk path.
const fs = require('node:fs')
const path = require('node:path')
const {execFileSync} = require('node:child_process')
const {randomUUID,createHash} = require('node:crypto')
const origin = 'https://agency.invalid'
const desktop = {width:1366,height:768}
const mobile = {width:390,height:844}
const csp = "default-src 'none'; script-src 'self' 'unsafe-inline' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; media-src 'self' data: blob:; connect-src 'self'; worker-src 'self' blob:; frame-src 'none'; object-src 'none'; form-action 'none'; base-uri 'self'"
const formats = {
  html:'text/html',htm:'text/html',css:'text/css',js:'text/javascript',mjs:'text/javascript',cjs:'text/javascript',
  json:'application/json',svg:'image/svg+xml',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',
  ico:'image/x-icon',webp:'image/webp',avif:'image/avif',woff:'font/woff',woff2:'font/woff2',otf:'font/otf',ttf:'font/ttf',
  wasm:'application/wasm',webmanifest:'application/manifest+json',txt:'text/plain',csv:'text/csv',mp4:'video/mp4',webm:'video/webm',mp3:'audio/mpeg',wav:'audio/wav'
}
const note = (value,max=220)=>String(value).replace(/[\x00-\x1f\x7f]+/g,' ').replace(/\s+/g,' ').trim().slice(0,max)
const fail = text=>{throw Error(text)}
const unavailable = text=>{throw Object.assign(Error(text),{unavailable:true})}
const isOid = text=>/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(text)
const valid = s=>typeof s==='string' && s.length>0 && s.length<=1024 && !/[:\\\x00-\x1f]/.test(s) &&
  !s.split('/').some(p=>!p || p.startsWith('.') || /^(?:node_modules|credentials|secrets?|id_rsa|id_ed25519)$/i.test(p) || /\.(key|pfx|pem|p12|env)$/i.test(p))
const mime = name=>formats[path.extname(name).slice(1).toLowerCase()]
function source(request) {
  const ids=new Map(),contents=new Map()
  let total=0
  const git=args=>execFileSync(request.git,['--no-pager','-c','core.hooksPath=/dev/null','-c','core.fsmonitor=false','-C',request.root,...args],{
    stdio:['ignore','pipe','pipe'],windowsHide:true,timeout:5000,maxBuffer:16*1024*1024
  })
  if(request.root){
    if(!path.isAbsolute(request.root)||!path.isAbsolute(request.git)||!isOid(request.tree))fail('Missing staged Git tree.')
    const files=git(['ls-tree','-r','-z',request.tree]).toString().split('\0')
    for(const row of files){
      const match=/^100(?:644|755) blob ([a-f0-9]+)\t(.+)$/.exec(row)
      if(match&&isOid(match[1])&&valid(match[2])&&mime(match[2]))ids.set(match[2],match[1])
    }
  }else{
    for(const {name,body} of request.files){
      if(!valid(name)||!mime(name))continue
      if(contents.has(name))fail('Duplicate web file name.')
      contents.set(name,Buffer.from(body))
    }
  }
  function read(name) {
    if(!valid(name)||!mime(name))return
    if(!contents.has(name)&&ids.has(name)){
      if(contents.size>=350)fail('Too many resources for the local browser check.')
      const bytes=git(['cat-file','blob',ids.get(name)])
      total+=bytes.length
      if(total>64*1024*1024)fail('Page resources exceed 64 MiB.')
      contents.set(name,bytes)
    }
    return contents.get(name)
  }
  return read
}

function executable(chromium){
  const env=process.env
  const candidates=process.platform==='win32'?
    [env['ProgramFiles(x86)'],env.ProgramFiles,env.LOCALAPPDATA,'C:\\Program Files (x86)','C:\\Program Files'].filter(Boolean)
      .flatMap(d=>['Microsoft/Edge/Application/msedge.exe','Google/Chrome/Application/chrome.exe','Chromium/Application/chrome.exe'].map(b=>path.join(d,b))):
    ['/usr/bin/chromium','/usr/bin/chromium-browser','/usr/bin/google-chrome-stable','/usr/bin/google-chrome','/opt/google/chrome/chrome','/snap/bin/chromium']
  const chosen=(env.BLOOD_AGENCY_CHROMIUM?[env.BLOOD_AGENCY_CHROMIUM]:[...candidates,chromium.executablePath()])
    .find(f=>path.isAbsolute(f)&&fs.existsSync(f)&&fs.statSync(f).isFile())
  if(!chosen)unavailable('Install Edge, Chrome or Chromium, or set BLOOD_AGENCY_CHROMIUM to its full path.')
  return chosen
}
function scenario(read,entry) {
  const raw=read('agency.browser.json')||read(path.posix.join(path.posix.dirname(entry),'agency.browser.json'))
  if(!raw)return []
  if(raw.length>32768)fail('agency.browser.json exceeds 32 KiB.')
  let parsed
  try{parsed=JSON.parse(raw.toString())}catch{fail('Invalid JSON in agency.browser.json.')}
  const steps=parsed?.steps
  if(!Array.isArray(steps)||!steps.length||steps.length>30)fail('agency.browser.json requires 1 to 30 steps.')
  if(!steps.some(s=>s&&['text','value','visible','download','count'].includes(s.action)))fail('Include at least one assertion in agency.browser.json.')
  return steps
}

async function action(page,step) {
  const {action,selector,value}=step||{}
  if(typeof selector!=='string'||!selector.trim()||selector.length>240||selector.includes('>>'))fail('Use a short CSS selector.')
  if(value!==undefined&&(typeof value!=='string'||value.length>4096))fail('Use a string value up to 4096 characters.')
  const target=page.locator('css='+selector)
  const expected=value??''
  switch(action){
    case 'click': await target.click();break
    case 'fill': await target.fill(expected);break
    case 'select': await target.selectOption(expected);break
    case 'press':
      if(!/^(?:Enter|Space|Escape|Tab|ArrowUp|ArrowDown|ArrowLeft|ArrowRight|Backspace|Home|End|[a-zA-Z0-9])$/.test(expected))fail('Unsupported key.')
      await target.press(expected);break
    case 'upload': {
      const name=step.name||'sample.json'
      if(!/^[a-z0-9_-]{1,60}\.(?:json|csv|txt)$/i.test(name))fail('Supply a plain .json, .csv or .txt fixture name.')
      await target.setInputFiles({name,mimeType:mime(name),buffer:Buffer.from(expected)})
      break
    }
    case 'download': {
      const [file]=await Promise.all([page.waitForEvent('download'),target.click()])
      if(expected&&file.suggestedFilename()!==expected)fail('The download did not have its expected name.')
      if(await file.failure())fail('The download failed.')
      await file.delete()
      break
    }
    case 'visible': await target.waitFor({state:'visible'});break
    case 'count': case 'value': case 'text': {
      if(value===undefined||action==='text'&&!expected)fail('An expected value is required.')
      const until=Date.now()+2000
      while(true) {
        let ok=false
        if(action==='count')ok=String(await target.count())===expected
        else if(await target.isVisible()){
          ok=action==='value'?(await target.inputValue())===expected:(await target.innerText()).includes(expected)
        }
        if(ok)break
        if(Date.now()>=until)fail('Expected '+action+' '+JSON.stringify(note(expected,70))+' at '+note(selector,65)+'.')
        await page.waitForTimeout(60)
      }
      break
    }
    default:fail('Unknown action. Use click, fill, select, press, upload, download, visible, text, count or value.')
  }
}
function writeEvidence(dir,name,bytes,extension='png'){
  if(!dir)return
  if(!path.isAbsolute(dir)||!fs.lstatSync(dir).isDirectory())fail('Invalid receipt folder.')
  const tmp=path.join(dir,'.web-'+randomUUID())
  fs.writeFileSync(tmp,bytes,{flag:'wx'})
  fs.renameSync(tmp,path.join(dir,'web-'+name+'.'+extension))
}
async function check(browser,request,read,steps,size,probe,review){
  const phone=size===mobile
  const name=phone?'mobile':'desktop'
  const interactive=request.mode==='open'
  const context=await browser.newContext({...(interactive?{viewport:null}:{viewport:size,deviceScaleFactor:1,isMobile:phone,hasTouch:phone}),
    offline:true,serviceWorkers:'block',acceptDownloads:true,permissions:[],locale:'en-US',colorScheme:'dark'})
  const errors=[]
  const problem=s=>{if(errors.length<4)errors.push(note(s))}
  let resources=0
  const dir=path.posix.dirname(request.entry)
  try{
    await context.routeWebSocket(/.*/,socket=>{problem('WebSockets are disabled in offline checks.');socket.close()})
    await context.route('**/*',async route=>{
      try{
        if(++resources>450)fail('Too many requests.')
        const req=route.request(),url=new URL(req.url())
        if(url.origin!==origin||!['GET','HEAD'].includes(req.method()))fail('External or non-read request blocked.')
        let asset=decodeURIComponent(url.pathname.slice(1))
        if(!asset||asset.endsWith('/'))asset+='index.html'
        let body=read(asset)
        if(body===undefined&&dir!=='.')body=read(dir+'/'+asset)
        if(body===undefined){
          if(asset!=='favicon.ico')problem('Missing or unsupported resource: '+asset)
          return await route.fulfill({status:asset==='favicon.ico'?204:404,body:''})
        }
        await route.fulfill({status:200,contentType:mime(asset),headers:{
          'Content-Security-Policy':csp,'X-Content-Type-Options':'nosniff','Cache-Control':'no-store',
          'Referrer-Policy':'no-referrer','Permissions-Policy':'camera=(), microphone=(), geolocation=(), usb=()'
        },body:req.method()==='HEAD'?Buffer.alloc(0):body})
      }catch(e){problem(e.message?.startsWith('Command failed')?'Could not read a staged resource.':e.message);await route.abort().catch(()=>{})}
    })
    const page=await context.newPage()
    page.setDefaultTimeout(2600)
    let expectingDownload=false
    context.on('page',p=>{
      // Chromium may create a transient empty target for an anchor download.
      // Only a real download event plus a completed file can pass that step.
      if(!((expectingDownload||interactive)&&p.url()===''))problem('Unexpected pop-up.')
      p.close().catch(()=>{})
    })
    page.on('pageerror',error=>problem('Runtime error: '+error.message))
    page.on('console',msg=>{if(msg.type()==='error')problem('Console: '+msg.text())})
    if(!interactive)page.on('dialog',dialog=>{problem('Unexpected '+dialog.type()+' dialog.');dialog.dismiss().catch(()=>{})})
    const address=origin+'/'+request.entry.split('/').map(encodeURIComponent).join('/')
    await page.goto(address,{waitUntil:'load',timeout:8500})
    if(interactive){
      clearTimeout(stop)
      // A real, independent window stays usable until the owner closes it.
      if(!page.isClosed())await new Promise(resolve=>page.once('close',resolve))
      return
    }
    await page.waitForTimeout(280)
    // Only installed, local tooling can pass a function. No project data or
    // request read from stdin is ever evaluated as a browser driver.
    if(probe)return await probe(page,{name,size,errors})
    const screen=async()=>page.screenshot({type:'png',animations:'disabled',timeout:3000})
    if(request.mode!=='check')return await screen()
    const inspect=async()=>{
      const audit=await page.evaluate(()=>{
        const body=document.body
        const painted=body&&([...body.querySelectorAll('img,canvas,video,svg,input,textarea,button,select,[role=application]')].some(el=>{
          const r=el.getBoundingClientRect();return r.width>0&&r.height>0
        })||body.innerText.trim().length>0)
        return {painted,overflow:Math.max(0,document.documentElement.scrollWidth-document.documentElement.clientWidth)}
      })
      if(!audit.painted)problem('No visible content.')
      if(audit.overflow>2)problem('Page overflows horizontally by '+audit.overflow+' px.')
    }
    await inspect()
    await writeEvidence(request.save,name,await screen())
    // Checkpoints are selected by the manifest, never by the page. An
    // unchecked project cannot request an upload by changing the manifest.
    const capture=async()=>{
      if(!review || !request.save || request.visual!==true || review.failed)return
      try{
        const shot=await page.screenshot({type:'jpeg',quality:82,animations:'disabled',timeout:3000})
        if(shot.length>1000000)throw Error('Oversize review frame')
        writeEvidence(request.save,'review-'+review.length,shot,'jpg')
        review.push(createHash('sha256').update(shot).digest('hex'))
      }catch{review.failed=true}
    }
    const checkpoints=steps.flatMap((step,i)=>step?.capture===true?[i]:[]).slice(0,3)
    if(!checkpoints.length)await capture()
    if(!steps.length){
      // Exercise keyboard focus on a real control without submitting forms.
      const control=page.locator('button:visible:enabled,a[href]:visible,input:visible:enabled,select:visible:enabled,textarea:visible:enabled').first()
      if(await control.count()){
        await page.keyboard.press('Tab')
        await page.keyboard.press('Shift+Tab')
      }
    }
    for(let i=0;i<steps.length&&!errors.length;i++){
      expectingDownload=steps[i]?.action==='download'
      try{await action(page,steps[i])}catch(e){
        const msg=e.message.includes('Timeout')?'element missing or not actionable within 2.6 s':e.message.split('\n')[0]
        problem('Step '+(i+1)+' '+note(steps[i]?.action,18)+' '+note(steps[i]?.selector,60)+': '+msg)
      }finally{expectingDownload=false}
      if(!errors.length&&checkpoints.includes(i))await capture()
    }
    await page.waitForTimeout(150)
    if(steps.length)await inspect()
    if(errors.length)throw Error([...new Set(errors)].join(' | '))
    return name+' '+size.width+'x'+size.height
  }catch(error){
    if(error.message?.includes('Executable doesn'))throw error
    throw Error(name+' '+size.width+'px: '+note(error.message,450))
  }finally{await context.close().catch(()=>{})}
}

async function launchBrowser(headless){
  let chromium
  try{chromium=require('./node_modules/playwright-core').chromium}catch{unavailable('Restore the packaged Playwright Core library beside the browser runner.')}
  const executablePath=executable(chromium)
  try{
    return await chromium.launch({executablePath,headless,chromiumSandbox:true,timeout:10000,
      args:['--disable-background-networking','--disable-extensions','--no-first-run','--disable-sync','--host-resolver-rules=MAP * ~NOTFOUND','--proxy-server=http://127.0.0.1:1']})
  }catch{unavailable('Cannot start a sandboxed browser. Check Chromium installation and OS sandbox permissions.')}
}
// Reuse the same staged tree, offline routing, sandbox and viewport settings
// for independent QA. This is exclusively a local JS module API.
async function inspectProject({root,git,tree,entry,files},probe){
  if(typeof probe!=='function'||!valid(entry)||!/\.(?:html|htm)$/i.test(entry))fail('Invalid inspection.')
  const request={mode:'check',root,git,tree,entry,files}
  const read=source(request)
  if(!read(entry))fail('The entry file is absent from the staged project.')
  const browser=await launchBrowser(true)
  try{
    const results=[]
    for(const size of [desktop,mobile]){
      try{results.push(await check(browser,request,read,[],size,probe))}
      catch(e){results.push({name:size===desktop?'desktop':'mobile',error:note(e.message)})}
    }
    return results
  }finally{await browser.close()}
}
module.exports={inspectProject}
let active,stop
async function main(){
  const chunks=[]
  let size=0
  for await(const c of process.stdin){size+=c.length;if(size>4000000)fail('Project request too large.');chunks.push(c)}
  const request=JSON.parse(Buffer.concat(chunks).toString())
  if(!['check','desktop','mobile','open'].includes(request.mode)||!valid(request.entry)||!/\.(?:html|htm)$/i.test(request.entry))fail('Invalid HTML entry.')
  const read=source(request)
  if(!read(request.entry))fail('The entry file is absent from the staged project.')
  const steps=request.mode==='check'?scenario(read,request.entry):[]
  active=await launchBrowser(request.mode!=='open')
  try{
    if(request.mode==='open'){
      await check(active,request,read,[],desktop)
    }else if(request.mode!=='check'){
      const shot=await check(active,request,read,[],request.mode==='mobile'?mobile:desktop)
      if(shot.length>2700000)fail('Screenshot exceeds preview limit.')
      process.stdout.write(shot)
    }else{
      const screens=[],issues=[],review=[]
      for(const size of [desktop,mobile]){
        try{screens.push(await check(active,request,read,steps,size,undefined,review))}
        catch(e){issues.push(e.message)}
      }
      if(issues.length)fail(issues.join(' / '))
      const activity=steps.length?steps.length+' scenario steps per viewport':'smoke checks only'
      process.stdout.write(JSON.stringify({ok:true,summary:screens.join(' + ')+' · '+activity,steps:steps.length,shots:review.failed?[]:review}))
    }
  }finally{await active.close();active=null}
}
if(require.main===module){
  stop=setTimeout(async()=>{if(active)await active.close().catch(()=>{});process.exit(3)},48000)
  main().catch(e=>{
    const summary=e.message?.startsWith('Command failed')?'Could not read the staged Git tree.':note(e.message,950)
    process.stdout.write(JSON.stringify({ok:false,summary,steps:0,unavailable:!!e.unavailable}));process.exitCode=1
  }).finally(()=>clearTimeout(stop))
}
