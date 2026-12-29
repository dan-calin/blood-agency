// Package the runner beside the binaries. Never resolve dependencies from a checkout.
import { existsSync, mkdirSync, copyFileSync, cpSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { createRequire } from 'node:module'
import { execFileSync } from 'node:child_process'
const dest=resolve(process.argv[2] || 'out','browser-checks')
const source=resolve('browser-checks')
mkdirSync(dest,{recursive:true})
for(const file of ['package.json','package-lock.json','runner.cjs'])copyFileSync(join(source,file),join(dest,file))
const manifest=p=>JSON.parse(readFileSync(p,'utf8'))
const want=manifest(join(source,'package.json')).dependencies['playwright-core']
const target=join(dest,'node_modules','playwright-core')
const matches=p=>existsSync(join(p,'package.json'))&&manifest(join(p,'package.json')).version===want&&existsSync(join(p,'lib/server'))&&existsSync(join(p,'index.js'))
if (!matches(target)) {
  let local=''
  try{local=dirname(createRequire(import.meta.url).resolve('playwright-core/package.json',{paths:[dirname(process.execPath)]}))}catch{}
  if(local && matches(local))cpSync(local,target,{recursive:true})
  else {
    const npm=[resolve('.tools/npm/bin/npm-cli.js'),join(dirname(process.execPath),'node_modules/npm/bin/npm-cli.js'),
      resolve(dirname(process.execPath),'../lib/node_modules/npm/bin/npm-cli.js')].find(existsSync)
    const cmd=npm?process.execPath:'npm'
    const args=['ci','--ignore-scripts','--no-fund','--no-audit','--no-bin-links']
    if(npm)args.unshift(npm)
    execFileSync(cmd,args,{stdio:'inherit',cwd:dest,windowsHide:true})
  }
}
if(!existsSync(join(target,'LICENSE'))||!existsSync(join(target,'index.js')))throw Error('Missing Playwright Core runtime')
