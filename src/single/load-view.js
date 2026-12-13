import {el,show,paint,mint,gold,soft,label,dot,line,poly,arrow} from './lab-player.js'
import {fmt} from './explanation.js'

export function view({r,E,R},s,preset,change,u){
  const ref=u.active?r||R:1
  const powerUnit=u.active?E**2/ref:1
  const unit=u.active?(r?' r':' R'):' Ω'
  for(const [name,v] of [['半内阻',r/2],['最大功率',r],['两倍内阻',2*r],['另一等功率点',s.otherR]])
    preset(name,'R',v,v===null||v<.1||v>1e5)
  const power=x=>E*E*x/(x+r)**2
  const peak=Math.max(.1,r)
  const high=Math.min(1e5,Math.max(10,10*r,2*R))
  const X=x=>74+550*Math.log(x/.1)/Math.log(high/.1)
  const Y=p=>357-135*p/power(peak)
  const pts=Array.from({length:321},(_,i)=>.1*(high/.1)**(i/320))
  const box=(x,text,c)=>`<rect x="${x-44}" y="99" width="88" height="32" fill="#153c3b" stroke="${c}" stroke-width="3"/>`+label(x,121,text,c)
  const graph=poly([[140,34],[556,34],[556,115],[140,115],[140,34]],soft,3)+
    box(330,'R',gold)+box(452,'r',mint)+line(275,16,275,53,'white',5)+line(292,24,292,45,'white',5)+
    line(281,34,288,34,'#153c3b',7)+label(253,22,'+')+label(311,22,'−')+label(282,78,u.active?'E':fmt(E)+' V')+
    arrow(180,115,65,0,gold)+label(211,99,'I',gold)+label(330,158,fmt(R/ref)+unit,gold)+label(452,158,fmt(r/ref)+unit,mint)+
    label(64,199,u.active?(r?'Pr/E²':'PR₀/E²'):'输出功率 P / W',soft,'start')+label(624,199,u.fixedR?'外阻由题设关系确定':'点击曲线调节外阻',soft,'end')+
    line(74,213,74,357)+line(74,357,630,357)+label(64,228,fmt(power(peak)/powerUnit),soft,'end')+
    poly(pts.map(v=>[X(v),Y(power(v))]),mint)+label(74,383,fmt(.1/ref),soft)+label(624,383,fmt(high/ref),soft)+label(350,404,u.active?(r?'R/r（对数刻度）':'R/R₀（对数刻度）'):'外阻 R / Ω（对数刻度）',soft)+
    (r>=.1?line(X(r),224,X(r),357,soft,1,'5 4')+dot(X(r),Y(power(r)),5,'white'):'')+
    line(X(R),357,X(R),Y(s.P),gold,2)+dot(X(R),Y(s.P),8,gold)
  el('plot').onclick=e=>{
    const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(el('plot').getScreenCTM().inverse())
    if(p.x>=74&&p.x<=624&&p.y>=210&&p.y<=360)
      change('R',Number((.1*(high/.1)**((p.x-74)/550)).toPrecision(5)))
  }
  show('clock','η = '+fmt(s.efficiency*100)+'%')
  return {duration:0,draw(){
    paint(graph,r===0?'理想电源':R===r?'输出功率最大':R<r?'R < r　功率随 R 增大':'R > r　功率随 R 减小',
      u.active?(r?'R/r = '+fmt(R/r)+'　U/E = '+fmt(s.U/E)+'　Pr/E² = '+fmt(s.P/powerUnit):'U = E　I = E/R　P = E²/R'):'I = '+fmt(s.I)+' A　U = '+fmt(s.U)+' V　P = '+fmt(s.P)+' W')
  }}
}
