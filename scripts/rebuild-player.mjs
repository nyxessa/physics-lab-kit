import {readFileSync,writeFileSync} from 'node:fs'
import {build} from 'esbuild'
import {buildPlayer,modules,read,shared,version} from './build-player.mjs'
import {render} from '../src/single/render.js'

async function rebuild(args){
  const [input,flag,out]=args
  if(args.length!==3||flag!=='--out'||!out)throw Error('用法 npm run rebuild -- 输入.html --out 新课件.html')
  const manifest=JSON.parse(read('source.json'))
  const model=manifest.model
  if(manifest.version!==version||!Object.hasOwn(modules,model))throw Error('源码版本或模型不匹配')
  const raw=readFileSync(input,'utf8').replace(/^\uFEFF/,'')
  // 只读取工具生成的数据块，绝不执行输入 HTML 的代码。
  const data=raw.trimStart().startsWith('<')?
    raw.match(/<script type="application\/json" id="scene">([^<]*)<\/script>/)?.[1]:raw
  if(!data)throw Error('需要本工具生成的单题 HTML 或场景 JSON')
  const scene=JSON.parse(data)
  if(scene?.model!==model)throw Error('本源码包仅支持 '+model)
  const solver=await build({...shared,entryPoints:['src/single/'+modules[model]+'.js'],
    platform:'node',format:'esm',write:false})
  const mod=await import('data:text/javascript;base64,'+Buffer.from(solver.outputFiles[0].contents).toString('base64'))
  ;(mod.solveScene??mod.solve)(scene)
  const {html}=await buildPlayer(model)
  writeFileSync(out,render(html,scene),{flag:'wx'})
  console.log(version,model,out)
}
try{await rebuild(process.argv.slice(2))}
catch(error){
  console.error(error.code==='EEXIST'?'文件已存在，请换一个输出名':error.message)
  process.exitCode=1
}
