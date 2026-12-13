import {catalog,fields,KitError,parameters,solveScene} from './scene.js'
import * as impact from './impact.js'
import * as load from './load.js'
import * as ramp from './ramp.js'
import * as fieldsLab from './fields.js'
import {applyRatios,basis,container,linked} from './similarity.js'
import {variableUnits,hasVariable,isFormula,checkVariableName} from './algebra.js'

export const labs=new Map([ramp,fieldsLab,impact,load].map(lab=>[lab.spec.model,lab]))

// 教师给出原单位，Agent 不计算 SI 数值、不填写来源表或派生量。
import {units,unitTable} from './units.js'
const brackets=['[]','[)','(]','()']
const scales={H:1,v0:1,g:2,a:1,b:2}
const symbolExamples=[
  {model:'double-ramp',h:'h',m:'m',k:'k',g:'g'},
  {model:'field-transfer',m:'m',q:'q',v0:'v0',L:'L',E:{ratio:.75},B:{ratio:2},D:'D'},
  {model:'horizontal-projectile',H:'H',g:'g',v0:'v0',target:{a:'a',b:'b',ends:'(]'}},
  {model:'collision-1d',m1:'m1',m2:'m2',d:'d',v1:'v1',v2:'v2',kind:'elastic'},
  {model:'dc-load',E:'E',r:'r',R:'R'}
].map(example=>({...example,symbolic:true}))
export const teaching={
  algebra:'字段填 {"expr":"n*m1"} 或 {"eq":"m1*v1+m2*v2=0"}。支持一次方程、单次四则移项、明确选根的平方关系，如 {"eq":"v0^2=2*g*H","branch":"positive"}。支持 + - * / ^、括号、sqrt、abs。显式写乘号。变量名用本题字段名或 variables 中的独立量。',
  variableUnits,
  variableLabel:'独立量请写中文物理含义，如 {"value":4,"label":"B 与 A 的质量比","min":0.01}。工具从关系反解滑块公式，保留同一条件的联动。',
  algebraExamples:[
    {model:'collision-1d',variables:{n:{value:2,label:"B 与 A 的质量比",min:.01}},m1:'1 kg',m2:{expr:'n*m1',from:'B 的质量是 A 的 n 倍'},v1:'4 m/s',v2:{eq:'m1*v1+m2*v2=0',from:'两车初动量之和为零'},d:'6 m',kind:'stick'},
    {model:'field-transfer',symbolic:true,variables:{n:{demo:.75,label:"入磁竖直速度与初速之比"}},m:'m',q:'q',v0:'v0',L:'L',E:{eq:'q*E*L=n*m*v0^2',from:'入磁时竖直速度为初速的 n 倍'},B:{expr:'2*m*v0/(q*L)'},D:{expr:'L*(1+n/2)',from:'磁区比电场宽 nL/2'}},
    {model:'horizontal-projectile',variables:{n:{value:1.2,label:"水平射程与高度之比",min:0}},H:'5 m',g:'10 m/s²',v0:{expr:'n*sqrt(g*H/2)',from:'射程为高度的 n 倍'},target:{a:{expr:'H/2'},b:{expr:'a+H'},ends:'[)'}}
  ],
  symbolExamples,
  example:{model:'horizontal-projectile',H:'20 m',v0:'6 m/s',g:'10 m/s²',target:{a:'10 m',b:'14 m',ends:'[]'}},
  units:Object.fromEntries(Object.entries(units).filter(([k])=>k!=='Ey').map(([k,v])=>[k,k==='E'?{'field-transfer':Object.keys(units.Ey),'dc-load':Object.keys(v)}:Object.keys(v)])),
  target:'无目标时写 null。目标的 ends 必填，可取 '+brackets.join('、'),
  symbols:'原题明确用字母时加 "symbolic":true 并用同名字符串标明符号量。求速率范围时可同样标记 v0。图读值用 {"diagram":"3 m"}。',
  ratios:'题给比值用 {"ratio":数值}。平抛 v0 为 v₀T/H，a、b 为 a/H、b/H。分区场 E、B、D 分别为 |q|EL/(mv₀²)、|q|BL/(mv₀)、D/L。碰撞 m2 为 m₂/m₁。电路 R 为 R/r。双斜轨 k 直接填数值。变式可用 --ratio D 1.2。',
  commands:['teach task.json --out 新目录','variant scene.json --scale H 0.5 --out 新目录',
    'variant scene.json --set v0 "8 m/s" --out 新目录','将 --out 改为 --check 可只读复核同一目录']
}

function readVariable(raw,path){
  let source='given'
  const bounds={}
  if(raw&&typeof raw==='object'){
    const k=Object.hasOwn(raw,'diagram')?'diagram':Object.hasOwn(raw,'value')?'value':'demo'
    fields(raw,path,[k],['min','max','label'])
    for(const bound of ['min','max','label'])if(Object.hasOwn(raw,bound))bounds[bound]=raw[bound]
    source=k==='value'?'given':k
    raw=raw[k]
  }
  if(Number.isFinite(raw))return {value:raw,unit:'',source,...bounds}
  const m=typeof raw==='string'&&raw.trim().match(/^([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?)\s*(\S+)$/)
  if(!m||!Number.isFinite(Number(m[1]))||source==='demo'||!variableUnits.includes(m[2]))
    throw new KitError('INVALID_VARIABLE',path,'系数用数字，带量纲的独立变量请用 SI 单位 '+variableUnits.filter(Boolean).join('、'))
  return {value:Number(m[1]),unit:m[2],source,...bounds}
}

function quantity(key,raw,path,model){
  if(key==='k'){
    if(typeof raw==='number'||typeof raw==='string'&&/^\d+(\.\d+)?$/.test(raw))return Number(raw)
    throw new KitError('INVALID_RATIO',path,'质量比请填写无量纲正数')
  }
  if(key==='E'&&model==='field-transfer')key='Ey'
  if(typeof raw!=='string')
    throw new KitError('UNIT_REQUIRED',path,'请填写含单位的字符串，可用 '+Object.keys(units[key]).join('、')+'。未知量请先向老师核实。')
  const match=/^([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?)\s*(\S+)$/u.exec(raw.trim())
  if(!match||!Object.hasOwn(units[key],match[2]))
    throw new KitError('INVALID_UNIT',path,'请写数值并带单位，可用 '+Object.keys(units[key]).join('、'))
  const n=Number(match[1])/units[key][match[2]]
  if(!Number.isFinite(n)||(n===0&&/[1-9]/.test(match[1])))
    throw new KitError('NUMERIC_RANGE',path,'请检查数值尺度')
  return n
}

export function fromTask(task){
  const {format,version}=catalog
  const spec=labs.get(task?.model)?.spec??catalog.models[0]
  const {model}=spec
  if(task?.model!==model)throw new KitError('UNSUPPORTED_MODEL','$.model','请运行 models 查询支持的模型和几何条件')
  const projectile=model==='horizontal-projectile'
  const keys=Object.keys(spec.parameters)
  fields(task,'$',['model',...keys,...(projectile?['target']:[])],['symbolic','variables'])
  const sources={},ratios={},relations={},displayUnits={}
  function measured(key,raw,path){
    const value=quantity(key,raw,path,model)
    if(key!=='k'){
      const unit=raw.trim().replace(/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?\s*/,'')
      if(unitTable(model,key)[unit]!==1||unit==='V/m')displayUnits[key]=unit
    }
    return value
  }
  function read(key,raw,path){
    if(spec.parameters[key]?.choices){
      sources[key]='given'
      return raw
    }
    const negative=model==='field-transfer'&&['q','E','B'].includes(key)&&raw==='-'+key
    if(task.symbolic===true&&(raw===key||negative)){
      sources[key]='demo'
      return negative?-1:scales[key]??1
    }
    if(raw&&typeof raw==='object'){
      if(Object.hasOwn(raw,'eq')||Object.hasOwn(raw,'expr')){
        relations[key]=raw
        sources[key]='formula'
        return 1
      }
      if(Object.hasOwn(raw,'ratio')){
        fields(raw,path,['ratio'])
        if(!Number.isFinite(raw.ratio)||!['a','b','v0','E','B','D','m2','R'].includes(key))
          throw new KitError('INVALID_RATIO',path,'请按 models 的 ratios 表录入无量纲比值')
        ratios[key]=raw.ratio
        sources[key]='ratio'
        return 1
      }
      fields(raw,path,['diagram'])
      sources[key]='diagram'
      return measured(key,raw.diagram,path+'.diagram')
    }
    sources[key]='given'
    return measured(key,raw,path)
  }
  const params=Object.fromEntries(keys.map(k=>[k,read(k,task[k],'$.'+k)]))
  const scene={format,version,model,title:spec.title??'平抛运动 · 首次触地',parameters:params}
  if(projectile&&task.target!==null){
    fields(task.target,'$.target',['a','b','ends'])
    const {a,b,ends}=task.target
    if(!brackets.includes(ends))throw new KitError('INVALID_ENDS','$.target.ends',teaching.target)
    scene.target={a:read('a',a,'$.target.a'),b:read('b',b,'$.target.b'),
      includeA:ends[0]==='[',includeB:ends[1]===']'}
    scene.title='平抛运动 · 落点与命中速率'
  }
  if(Object.hasOwn(task,'symbolic')&&(typeof task.symbolic!=='boolean'||task.symbolic!==Object.values(sources).includes('demo')))
    throw new KitError('INVALID_SYMBOLS','$.symbolic','符号模式必须明确给出至少一个同名符号，数值题请省略 symbolic。')
  if(scene.target&&(sources.a==='demo')!==(sources.b==='demo')&&sources.a!=='ratio'&&sources.b!=='ratio'&&!relations.a&&!relations.b)
    throw new KitError('MIXED_SYMBOLS','$.target','两端只有一端是符号，需先核对区间关系，不能任取另一端。')
  if(Object.keys(displayUnits).length)scene.displayUnits=displayUnits
  if(Object.keys(ratios).length)scene.ratios=ratios
  if(Object.keys(relations).length)scene.relations=relations
  if(task.variables!==undefined){
    if(!scene.relations)throw new KitError('UNUSED_VARIABLE','$.variables','独立变量只用于题设关系')
    fields(task.variables,'$.variables',[],Object.keys(task.variables??{}))
    scene.variables=Object.fromEntries(Object.entries(task.variables).map(([k,v])=>{
      checkVariableName({sources},k)
      return [k,readVariable(v,'$.variables.'+k)]
    }))
  }
  const s={...scene,sources}
  const coeff={}
  if(model==='field-transfer')for(const k of ['E','B'])if(task[k]==='-'+k)coeff[k]=-basis(s).defs[k][2]
  const ready=applyRatios(s,true,coeff)
  if(!scene.relations)for(const k of Object.keys(coeff))ready.parameters[k]*=-1
  return ready
}

export function changeScene(base,action,key,value){
  const lab=labs.get(base?.model)
  const allowed=lab?.spec.parameters??parameters
  if(lab)lab.solve(base)
  else solveScene(base)
  const scene=structuredClone(base)
  if(isFormula(base,key))throw new KitError('DEPENDENT_PARAMETER',key,'该量由题设关系确定，请改动独立量')
  if(hasVariable(base,key)){
    const v=scene.variables[key]
    let next
    if(action==='--scale'&&Number(value)>0)next=v.value*Number(value)
    else if(action==='--set'){
      const input=readVariable(v.unit?value:String(value).trim()?Number(value):NaN,key)
      if(input.unit!==v.unit)throw new KitError('INVALID_UNIT',key,'请沿用原独立变量单位 '+v.unit)
      next=input.value
    }
    if(!Number.isFinite(next)||v.value===next)throw new KitError('INVALID_VARIABLE',key,'请使用 --set 或 --scale 给出不同的有限值')
    v.value=next
    if(v.source!=='demo')v.source='variant'
    scene.title=(lab?.spec.title??'平抛运动')+' · 变式'
    return applyRatios(scene)
  }
  const viaRatio=action==='--ratio'
  if(!Object.hasOwn(allowed,key)&&!(viaRatio&&Object.hasOwn(basis(base).defs,key)))throw new KitError('INVALID_PARAMETER','key','仅可调整 '+Object.keys(allowed).join('、'))
  const original=container(base,key)[key]
  if(viaRatio){
    const n=Number(value),def=basis(base).defs[key]
    if(!def||!Number.isFinite(n)||!String(value).trim()||(!linked(base,key)&&base.sources[key]!=='demo'))
      throw new KitError('INVALID_RATIO',key,'只能调整已有的题给比值或演示系数')
    if(linked(base,key))scene.ratios[key]=n
    else container(scene,key)[key]=n*def[1]
  }else if(linked(base,key)){
    if(action!=='--scale'||!(Number(value)>0&&Number.isFinite(Number(value))))
      throw new KitError('INVALID_RATIO',key,'请使用 --ratio 或 --scale 修改题给比值')
    scene.ratios[key]*=Number(value)
  }else if(allowed[key].choices){
    if(action!=='--set'||!Object.hasOwn(allowed[key].choices,value))
      throw new KitError('INVALID_PARAMETER',key,'请使用 --set kind elastic 或 --set kind stick')
    scene.parameters[key]=value
  }else if(action==='--scale'){
    if(!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(value)||!Number.isFinite(Number(value))||Number(value)<=0)
      throw new KitError('INVALID_SCALE','--scale','倍率须为正数，减半用 0.5')
    scene.parameters[key]=original*Number(value)
  }else if(action==='--set'){
    scene.parameters[key]=quantity(key,value,'--set',base.model)
  }else throw new KitError('USAGE','argv','请指定 --scale 或 --set')
  applyRatios(scene)
  if(container(scene,key)[key]===original)
    throw new KitError('NO_CHANGE',key,'该操作未改变条件，请核实变式要求')
  if(scene.sources[key]!=='demo')scene.sources[key]='variant'
  scene.title=lab?lab.spec.title+' · 变式':'平抛运动 · '+(parameters[key]?.label??key)+' 变式'
  return scene
}
