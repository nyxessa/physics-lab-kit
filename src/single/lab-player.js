import {controls} from './controls.js'
import {basis,symbolAnswer} from './similarity.js'
import {fmt} from './explanation.js'

export const el=id=>document.getElementById(id)
export const show=(id,value)=>{el(id).textContent=value}
export const mint='#60ecd2',gold='#ffcb73',soft='#9bbeb9'
export const line=(x,y,X,Y,color=soft,width=1,dash='')=>
  `<line x1="${x}" y1="${y}" x2="${X}" y2="${Y}" stroke="${color}" stroke-width="${width}" stroke-dasharray="${dash}"/>`
export const dot=(x,y,r,color)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`
export const label=(x,y,text,color='#eef8f5',anchor='middle')=>
  `<text x="${x}" y="${y}" fill="${color}" text-anchor="${anchor}">${text}</text>`
export const poly=(points,color,width=3,dash='')=>
  `<polyline points="${points.map(p=>p.join(',')).join(' ')}" stroke="${color}" stroke-width="${width}" stroke-dasharray="${dash}" fill="none" stroke-linejoin="round"/>`
export function arrow(x,y,vx,vy,color){
  const a=Math.atan2(vy,vx)
  if(Math.hypot(vx,vy)<1e-8)return dot(x,y,3,color)
  return line(x,y,x+vx,y+vy,color,3)+[-1,1].map(s=>line(x+vx,y+vy,x+vx-9*Math.cos(a+s*.48),y+vy-9*Math.sin(a+s*.48),color,3)).join('')
}
export function paint(svg,phase,readout){
  el('plot').innerHTML=svg
  show('phase',phase)
  show('readout',readout)
}

export function start({spec,solve,describe},view){
  const original=JSON.parse(el('scene').textContent)
  const panel=controls(original,spec.parameters,update)
  let unit
  let scene,display,frame=null,progress=0
  document.title=original.title
  show('title',original.title)
  show('subject',spec.subject)
  show('scope',spec.scope)
  show('operation',spec.operation)
  show('heading',basis(original).active?'推导结果 · 无量纲演示':'推导结果')
  function pause(){
    cancelAnimationFrame(frame)
    frame=null
    show('play','播放')
  }
  function seek(t){
    if(!display)return
    const {duration,draw}=display
    progress=duration?Math.max(0,Math.min(1,t/duration)):0
    el('time').value=progress*10000
    if(duration)show('clock','t = '+fmt(t/unit.t)+' '+unit.ts)
    draw(t)
    for(const button of el('events').children)
      button.classList.toggle('active',Math.abs(Number(button.value)-t)<=1e-10*duration)
  }
  function change(key,value){
    if(panel.locked(key))return
    panel.set(key,value,scene)
    update()
  }
  function preset(name,key,value,disabled=false){
    if(panel.locked(key))return
    const b=document.createElement('button')
    b.textContent=name
    b.disabled=disabled
    b.onclick=()=>change(key,value)
    el('presets').append(b)
  }
  function update(keep=false){
    pause()
    let result,next
    try{next=panel.read();result=solve(next)}
    catch(e){
      show('error',e.message+'。图和结论保留上次有效值。')
      el('save').disabled=el('play').disabled=true
      return
    }
    scene=next
    panel.refresh(scene)
    unit={...basis(original),defs:basis(scene).defs,reference:original.parameters}
    unit.fixedR=panel.locked('R')
    show('error','')
    el('save').disabled=el('play').disabled=false
    el('presets').replaceChildren()
    el('events').replaceChildren()
    el('plot').onclick=null
    const {answer,formulas}=describe(scene,result)
    show('summary',unit.active?'按当前无量纲系数演示。'+symbolAnswer(scene,result,original):answer)
    el('formulas').replaceChildren(...formulas.map(text=>{
      const p=document.createElement('p');p.textContent=text;return p
    }))
    display=view(scene.parameters,result,preset,change,unit)
    if(panel.locked('R'))el('plot').onclick=null
    show('operation',scene.independent?'独立探索已解除题设联动。':scene.relations?'拖动初值或题设条件，观察下方公式与结果如何联动。':spec.operation)
    el('motion').hidden=!display.duration
    for(const {t,label} of display.events??[]){
      const b=document.createElement('button'),stamp=document.createElement('small')
      stamp.textContent=fmt(t/unit.t)+' '+unit.ts
      b.value=t
      b.append(label,stamp)
      b.onclick=()=>{pause();seek(t)}
      el('events').append(b)
    }
    seek(keep?progress*display.duration:0)
  }
  el('play').onclick=()=>{
    if(frame!==null)return pause()
    if(progress===1)seek(0)
    const start=performance.now()-progress*9000
    function tick(now){
      seek(Math.max(0,Math.min(1,(now-start)/9000))*display.duration)
      if(progress===1)pause()
      else frame=requestAnimationFrame(tick)
    }
    show('play','暂停')
    frame=requestAnimationFrame(tick)
  }
  el('time').oninput=()=>{pause();seek(el('time').valueAsNumber/10000*display.duration)}
  el('start').onclick=()=>{pause();seek(0)}
  el('end').onclick=()=>{pause();seek(display.duration)}
  el('save').onclick=()=>{
    const link=document.createElement('a')
    link.download=spec.model+'.json'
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
}
