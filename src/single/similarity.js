import {unitTable} from './units.js'
import {KitError,fields} from './shared.js'
import {fmt} from './explanation.js'
import {isFormula,resolveRelations,unitFor,mathText} from './algebra.js'

// 系数是相对物理标尺的比值。自由符号只用内部标尺求解，不赋予题面 SI 数值。
// 每个定义依次给出显示式、从比值还原原变量的乘数、独立符号的初始演示比值。
export function basis(scene){
  const p=scene.parameters
  const active=Object.values(scene.sources).includes('demo')
  let x=1,v=1,t=1,xs='m',vs='m/s',ts='s',intro='',defs={}
  switch(scene.model){
    case 'horizontal-projectile':
      x=p.H;t=Math.sqrt(2*x/p.g);v=x/t
      xs='H';ts='T';vs='V'
      intro='T = √(2H/g)，V = H/T。令 u = v₀/V，则 X/H = u，y/H = 1 − (t/T)²。'
      defs={v0:['u = v₀/V',v,1.2],...(scene.target?{a:['α = a/H',x,.8],b:['β = b/H',x,1.6]}:{})}
      break
    case 'double-ramp':
      x=p.h;v=Math.sqrt(2*p.g*x);t=x/v
      xs='h';ts='T';vs='V'
      intro='以 h、m 为基准，V = √(2gh)，T = h/V。乙质量为 km，冲量以 mV 为单位。'
      defs={k:['k = m乙/m甲',1,1]}
      break
    case 'field-transfer':{
      x=p.L;v=p.v0;t=x/v
      xs='L';ts='T';vs='v₀'
      intro='T = L/v₀。以 L、v₀ 为尺度，σ 为电荷符号。入磁时 vᵧ/v₀ = σα，ωT = −σβ，D*/L = √(1+α²)/|β| + α/β。'
      const B=p.m*v/(Math.abs(p.q)*x)
      defs={E:['α = |q|EL/(mv₀²)',B*v,.75],B:['β = |q|BL/(mv₀)',B,2],D:['δ = D/L',x,1.25]}
      break
    }
    case 'collision-1d':
      x=p.d;v=scene.sources.v1==='demo'?1:Math.abs(p.v1)||1;t=x/v
      xs='d';ts='T';vs='V'
      intro='以初始间距 d、质量 m₁ 和速率 V 为基准。T = d/V，动量单位 m₁V，动能单位 m₁V²。'
      defs={m2:['k = m₂/m₁',p.m1,2],v1:['u₁ = v₁/V',v,1],v2:['u₂ = v₂/V',v,0]}
      break
    case 'dc-load':
      intro=p.r?'以电动势 E 和内阻 r 为尺度，令 λ = R/r。P/(E²/r) = λ/(1+λ)²。':'理想电源用外阻 R 作电阻尺度，P = E²/R。'
      if(p.r)defs={R:['λ = R/r',p.r,2]}
      break
  }
  if(!active)return {active,defs,t:1,x:1,v:1,ts:'s',xs:'m',vs:'m/s',intro:''}
  return {active,defs,x,v,t,xs,vs,ts,intro}
}
export const container=(s,k)=>k==='a'||k==='b'?s.target:s.parameters
export function coefficient(scene,k){
  const d=basis(scene).defs[k]
  return d?container(scene,k)[k]/d[1]:undefined
}
export function linked(scene,key){
  return Object.hasOwn(scene.ratios??{},key)
}
export function describeValue(scene,k,quantity){
  const d=basis(scene).defs[k]
  if(isFormula(scene,k))return relationValue(scene,k)
  if(linked(scene,k)||scene.sources[k]==='demo'){
    if(!d)return k==='q'?(scene.parameters.q<0?'负电荷':'正电荷'):'符号基准'
    const si=linked(scene,k)&&!basis(scene).active?'，对应 '+quantity:''
    return d[0]+' = '+fmt(coefficient(scene,k))+si
  }
  return quantity
}
export function relationValue(s,k){
  const u=basis(s)
  if(u.active){
    const def=u.defs[k]
    return def?def[0]+' = '+fmt(coefficient(s,k)):'按上式联动'
  }
  return fmt(container(s,k)[k])+' '+unitFor(s,k)
}
export function relationLines(s){
  if(!s.relations)return []
  const rows=resolveRelations(s,basis,{verify:true})
  return rows.map(({key,from,original,solved})=>({
    key,from,original,solved:s.relations[key].eq?solved:'',value:relationValue(s,key),
    equation:mathText(original),solution:s.relations[key].eq?mathText(solved):''
  }))
}
export function applyRatios(scene,init=false,coefficients={}){
  if(scene.relations!==undefined){
    resolveRelations(scene,basis,{init,coefficients})
    return scene
  }
  const {defs}=basis(scene)
  if(scene.ratios!==undefined)fields(scene.ratios,'$.ratios',[],Object.keys(defs))
  for(const [k,d] of Object.entries(defs)){
    if(linked(scene,k))container(scene,k)[k]=scene.ratios[k]*d[1]
    else if(init&&scene.sources[k]==='demo')container(scene,k)[k]=d[2]*d[1]
  }
  return scene
}
export function checkRatios(scene){
  if(scene.independent!==undefined&&(scene.independent!==true||scene.ratios||scene.relations))
    throw new KitError('INVALID_SOURCE','$.independent','独立探索不能保留题设公式或比值')
  if(scene.displayUnits!==undefined){
    fields(scene.displayUnits,'$.displayUnits',[],Object.keys(scene.sources))
    for(const [key,unit] of Object.entries(scene.displayUnits))
      if(typeof unit!=='string'||!Object.hasOwn(unitTable(scene.model,key)??{},unit))
        throw new KitError('INVALID_UNIT','$.displayUnits.'+key,'显示单位与物理量不符')
  }
  if(scene.relations!==undefined)resolveRelations(scene,basis,{verify:true})
  else if(scene.variables!==undefined||Object.values(scene.sources).includes('formula'))
    throw new KitError('INVALID_RELATIONS','$.relations','缺少对应的题设关系')
  const {defs}=basis(scene)
  if(scene.ratios!==undefined)fields(scene.ratios,'$.ratios',[],Object.keys(defs))
  for(const [key,source] of Object.entries(scene.sources)){
    if(!linked(scene,key)&&source!=='ratio')continue
    const value=scene.ratios?.[key]
    if(!['ratio','variant'].includes(source)||!Number.isFinite(value)||!defs[key]||
       container(scene,key)[key]!==value*defs[key][1])
      throw new KitError('INVALID_RATIO','$.ratios.'+key,'系数必须为有限数，关联量必须随基准量同步变化')
  }
}
export function symbolAnswer(scene,r,reference=scene){
  const {t,x,v,xs,vs,ts}=basis(reference)
  const p=scene.parameters
  const time=a=>fmt(a/t)+' '+ts
  const pos=a=>fmt(a/x)+' '+xs
  const vel=a=>fmt(a/v)+' '+vs
  const pair=(a,b,u)=>'('+fmt(a/u)+', '+fmt(b/u)+')'
  if(scene.model==='field-transfer'){
    const point=a=>pair(a.x,a.y,x)+' L'
    const speed=a=>pair(a.vx,a.vy,v)+' v₀'
    return 'σ = '+Math.sign(p.q)+'。入磁 '+time(r.t1)+'，位置 '+point(r.entry)+'，速度 '+speed(r.entry)+'。圆心 '+point(r.center)+'，R/L = '+fmt(r.R/x)+'，D*/L = '+fmt(r.limit/x)+'。'+
      time(r.t2)+' 在 '+point(r.exit)+r.outcome+'，速度 '+speed(r.exit)+'。'+(r.screen?'':time(r.end)+' 在 '+point(r.final)+' 离开，速度 '+speed(r.final)+'。')
  }
  if(scene.model==='double-ramp'){
    const who=r.climbed[0]?(r.climbed[1]?'甲乙均':'仅甲'):'仅乙'
    return '首碰 '+time(r.firstTime)+'，甲乙碰后速度分别为 '+r.afterFirst.map(vel).join('、')+'，乙冲量 '+fmt(r.impulse/(reference.parameters.m*v))+' mV。首碰后'+who+'上过坡。第二碰 '+time(r.secondTime)+'，在'+r.place+'，s = '+pos(r.secondX)+'，碰前速度分别为 '+r.beforeSecond.map(vel).join('、')+'。'+(r.qualifies?'满足':'不满足')+'「仅一块上过坡且在 AB 上再碰」。'
  }
  if(scene.model==='collision-1d')return !r.contact?'v₁ ≤ v₂，两车不会相遇。':
    '相遇时刻 '+time(r.time)+'，位置 '+pos(r.x)+'。碰后速度为 '+vel(r.after.v1)+'、'+vel(r.after.v2)+'，总动量 '+fmt(r.momentum/(reference.parameters.m1*v))+' m₁V，损失动能 '+fmt(r.loss/(reference.parameters.m1*v*v))+' m₁V²。'
  if(scene.model==='dc-load')return p.r?'Ir/E = '+fmt(r.I*p.r/p.E)+'，U/E = '+fmt(r.U/p.E)+'，Pr/E² = '+fmt(r.P*p.r/p.E**2)+'，效率 '+fmt(100*r.efficiency)+'%。外阻等于内阻时达到峰值 E²/(4r)。'+(r.otherR?'另一等功率点 R/r = '+fmt(r.otherR/p.r)+'。':''):
    'I = E/R，U = E，P = E²/R，效率 100%。正外阻范围内无有限峰值。'
}
