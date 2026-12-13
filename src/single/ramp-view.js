import {vector,meters} from './velocity.js'
import {paint,mint,gold,soft,label,poly,dot,line} from './lab-player.js'
import {fmt} from './explanation.js'
export function view({h,k},r,preset,change,u){
  for(const n of [0.5,1,3,24])preset('质量比 '+n,'k',n)
  r.criticalRatios.forEach((v,i)=>preset('临界值 '+(i+1)+' ≈ '+fmt(v),'k',v))
  for(const sign of [-1,1]){
    const n=k+sign*.01
    preset(sign<0?'−0.01':'+0.01','k',n,n<.1||n>30)
  }
  const duration=r.secondTime,events=r.events.flatMap(e=>e.label==='第一碰'?
    [{t:r.firstTime*.999,label:'首碰前一刻'},{...e,label:'第一碰 · 碰后'}]:[e])
  const timeline=[0,...events.map(e=>e.t)]
  const times=timeline.slice(1).flatMap((end,i)=>Array.from({length:20},(_,j)=>timeline[i]+j*(end-timeline[i])/20))
  times.push(duration)
  const path=times.map(t=>r.sample(t))
  const maxS=Math.max(1.6,...path.flat().map(p=>p.x/h))
  const span=2+Math.cos(Math.PI/6)*(maxS+1)
  const scale=Math.min(502/span,206/Math.max(2,maxS-1))
  const center=340-(maxS-3)*Math.cos(Math.PI/6)*scale/2
  function rail(s){
    const slope=Math.max(0,Math.abs(s)-1)
    return [center+(s-Math.sign(s)*slope*(1-Math.cos(Math.PI/6)))*scale,159-slope*scale/2]
  }
  const X=t=>54+t/duration*588,Y=s=>375-(s+3)/(maxS+3)*144
  let bg=poly([-3,-1,1,maxS].map(rail),'#b3cdc6',5)+label(center-scale,185,'A')+label(center+scale,185,'B')+label(center,185,'O',soft)
  bg+=label(54,219,'沿轨坐标 s / h',soft,'start')+label(644,402,'时间 t / '+u.ts,soft,'end')
  bg+='<rect x="54" y="'+Y(1)+'" width="588" height="'+(Y(-1)-Y(1))+'" fill="#81ddc51f"/>'
  for(const s of [-3,-1,0,1])bg+=line(54,Y(s),642,Y(s),'#60847d',1,'5 5')+label(35,Y(s)+6,s,soft)
  for(const t of timeline)bg+=line(X(t),229,X(t),375,'#80a49e',1,'3 5')
  const colors=[mint,gold]
  colors.forEach((color,j)=>{bg+=poly(times.map((t,i)=>[X(t),Y(path[i][j].x/h)]),color,2.7)})
  const peak=Math.max(r.V,...r.afterFirst.map(Math.abs))
  return {duration,events,draw(t){
    const pair=r.sample(t)
    const event=events.find(e=>Math.abs(e.t-t)<=duration*1e-10)
    let svg=bg+line(X(t),227,X(t),375,'white',1.5)
    pair.forEach(({x,v},j)=>{
      const [cx,cy]=rail(x/h),c=colors[j]
      const dx=Math.abs(pair[0].x-pair[1].x)/h*scale<44?(j?18:-18):0
      const uphill=Math.abs(Math.abs(x)-h)<1e-10*h&&x*v>0&&t<duration
      const angle=Math.abs(x)>h+1e-10*h||uphill?Math.sign(x)*Math.PI/6:0
      const length=85*v/peak
      const close=Math.abs(pair[0].x-pair[1].x)/h*scale<70
      const yy=cy-(close?(j?7:25):9)
      svg+=vector(cx,yy,length*Math.cos(angle),-length*Math.sin(angle),c)
      svg+=dot(cx,cy,6,c)+line(cx,cy-4,cx+dx,cy-21,c,2)+label(cx+dx,cy-(close?38:26),['甲','乙'][j],c)
      svg+=dot(X(t),Y(x/h),j?4:6,c)
    })
    const phase=event?.label??(t<r.firstTime?'沿轨下滑与接近':'首碰后的独立运动')
    meters([['甲',pair[0].v,mint],['乙',pair[1].v,gold]],peak,u)
    paint(svg,phase,'沿轨速度 · 右正左负　浅色带为水平段')
  }}
}
