import {basis,coefficient,container,linked,applyRatios,relationLines} from './similarity.js'
import {isFormula,hasVariable} from './algebra.js'
import {sources} from './shared.js'
import {unitTable} from './units.js'
import {parameter,equations,scales,relativeResult} from './math.js'

const el=id=>document.getElementById(id)
const make=(tag,props={})=>Object.assign(document.createElement(tag),props)
const input=type=>make('input',{type,step:'any'})
const raw=(s,k)=>container(s,k)[k]
function limits(key,value,spec,ratio,factor){
  if(key==='k')return [.1,30]
  const a=Math.abs(value)||1
  const signed=['E','B','q','v1','v2'].includes(key)&&(ratio||spec.min<0)
  const scale=Math.max(a*(signed?2:3),ratio?3:0)
  const low=signed?-scale:['v0','a','b','r'].includes(key)&&!spec.min?0:a/20
  return ratio?[low,scale]:[Math.max((spec.min??0)*factor,low),Math.min((spec.max??Infinity)*factor,scale)]
}
// 数值题解除约束后，优先沿用同量纲的已知量，例如用 A 的 500 g 为 B 计量。
const peer={m2:'m1',v2:'v1',R:'r',D:'L',a:'H',b:'H'}
function detach(s){
  const copy=structuredClone(s),symbolic=basis(s).active
  for(const k of Object.keys(copy.sources))
    if(isFormula(copy,k)||linked(copy,k)){
      copy.sources[k]=symbolic?'demo':'variant'
      const unit=copy.displayUnits?.[peer[k]]
      if(!symbolic&&unit)copy.displayUnits[k]=unit
    }
  delete copy.variables
  delete copy.ratios
  delete copy.relations
  copy.independent=true
  copy.title+=' · 独立探索'
  return copy
}
export function controls(original,parameters,update){
  const b=basis(original),root=el('inputs'),extra={}
  if(original.target)for(const key of ['a','b'])
    extra[key]={label:key==='a'?'目标近端':'目标远端',unit:'m',min:0}
  const switchable=!original.independent&&(original.relations||original.ratios||
    Object.keys(b.defs).some(k=>original.sources[k]==='demo'&&k!=='k'))
  const tabs=make('div',{className:'modes'})
  const linkedTab=make('button',{id:'linked',textContent:'按题意联动'})
  const freeTab=make('button',{id:'free',textContent:'独立探索'})
  tabs.append(linkedTab,freeTab)
  const board=make('div')
  if(switchable)root.append(tabs)
  root.append(board)
  let base,rows,list,last,linkedState
  function mount(scene){
    base=scene
    rows=[]
    board.replaceChildren()
    const free=base.independent
    linkedTab.setAttribute('aria-pressed',String(!free))
    freeTab.setAttribute('aria-pressed',String(!!free))
    if(free||b.active){
      const note=make('div',{className:'basis'})
      if(free)note.append('已解除题设联动。当前结果仅用于探索。')
      if(b.active){
        note.append(make('div',{textContent:'带撇号的是当前量，以打开课件时的量为单位。'}))
        if(scene.model==='collision-1d')note.append(Math.abs(original.parameters.v1)===b.v?'V 取打开时 A 的速率。':'V 为演示参考速率。')
        note.append(...scales(original))
      }
      board.append(note)
    }
    list=make('section',{id:'relations',hidden:!base.relations})
    const specs={...base.variables,...parameters,...extra}
    for(const [key,spec] of Object.entries(specs)){
      if(isFormula(base,key))continue
      const custom=hasVariable(base,key),demo=base.sources[key]==='demo'
      const ratio=key==='k'||linked(base,key)||demo&&!free&&!!b.defs[key]
      const mode=ratio?'ratio':demo?'symbol':'direct'
      const id=custom?'var-'+key:key
      const unit=demo||ratio?'':base.displayUnits?.[key]??spec.unit
      // 显示值 = 内部值 × factor。独立模式的标尺始终取打开时的值。
      // 题目未单独给出的量用题中已有量构造单位，零初值也可调。
      const scaleExpr=mode==='symbol'&&b.defs[key]&&({
        E:'m*v0^2/(abs(q)*L)',B:'m*v0/(abs(q)*L)',D:'L',v0:'sqrt(g*H/2)',
        v1:'V',v2:'V',R:'r',m2:'m1',a:'H',b:'H'
      })[key]
      const reference=scaleExpr?b.defs[key][1]:demo&&!ratio?Math.abs(raw(original,key))||1:1
      const factor=mode==='symbol'?1/reference:unitTable(base.model,key)?.[unit]??1
      const initial=custom?spec.value:ratio?base.ratios?.[key]??coefficient(base,key):spec.choices?raw(base,key):raw(base,key)*factor
      const param=parameter(base,key,{...spec,label:spec.label??'',unit,scaleExpr},mode)
      const row=make('div',{className:'knob'})
      const name=make('label',{htmlFor:id,textContent:param.label})
      const field=spec.choices?make('select'):input('number')
      field.id=id
      field.setAttribute('aria-label',param.label)
      const source=make('span',{id:'source-'+id})
      const formula=make('div',{className:'definition'})
      row.append(name,source)
      let slider,range
      if(spec.choices){
        for(const [v,text] of Object.entries(spec.choices))field.add(new Option(text,v))
        row.append(field)
      }else{
        slider=input('range')
        slider.id='slide-'+id
        slider.setAttribute('aria-label','调节'+param.label)
        const extent=Math.max(2,3*Math.abs(initial))
        range=custom?[spec.min??(initial>=0?0:-extent),spec.max??extent]:limits(key,initial,spec,ratio,factor)
        if(custom&&spec.min!==undefined)field.min=spec.min
        if(custom&&spec.max!==undefined)field.max=spec.max
        slider.oninput=()=>{
          let n=Number(slider.valueAsNumber.toPrecision(4))
          if(!custom&&['B','q'].includes(key)&&!n)n=Number((range[1]/1000).toPrecision(4))
          if(!custom&&!base.relations&&(key==='a'||key==='b')){
            const other=rows.find(r=>r.key===(key==='a'?'b':'a'))
            const height=rows.find(r=>r.key==='H')
            const h=height.field.valueAsNumber/height.factor
            const edge=other.field.valueAsNumber*(other.ratio?h:1/other.factor)/(ratio?h:1/factor)
            if(Number.isFinite(edge))n=key==='a'?Math.min(n,edge):Math.max(n,edge)
          }
          field.value=n
          update(true)
        }
        row.append(formula,slider,field)
        if(unit)row.append(make('small',{textContent:unit}))
      }
      field.value=initial
      field.oninput=()=>update(true)
      board.append(row)
      rows.push({key,field,source,slider,range,initial,ratio,factor,formula,param,custom})
    }
    board.append(list)
  }
  function read(){
    const s=structuredClone(base),coefficients={}
    for(const {key,field,source,slider,initial,ratio,range,factor,custom} of rows){
      const value=slider?field.valueAsNumber:field.value
      if(slider&&Number.isFinite(value)){
        slider.min=field.min||Math.min(value,range[0])
        slider.max=field.max||Math.max(value,range[1])
        slider.value=value
        slider.setAttribute('aria-valuetext',String(value))
      }
      if(custom){
        const variable=s.variables[key]
        variable.value=value
        if(value!==initial&&variable.source!=='demo')variable.source='variant'
        source.textContent=sources[variable.source]
        continue
      }
      if(value!==initial&&s.sources[key]!=='demo')s.sources[key]='variant'
      if(linked(s,key))s.ratios[key]=value===initial?base.ratios[key]:value
      else if(ratio)coefficients[key]=value
      else if(value!==initial)container(s,key)[key]=slider?value/factor:value
      source.textContent=sources[s.sources[key]]
    }
    if(s.relations)return applyRatios(s,false,coefficients)
    const u=basis(s)
    for(const [key,value] of Object.entries(coefficients)){
      if(!u.defs[key])throw new Error('此比值需要非零参考量')
      container(s,key)[key]=value*u.defs[key][1]
    }
    return applyRatios(s)
  }
  function refresh(s){
    last=s
    for(const {key,slider,field,formula,param,factor,custom} of rows)if(slider){
      const known=(isFormula(original,key)||linked(original,key))&&peer[key]
      const ref=custom?0:(known&&raw(original,known)||raw(original,key))*factor
      formula.replaceChildren(param.formula(s,field.valueAsNumber,ref))
    }
    if(!s.relations)return
    list.replaceChildren(make('b',{textContent:'题设关系 · 自动联动'}))
    for(const {key,value} of relationLines(s)){
      const row=make('div'),result=make('output',{id:'derived-'+key})
      const caption=specName(key)
      row.append(make('small',{textContent:caption}),...equations(s,key))
      if(b.active&&basis(s).defs[key])result.append(relativeResult(s,key,coefficient(s,key)))
      else result.textContent=value
      row.append(result)
      list.append(row)
    }
  }
  function specName(key){
    return key==='k'?'乙与甲的质量比':(parameters[key]??extra[key]).label.replace(/ [a-zA-Z][₀₁₂]?$/,'')
  }
  function set(key,value,current){
    const row=rows.find(r=>r.key===key)
    if(row)row.field.value=row.ratio?value/basis(current).defs[key][1]:row.slider?value*row.factor:value
  }
  freeTab.onclick=()=>{
    if(base.independent)return
    linkedState=last
    mount(detach(last))
    update(true)
  }
  linkedTab.onclick=()=>{
    if(!base.independent)return
    mount(linkedState)
    update(true)
  }
  return {read,set,reset:()=>mount(original),refresh,locked:key=>isFormula(base??original,key)}
}
