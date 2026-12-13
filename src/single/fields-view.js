import {vector,meters} from './velocity.js'
import {paint,gold,mint,soft,label,line,poly,arrow,dot} from './lab-player.js'
import {fmt} from './explanation.js'

export function view({q,m,E,B,L,D},r,preset,change,u){
  for(const [factor,title] of [[.9,'屏内 0.9D*'],[1,'相切 D*'],[1.1,'屏外 1.1D*']]){
    const value=r.limit*factor
    preset(title,'D',value,value<1e-9||value>1e5)
  }
  preset('反转磁场','B',-B)
  preset('反转电荷','q',-q)
  const paths=r.paths(),all=paths.flat()
  const bottom=Math.min(...all.map(p=>p.y)),top=Math.max(...all.map(p=>p.y))
  const width=L+D
  // 固定为完整返回路径可达到的速率，改屏距时同一状态的箭长保持一致。
  const peak=Math.hypot(r.entry.vx,2*r.entry.vy)
  const scale=Math.min(500/width,215/(top-bottom))
  const X=x=>340+(x-width/2)*scale,Y=y=>204+((top+bottom)/2-y)*scale
  const at=p=>[X(p.x),Y(p.y)]
  const left=X(0),mid=X(L),right=X(width)
  let bg=`<rect x="${left}" y="42" width="${mid-left}" height="322" fill="#267a724a"/><rect x="${mid}" y="42" width="${right-mid}" height="322" fill="#4958b44a"/>`
  bg+=label(24,25,'E '+(E>0?'↑':E<0?'↓':'= 0')+'　'+(u.active?(u.reference.E?fmt(Math.abs(E/u.reference.E))+' 倍初始场强':''):fmt(Math.abs(E))+' N/C'),mint,'start')+
    label(656,25,'B '+(B>0?'⊙ 纸外':'⊗ 纸内')+'　'+(u.active?fmt(Math.abs(B/u.reference.B))+' 倍初始磁场':fmt(Math.abs(B))+' T'),'#c7ccff','end')
  for(let x=left+28;x<mid-12;x+=46)for(let y=73;y<360;y+=50)
    if(E)bg+=arrow(x,y+9*Math.sign(E),0,-18*Math.sign(E),'#4c9585')
  for(let x=mid+27;x<right-10;x+=45)for(let y=77;y<360;y+=50)bg+=label(x,y,B>0?'⊙':'⊗','#6885a3')
  bg+=line(left,Y(0),right,Y(0),soft,1,'4 6')+line(mid,42,mid,364,'#d3e8e6',1.8,'8 6')+
      line(left,42,left,364,soft,2)+line(right,42,right,364,gold,4)
  bg+=label(left,392,'0',soft)+label(right,392,'屏',gold)
  if(mid-left>50&&right-mid>50)bg+=label(mid,392,'x = L',soft)
  const colors=[mint,gold,'#ff9dc3']
  paths.forEach((path,i)=>{if(path.length)bg+=poly(path.map(at),colors[i],2.4,'5 6')})
  if(X(r.center.x)>0&&X(r.center.x)<680&&Y(r.center.y)>45&&Y(r.center.y)<364)
    bg+=dot(X(r.center.x),Y(r.center.y),4,soft)+label(X(r.center.x)+14,Y(r.center.y)+6,'C',soft)
  const events=r.events
  return {duration:r.end,events,draw(t){
    const i=t<r.t1?0:t<r.t2||r.screen?1:2
    const path=paths[i]
    const start=path[0].t
    const f=Math.min(path.length-1,Math.max(0,(t-start)/(path.at(-1).t-start)*(path.length-1)))
    const n=Math.min(Math.floor(f),path.length-2),p=path[n],dt=t-p.t
    let {x,y,vx,vy}=p
    if(i===1){
      const angle=-q*B/m*dt,c=Math.cos(angle),s=Math.sin(angle)
      const dx=x-r.center.x,dy=y-r.center.y
      x=r.center.x+dx*c-dy*s
      y=r.center.y+dx*s+dy*c
      ;[vx,vy]=[vx*c-vy*s,vx*s+vy*c]
    }else{
      const a=q*E/m
      x+=vx*dt;y+=vy*dt+a*dt*dt/2;vy+=a*dt
    }
    let svg=bg
    for(let j=0;j<=i;j++){
      const pts=j===i?[...paths[j].slice(0,n+1),{x,y}]:paths[j]
      svg+=poly(pts.map(at),colors[j],4)
    }
    const len=83/peak
    svg+=line(X(x),Y(y),X(x)+vx*len,Y(y),mint,2.5,'5 3')+line(X(x)+vx*len,Y(y),X(x)+vx*len,Y(y)-vy*len,gold,2.5,'5 3')
    svg+=vector(X(x),Y(y),vx*len,-vy*len,'white')+dot(X(x),Y(y),10,colors[i])+label(X(x),Y(y)+6,q>0?'+':'−','#153c3b')
    const phase=t>=r.end?events.at(-1).label:['电场偏转','磁场回旋','返回电场'][i]
    const tidy=a=>fmt(Math.abs(a)<width*1e-12?0:a/u.x)
    if(Math.abs(vx)<peak*1e-12)vx=0
    if(Math.abs(vy)<peak*1e-12)vy=0
    meters([['vₓ',vx,mint],['vᵧ',vy,gold]],peak,u)
    paint(svg,phase,'位置 ('+tidy(x)+', '+tidy(y)+') '+u.xs+'　速度 ('+fmt(vx/u.v)+', '+fmt(vy/u.v)+') '+u.vs+'　速率 '+fmt(Math.hypot(vx,vy)/u.v)+' '+u.vs)
  }}
}
