import { CollisionModel } from '../vendor/physical-modelvis/src/models/collision.ts'

const collision = new CollisionModel()
export const body = (id,m,x,v)=>({
  id, mass:{value:m,unit:'kg'}, position:{x,y:0}, velocity:{x:v,y:0}
})

// 同一坐标轴上左、右两质点在本段匀变速运动中的下一次相遇。
// gap = closing*t + accel*t²/2。只取正时间的首次接近根，零时刻已处理。
export function nextContact(left,right){
  const gap=right.s-left.s, closing=left.v-right.v, accel=left.a-right.a
  if(gap<0)throw new RangeError('物体顺序错误')
  if(gap===0)return closing<0 && accel>0 ? -2*closing/accel : Infinity
  if(accel===0)return closing>0 ? gap/closing : Infinity
  const disc=closing**2+2*accel*gap
  if(disc<0 || (closing<=0 && accel<0))return Infinity
  // 接近时有理化分子，分离时直接用正根，避免相近数相减。
  return closing>=0 ? 2*gap/(closing+Math.sqrt(disc)) : (Math.sqrt(disc)-closing)/accel
}

export function elasticPair(m1,m2,v1,v2){
  const result=collision.solve({
    id:'contact',model:'collision-elastic',
    bodies:[body('left',m1,0,v1),body('right',m2,0,v2)],
    timeConfig:{duration:.01,sampleCount:2}
  })
  return result.trajectories.map(points=>points.at(-1).velocity.x)
}
