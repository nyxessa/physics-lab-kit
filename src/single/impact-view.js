import {vector,meters} from './velocity.js'
import {paint,mint,gold,soft,label,dot,line,poly,arrow} from './lab-player.js'
import {fmt} from './explanation.js'

export function view({m1,v1,v2,d},r,preset,change,u){
  preset('等质量','m2',m1)
  preset('弹性碰撞','kind','elastic')
  preset('碰后粘连','kind','stick')
  const duration=r.contact?r.time*2:2*d/Math.max(1,Math.abs(v1),Math.abs(v2))
  const events=r.contact?[{t:r.time*.999,label:'碰前一刻'},{t:r.time,label:'碰后瞬间'}]:[]
  const point=t=>r.contact&&t>=r.time?[r.x+(t-r.time)*r.after.v1,r.x+(t-r.time)*r.after.v2]:[v1*t,d+v2*t]
  const xs=[0,d,...point(duration),...(r.contact?[r.x]:[])]
  const start=Math.min(...xs),span=Math.max(...xs)-start
  const X=x=>110+(x-start)/span*460,Y=x=>368-(x-start)/span*154
  const T=t=>60+t/duration*570
  const colors=[mint,gold]
  const max=Math.max(Math.abs(v1),Math.abs(v2),Math.abs(r.after?.v1??0),Math.abs(r.after?.v2??0),1e-10)
  let bg=line(36,133,644,133,soft,4)+label(30,186,'位置 x / '+u.xs,soft,'start')+label(633,401,'时间 t / '+u.ts,soft,'end')
  for(const x of [0,d])bg+=line(60,Y(x),630,Y(x),soft,1,'4 6')+label(33,Y(x)+6,fmt(x/u.x))
  if(r.contact)bg+=line(T(r.time),206,T(r.time),375,soft,1,'4 4')+label(T(r.time),190,'相遇 '+fmt(r.time/u.t)+' '+u.ts)
  colors.forEach((color,j)=>{
    const times=r.contact?[0,r.time,duration]:[0,duration]
    bg+=poly(times.map(t=>[T(t),Y(point(t)[j])]),color,j?3:6)
  })
  return {duration,events,draw(t){
    const after=r.contact&&t>=r.time
    const speeds=after?[r.after.v1,r.after.v2]:[v1,v2]
    let svg=bg+line(T(t),207,T(t),376,'white')
    point(t).forEach((x,i)=>{
      const cx=X(x)+(i?22:-22),c=colors[i]
      svg+=`<rect x="${cx-21}" y="87" width="42" height="34" rx="5" fill="${c}"/>`
      svg+=dot(cx-12,126,6,c)+dot(cx+12,126,6,c)+label(cx,110,i?'B':'A','#153c3b')
      svg+=vector(cx,i?63:30,84*speeds[i]/max,0,c)+dot(T(t),Y(x),i?4:7,c)
    })
    meters([['A',speeds[0],mint],['B',speeds[1],gold]],max,u)
    paint(svg,!r.contact?'不会相遇':after?'碰撞后':'碰撞前','水平速度 · 右正左负　车身大小为示意')
  }}
}
