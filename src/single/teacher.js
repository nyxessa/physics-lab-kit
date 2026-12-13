import {parameters,sources,solveScene,KitError} from './scene.js'
import {fmt,interval,explain} from './explanation.js'
import {basis,describeValue,container} from './similarity.js'

// 用规范化 SI 数值的十进制形式交叉相乘，判定不依赖开方、采样或显示精度。
function product(numbers){
  let digits=1n,exp=0
  for(const x of numbers){
    const [mantissa,power='0']=String(x).split('e')
    const [whole,frac='']=mantissa.split('.')
    digits*=BigInt(whole+frac)
    exp+=Number(power)-frac.length
  }
  return {digits,exp}
}
function compareProducts(left,right){
  const a=product(left),b=product(right)
  const exponent=Math.min(a.exp,b.exp)
  const diff=a.digits*10n**BigInt(a.exp-exponent)-b.digits*10n**BigInt(b.exp-exponent)
  return diff>0n?1:diff<0n?-1:0
}

export function crossCheck({parameters:{H,v0,g},target},r){
  const near=(x,y)=>Number.isFinite(x)&&Number.isFinite(y)&&Math.abs(x-y)<=1e-12*Math.max(Math.abs(x),Math.abs(y))
  const T=Math.sqrt(2*H/g)
  let ok=near(T,r.T)&&near(v0*T,r.X)
  if(!target)ok=ok&&r.speeds===null&&r.hit===null
  else{
    const {a,b,includeA,includeB}=target
    const left=compareProducts([2,H,v0,v0],[g,a,a])
    const right=compareProducts([2,H,v0,v0],[g,b,b])
    const hit=(left>0||left===0&&includeA)&&(right<0||right===0&&includeB)
    const position=left<0?'before':right>0?'after':left===0||right===0?'boundary':'inside'
    const kind=a!==b?'interval':includeA&&includeB?'single':'empty'
    const s=r.speeds
    ok=ok&&r.hit===hit&&r.position===position&&s?.kind===kind&&s.includeMin===includeA&&s.includeMax===includeB&&
      near(a/T,s.min)&&near(b/T,s.max)
  }
  if(!ok)throw new KitError('CHECK_FAILED','$','计算与独立复核不一致，请检查原始精度与端点条件，保留原数值并交由教师核实。')
}

function answers(scene,flight){
  const {time,range,reason,speed,condition}=explain(scene,flight)
  const demo=Object.values(scene.sources).includes('demo')
  const lines=[]
  if(demo)lines.push('一般关系为 T = √(2H/g)，X = v₀T'+(condition?'，'+condition:'')+'。按当前无量纲系数演示，V = H/T。')
  lines.push('飞行时间 '+time+'，水平射程 '+range+'。')
  if(scene.target)lines.push(reason+(flight.hit?'命中。':'未命中。')+(speed==='无解'?'':'命中速率为 '+speed+'。'))
  return lines.join('')
}

function comparison(base,scene,key){
  const old=solveScene(base)
  crossCheck(base,old)
  if(Object.hasOwn(scene.variables??{},key)){
    const v=scene.variables[key]
    return '原场景　'+answers(base,old)+'\n调整 '+key+'，从 '+base.variables[key].value+' 改为 '+v.value+' '+v.unit+'，按题设关系联动。'
  }
  const x=container(base,key)[key],y=container(scene,key)[key]
  const {label,unit}=parameters[key]??{label:key,unit:'m'}
  const desc=scene.sources[key]==='demo'&&!basis(scene).defs[key]?'倍率 '+fmt(y/x):
    '从 '+describeValue(base,key,x+' '+unit)+' 改为 '+describeValue(scene,key,y+' '+unit)
  const lines=['原场景　'+answers(base,old),'本次调整'+label+'，'+desc+'。']
  if(scene.relations)return lines.concat('其余关联量按题设关系重新计算。').join('\n')
  if(key==='H'){
    const k=y/x
    if(scene.ratios){
      lines.push('高度比 k = '+fmt(k)+'，T 乘 √k。题给比值保持不变，关联量按定义联动。')
      return lines.join('\n')
    }
    const scale=scene.target&&old.speeds.kind!=='empty'?'，命中速率两界除以 √k':''
    lines.push('高度比 k = '+fmt(k)+'，T 和 X 乘 √k'+scale+'。')
    if(k===4)lines.push('即 T′ = 2T，X′ = 2X'+(scale?'，命中速率两界减半':'')+'。')
  }
  return lines.join('\n')
}

export function prepare(scene,base,key,task){
  const flight=solveScene(scene)
  crossCheck(scene,flight)
  const {T,X,hit,speeds}=flight
  const {target,parameters:p}=scene
  function condition(k,label,value,unit){
    const original=(k==='a'||k==='b')?task?.target[k]:task?.[k]
    const input=typeof original==='object'?original.diagram:original
    const quantity=describeValue(scene,k,value+' '+unit)
    const from=input&&input!==quantity&&input!==k?input+' → ':''
    const relative=['demo','formula'].includes(scene.sources[k])||Object.hasOwn(scene.ratios??{},k)
    return label+(relative?'　':' = ')+from+quantity+'（'+sources[scene.sources[k]]+'）'
  }
  const conditions=Object.keys(parameters).map(k=>condition(k,parameters[k].label,p[k],parameters[k].unit))
  const derivation=['竖直方向落下 H = gT²/2，取正根 T = √(2H/g)。','水平方向匀速，首次触地时 X = v₀T。']
  const u=basis(scene)
  if(u.active)derivation.push(u.intro)
  if(target){
    const {a,b,includeA,includeB}=target
    conditions.push(condition('a','近端 a',a,'m'),condition('b','远端 b',b,'m'),
      '目标 '+interval(a/u.x,b/u.x,includeA,includeB)+' '+u.xs+'，近端'+(includeA?'计入':'排除')+'，远端'+(includeB?'计入':'排除'))
    derivation.push('因 T > 0，目标区间两界同除以 T，端点开闭性不变。'+explain(scene,flight).condition+'。')
  }
  const answer=answers(scene,flight)
  const change=base?comparison(base,scene,key):''
  const lines=[scene.title,'','条件与来源',...conditions,'','推导',...derivation,'','结论',answer]
  if(change)lines.push('','与改动前比较',change)
  lines.push('','课堂操作',target?'点「试左端」「试右端」比较端点判定，再点「复位」。':'点「首触地」读出时间和水平位移，再点「复位」。',
    '按质点平抛、重力恒定、忽略空气阻力、水平地面处理。','')
  return {result:{T,X,hit,speeds},answer,change,formulas:derivation,notes:lines.join('\n')}
}
