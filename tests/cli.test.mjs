import {test} from 'node:test'
import assert from 'node:assert/strict'
import {copyFileSync,mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {spawnSync} from 'node:child_process'

const example=readFileSync('examples/平抛落点.json','utf8')
function sandbox(t){
  const dir=mkdtempSync(join(tmpdir(),'物理 课件-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  copyFileSync('.artifacts/kit.mjs',join(dir,'kit.mjs'))
  const read=name=>readFileSync(join(dir,name),'utf8')
  const write=(name,data)=>writeFileSync(join(dir,name),data)
  function cli(...args){
    const child=spawnSync(process.execPath,['kit.mjs',...args],{cwd:dir,encoding:'utf8'})
    assert.equal(child.stderr,'')
    const result=JSON.parse(child.stdout)
    assert.equal(child.status,result.ok?0:1)
    return result
  }
  return {read,write,cli,dir}
}

test('单题 CLI | 仅复制工具到新目录，查询、校验、生成和拒绝覆盖',t=>{
  const {cli,read,write}=sandbox(t)
  const input='新 题.json',out='课堂 演示.html'
  write(input,'\uFEFF'+example)
  const catalog=cli('models')
  assert.equal(catalog.models[0].parameters.g.unit,'m/s²')
  assert.equal(catalog.models[0].model,JSON.parse(example).model)
  const {result}=cli('validate',input)
  assert.deepEqual(result,{T:2,X:12,hit:true,speeds:{min:5,max:7,includeMin:true,includeMax:true,kind:'interval'}})
  assert.deepEqual(cli('render',input,'--out',out).result,result)
  const page=read(out)
  assert.match(page,/Copyright \(c\) 2026 zhangjszs/)
  assert.match(page,/AGPL-3\.0-only/)
  assert.match(page,/Nyxelith/)
  const cliHead=read('kit.mjs').slice(0,500)
  assert.match(cliHead,/AGPL-3\.0-only/)
  assert.match(cliHead,/Nyxelith/)
  assert.doesNotMatch(page,/月面平抛|电子磁谱仪|双斜轨|传送带|试卷库|\b[A-Za-z]:[\\/]|"pages":/)
  for(const path of [input,out])assert.equal(cli('render',input,'--out',path).error.code,'OUTPUT_EXISTS')
  assert.equal(read(input),'\uFEFF'+example)
  assert.equal(read(out),page)
})

test('单题 CLI | 同一校验规则拒绝缺项、派生量、旧存档及超范围条件，不留文件',t=>{
  const {cli,write,dir}=sandbox(t)
  for(const [change,code,path] of [
    [s=>s.parameters.g=0,'INVALID_NUMBER','$.parameters.g'],
    [s=>s.parameters.v0=-1,'INVALID_NUMBER','$.parameters.v0'],
    [s=>delete s.parameters.H,'MISSING_FIELD','$.parameters.H'],
    [s=>s.parameters.T=2,'UNKNOWN_FIELD','$.parameters.T'],
    [s=>s.parameters.angle=30,'UNKNOWN_FIELD','$.parameters.angle'],
    [s=>s.drag=true,'UNKNOWN_FIELD','$.drag'],
    [s=>s.model='bounce','UNSUPPORTED_MODEL','$.model'],
    [s=>s.version=2,'UNSUPPORTED_VERSION','$.version'],
    [s=>s.target.a=15,'INVALID_INTERVAL','$.target.b'],
    [s=>s.target.includeB=0,'BOOLEAN_REQUIRED','$.target.includeB'],
    [s=>s.sources.H='derived','INVALID_SOURCE','$.sources.H'],
    [s=>s.parameters.H=1e308,'NUMERIC_RANGE','$']
  ]){
    const s=JSON.parse(example)
    change(s)
    write('in.json',JSON.stringify(s))
    const {error}=cli('validate','in.json')
    assert.deepEqual([error.code,error.path],[code,path])
    assert.ok(error.hint)
    assert.deepEqual(cli('render','in.json','--out','out.html').error,error)
  }
  write('in.json','{"version":4,"pages":[]}')
  assert.equal(cli('validate','in.json').error.code,'INVALID_FORMAT')
  write('in.json','{')
  assert.equal(cli('validate','in.json').error.code,'INVALID_JSON')
  assert.equal(cli('validate','absent.json').error.code,'READ_FAILED')
  assert.equal(cli('render','in.json').error.code,'USAGE')
  assert.deepEqual(readdirSync(dir).sort(),['in.json','kit.mjs'])
})

const task={model:'horizontal-projectile',H:'320 cm',v0:'27 km/h',g:'10 m/s²',
  target:{a:'600 cm',b:'800 cm',ends:'[)'}}

test('教师交付 | 按原单位录入，复核三文件，不能覆盖或混入别题结果',t=>{
  const {cli,read,write}=sandbox(t)
  write('q.json',JSON.stringify(task))
  const make=(mode='--out')=>cli('teach','q.json',mode,'原 题')
  const first=make()
  assert.deepEqual(first.checks,{calculation:true,files:true,browser:'未执行'})
  assert.deepEqual(first.result,{T:.8,X:6,hit:true,speeds:{min:7.5,max:10,includeMin:true,includeMax:false,kind:'interval'}})
  const source=read('原 题/scene.json')
  const scene=JSON.parse(source)
  assert.deepEqual(scene.parameters,{H:3.2,v0:7.5,g:10})
  assert.ok(read('原 题/notes.txt').includes(first.answer))
  assert.ok(read('原 题/lesson.html').includes(JSON.stringify(scene)))
  assert.equal(make().error.code,'OUTPUT_EXISTS')
  assert.deepEqual(make('--check').result,first.result)
  const half=cli('variant','原 题/scene.json','--scale','H','0.5','--out','变式')
  assert.equal(half.sources.H,'variant')
  assert.equal(half.result.hit,false)
  assert.ok(Math.abs(half.result.X-3*Math.SQRT2)<1e-12)
  assert.equal(read('原 题/scene.json'),source)
  assert.equal(cli('variant','原 题/scene.json','--scale','H','4','--check','变式').error.code,'OUTPUT_MISMATCH')
  write('原 题/notes.txt','被修改的讲解')
  assert.equal(make('--check').error.path,'notes.txt')
  assert.equal(read('原 题/notes.txt'),'被修改的讲解')
  assert.equal(cli('teach','q.json','--check','不存在').error.code,'MISSING_OUTPUT')
})

test('教师交付 | 符号题四倍高度保留演示来源，其他参数和端点不变',t=>{
  const {cli,read,write}=sandbox(t)
  write('symbols.json',JSON.stringify({...task,symbolic:true,H:'H',v0:'v0',g:'g',target:{a:'a',b:'b',ends:'(]'}}))
  const first=cli('teach','symbols.json','--out','original')
  assert.equal(first.result.hit,true)
  const args=['variant','original/scene.json','--scale','H','4']
  const next=cli(...args,'--out','four')
  assert.equal(next.result.X,2*first.result.X)
  assert.equal(next.result.speeds.min,first.result.speeds.min/2)
  assert.equal(next.result.hit,false)
  assert.deepEqual(next.sources,{H:'demo',v0:'demo',g:'demo',a:'demo',b:'demo'})
  const expected=JSON.parse(read('original/scene.json'))
  expected.parameters.H*=4
  const variant=JSON.parse(read('four/scene.json'))
  assert.deepEqual(variant,{...expected,title:variant.title})
  assert.ok(next.answer.includes('(a/T, b/T]')&&next.change.includes('T′ = 2T'))
  assert.deepEqual(cli(...args,'--check','four'),next)
})

test('教师交付 | 单点、空集、图读量、无目标和只改水平速率',t=>{
  const {cli,write}=sandbox(t)
  for(const [i,ends] of ['[]','()'].entries()){
    write('task.json',JSON.stringify({...task,H:'11.25 米',g:'10 m/s^2',v0:'6 m/s',target:{a:'9 m',b:'9 m',ends}}))
    const {result}=cli('teach','task.json','--out','case'+i)
    assert.equal(result.speeds.kind,i?'empty':'single')
    assert.equal(result.hit,!i)
  }
  write('task.json',JSON.stringify({...task,H:{diagram:'7.2 m'},v0:'4 m/s',g:'1.6 m/s²',target:null}))
  const first=cli('teach','task.json','--out','planet')
  assert.equal(first.sources.H,'diagram')
  assert.equal(first.result.hit,null)
  assert.equal(first.result.speeds,null)
  const next=cli('variant','planet/scene.json','--set','v0','18 km/h','--out','new')
  assert.ok(Math.abs(next.result.X-15)<1e-12)
  assert.deepEqual(next.sources,{H:'diagram',v0:'variant',g:'given'})
})

test('教师交付 | 缺 g、斜抛、推导量、无单位或口径不明时拒绝生成',t=>{
  const {cli,write,dir}=sandbox(t)
  for(const [patch,path] of [
    [{g:undefined},'$.g'],[{g:'g'},'$.g'],[{g:'0 m/s²'},'$.parameters.g'],
    [{angle:30},'$.angle'],[{model:'oblique'},'$.model'],[{H:3.2},'$.H'],
    [{v0:'27 m'},'$.v0'],[{target:undefined},'$.target'],
    [{target:{a:'3 m',b:'4 m'}},'$.target.ends'],[{target:{...task.target,ends:'yes'}},'$.target.ends'],
    [{T:2},'$.T'],[{sources:{H:'variant'}},'$.sources']
  ]){
    write('task.json',JSON.stringify({...task,...patch}))
    const {error}=cli('teach','task.json','--out','no')
    assert.equal(error.path,path)
    assert.ok(error.hint)
  }
  assert.deepEqual(readdirSync(dir).sort(),['kit.mjs','task.json'])
})

test('教师交付 | 独立平方比较发现浮点容差误并，停止交付',t=>{
  const {cli,write,dir}=sandbox(t)
  write('near.json',JSON.stringify({...task,H:'20 m',v0:'5.999999999999999 m/s',target:{a:'12 m',b:'16 m',ends:'[]'}}))
  assert.equal(cli('teach','near.json','--out','no').error.code,'CHECK_FAILED')
  assert.deepEqual(readdirSync(dir).sort(),['kit.mjs','near.json'])
})
