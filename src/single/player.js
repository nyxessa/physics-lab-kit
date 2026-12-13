import {controls} from './controls.js'
import {basis} from './similarity.js'
import {vector,meters} from './velocity.js'
import {parameters,sources,solveScene} from './scene.js'
import {fmt,interval,explain} from './explanation.js'

const el=id=>document.getElementById(id)
const show=(id,value)=>{el(id).textContent=value}
const attrs=(id,values)=>{
  for(const [key,value] of Object.entries(values))el(id).setAttribute(key,value)
}
const original=JSON.parse(el('scene').textContent)
let {target}=original
const demo=basis(original).active
document.title=original.title
show('title',original.title)
show('heading',demo?'推导结果 · 无量纲演示':'推导结果')
for(const id of ['goal','zone','limits','speedBox','verdict'])el(id).hidden=!target
if(!target)el('zone').setAttribute('display','none')
const panel=controls(original,parameters,update)
let u
let scene,flight,info,progress=0,frame=null
let scaleX,scaleY
function update(keep=false){
  pause()
  try{
    const next=panel.read()
    flight=solveScene(next)
    scene=next
  }catch(error){
    show('error',(error.detail?.path??'')+' '+error.message+'。图示保留上一次有效结果。')
    for(const id of ['play','low','high','save'])el(id).disabled=true
    return
  }
  show('error','')
  for(const id of ['play','low','high','save'])el(id).disabled=false
  target=scene.target
  panel.refresh(scene)
  el('limits').hidden=!target||panel.locked('v0')
  u=basis(original)
  const {H}=scene.parameters
  const {X,hit,speeds}=flight
  info=explain(scene,flight,u)
  const extent=Math.max(X,target?.b??0)||H
  const scale=Math.min(472/extent,178/H)
  scaleX=x=>56+x*scale
  scaleY=y=>258-y*scale
  show('height',demo?'高度 '+fmt(H/u.x)+' H':'H = '+fmt(H)+' m')
  show('range','X = '+info.range)
  attrs('range',{x:scaleX(X)>270?145:480})
  show('T',info.time)
  show('X',info.range)
  if(target){
    const {a,b,includeA,includeB}=target
    const {a:sa,b:sb}=scene.sources
    show('goal','目标 '+interval(fmt(a/u.x),fmt(b/u.x),includeA,includeB)+' '+u.xs+' · '+(sa===sb?sources[sa]:'左端'+sources[sa]+' / 右端'+sources[sb]))
    const [line,left,right]=el('zone').children
    line.setAttribute('x1',scaleX(a))
    line.setAttribute('x2',scaleX(b))
    for(const [dot,x,filled] of [[left,a,includeA],[right,b,includeB]]){
      dot.setAttribute('cx',scaleX(x))
      dot.setAttribute('fill',filled&&speeds.kind!=='empty'?'#56ebbd':'#153c3b')
    }
    show('speeds',info.speed)
    show('verdict',info.verdict)
    show('constraint',info.condition)
    show('reason',info.reason)
    el('verdict').classList.toggle('miss',!hit)
  }
  const k=H/original.parameters.H
  show('ratio',demo?'长度按初始高度折算。方括号计入端点，圆括号排除端点。':scene.ratios?'题给比值保持不变，相关物理量随标尺联动。':'只改变高度时，飞行时间和水平射程按高度倍数的平方根变化'+(target?'，命中速率上下界按该平方根的倒数变化':'')+
    '。以本课件打开时的高度 '+fmt(original.parameters.H)+' m 为基准，当前高度为原来的 '+fmt(k)+' 倍。')
  attrs('guide',{d:curve(1)})
  if(scene.relations)show('ratio','公式确定的量随独立输入变化。目标与落点按当前条件比较。')
  seek(keep?progress:0)
}

// 匀加速轨迹恰为二次贝塞尔曲线，起点处切线水平。
function curve(fraction){
  const p=flight.sample(fraction*flight.T)
  return `M56 ${scaleY(scene.parameters.H)} Q${scaleX(p.x/2)} ${scaleY(scene.parameters.H)} ${scaleX(p.x)} ${scaleY(p.y)}`
}
function seek(fraction){
  progress=fraction
  const t=flight.T*progress
  const {x,y,vx,vy}=flight.sample(t)
  const cx=scaleX(x),cy=scaleY(y)
  const peak=Math.hypot(scene.parameters.v0,scene.parameters.g*flight.T)
  el('velocityVector').innerHTML=vector(cx,cy,vx*78/peak,-vy*78/peak,'#f4fffb')
  meters([['vₓ',vx,'#60ecd2'],['vᵧ',vy,'#ffcb73']],peak,u)
  show('velocity','速度 ('+fmt(vx/u.v)+', '+fmt(vy/u.v)+') '+u.vs+'　速率 '+fmt(Math.hypot(vx,vy)/u.v)+' '+u.vs)
  attrs('ball',{cx,cy})
  attrs('projection',{d:`M56 ${cy}H${cx}V258`})
  attrs('trail',{d:curve(progress)})
  el('time').value=progress*1000
  show('phase',progress===1?'首次触地':progress===0?'抛出点':'飞行中')
  show('clock','t = '+fmt(t/u.t)+' '+u.ts)
  show('position','x = '+(progress===1?info.range:fmt(x/u.x)+' '+u.xs)+'　y = '+fmt(y/u.x)+' '+u.xs)
}
function pause(){
  cancelAnimationFrame(frame)
  frame=null
  show('play','播放')
}
el('play').onclick=()=>{
  if(frame!==null)return pause()
  if(progress===1)seek(0)
  const start=performance.now()-progress*4000
  function tick(now){
    seek(Math.max(0,Math.min(1,(now-start)/4000)))
    if(progress===1)pause()
    else frame=requestAnimationFrame(tick)
  }
  show('play','暂停')
  frame=requestAnimationFrame(tick)
}
el('time').oninput=()=>{pause();seek(el('time').valueAsNumber/1000)}
el('start').onclick=()=>{pause();seek(0)}
el('end').onclick=()=>{pause();seek(1)}
if(target)for(const [id,key] of [['low','min'],['high','max']]){
  el(id).onclick=()=>{
    if(panel.locked('v0'))return
    panel.set('v0',flight.speeds[key],scene)
    update()
    seek(1)
  }
}
el('save').onclick=()=>{
  const link=document.createElement('a')
  link.download='平抛变式.json'
  link.href=URL.createObjectURL(new Blob([JSON.stringify(scene,null,2)+'\n'],{type:'application/json'}))
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}
function reset(){
  panel.reset()
  update()
}
el('reset').onclick=reset
reset()
