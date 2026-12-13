import {ProjectileModel} from '../../vendor/physical-modelvis/src/models/projectile.ts'

const projectile=new ProjectileModel()

export function landing({H,v0,g},target){
  // 质量仅为上游求解器所需，不参与轨迹和落点判定。
  const duration=Math.sqrt(2*g*H)/g
  if(!(duration>0 && Number.isFinite(duration) && Number.isFinite(v0*duration)) ||
    (v0>0 && v0*duration===0))throw new RangeError('请调整 H、g 或 v₀ 的数值尺度')
  const {trajectories:[path],diagnostics}=projectile.solve({
    id:'horizontal',model:'projectile',
    bodies:[{id:'point',mass:{value:1,unit:'kg'},position:{x:0,y:H},velocity:{x:v0,y:0}}],
    environment:{gravity:{enabled:true,value:g},ground:{enabled:true,y:0}},
    timeConfig:{duration,sampleCount:120}
  })
  const {flightTime:T,range:X}=diagnostics.maxValues
  function sample(time){
    const t=Math.min(T,Math.max(0,time))
    const p=path[Math.floor(t/T*(path.length-1))]
    const dt=t-p.t
    return {
      x:t===T?X:p.position.x+p.velocity.x*dt,
      y:t===T?0:Math.max(0,p.position.y+(p.velocity.y+p.acceleration.y*dt/2)*dt),
      vx:p.velocity.x,vy:p.velocity.y+p.acceleration.y*dt
    }
  }
  if(!target)return {T,X,sample,hit:null,speeds:null}
  const {a,b,includeA,includeB}=target
  const min=a/T,max=b/T
  if(!Number.isFinite(max)||(a>0&&min===0)||(b>a&&max===min))
    throw new RangeError('请调整目标区间或飞行时间的数值尺度')
  const kind=a<b?'interval':includeA&&includeB?'single':'empty'
  // 只吸收开方、乘除的舍入误差。极窄区间不能把两端合并成一个点。
  const compare=bound=>{
    const tolerance=4*Number.EPSILON*Math.max(X,bound)
    return Math.abs(X-bound)<=tolerance?0:Math.sign(X-bound)
  }
  const narrow=a<b && b-a<=8*Number.EPSILON*b
  const left=narrow?Math.sign(v0-min):compare(a)
  const right=narrow?Math.sign(v0-max):compare(b)
  const hit=(left>0||left===0&&includeA)&&(right<0||right===0&&includeB)
  const position=left<0?'before':right>0?'after':left===0||right===0?'boundary':'inside'
  return {T,X,sample,hit,position,speeds:{min,max,includeMin:includeA,includeMax:includeB,kind}}
}
