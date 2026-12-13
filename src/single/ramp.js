import {doubleRamp,criticalRatios} from '../double-ramp.js'
import {consistent,near,verifyScene} from './shared.js'
import {fmt} from './explanation.js'

export const spec={
  model:'double-ramp',title:'双斜轨 · 第二次在哪里相遇？',subject:'力学　/　多阶段运动',
  scope:'左右光滑长斜轨均倾斜 30°，中间水平段 AB 长 2h。甲从左坡高 h 处静止释放，乙静止于 AB 中点，首次相遇弹性正碰。取沿轨向右为正，中点为原点，演示至第二碰前。',
  parameters:{
    h:{label:'释放高度 h',unit:'m',min:0.001,max:1000},
    m:{label:'甲质量 m',unit:'kg',min:0.001,max:1e5},
    k:{label:'质量比 k = m乙/m甲',unit:'',min:0.1,max:30},
    g:{label:'重力加速度 g',unit:'m/s²',min:0.01,max:100}
  },
  example:{model:'double-ramp',h:'5 m',m:'1 kg',k:1,g:'10 m/s²'},
  operation:'比较乙与甲的质量比为 1 和 3 的情形。即使第二碰位置相同，首碰后上过坡的物体也可能不同。依次点三个临界值，观察第二碰与抵达坡脚是否同时发生。'
}
export function solve(scene){
  verifyScene(scene,spec)
  const {k,h,m,g}=scene.parameters
  // 原模型的事件、速度和沿轨位置均已无量纲化。重新用题面 g 恢复 SI 尺度。
  const sim=doubleRamp({h,m,k})
  const V=Math.sqrt(2*g*h),T=h/V
  const [u,w]=sim.first.speeds
  const [a,b]=sim.sample(sim.end)
  const [lo,mid,hi]=criticalRatios
  const valid=(k>=lo&&k<=mid)||k>=hi
  consistent(near(sim.first.t,5)&&near(u+k*w,1)&&near(w-u,1)&&near(a.s,b.s)
    &&sim.marks.every(({t},i)=>!i||t>sim.marks[i-1].t)
    &&(valid===sim.valid||criticalRatios.some(x=>Math.abs(x-k)<1e-11)))
  for(const stage of sim.stages){
    const [p,q]=sim.sample(stage.t+stage.dt/2)
    const energy=x=>x.v*x.v+Math.max(0,Math.abs(x.s)-1)/2
    consistent(p.s<=q.s&&near(energy(p)+k*energy(q),1))
  }
  return {V,T,firstTime:sim.first.t*T,secondTime:sim.end*T,afterFirst:[u*V,w*V],beforeSecond:[a.v*V,b.v*V],
    impulse:m*k*w*V,secondX:(sim.place==='中点'?0:sim.s*h),place:sim.place,climbed:sim.climbed,qualifies:sim.valid,
    criticalRatios,events:sim.marks.map(e=>({t:e.t*T,label:e.tags.join(' · ')})),
    sample:t=>sim.sample(t/T).map(p=>({x:p.s*h,v:p.v*V}))}
}
export function describe(scene,r){
  const climbed=r.climbed.map((v,i)=>v?['甲','乙'][i]:'').join('')
  const formulas=['乙与甲的质量比记为 k。取 V = √(2gh)，T = h/V。甲经 4T 下坡，再经 T 到中点。首碰后甲、乙速度除以 V 分别为 u = (1−k)/(1+k)、w = 2/(1+k)。',
    '在斜面上加速度大小为 g/2。以速率 zV 经过长度 h 的水平段用时 T/z，在坡上往返用时 8zT。比较一块返回后与另一块刚到坡脚的时刻，即可找到分界。',
    '首碰后恰有一块上过坡且第二碰在 AB 上（含端点）时，k 属于 [k₁,k₂] ∪ [k₃,+∞)。刚到坡脚不计上坡。',
    'k₁ < 1 满足 1/w + 8w = 1/u。k₂、k₃ > 1 分别满足 3/w + 8w = 1/|u|、3/|u| + 8|u| = 1/w。三根约为 '+criticalRatios.map(fmt).join('、')+'。']
  const answer='首碰 '+fmt(r.firstTime)+' s，碰后甲、乙速度为 '+r.afterFirst.map(fmt).join('、')+' m/s，乙的冲量为 '+fmt(r.impulse)+' N·s。第二碰 '+fmt(r.secondTime)+' s，在'+r.place+'，沿轨坐标 '+fmt(r.secondX)+' m，碰前速度为 '+r.beforeSecond.map(fmt).join('、')+' m/s。首碰后'+(climbed.length===1?'仅'+climbed:'甲乙均')+'上过坡，'+(r.qualifies?'满足':'不满足')+'「仅一块上过坡且在 AB 上再碰」。'
  return {formulas,answer}
}
