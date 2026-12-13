import {parse,definition,definedAt,formulaTrees,hasVariable} from './algebra.js'
import {fmt} from './explanation.js'

// 与求解器共用语法树。用户提供的内容只进入文本节点。
function tag(name,...children){
  const el=document.createElementNS('http://www.w3.org/1998/Math/MathML',name)
  el.append(...children)
  return el
}
const row=(...parts)=>tag('mrow',...parts)
const op=value=>tag('mo',value)
const fraction=(a,b)=>tag('mfrac',a,b)
const number=n=>n<0?row(op('−'),number(-n)):tag('mn',fmt(n))
const math=(...parts)=>tag('math',...parts)
const unit=text=>tag('mtext',text?' '+text:'')
const sub=(base,index)=>tag('msub',tag('mi',base),tag('mtext',index))
function symbol(key){
  if(key==='k')return fraction(sub('m','乙'),sub('m','甲'))
  if(/^[mv][012]$/.test(key))return sub(key[0],key[1])
  return tag('mi',key)
}
function render(t,s,level=0){
  const {a,b,op:kind}=t
  const part=(tree,p=0)=>render(tree,s,p)
  const wrap=(el,p)=>level>p?row(op('('),el,op(')')):el
  if(kind==='number')return number(t.n)
  if(kind==='var'){
    if(!hasVariable(s,t.name))return symbol(t.name)
    const v=s.variables[t.name]
    return wrap(row(number(v.value),unit(v.unit)),v.value<0?1:3)
  }
  if(kind==='sqrt')return tag('msqrt',part(a))
  if(kind==='abs')return row(op('|'),part(a),op('|'))
  if(kind==='neg')return wrap(row(op('−'),part(a,2)),2)
  if(kind==='^'){
    const base=part(a,4)
    if(base.localName==='msub')return tag('msubsup',...base.children,part(b))
    return tag('msup',base,part(b))
  }
  if(kind==='/'){
    // 连除并为一个分母，避免同一个滑块出现多层小分式。
    if(a.op==='-'&&a.a.name==='k'&&a.b.n===1)
      return fraction(row(sub('m','乙'),op('−'),sub('m','甲')),row(part(b,2),op('·'),sub('m','甲')))
    if(a.op==='/')return part({op:'/',a:a.a,b:{op:'*',a:b,b:a.b}},level)
    return fraction(part(a),part(b))
  }
  if(kind==='*')return wrap(row(part(a,2),op('·'),part(b,2)),2)
  return wrap(row(part(a),op(kind==='-'?'−':'+'),part(b,2)),1)
}
function equation([a,b],scene){
  return math(render(a,scene),op('='),render(b,scene))
}
export function equations(scene,key){
  return formulaTrees(scene,key).map(pair=>equation(pair,scene))
}
const ratios={
  v0:['水平初速与特征速度之比','v0/sqrt(g*H/2)'],
  a:['近端距离与高度之比','a/H'],b:['远端距离与高度之比','b/H'],
  k:['乙与甲的质量比','k'],m2:['B 与 A 的质量比','m2/m1'],
  R:['外阻与内阻之比','R/r'],D:['磁区与电区宽度比','D/L'],
  E:['电场偏转强度','abs(q)*E*L/(m*v0^2)'],B:['磁场弯曲强度','abs(q)*B*L/(m*v0)'],
  v1:['A 初速度','v1/V'],v2:['B 初速度','v2/V']
}
export function parameter(scene,key,spec,mode){
  const custom=hasVariable(scene,key)
  const def=custom&&definition(scene,key)
  const title=spec.label.replace(/ [a-zA-Z][₀₁₂]?$/,'')
  if(custom){
    const caption={k:'乙与甲的质量关系',E:scene.model==='field-transfer'?'电场偏转条件':'电源条件',
      m2:'B 车质量条件',R:spec.unit==='A'?'指定电流':'负载条件',b:'目标区间条件',
      v0:'水平初速条件',D:'磁区宽度条件',B:'磁场条件'}
    const t=def.inverse
    let meaning
    if(t?.op==='/'){
      const {a,b}=t
      if(a.name==='m2'&&b.name==='m1')meaning='B 与 A 的质量比'
      if(a.op==='-'&&a.a.name==='b'&&a.b.name==='a'&&b.name==='H')meaning='目标宽度与抛出高度之比'
      if(a.op==='-'&&a.a.name==='k'&&a.b.n===1&&b.n===2)meaning='单块配重与甲的质量比'
    }
    const label=spec.label||meaning||caption[def.name]||'题设条件'
    return {label,formula:(s,value)=>{
      if(!definedAt(s,def))return equation([def.left,def.right],s)
      return math(render(def.inverse,s),op('='),number(value),unit(spec.unit))
    }}
  }
  if(mode==='ratio'){
    const [label,expr]=ratios[key]
    return {label,formula:(s,n)=>math(render(parse(expr),s),op('='),number(n))}
  }
  const prime=()=>/^[mv][012]$/.test(key)?tag('msubsup',tag('mi',key[0]),tag('mn',key[1]),op('′')):tag('msup',symbol(key),op('′'))
  if(mode==='symbol'){
    const base=spec.scaleExpr??(['q','B','E','v1','v2'].includes(key)?'abs('+key+')':key)
    return {label:title,formula:(s,n)=>math(prime(),op('='),number(n),op('·'),render(parse(base),{}))}
  }
  return {label:title,formula:(s,n,base)=>math(prime(),op('='),
    ...(base?[number(n/Math.abs(base)),op('×'),number(Math.abs(base))]:[number(n)]),unit(spec.unit))}
}
export function scales(scene){
  const formulas={
    'horizontal-projectile':['T=sqrt(2*H/g)','V=H/T'],
    'double-ramp':['V=sqrt(2*g*h)','T=h/V'],
    'field-transfer':['T=L/v0'],
    'collision-1d':['T=d/V']
  }
  return (formulas[scene.model]??[]).map(text=>equation(text.split('=').map(a=>parse(a)),{}))
}
export function relativeResult(scene,key,n){
  return math(render(parse(ratios[key][1]),scene),op('='),number(n))
}
