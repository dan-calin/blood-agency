// Build the optional offline adapter. Nothing here runs at app startup.
import {createHash} from 'node:crypto'
import {spawnSync} from 'node:child_process'
import {existsSync, createReadStream} from 'node:fs'
import {copyFile, chmod, mkdir, readFile, rename, unlink, writeFile} from 'node:fs/promises'
import {join, resolve, delimiter} from 'node:path'
import {fileURLToPath} from 'node:url'

const root=fileURLToPath(new URL('../',import.meta.url))
process.chdir(root)
const windows=process.platform==='win32'
if (!['linux','win32'].includes(process.platform)||process.arch!=='x64') throw new Error('Voice requires Windows or Linux x64.')
const [, , dest, flag]=process.argv
if (!dest || (flag && flag!=='--turbo')) throw new Error('Usage: node scripts/voice.mjs <app-folder> [--turbo]')
const target=resolve(dest,'voice')
const cache=resolve('.tools/voice')
await mkdir(cache,{recursive:true})
await mkdir(target,{recursive:true})
function run(exe,args) {
  const job=spawnSync(exe,args,{stdio:'inherit',windowsHide:true})
  if (job.error) throw job.error
  if (job.status!==0) throw new Error(exe+' failed with '+job.status)
}
async function digest(path) {
  const hash=createHash('sha256')
  for await (const data of createReadStream(path)) hash.update(data)
  return hash.digest('hex')
}
async function download(url,name,sha) {
  const path=join(cache,name)
  if (existsSync(path) && await digest(path)===sha) return path
  const work=path+'.'+process.pid+'.part'
  run(windows?'curl.exe':'curl',['-q','--fail','--silent','--show-error','--location','--max-time','900','--retry','3','--proto','=https','--proto-redir','=https','-o',work,url])
  if (await digest(work)!==sha) throw new Error('Unexpected SHA-256 for '+name)
  await rename(work,path)
  return path
}
async function install(path,name,mode=0o644) {
  const out=join(target,name)
  if (windows && name.endsWith('.exe')) {
    const image=await readFile(path)
    for (const prefix of [resolve(root),resolve(root).replaceAll('\\','/')]) {
      if (image.includes(prefix) || image.includes(Buffer.from(prefix,'utf16le'))) {
        throw new Error('Build path embedded in '+name+'. Check the Clang prefix map before packaging.')
      }
    }
  }
  if (existsSync(out) && await digest(out)===await digest(path)) {
    if (!windows) await chmod(out,mode)
    return
  }
  const work=out+'.'+process.pid+'.tmp'
  await copyFile(path,work)
  if (!windows) await chmod(work,mode)
  await rename(work,out)
}
if (flag==='--turbo') {
  const name='ggml-large-v3-turbo-q5_0.bin'
  const file=await download('https://huggingface.co/ggerganov/whisper.cpp/resolve/main/'+name+'?download=true',name,'394221709cd5ad1f40c46e6031ca61bce88931e6e088c188294c6d5a55ffa7e2')
  await install(file,name)
  await install('assets/WHISPER-MODEL-LICENSE.txt','WHISPER-MODEL-LICENSE.txt')
  console.log('Installed optional Whisper Turbo. Reopen Blood Agency to choose the model.')
} else {
  const name='ggml-small-q5_1.bin'
  const file=await download('https://huggingface.co/ggerganov/whisper.cpp/resolve/main/'+name+'?download=true',name,'ae85e4a935d7a567bd102fe55afc16bb595bdb618e11b2fc7591bc08120411bb')
  const code=await download('https://codeload.github.com/ggml-org/whisper.cpp/tar.gz/refs/tags/v1.9.6','whisper.tar.gz','7ab15dc88022d2425ad94dcffd8abbf1b6d7018089b4e48d6b40780738e0b445')
  const header=await download('https://raw.githubusercontent.com/mackron/miniaudio/0.11.23/miniaudio.h','miniaudio.h','7e4f3f13c8fe66df2080ac3dd12a89193e3c2463cb7f067c798abd7331cd8ee6')
  const source=join(cache,'whisper.cpp-1.9.6')
  if (!existsSync(join(source,'src/whisper.cpp'))) run('tar',['-xzf',code,'-C',cache])
  const build=join(cache,'build')
  const opts=['-S','voice','-B',build,'-G','Ninja','-DCMAKE_BUILD_TYPE=Release']
  if (windows) {
    const cmake=await download('https://github.com/Kitware/CMake/releases/download/v3.31.9/cmake-3.31.9-windows-x86_64.zip','cmake.zip','dc16867d0c0ffb35026976aff119335d5b47def44e76ae82ffafdc1f98b3d59d')
    const ninja=await download('https://github.com/ninja-build/ninja/releases/download/v1.13.1/ninja-win.zip','ninja.zip','26a40fa8595694dec2fad4911e62d29e10525d2133c9a4230b66397774ae25bf')
    const tools=join(cache,'cmake-3.31.9-windows-x86_64','bin')
    if (!existsSync(join(tools,'cmake.exe'))) run('tar.exe',['-xf',cmake,'-C',cache])
    if (!existsSync(join(cache,'ninja.exe'))) run('tar.exe',['-xf',ninja,'-C',cache])
    process.env.PATH=[tools,cache,process.env.PATH].join(delimiter)
    opts.push('-DCMAKE_CXX_COMPILER=clang++','-DCMAKE_C_COMPILER=clang','-DCMAKE_EXE_LINKER_FLAGS=-fuse-ld=lld','-DCMAKE_RC_COMPILER=llvm-rc','-DCMAKE_AR=llvm-ar')
  }
  run('cmake',[...opts,'-DGGML_VULKAN=OFF'])
  run('cmake',['--build',build,'--target','agency-voice','--parallel','4'])
  const binary=windows?'agency-voice.exe':'agency-voice'
  await install(join(build,binary),binary,0o755)
  // Keep the CPU executable independent of the Vulkan loader. A computer
  // without GPU drivers can start it even when the accelerated helper can't load.
  const gpuName=windows?'agency-voice-vulkan.exe':'agency-voice-vulkan'
  const sdk=process.env.VULKAN_SDK||join(cache,'vulkan-1.4.370.0')
  const enabled=windows?existsSync(join(sdk,'Bin','glslc.exe')):
    (existsSync('/usr/include/vulkan/vulkan.h')&&spawnSync('glslc',['--version']).status===0)
  if (enabled && process.env.AGENCY_VULKAN!=='0') {
    const gpuBuild=join(cache,'build-vulkan')
    if (windows) Object.assign(process.env,{VULKAN_SDK:sdk,CC:'clang',CXX:'clang++',RC:'llvm-rc',LDFLAGS:'-fuse-ld=lld'})
    const gpuOpts=[...opts]
    gpuOpts[gpuOpts.indexOf('-B')+1]=gpuBuild
    run('cmake',[...gpuOpts,'-DGGML_VULKAN=ON'])
    run('cmake',['--build',gpuBuild,'--target','agency-voice','--parallel','3'])
    await install(join(gpuBuild,binary),gpuName,0o755)
    console.log('Built Vulkan acceleration with independent CPU fallback.')
  } else {
    if (process.env.AGENCY_VULKAN==='1') throw new Error('Install Vulkan headers and glslc before building GPU voice.')
    if (existsSync(join(target,gpuName))) await unlink(join(target,gpuName))
    console.log('CPU-only voice build. Install Vulkan headers and glslc to include GPU acceleration.')
  }
  await install(file,name)
  await install('assets/WHISPER-MODEL-LICENSE.txt','WHISPER-MODEL-LICENSE.txt')
  await install(join(source,'LICENSE'),'WHISPER-CPP-LICENSE.txt')
  const audio=await readFile(header,'utf8')
  const start=audio.lastIndexOf('ALTERNATIVE 2 - MIT No Attribution')
  if (start<0 || audio.lastIndexOf('*/')<=start) throw new Error('Missing miniaudio notice')
  await writeFile(join(target,'MINIAUDIO-LICENSE.txt'),audio.slice(start,audio.lastIndexOf('*/')).trim()+'\n')
  console.log('Built offline Whisper Small in '+target)
}
