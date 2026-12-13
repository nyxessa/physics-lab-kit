import { InclinedPlaneModel } from '../vendor/physical-modelvis/src/models/inclined-plane.ts'
import { body, elasticPair, nextContact } from './contact.js'
import { nextBatch, risingRoot } from './events.js'

// 长度 h，速率 V=√(2gh)，时间 T=h/V。沿轨道从左向右，原点在 AB 中点。
// 用光滑斜面模型求初始下滑段。其余同倾角斜轨沿用同一切向加速度，右坡反号。
const descent=new InclinedPlaneModel().solve({
  id:'release',model:'inclined-plane',bodies:[{...body('A',1,0,0),position:{x:0,y:1}}],
  constraints:{inclinedPlane:{angle:30,frictionCoefficient:0}},
  environment:{gravity:{enabled:true,value:.5}},
  timeConfig:{duration:4,sampleCount:32}
}).trajectories[0]
const magnitude=({x,y})=>Math.hypot(x,y)
const gravityAlong=magnitude(descent[0].acceleration)
const EPS=1e-12
const joint=side=>side<0?'A':'B'
const names=['甲','乙']

// 三个区间端点仅用于课堂定位，运动和判定均由下面的逐段求交独立完成。
export const criticalRatios=[
  risingRoot(k=>(1+k)/(1-k)-(1+k)/2-16/(1+k),.5,.99,1e-15),
  risingRoot(k=>1.5*(1+k)+16/(1+k)-(1+k)/(k-1),1.01,2,1e-15),
  risingRoot(k=>(k+1)/2-3*(k+1)/(k-1)-8*(k-1)/(k+1),10,30,1e-15)
]

function move(p,dt){
  return {...p,s:p.s+dt*(p.v+p.a*dt/2),v:p.v+p.a*dt}
}
function boundary({s,v,a,side}){
  if(!side){
    if(!v)return {dt:Infinity}
    const target=Math.sign(v)
    return {dt:(target-s)/v,kind:'enter',at:target}
  }
  if(side*v>0)return {dt:-v/a,kind:'turn',at:side}
  // 下坡回到接点，按朝向坡脚的距离求正根。
  return {dt:nextContact({s:0,v:Math.abs(v),a:gravityAlong},
    {s:side*s-1,v:0,a:0}),kind:'leave',at:side}
}
function transition(p,edge){
  if(edge.kind==='turn')return {...p,v:0}
  const side=edge.kind==='enter'?edge.at:0
  return {...p,s:edge.at,side,a:-side*gravityAlong}
}

export function doubleRamp({k,h,m}){
  if(![k,h,m].every(x=>Number.isFinite(x)&&x>0))throw new RangeError('质量比、高度和质量须为正')
  const V=Math.sqrt(20*h),T=h/V
  let pair=[{s:-3,v:0,a:gravityAlong,side:-1},{s:0,v:0,a:0,side:0}]
  let t=0,first=null
  const stages=[],marks=[],climbed=[false,false]
  // k 较小时甲可能先上右坡再上左坡。只按最早事件推进，不预设上坡次数。
  while(true){
    const edges=pair.map(boundary)
    const contact=nextContact(...pair)
    const batch=nextBatch([...edges.map(e=>e.dt),contact],EPS)
    if(!batch||t+batch.time<=t)throw new Error('双斜轨事件未前进')
    const {time:dt,due}=batch
    stages.push({t,dt,pair})
    t+=dt
    const arrived=pair.map(p=>move(p,dt))
    const tags=[]
    // 即使恰好在同一端点，一边上坡与另一边下坡的过渡也不能吞掉碰撞。
    if(due[2] || Math.abs(arrived[0].s-arrived[1].s)<=EPS){
      const at=edges.find((e,j)=>due[j]&&e.kind!=='turn')?.at
      const s=at??arrived[0].s
      for(const p of arrived)p.s=s
      const label=first?'第二碰':'第一碰'
      tags.push(label)
      if(at)tags.push('同到 '+joint(at))
      marks.push({t,label,tags})
      if(first){
        const place=at?joint(at)+' 点':Math.abs(s)<EPS?'中点':s<-1?'左斜轨':s>1?'右斜轨':'水平段内'
        const onFlat=Math.abs(s)<=1
        const valid=onFlat && (climbed[0]!==climbed[1])
        function sample(time){
          const u=Math.max(0,Math.min(t,time))
          if(u>=t-EPS)return arrived
          const stage=stages.findLast(ph=>ph.t<=u+EPS)
          return stage.pair.map(p=>move(p,Math.max(0,u-stage.t)))
        }
        return {V,T,first,place,valid,climbed,onFlat,s,stages,marks,events:marks.map(e=>e.t),end:t,sample}
      }
      const speeds=elasticPair(1,k,arrived[0].v,arrived[1].v)
      first={t,speeds,impulse:m*V*k*speeds[1]}
      pair=arrived.map((p,j)=>({...p,v:speeds[j]}))
      continue
    }
    pair=arrived.map((p,j)=>{
      const e=edges[j]
      if(!due[j])return p
      if(e.kind==='enter')climbed[j]=true
      const action=e.kind==='turn'?'折返':e.kind==='enter'?(e.at<0?'上左坡':'上右坡'):'到 '+joint(e.at)
      tags.push(names[j]+action)
      return transition(p,e)
    })
    marks.push({t,label:tags.length===1?tags[0]:'同步'+(tags[0].includes('折返')?'折返':'过渡'),tags})
  }
}
