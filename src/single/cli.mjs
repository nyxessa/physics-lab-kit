import {render} from './render.js'
import {openSync,readFileSync,writeFileSync,closeSync,unlinkSync,mkdirSync,rmdirSync} from 'node:fs'
import {join} from 'node:path'
import {catalog,KitError,solveScene} from './scene.js'
import {teaching,fromTask,changeScene,labs} from './assignment.js'
import {sources} from './shared.js'
import {prepare} from './teacher.js'
import {basis,describeValue,symbolAnswer,relationLines} from './similarity.js'
import {hasVariable} from './algebra.js'

function readScene(input){
  let raw
  try{
    raw=readFileSync(input,'utf8').replace(/^\uFEFF/,'')
  }catch{
    throw new KitError('READ_FAILED','input','请检查场景文件路径和读取权限')
  }
  try{
    return JSON.parse(raw)
  }catch{
    throw new KitError('INVALID_JSON','input','请检查 UTF-8 JSON 语法')
  }
}

function html(scene){
  return render(__PLAYERS__[scene.model],scene)
}

function prepareLab(lab,scene,base,key,task){
  const {spec,solve,describe}=lab
  const result=solve(scene)
  const detail=describe(scene,result)
  const unit=basis(scene)
  if(unit.active)detail.formulas.unshift(unit.intro)
  const summary=(s,r)=>basis(s).active?'按当前无量纲系数演示。'+symbolAnswer(s,r):describe(s,r).answer
  const answer=summary(scene,result)
  const value=(s,k)=>{
    if(hasVariable(s,k))return (s.variables[k].value+' '+s.variables[k].unit).trim()
    const p=spec.parameters[k],x=s.parameters[k]
    return p.choices?p.choices[x]:describeValue(s,k,x+(p.unit?' '+p.unit:''))
  }
  const conditions=Object.entries(spec.parameters).map(([k,p])=>{
    const input=task?.[k]?.diagram??task?.[k]
    const converted=value(scene,k)
    const prefix=!p.choices&&scene.sources[k]!=='demo'&&typeof input==='string'&&input!==k&&input!==converted?input+' → ':''
    return p.label+'　'+prefix+converted+'（'+sources[scene.sources[k]]+'）'
  })
  const change=base?'调整'+(hasVariable(scene,key)?key:spec.parameters[key].label)+'，从 '+value(base,key)+' 改为 '+value(scene,key)+'。\n原场景　'+summary(base,solve(base)):''
  const lines=[scene.title,spec.scope,'','条件与来源',...conditions,'','推导',...detail.formulas,'','结论',answer]
  if(result.events)lines.push('','沿途事件',...result.events.map(e=>Number((e.t/unit.t).toPrecision(7))+' '+unit.ts+'　'+e.label))
  if(change)lines.push('','与改动前比较',change)
  lines.push('','课堂操作',spec.operation,'')
  return {result,answer,change,formulas:detail.formulas,notes:lines.join('\n')}
}

function createFile(out,page){
  let fd
  try{
    fd=openSync(out,'wx')
  }catch(error){
    if(error.code==='EEXIST')throw new KitError('OUTPUT_EXISTS','--out','文件已存在，请另选新文件名，保留原件')
    throw new KitError('OPEN_FAILED','--out','请检查输出目录是否存在且可写')
  }
  try{
    try{writeFileSync(fd,page)}finally{closeSync(fd)}
  }catch{
    try{unlinkSync(out)}catch{
      throw new KitError('CLEANUP_FAILED','--out','写入失败，请检查并清理本次输出的残缺文件')
    }
    throw new KitError('WRITE_FAILED','--out','请检查磁盘空间和写入权限')
  }
}

function deliver(scene,{base,key,task},flag,out){
  const lab=labs.get(scene.model)
  const {notes,...summary}=lab?prepareLab(lab,scene,base,key,task):prepare(scene,base,key,task)
  let handout=notes
  if(scene.relations){
    const rows=relationLines(scene)
    const vars=Object.entries(scene.variables??{}).map(([k,v])=>k+' = '+v.value+' '+v.unit+'（'+sources[v.source]+'）'+
      (v.min===undefined?'':'　'+k+' ≥ '+v.min)+(v.max===undefined?'':'　'+k+' ≤ '+v.max))
    const lines=rows.map(r=>[r.from,r.equation,r.solution,r.value].filter(Boolean).join('　→　'))
    summary.relations=rows
    summary.variables=scene.variables??{}
    summary.formulas=[...lines,...summary.formulas]
    handout=notes.replace('\n推导\n',()=>'\n题设关系与联动\n'+[...vars,...lines].join('\n')+'\n\n推导\n')
  }
  const files={'scene.json':JSON.stringify(scene,null,2)+'\n','lesson.html':html(scene),'notes.txt':handout}
  const created=[]
  if(flag==='--out'){
    try{mkdirSync(out)}catch(error){
      if(error.code==='EEXIST')throw new KitError('OUTPUT_EXISTS','--out','目录已存在，请换新目录名。核对旧目录请用 --check。')
      throw new KitError('OPEN_FAILED','--out','请用现有父目录下的新目录名')
    }
  }
  try{
    for(const [name,data] of Object.entries(files)){
      const path=join(out,name)
      if(flag==='--out'){
        createFile(path,data)
        created.push(path)
      }
      let saved
      try{saved=readFileSync(path,'utf8')}catch{
        throw new KitError('MISSING_OUTPUT',name,'请检查交付目录中的文件是否齐全')
      }
      if(saved!==data)throw new KitError('OUTPUT_MISMATCH',name,'文件与本次题目或工具版本不符，请保留原件并另存新目录')
    }
  }catch(error){
    if(flag==='--out'){
      try{
        for(const path of created)unlinkSync(path)
        rmdirSync(out)
      }catch{throw new KitError('CLEANUP_FAILED','--out','交付失败，请检查新建目录的残留文件')}
    }
    throw error
  }
  return {...summary,sources:scene.sources,files:Object.keys(files).map(name=>join(out,name)),
    checks:{calculation:true,files:true,browser:'未执行'}}
}

function run(args){
  const [command,input,flag,out]=args
  if(command==='models'&&args.length===1)return {...catalog,models:[...catalog.models,...Array.from(labs.values(),x=>x.spec)],teaching}
  if(command==='teach'||command==='variant'){
    const [mode,dir]=args.slice(-2)
    if(!input||!dir||!['--out','--check'].includes(mode)||args.length!==(command==='teach'?4:7))
      throw new KitError('USAGE','argv',teaching.commands.join(' | '))
    const data=readScene(input)
    if(command==='teach')return deliver(fromTask(data),{task:data},mode,dir)
    const [, ,action,key,value]=args
    return deliver(changeScene(data,action,key,value),{base:data,key},mode,dir)
  }
  const validate=command==='validate'&&args.length===2
  const generate=command==='render'&&args.length===4&&flag==='--out'&&out
  if(!input||!validate&&!generate)
    throw new KitError('USAGE','argv','用法 models | teach task.json --out 新目录 | variant scene.json --scale H 0.5 --out 新目录 | validate scene.json | render scene.json --out lesson.html')
  const scene=readScene(input)
  const lab=labs.get(scene?.model)
  if(lab){
    const result=lab.solve(scene)
    if(generate)createFile(out,html(scene))
    return {model:scene.model,result,sources:scene.sources,out}
  }
  const {T,X,hit,speeds}=solveScene(scene)
  if(generate)createFile(out,html(scene))
  return {model:scene.model,result:{T,X,hit,speeds},sources:scene.sources,out}
}

try{
  console.log(JSON.stringify({ok:true,kitVersion:__VERSION__,...run(process.argv.slice(2))}))
}catch(error){
  const detail=error instanceof KitError?error.detail:{code:'INTERNAL_ERROR',path:'$',hint:'内部错误，请检查工具包版本'}
  console.log(JSON.stringify({ok:false,error:detail}))
  process.exitCode=1
}
