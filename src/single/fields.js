import {UniformElectricModel} from '../../vendor/physical-modelvis/src/models/uniform-electric-field.ts'
import {UniformMagneticModel} from '../../vendor/physical-modelvis/src/models/uniform-magnetic-field.ts'
import {firstArcHit} from '../arc.js'
import {consistent,near,verifyScene,KitError} from './shared.js'
import {fmt} from './explanation.js'

const electric=new UniformElectricModel(),magnetic=new UniformMagneticModel()
const width={min:1e-9,max:1e5,unit:'m'}
export const spec={
  model:'field-transfer',title:'带电粒子 · 电场偏转与磁场回旋',subject:'电磁学　/　分区运动',
  scope:'从原点沿 +x 入射。0 < x < L 是竖直匀强电场（向上为正），右侧宽 D 的条形匀强磁场垂直纸面（向外为正）。两区上下无限，忽略重力及边缘效应。触及右侧探测屏即停止，含相切。若先返回电场，则追踪到 x = 0。',
  parameters:{
    m:{label:'质量 m',unit:'kg',min:1e-31,max:1e5},
    q:{label:'带符号电荷 q',unit:'C',min:-100,max:100},
    v0:{label:'入射速度 v₀',unit:'m/s',min:1e-6,max:1e7},
    E:{label:'竖直电场 E',unit:'N/C',min:-1e10,max:1e10},
    B:{label:'垂直磁场 B',unit:'T',min:-1e4,max:1e4},
    L:{...width,label:'电场宽 L'},D:{...width,label:'磁场宽 D'}
  },
  example:{model:'field-transfer',m:'1 mg',q:'1 μC',v0:'3 m/s',E:'4 N/C',B:'1.5 T',L:'3 m',D:'7 m'},
  operation:'定位入磁，观察速度方向连续。改变屏距至临界值及其两侧，比较击中、相切和返回电场。再反转磁场，观察圆心的位置。'
}

function trace(engine,env,initial,m,q,duration){
  return engine.solve({id:'beam',model:engine.modelType,
    bodies:[{id:'p',mass:{value:m,unit:'kg'},charge:{value:q,unit:'C'},position:initial.position,velocity:initial.velocity}],
    environment:env,timeConfig:{duration,sampleCount:160}
  }).trajectories[0]
}

export function solve(scene){
  verifyScene(scene,spec)
  const {m,q,E,B,L,D,v0}=scene.parameters
  if(Math.abs(q)<1e-30||Math.abs(B)<1e-12)
    throw new KitError('INVALID_FIELD',Math.abs(q)<1e-30?'$.parameters.q':'$.parameters.B','需要 |q| ≥ 10⁻³⁰ C 且 |B| ≥ 10⁻¹² T')
  const t1=L/v0,ay=q*E/m,omega=-q*B/m
  const speed=Math.hypot(v0,ay*t1)
  if(speed>1e7)throw new KitError('SPEED_LIMIT','$','非相对论演示速率上限为 10⁷ m/s，请核对题设和单位')
  const env={electricField:{fieldVector:{x:0,y:E}}}
  const start={position:{x:0,y:0},velocity:{x:v0,y:0}}
  const entryPath=trace(electric,env,start,m,q,t1)
  const entry=entryPath.at(-1)
  const R=speed/Math.abs(omega)
  const center={x:L-entry.velocity.y/omega,y:entry.position.y+v0/omega}
  const dx=entry.velocity.y/omega
  const limit=dx>0?(v0/omega)**2/(R+dx):R-dx
  // 相对于入磁点求交，避免窄磁区的宽度在与 L 相加时丢失。
  const hit=firstArcHit({position:{x:0,y:0},velocity:entry.velocity},omega,
    [{name:'screen',x:D},{name:'return',x:0,accepts:(x,y,vx)=>vx<0}])
  const tangent=Math.abs(D-limit)<=4*Number.EPSILON*R
  if(!hit||limit<=1e-12*R||L+D===L||hit.faces.includes('screen')!==(D<limit||tangent))
    throw new KitError('NUMERIC_RANGE','$','当前尺度无法区分轨道与边界')
  const screen=hit.faces.includes('screen')
  const path=trace(magnetic,{magneticField:{fieldStrength:B}},entry,m,q,hit.duration)
  const exit=path.at(-1),t2=t1+hit.duration
  const back=screen?[]:trace(electric,env,{position:{x:L,y:exit.position.y},velocity:{x:-v0,y:ay*t1}},m,q,t1)
  const last=back.at(-1)??exit
  const end=t2+(screen?0:t1)
  if(t2<=t1||(!screen&&end<=t2))throw new KitError('NUMERIC_RANGE','$','当前尺度无法区分各段时间')
  if(Math.hypot(last.velocity.x,last.velocity.y)>1e7)
    throw new KitError('SPEED_LIMIT','$','离开电场时的速率超过非相对论演示上限 10⁷ m/s')
  const points=(ps,offset)=>ps.map(p=>({t:p.t+offset,x:p.position.x,y:p.position.y,vx:p.velocity.x,vy:p.velocity.y}))
  const ePath=points(entryPath,0),bPath=points(path,t1),returnPath=points(back,t2)
  const events=[{t:0,label:'入射'},{t:t1,label:'进入磁场'},
    {t:t2,label:screen?(tangent?'与屏相切':'击中探测屏'):'返回电场'}]
  if(!screen)events.push({t:end,label:'离开电场'})
  // 以能量、轨迹圆、解析最远横坐标和出射方向独立核对分段计算。
  consistent(near(entry.position.y,ay*t1*t1/2)&&near(entry.velocity.y,ay*t1)&&
    near(exit.position.x,screen?L+D:L,Math.max(R,L))&&
    (screen?exit.velocity.x>=-1e-7*speed:near(exit.velocity.x,-v0,speed)&&near(exit.velocity.y,ay*t1,speed)&&
      near(exit.position.y,entry.position.y+2*v0/omega,R)&&near(last.position.x,0,L))&&
    bPath.every(p=>near(Math.hypot(p.vx,p.vy),speed,speed)&&near(Math.hypot(p.x-center.x,p.y-center.y),R,R))&&
    near(last.velocity.x**2+last.velocity.y**2,
      v0**2+2*ay*(entry.position.y+(last.position.y-exit.position.y)),speed**2))
  // 边界坐标取解析值，避免在 x = 0 处显示浮点尾差。
  bPath.at(-1).x=screen?L+D:L
  if(tangent)Object.assign(bPath.at(-1),{vx:0,y:center.y})
  if(!screen)Object.assign(bPath.at(-1),returnPath[0])
  if(!screen)returnPath.at(-1).x=0
  const outcome=events[2].label
  return {t1,t2,end,R,center,limit,screen,tangent,outcome,events,
    entry:ePath.at(-1),exit:bPath.at(-1),final:(returnPath.at(-1)??bPath.at(-1)),
    paths:()=>[ePath,bPath,returnPath]}
}
export function describe(scene,s){
  const point=p=>'('+fmt(p.x)+', '+fmt(p.y)+') m'
  const formulas=['电场段 t₁ = L/v₀，aᵧ = qE/m，入磁时 y₁ = aᵧt₁²/2，vᵧ = aᵧt₁。磁场不做功，入磁速率 v = √(v₀² + vᵧ²)。',
    '有符号角速度 ω = −qB/m，回旋半径 R = v/|ω|。圆心为 (L − vᵧ/ω, y₁ + v₀/ω)。',
    '临界宽度 D* = R − vᵧ/ω。D < D* 时击中，D = D* 时相切也计入，D > D* 时先返回电场。返回后再经 L/v₀ 离开。']
  formulas.push('从入磁半径沿旋转方向量到第一个交点，转角大小为 θ，磁场用时 θ/|ω|。若返回，回到分界面时速度为 (−v₀, vᵧ)，出电场时为 (−v₀, 2vᵧ)。')
  const velocity=p=>'('+fmt(p.vx)+', '+fmt(p.vy)+') m/s'
  const D=scene.parameters.D
  const critical=!s.tangent&&fmt(D)===fmt(s.limit)?String(s.limit):fmt(s.limit)
  const answer=fmt(s.t1)+' s 时从 '+point(s.entry)+' 进入磁场，速度为 '+velocity(s.entry)+'。圆心 '+point(s.center)+'，R = '+fmt(s.R)+' m，D* = '+critical+' m。'+
    (s.tangent?'D = D*':s.screen?'D < D*':'D > D*')+'，'+fmt(s.t2)+' s 时在 '+point(s.exit)+s.outcome+'，速度为 '+velocity(s.exit)+'。'+
    (s.screen?'':fmt(s.end)+' s 时从 '+point(s.final)+' 离开电场，速度为 '+velocity(s.final)+'。')
  return {formulas,answer}
}
