import {build} from 'esbuild'
import {readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'

export const root=fileURLToPath(new URL('../',import.meta.url))
export const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8')
export const license=read('vendor/physical-modelvis/LICENSE')
const pkg=JSON.parse(read('package.json'))
export const version=pkg.trial?pkg.version+'-trial.'+pkg.trial:pkg.version
export const shared={absWorkingDir:root,bundle:true,legalComments:'inline',metafile:true}
export const modules={'horizontal-projectile':'scene','double-ramp':'ramp',
  'field-transfer':'fields','collision-1d':'impact','dc-load':'load'}

export async function buildPlayer(model){
  if(!Object.hasOwn(modules,model))throw Error('不支持该模型')
  const module=modules[model],single=module==='scene'
  const entry=single?{entryPoints:['src/single/player.js']}:{stdin:{
    contents:`import {start} from './lab-player.js';import * as lab from './${module}.js';import {view} from './${module}-view.js';start(lab,view)`,
    resolveDir:fileURLToPath(new URL('../src/single/',import.meta.url))}}
  const bundle=await build({...shared,...entry,platform:'browser',target:'es2022',format:'iife',
    minify:true,write:false,supported:{'inline-script':true}})
  const template='src/single/'+(single?'lesson':'lab')+'.html'
  const files=[...Object.keys(bundle.metafile.inputs).filter(name=>name!=='<stdin>'),
    template,'src/single/lesson.css','src/single/source.html','src/single/render.js']
  // 先按实际依赖打包，再由 CLI 填入场景。归档进程只接收模型标识和源码文件名。
  const zip=execFileSync('python',['-X','utf8','scripts/source_zip.py'],{
    cwd:root,input:JSON.stringify({model,files}),windowsHide:true})
  const notice=read('src/single/source.html')
    .replace('__VERSION__',()=>version)
    .replace('__FILENAME__',()=>'physics-lab-kit-'+version+'-'+model+'-source.zip')
    .replace('__SIZE__',()=>String(Math.ceil(zip.length/1024)))
    .replace('__DIGEST__',()=>createHash('sha256').update(zip).digest('hex'))
    .replace('__MIT__',()=>license)
    .replace('__ARCHIVE__',()=>zip.toString('base64'))
  const html=read(template).replace('__SOURCE_NOTICE__',()=>notice)
    .replace('__CSS__',()=>read('src/single/lesson.css'))
    .replace('__PLAYER__',()=>bundle.outputFiles[0].text)
  return {html,files}
}
