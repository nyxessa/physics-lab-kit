import {nextContact,body,elasticPair} from '../contact.js'
import {InelasticCollisionModel} from '../../vendor/physical-modelvis/src/models/collision.ts'
import {consistent,near,verifyScene} from './shared.js'
import {fmt} from './explanation.js'

const sticky=new InelasticCollisionModel()
const mass={unit:'kg',min:0.001,max:1e5}
const speed={unit:'m/s',min:-1e4,max:1e4}
export const spec={
  model:'collision-1d',title:'一维碰撞 · 速度与动量',subject:'力学　/　一维碰撞',
  scope:'光滑水平直线，A 在左、B 在右，向右为正。两质点先匀速，至多发生一次瞬时弹性碰撞或完全非弹性粘连。',
  parameters:{
    m1:{...mass,label:'A 质量 m₁'},m2:{...mass,label:'B 质量 m₂'},
    v1:{...speed,label:'A 初速度 v₁'},v2:{...speed,label:'B 初速度 v₂'},
    d:{label:'初始间距 d',unit:'m',min:1e-5,max:1e6},
    kind:{label:'碰撞类型',choices:{elastic:'弹性碰撞',stick:'碰后粘连'}}
  },
  example:{model:'collision-1d',m1:'1 kg',m2:'2 kg',v1:'3 m/s',v2:'0 m/s',d:'6 m',kind:'elastic'},
  operation:'先比较两车初速度。若能相遇，分别定位碰前和碰后，再改变质量比，观察 A 的速度方向和动能损失。'
}

// 在相遇点调用上游冲击解；没有未来交点时，任何碰后量都不成立。
export function solve(scene){
  verifyScene(scene,spec)
  const {m1,m2,v1,v2,d,kind}=scene.parameters
  const t=nextContact({s:0,v:v1,a:0},{s:d,v:v2,a:0})
  const p=m1*v1+m2*v2,K=(m1*v1*v1+m2*v2*v2)/2
  const initial={momentum:p,energy:K,ratio:m1/m2}
  if(!Number.isFinite(t)){
    consistent(v1<=v2)
    return {...initial,contact:false,time:null,x:null,after:null,loss:null}
  }
  const elastic=kind==='elastic'
  const [u,w]=elastic?elasticPair(m1,m2,v1,v2):sticky.solve({
    id:'stick',model:'collision-inelastic',bodies:[body('A',m1,0,v1),body('B',m2,0,v2)],
    timeConfig:{duration:0.01,sampleCount:2}
  }).trajectories.map(path=>path.at(-1).velocity.x)
  const loss=elastic?0:0.5*m1*m2/(m1+m2)*(v1-v2)**2
  const scale=Math.max(Math.abs(v1),Math.abs(v2))
  // 独立检查相遇、动量、分离速度及动能收支。
  consistent(t>0&&near(v1*t,d+v2*t,d)&&near(m1*u+m2*w,p,Math.abs(m1*v1)+Math.abs(m2*v2))&&
    near(w-u,elastic?v1-v2:0,scale)&&near((m1*u*u+m2*w*w)/2+loss,K))
  return {...initial,contact:true,time:t,x:v1*t,after:{v1:u,v2:w},loss}
}

export function describe(scene,r){
  const {v2,kind}=scene.parameters
  const formulas=['A 从 x = 0 出发，B 从 x = d 出发。只有 v₁ > v₂ 时相遇，t = d/(v₁ − v₂)，x = v₁t。']
  if(!r.contact)return {formulas,answer:'v₁ ≤ v₂，两车不会相遇，没有碰后速度。'}
  formulas.push('碰撞中总动量守恒，m₁v₁ + m₂v₂ = m₁v₁′ + m₂v₂′。')
  if(kind==='elastic'){
    formulas.push('弹性碰撞满足 v₂′ − v₁′ = v₁ − v₂，动能守恒。')
    if(v2===0)formulas.push('B 初静止时，令 k = m₁/m₂。v₁′/v₁ = (k−1)/(k+1)，v₂′/v₁ = 2k/(k+1)。k 小于、等于、大于 1 时，A 分别反弹、停止、继续向右。')
  }else formulas.push('粘连后 v₁′ = v₂′ = (m₁v₁ + m₂v₂)/(m₁ + m₂)。损失动能 ΔK = m₁m₂(v₁−v₂)²/[2(m₁+m₂)]。')
  const answer='在 '+fmt(r.time)+' s 时相遇，位置 x = '+fmt(r.x)+' m。碰后 A、B 速度分别为 '+
    fmt(r.after.v1)+' m/s、'+fmt(r.after.v2)+' m/s。总动量 '+fmt(r.momentum)+' kg·m/s，损失动能 '+fmt(r.loss)+' J。'
  return {formulas,answer}
}
