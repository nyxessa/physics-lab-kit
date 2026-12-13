import { nextBatch } from './events.js'

// 在一个回旋周期内按运动方向选取首个边界点。ω 为有符号角速度，逆时针为正。
// 边界为 x=常数、y=常数或圆，可用 accepts 限制有效弧段及穿越方向。
export function firstArcHit({position,velocity},omega,boundaries){
  if(!Number.isFinite(omega)||omega===0)throw new RangeError('须给出非零角速度')
  const x0=velocity.y/omega,y0=-velocity.x/omega
  const cx=position.x-x0,cy=position.y-y0,r=Math.hypot(x0,y0)
  if(!r)return null
  const angles=boundaries.map(edge=>{
    // 把两个圆的公共弦也写成到轨迹圆心有向距离为 d、法向为 n 的直线。
    let nx,ny,d
    if(edge.radius!==undefined){
      const length=Math.hypot(edge.x-cx,edge.y-cy)
      if(!length)return Infinity
      nx=(edge.x-cx)/length
      ny=(edge.y-cy)/length
      d=(r*r+length*length-edge.radius**2)/(2*length)
    }else if(edge.x!==undefined){
      nx=1;ny=0;d=edge.x-cx
    }else{
      nx=0;ny=1;d=edge.y-cy
    }
    const square=r*r-d*d,tol=32*Number.EPSILON*r*r
    if(square < -tol)return Infinity
    const half=square<=tol?0:Math.sqrt(square)
    let first=Infinity
    for(const q of [half,-half]){
      const x=d*nx-q*ny,y=d*ny+q*nx
      // 入口即使因浮点误差略为负角，也不能当作下一次相交。
      let angle=Math.sign(omega)*Math.atan2(x0*y-y0*x,x0*x+y0*y)
      if(Math.abs(angle)<1e-12)continue
      if(angle<0)angle+=2*Math.PI
      if(edge.accepts&&!edge.accepts(cx+x,cy+y,-omega*y,omega*x))continue
      first=Math.min(first,angle)
    }
    return first
  })
  const batch=nextBatch(angles,1e-10)
  if(!batch)return null
  return {angle:batch.time,duration:batch.time/Math.abs(omega),
    faces:boundaries.filter((_,i)=>batch.due[i]).map(edge=>edge.name)}
}
