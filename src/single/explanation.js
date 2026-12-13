import {basis} from './similarity.js'
// 网页、教师讲解和给 Agent 的答复共用同一份判定说明。
export const fmt=x=>String(Number(x.toPrecision(6)))
export const interval=(a,b,left,right)=>(left?'[':'(')+a+', '+b+(right?']':')')
const distance=x=>x<1e-3?fmt(x*1e6)+' μm':fmt(x)+' m'

export function explain(scene,{T,X,hit,position,speeds},u=basis(scene)){
  const {target}=scene
  const info={time:u.active?(T===u.t?'T':fmt(T/u.t)+' T'):fmt(T)+' s',range:fmt(X/u.x)+' '+u.xs,reason:'',verdict:'',speed:'',condition:''}
  if(!target)return info
  const {a,b,includeA,includeB}=target
  const {min,max,kind}=speeds
  const bound=fmt(min)===fmt(max)&&min!==max?String:fmt
  const symbolic=interval('a/T','b/T',includeA,includeB)
  info.condition=kind==='empty'?'空区间，没有可行速率':kind==='single'?'v₀ = a/T = b/T':'v₀ ∈ '+symbolic
  info.speed=kind==='empty'?'无解':(kind==='single'?fmt(min/u.v):interval(bound(min/u.v),bound(max/u.v),includeA,includeB))+' '+u.vs
  const gap=d=>u.active?fmt(d/u.x)+' H':distance(d)
  info.verdict=kind==='empty'?'空区间':hit?'命中目标':position==='before'?'未到目标':position==='after'?'越过目标':'端点不计入'
  if(kind==='empty')info.reason='两端重合，至少一端不计入，任何速率都无法命中。'
  else if(position==='boundary'){
    const end=a===b?'唯一目标点':Math.abs(X-a)<=Math.abs(X-b)?'近端':'远端'
    if(!hit)info.verdict=end+'不计入'
    info.reason='落在'+end+'，该点'+(hit?'计入':'不计入')+'目标。'
  }else if(position==='before')info.reason='距近端还差 '+gap(a-X)+'。'
  else if(position==='after')info.reason='超出远端 '+gap(X-b)+'。'
  else info.reason='落在两端之间。'
  // 短读数把落点舍入到边界时，额外显示有效位和差值。
  if(position!=='boundary'&&(fmt(X)===fmt(a)||fmt(X)===fmt(b))){
    info.range=String(X/u.x)+' '+u.xs
    if(position==='inside')info.reason='落在目标内部，距较近端点 '+gap(Math.min(X-a,b-X))+'。'
  }
  return info
}
