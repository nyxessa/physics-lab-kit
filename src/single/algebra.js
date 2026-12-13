import {KitError,fields} from './shared.js'

// 基本量纲依次为质量、长度、时间、电荷。与课堂模型共用 SI 数值。
const dimensions={
  '':[0,0,0,0],kg:[1,0,0,0],m:[0,1,0,0],s:[0,0,1,0],C:[0,0,0,1],
  'm/s':[0,1,-1,0],'m/s²':[0,1,-2,0],'N/C':[1,1,-2,-1],T:[1,0,-1,-1],
  V:[1,2,-2,-1],'Ω':[1,2,-1,-2],A:[0,0,-1,1],J:[1,2,-2,0],W:[1,2,-3,0],N:[1,1,-2,0]
}
const units={m:'kg',m1:'kg',m2:'kg',v0:'m/s',v1:'m/s',v2:'m/s',g:'m/s²',L:'m',D:'m',
  a:'m',b:'m',H:'m',h:'m',d:'m',r:'Ω',R:'Ω',E:'N/C',q:'C',B:'T',k:''}
export const unitFor=(s,k)=>k==='E'&&s.model==='dc-load'?'V':units[k]
export const variableUnits=Object.keys(dimensions)
const fail=(path,code,hint)=>{throw new KitError(code,path,hint)}
const same=(a,b)=>a.every((v,i)=>v===b[i])
const combine=(a,b,sign)=>a.map((v,i)=>v+sign*b[i])
const node=(op,a,b)=>({op,a,b})
const literal=n=>({op:'number',n})
const isZero=t=>t.op==='number'&&t.n===0
const prec={'+':1,'-':1,'*':2,'/':2,neg:3,'^':4}

// 有界的四则语法。只生成算术树，输入不交给 JS 执行。
export function parse(text,path){
  const bad=()=>fail(path,'INVALID_EXPRESSION','请显式写乘号，只用变量、数字、括号、+ - * / ^、sqrt 和 abs')
  if(typeof text!=='string'||!text.trim()||text.length>320)bad()
  const src=text.replaceAll('×','*').replaceAll('·','*').replaceAll('÷','/').replaceAll('−','-').replaceAll('²','^2')
  const parts=src.match(/(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?|[a-zA-Z][a-zA-Z0-9_]*|[^\s]/g)
  if(!parts||parts.length>120)bad()
  let i=0
  function atom(){
    const word=parts[i++]
    if(!word)bad()
    if(word==='+'||word==='-'){
      const a=expression(3)
      return word==='+'?a:node('neg',a)
    }
    if(word==='('||word==='sqrt'||word==='abs'){
      if(word!=='('&&parts[i++]!=='(')bad()
      const a=expression(1)
      if(parts[i++]!==')')bad()
      return word==='('?a:node(word,a)
    }
    if(/^[a-zA-Z]/.test(word))return {op:'var',name:word}
    if(!Number.isFinite(Number(word)))bad()
    return literal(Number(word))
  }
  function expression(min){
    let left=atom()
    while(Object.hasOwn(prec,parts[i])&&parts[i]!=='neg'&&prec[parts[i]]>=min){
      const op=parts[i++]
      if(op==='^'){
        const sign=parts[i]==='-'?(i++,-1):1
        if(!/^[0-6]$/.test(parts[i])||parts[i+1]==='^')bad()
        left=node(op,left,literal(sign*Number(parts[i++])))
      }else left=node(op,left,expression(prec[op]+1))
    }
    return left
  }
  const result=expression(1)
  if(i!==parts.length)bad()
  return result
}
function print(t,level=0){
  if(t.op==='var')return t.name
  if(t.op==='number')return String(t.n)
  if(t.op==='sqrt'||t.op==='abs')return t.op+'('+print(t.a)+')'
  const p=prec[t.op]
  const value=t.op==='neg'?'-'+print(t.a,p):
    print(t.a,p+(t.op==='^'?1:0))+' '+t.op+' '+print(t.b,p+1)
  return p<level?'('+value+')':value
}
const count=(tree,k)=>!tree?0:tree.op==='var'?Number(tree.name===k):count(tree.a,k)+count(tree.b,k)

// 多次出现的同一变量按 a·x+b 收集。null 表示此项不存在，不是无量纲零。
function linear(t,key,ambiguous){
  if(!count(t,key))return [null,t]
  if(t.op==='var')return [literal(1),null]
  const {op,a,b}=t
  if(op==='neg')return linear(a,key,ambiguous).map(v=>v&&node('neg',v))
  if(op==='+'||op==='-'){
    const right=linear(b,key,ambiguous)
    return linear(a,key,ambiguous).map((x,i)=>{
      const y=right[i]
      if(!y)return x
      if(!x)return op==='+'?y:node('neg',y)
      return node(op,x,y)
    })
  }
  if(op==='*'||op==='/'){
    const flip=count(b,key)>0
    if(flip&&(op==='/'||count(a,key)))ambiguous()
    const factor=flip?a:b
    return linear(flip?b:a,key,ambiguous).map(v=>v&&(v.op==='number'&&v.n===1&&op==='*'?factor:node(op,v,factor)))
  }
  ambiguous()
}
function isolate(left,right,key,path,branch){
  const ambiguous=()=>fail(path,'AMBIGUOUS_EQUATION','请核对待求量 '+key+'。仅支持一次方程、单次四则移项或明确选根的平方关系')
  const total=count(left,key)+count(right,key)
  if(!total)ambiguous()
  if(total>1){
    if(branch)ambiguous()
    const [a,b]=linear(node('-',left,right),key,ambiguous)
    return node('/',b?node('neg',b):literal(0),a)
  }
  if(!count(left,key))[left,right]=[right,left]
  while(left.op!=='var'){
    const {op,a,b}=left
    const first=count(a,key)>0,other=first?b:a
    if(op==='neg')right=node('neg',right)
    else if(op==='+')right=isZero(right)?node('neg',other):node('-',right,other)
    else if(op==='-')right=first?node('+',right,other):node('-',other,right)
    else if(op==='*')right=node('/',right,other)
    else if(op==='/')right=first?node('*',right,other):node('/',other,right)
    else if(op==='^'&&b.n===2&&branch){
      right=node('sqrt',right)
      if(branch==='negative')right=node('neg',right)
      branch=null
    }
    else ambiguous()
    left=first?a:b
  }
  if(branch)ambiguous()
  return right
}
function evaluate(tree,resolve,path){
  const domain=()=>fail(path,'ALGEBRA_DOMAIN','公式无有效实数值，请核对分母、根号、取值范围或方程解的唯一性')
  const mismatch=()=>fail(path,'DIMENSION_MISMATCH','加减两侧、等式两侧及目标量必须量纲一致')
  function calc(t){
    const {op}=t
    if(op==='number')return {n:t.n,d:dimensions['']}
    if(op==='var')return resolve(t.name)
    const a=calc(t.a),b=t.b&&calc(t.b)
    let n,d=a.d
    switch(op){
      case 'neg':n=-a.n;break
      case 'abs':n=Math.abs(a.n);break
      case 'sqrt':n=Math.sqrt(a.n);d=d.map(x=>x/2);break
      case '^':n=a.n**b.n;d=d.map(x=>x*b.n);break
      case '*':n=a.n*b.n;d=combine(d,b.d,1);break
      case '/':n=a.n/b.n;d=combine(d,b.d,-1);break
      case '+':case '-':
        if(isZero(t.a))d=b.d
        else if(!isZero(t.b)&&!same(d,b.d))mismatch()
        n=op==='+'?a.n+b.n:a.n-b.n
        break
    }
    if(!Number.isFinite(n))domain()
    return {n,d,scale:Math.max(Math.abs(n),op==='+'||op==='-'?Math.max(Math.abs(a.n),Math.abs(b.n)):0)}
  }
  return calc(tree)
}

function compile(rule,k,path){
  const eq=Object.hasOwn(rule??{},'eq')
  fields(rule,path,[eq?'eq':'expr'],eq?['branch','from']:['from'])
  if(Object.hasOwn(rule,'from')&&(typeof rule.from!=='string'||!rule.from.trim()||rule.from.length>80||/[\r\n]/.test(rule.from)))
    fail(path,'INVALID_CONTEXT','请用一行简短文字概括对应条件，最多 80 字')
  if(Object.hasOwn(rule,'branch')&&!['positive','negative'].includes(rule.branch))
    fail(path,'INVALID_BRANCH','平方项须按题意选择 positive 或 negative')
  if(!eq)return {tree:parse(rule.expr,path)}
  const sides=typeof rule.eq==='string'?rule.eq.split('='):[]
  if(sides.length!==2)fail(path,'INVALID_EQUATION','等式中须有且只有一个等号')
  const [left,right]=sides.map(s=>parse(s,path))
  return {tree:isolate(left,right,k,path,rule.branch),left,right}
}
// 仅用于展示，运算与另存始终使用未经改写的原式。
export function mathText(text){
  const powers={'-':'⁻','0':'⁰','1':'¹','2':'²','3':'³','4':'⁴','5':'⁵','6':'⁶'}
  return text.replace(/\b([mv])([012])\b/g,(_,v,n)=>v+'₀₁₂'[n])
    .replace(/\s*\^\s*(-?[0-6])\b/g,(_,p)=>[...p].map(n=>powers[n]).join(''))
    .replace(/\bsqrt\s*\(/g,'√(').replace(/\s*[*×·]\s*/g,'·')
    .replace(/\s*=\s*/g,' = ').replace(/\s*\/\s*/g,' / ')
    .replace(/-/g,'−').replace(/\s+/g,' ').trim()
}
const bases={
  'horizontal-projectile':{a:['H'],b:['H'],v0:['g','H']},
  'double-ramp':{k:[]},
  'collision-1d':{m2:['m1'],v1:[],v2:['v1']},
  'field-transfer':{E:['m','q','v0','L'],B:['m','q','v0','L'],D:['L']},
  'dc-load':{R:['r']}
}
export function checkVariableName(s,k){
  if(!/^[A-Za-z][A-Za-z0-9_]{0,15}$/.test(k)||Object.hasOwn(s.sources,k)||['sqrt','abs','neg'].includes(k)||k in Object.prototype)
    fail('$.variables.'+k,'INVALID_NAME','变量须用不与模型字段、函数重名的字母、数字或下划线，以字母开头')
}
export const isFormula=(s,k)=>Object.hasOwn(s.relations??{},k)
export const hasVariable=(s,k)=>Object.hasOwn(s.variables??{},k)
const where=(s,k)=>k==='a'||k==='b'?s.target:s.parameters
const validObject=x=>x&&typeof x==='object'&&!Array.isArray(x)

// 比值与公式使用一张依赖图。所有缓存均为单次求值所有，复验不信任 scene 中保存的结果。
export function resolveRelations(scene,basis,{verify=false,init=false,coefficients={}}={}){
  const {relations,variables={},ratios={},sources}=scene
  const keys=Object.keys(sources).filter(k=>k!=='kind')
  if(!validObject(relations)||!Object.keys(relations).length)fail('$.relations','INVALID_RELATIONS','请提供待求量对应的公式')
  fields(relations,'$.relations',[],keys)
  if(!validObject(variables)||Object.keys(variables).length>16)fail('$.variables','INVALID_VARIABLES','最多支持 16 个独立变量')
  fields(ratios,'$.ratios',[],keys)
  const values=new Map(),visiting=new Set(),order=[],used=new Set()
  const s=verify?structuredClone(scene):scene
  for(const [k,v] of Object.entries(variables)){
    const path='$.variables.'+k
    checkVariableName(s,k)
    fields(v,path,['value','unit','source'],['min','max','label'])
    if(Object.hasOwn(v,'label')&&(typeof v.label!=='string'||!/^.{2,24}$/u.test(v.label)||!/[\u3400-\u9fff]/u.test(v.label)))
      fail(path+'.label','INVALID_VARIABLE','请用 2 至 24 字的物理含义作标题')
    if(!Number.isFinite(v.value)||typeof v.unit!=='string'||!Object.hasOwn(dimensions,v.unit)||
       !['given','diagram','demo','variant'].includes(v.source)||v.source==='demo'&&v.unit)
      fail(path,'INVALID_VARIABLE','请核对变量的数值、单位和来源')
    if(['min','max'].some(bound=>Object.hasOwn(v,bound)&&!Number.isFinite(v[bound]))||
       v.min>=v.max||v.value<v.min||v.value>v.max)
      fail(path,'VARIABLE_RANGE',k+' 超出题设范围，请检查上下限和当前值')
    values.set(k,{n:v.value,d:dimensions[v.unit]})
  }
  function visit(k){
    if(values.has(k)){used.add(k);return values.get(k)}
    const path='$.relations.'+k
    if(!keys.includes(k))fail(path,'UNKNOWN_VARIABLE','没有名为 '+k+' 的输入，请按题意在 variables 补充独立量或检查拼写')
    if(visiting.has(k))fail(path,'CYCLIC_RELATION','存在循环依赖 '+[...visiting,k].join(' → '))
    visiting.add(k)
    const obj=where(s,k),unit=unitFor(s,k),d=dimensions[unit]
    const formula=isFormula(s,k),ratio=Object.hasOwn(ratios,k)
    if(formula!==(sources[k]==='formula')||formula&&ratio)fail(path,'INVALID_SOURCE','公式、比值与来源不能重复或矛盾')
    let n=obj[k]
    if(formula){
      const rule=relations[k]
      const {tree,left,right}=compile(rule,k,path)
      const value=evaluate(tree,visit,path)
      // 等式中的字面量 0 可有量纲，回代时以原等式的两边核验。
      if(!left&&!same(d,value.d)&&!isZero(tree))fail(path,'DIMENSION_MISMATCH',k+' 的量纲应为 '+(unit||'无量纲'))
      n=value.n
      if(left){
        const back=name=>name===k?{n,d}:visit(name)
        const a=evaluate(left,back,path),b=evaluate(right,back,path)
        if(!same(a.d,b.d)&&!isZero(left)&&!isZero(right))fail(path,'DIMENSION_MISMATCH','原等式量纲不一致')
        const scale=Math.max(a.scale||Math.abs(a.n),b.scale||Math.abs(b.n))
        if(Math.abs(a.n-b.n)>1e-10*scale)fail(path,'CHECK_FAILED','代回题设方程不成立')
      }
      order.push({key:k,from:rule.from??'',original:rule.eq??k+' = '+rule.expr,solved:k+' = '+print(tree)})
    }else if(ratio||Object.hasOwn(coefficients,k)||init&&sources[k]==='demo'&&Object.hasOwn(bases[s.model],k)){
      const deps=bases[s.model][k]
      if(!deps)fail(path,'INVALID_RATIO','此量不支持比值')
      deps.forEach(visit)
      const def=basis(s).defs[k]
      if(!def)fail(path,'INVALID_RATIO','比例标尺无效')
      const factor=ratio?ratios[k]:coefficients[k]??def[2]
      if(!Number.isFinite(factor))fail(path,'INVALID_RATIO','比例须为有限数')
      n=factor*def[1]
    }
    if(verify&&n!==obj[k])fail(path,'STALE_RELATION','保存值与公式推导不一致，请从原任务重新生成')
    obj[k]=n
    visiting.delete(k)
    values.set(k,{n,d})
    return values.get(k)
  }
  keys.forEach(visit)
  for(const k of Object.keys(variables))if(!used.has(k))fail('$.variables.'+k,'UNUSED_VARIABLE','变量没有用于任何题设关系')
  return order
}

// 只用于课件展示。优先选择可由场景量单独反解的条件，同一变量仍只驱动一张依赖图。
export function definition(scene,key){
  let fallback,best
  for(const [name,rule] of Object.entries(scene.relations)){
    const {tree,left={op:'var',name},right=tree}=compile(rule,name,name)
    if(!count(left,key)&&!count(right,key))continue
    fallback??={name,left,right}
    try{
      const inverse=isolate(left,right,key,name)
      const candidate={name,left,right,inverse}
      if(!Object.keys(scene.variables).some(k=>count(inverse,k)))return candidate
      best??=candidate
    }catch(error){
      if(error.detail?.code!=='AMBIGUOUS_EQUATION')throw error
    }
  }
  return best??fallback
}

// 反解仅用于标注，物理量为零时可能退化为 0/0，此时显示代入后的原条件。
export function definedAt(scene,{inverse}){
  if(!inverse)return false
  try{
    evaluate(inverse,key=>hasVariable(scene,key)?
      {n:scene.variables[key].value,d:dimensions[scene.variables[key].unit]}:
      {n:where(scene,key)[key],d:dimensions[unitFor(scene,key)]},'$')
    return true
  }catch(error){
    if(error.detail?.code!=='ALGEBRA_DOMAIN')throw error
    return false
  }
}

export function formulaTrees(scene,key){
  const {tree,left,right}=compile(scene.relations[key],key,key)
  const solved=[{op:'var',name:key},tree]
  return left?[[left,right],solved]:[solved]
}
