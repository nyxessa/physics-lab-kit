import {fmt} from './explanation.js'

// 同一段播放共用速度标尺。箭头的端点与真实速度成正比，低速时同步缩小箭头头部。
export function vector(x,y,dx,dy,color){
  const length=Math.hypot(dx,dy)
  if(length<1e-7)return '<circle class="velocity zero" cx="'+x+'" cy="'+y+'" r="5" fill="none" stroke="'+color+'" stroke-width="3"/>'
  const head=Math.min(16,length*.45),w=head*.48
  return `<g class="velocity" data-length="${length}" transform="translate(${x} ${y}) rotate(${Math.atan2(dy,dx)*180/Math.PI})">
    <path d="M0 0 H${length-head*.8}" stroke="#0d3232" stroke-width="9"/>
    <path d="M0 0 H${length-head*.8}" stroke="${color}" stroke-width="5"/>
    <path d="M${length} 0 l${-head} ${-w} v${2*w} Z" fill="${color}" stroke="#103938" stroke-width="1.3"/></g>`
}

export function meters(data,max,u,signed=true){
  const html=data.map(([name,v,c])=>{
    const fraction=Math.min(1,Math.abs(v)/max)
    const width=(signed?50:100)*fraction
    const left=signed?50-(v<0?width:0):0
    return `<div class="meter"><em style="color:${c}">${name}</em><span class="${signed?'signed':''}"><i style="left:${left}%;width:${width}%;background:${c}"></i></span><b>${fmt(v/u.v)} ${u.vs}</b></div>`
  })
  document.getElementById('meters').innerHTML=html.join('')
}
