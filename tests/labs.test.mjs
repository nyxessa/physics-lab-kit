import {test} from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
const {outputFiles}=await build({entryPoints:['src/single/assignment.js'],bundle:true,format:'esm',write:false})
const {labs,fromTask,changeScene}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'))
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-9, x+' ≠ '+y)
const solve=task=>{
  const scene=fromTask(task)
  return labs.get(scene.model).solve(scene)
}
const ramp={model:'double-ramp',h:'180 cm',m:'500 g',g:'10 m/s²',k:1}
const beam={model:'field-transfer',m:'2 mg',q:'+2 μC',v0:'4 m/s',E:'3 V/m',B:'2000 mT',L:'4 m',D:'5 m'}

test('双斜轨 | 同处再碰，过程不同，独立核算时间与冲量',()=>{
  for(const [k,end,u,w,J,climbed] of [[1,4.5,0,6,3,false],[3,3.9,-3,3,4.5,true]]){
    const r=solve({...ramp,k})
    near(r.firstTime,1.5); near(r.secondTime,end); near(r.secondX,0)
    near(r.impulse,J); near(r.afterFirst[0],u); near(r.afterFirst[1],w)
    near(r.beforeSecond[0],-u); near(r.beforeSecond[1],-w)
    assert.deepEqual(r.climbed,[climbed,true])
    assert.equal(r.qualifies,!climbed)
    near(solve({...ramp,k,g:'2.5 m/s²'}).secondTime,2*end)
    near(r.sample(0)[0].x,-5.4)
  }
})
test('双斜轨 | 三个边界归属及两侧，符号量变式继承来源',()=>{
  solve(ramp).criticalRatios.forEach((k,i)=>{
    const r=solve({...ramp,k})
    assert.ok(r.qualifies)
    near(r.secondX,[1.8,-1.8,1.8][i])
    assert.equal(solve({...ramp,k:k-.00001}).qualifies,i===1)
    assert.equal(solve({...ramp,k:k+.00001}).qualifies,i!==1)
  })
  const base=fromTask({...ramp,symbolic:true,h:'h',k:'k'})
  const changed=changeScene(base,'--set','k','24')
  assert.equal(changed.sources.k,'demo')
  assert.equal(base.parameters.k,1)
  assert.ok(labs.get(base.model).solve(changed).qualifies)
})
test('分区场 | 先偏转再绕大弧返回，第二次电场做功与离开速度',()=>{
  const r=solve(beam)
  near(r.entry.y,1.5);near(r.entry.vy,3);near(r.limit,4);near(r.R,2.5)
  near(r.center.x,5.5);near(r.center.y,-.5)
  near(r.t2,1+Math.PI/2+Math.atan(.75))
  near(r.exit.y,-2.5);near(r.exit.vx,-4);near(r.exit.vy,3)
  near(r.end,r.t2+1);near(r.final.y,2);near(r.final.vy,6)
  assert.equal(r.events.length,4)
  const [a,b,c]=r.paths()
  for(const [left,right] of [[a,b],[b,c]])for(const key of ['t','x','y','vx','vy'])near(left.at(-1)[key],right[0][key])
  for(const p of b)near(Math.hypot(p.vx,p.vy),5)
})
test('分区场 | 相切计入，第一交点、微小差别与反向',()=>{
  const at=D=>solve({...beam,D:D+' m'})
  const t=at(4)
  assert.ok(t.screen&&t.tangent)
  near(t.final.vx,0);near(t.final.vy,-5);near(t.final.y,-.5);near(t.end,1+Math.atan(2))
  const hit=at(3)
  near(hit.final.x,7);near(hit.final.y,1.5);near(hit.final.vx,4);near(hit.final.vy,-3)
  near(hit.end,1+Math.atan(.75))
  assert.ok(at(3.99999999).screen&&!at(3.99999999).tangent&&!at(4.00000001).screen)
  const reverse=solve({...beam,B:'-2 T'})
  near(reverse.limit,1);near(reverse.final.y,10)
  const mirror=solve({...beam,q:'-2e-6 C'})
  near(mirror.limit,4);near(mirror.final.y,-2);near(mirror.final.vy,-6)
  const straight=solve({...beam,E:'0 N/C'})
  near(straight.limit,2);near(straight.end,2+Math.PI/2)
})
test('一维碰撞 | 相向、粘连与无法追上',()=>{
  const task={model:'collision-1d',m1:'2 kg',m2:'1000 g',v1:'7.2 km/h',v2:'-1 m/s',d:'600 cm',kind:'elastic'}
  const r=solve(task)
  near(r.time,2);near(r.x,4);near(r.after.v1,0);near(r.after.v2,3);near(r.loss,0)
  const s=solve({...task,kind:'stick'})
  near(s.after.v1,1);near(s.after.v2,1);near(s.loss,3)
  assert.equal(solve({...task,v1:'-2 m/s'}).after,null)
  assert.equal(solve({...task,v2:'2 m/s'}).time,null)
})
test('直流 | 等功率两支与峰值、理想电源',()=>{
  const task={model:'dc-load',E:'12 V',r:'3 Ω',R:{diagram:'9 Ω'}}
  const r=solve(task)
  assert.equal(fromTask(task).sources.R,'diagram')
  near(r.I,1);near(r.P,9);near(r.otherR,1);near(r.maxPower,12)
  near(solve({...task,R:'1 Ω'}).P,9)
  assert.equal(solve({...task,R:'3 Ω'}).otherR,null)
  assert.equal(solve({...task,r:'0 Ω'}).maxPower,null)
})
test('拒绝缺条件、无效方向、错误单位与额外自由度',()=>{
  for(const [task,code] of [[{...beam,B:'0 T'},'INVALID_FIELD'],[{...beam,E:'3 V'},'INVALID_UNIT'],
    [{...beam,q:'0 C'},'INVALID_FIELD'],[{...ramp,k:0},'INVALID_PARAMETER'],
    [{...ramp,angle:45},'UNKNOWN_FIELD'],[{...beam,vy:'0 m/s'},'UNKNOWN_FIELD'],
    [{...ramp,model:'multi'},'UNSUPPORTED_MODEL'],[{model:'field-transfer'},'MISSING_FIELD']])
    assert.throws(()=>solve(task),e=>e.detail.code===code)
})

test('无量纲 | 电磁场三比值与粒子符号，换尺度后保持同轨迹',()=>{
  const task={model:'field-transfer',symbolic:true,m:'m',q:'q',v0:'v0',L:'L',E:{ratio:1.875},B:{ratio:2},D:{ratio:2.25}}
  const scene=fromTask(task),solveField=labs.get(task.model).solve
  const initial=solveField(scene)
  assert.equal(scene.sources.E,'ratio')
  near(initial.limit,2);near(initial.final.vy,3.75)
  const scaled=changeScene(scene,'--scale','L','4')
  const r=solveField(scaled)
  near(r.limit,8);near(r.end,initial.end*4);near(r.final.y,initial.final.y*4)
  near(scaled.parameters.B,.5);near(scaled.parameters.E,1.875/4)
  assert.equal(solveField(changeScene(scene,'--ratio','D','2')).tangent,true)
  near(solve({...task,q:'-q'}).final.y,-initial.final.y)
  scaled.parameters.D=4
  assert.throws(()=>solveField(scaled),e=>e.detail.code==='INVALID_RATIO')
})
test('无量纲 | 图读内阻与题给倍数联动、同尺度下的碰撞',()=>{
  const base=fromTask({model:'dc-load',E:'12 V',r:{diagram:'2 Ω'},R:{ratio:3}})
  assert.deepEqual(base.sources,{E:'given',r:'diagram',R:'ratio'})
  const s=changeScene(base,'--set','r','4 Ω')
  near(s.parameters.R,12)
  near(labs.get(s.model).solve(s).P,6.75)
  assert.throws(()=>changeScene(base,'--set','R','5 Ω'))
  const result=solve({model:'collision-1d',symbolic:true,m1:'m1',m2:{ratio:3},d:'d',v1:'v1',v2:'0 m/s',kind:'stick'})
  near(result.after.v1,.25);near(result.loss,.375)
})
test('无量纲 | 拒绝错用的比例和空标尺',()=>{
  for(const t of [{...beam,v0:{ratio:2}},{...beam,q:{ratio:3}},{...beam,E:{ratio:'1'}},
    {model:'dc-load',E:'10 V',r:'0 Ω',R:{ratio:2}}])assert.throws(()=>solve(t),e=>!!e.detail)
})

const algebraTask={model:'collision-1d',variables:{n:2},m1:'1 kg',m2:{expr:'n*m1'},v1:'4 m/s',v2:{eq:'m1*v1+m2*v2=0'},d:'6 m',kind:'stick'}
test('代数 | 从动量约束求解速度，链式更新、重开和防止直接覆盖',()=>{
  const base=fromTask(algebraTask)
  const lab=labs.get(base.model)
  near(lab.solve(base).loss,12)
  const changed=changeScene(base,'--set','n','4')
  const bounded=fromTask({...algebraTask,variables:{n:{value:2,min:1,max:4}}})
  assert.throws(()=>changeScene(bounded,'--set','n','.5'),e=>e.detail.code==='VARIABLE_RANGE')
  near(changed.parameters.m2,4);near(changed.parameters.v2,-1)
  near(lab.solve(JSON.parse(JSON.stringify(changed))).time,1.2)
  assert.equal(changed.variables.n.source,'variant')
  near(base.parameters.v2,-2)
  assert.throws(()=>changeScene(base,'--set','v2','8 m/s'),e=>e.detail.code==='DEPENDENT_PARAMETER')
  changed.parameters.v2=1
  assert.throws(()=>lab.solve(changed),e=>e.detail.code==='STALE_RELATION')
})
test('代数 | 一次项合并、分母移项、量纲化辅助变量和显式选根',()=>{
  const circuit={model:'dc-load',E:'12 V',r:'2 Ω',variables:{I:'2 A'},R:{eq:'I=E/(r+R)'}}
  const base=fromTask(circuit)
  near(base.parameters.R,4)
  near(changeScene(base,'--set','I','1 A').parameters.R,10)
  near(solve({...circuit,variables:{n:3},R:{eq:'R+r=n*R'}}).I,4)
  const input={...algebraTask,v2:{eq:'v2^2=v1^2*m1/m2',branch:'negative'}}
  near(fromTask(input).parameters.v2,-Math.sqrt(8))
  near(fromTask({...input,v2:{...input.v2,branch:'positive'}}).parameters.v2,Math.sqrt(8))
  near(fromTask({...input,v2:{expr:'-abs(v1)/sqrt(n)'}}).parameters.v2,-Math.sqrt(8))
})
test('代数 | 公式与比例按依赖次序求值，环及不一致的来源被拒绝',()=>{
  const t={...beam,L:{expr:'v0*t'},variables:{t:'2 s'},D:{ratio:2},E:{eq:'q*E*L=m*v0^2'}}
  const s=changeScene(fromTask(t),'--set','t','1 s')
  near(s.parameters.L,4);near(s.parameters.D,8);near(s.parameters.E,4)
  assert.throws(()=>fromTask({...beam,L:{expr:'D*2'},D:{ratio:.5}}),e=>e.detail.code==='CYCLIC_RELATION')
  s.sources.E='given'
  assert.throws(()=>labs.get(s.model).solve(s),e=>e.detail.code==='INVALID_SOURCE')
})
test('代数 | 拒绝歧义、越界、量纲错误、外部表达式和未定义变量',()=>{
  for(const [rule,code] of [
    [{expr:'v1+m1'},'DIMENSION_MISMATCH'],[{expr:'v1^2'},'DIMENSION_MISMATCH'],
    [{eq:'m1=v2'},'DIMENSION_MISMATCH'],[{eq:'v2^2=v1^2'},'AMBIGUOUS_EQUATION'],
    [{eq:'v2=v2'},'ALGEBRA_DOMAIN'],[{expr:'sqrt(-1)*v1'},'ALGEBRA_DOMAIN'],
    [{expr:'v1/(n-2)'},'ALGEBRA_DOMAIN'],[{expr:'v1+missing'},'UNKNOWN_VARIABLE'],
    [{expr:'globalThis.test()'},'INVALID_EXPRESSION'],[{expr:'2v1'},'INVALID_EXPRESSION'],
    [{expr:'v2+v1'},'CYCLIC_RELATION'],[{expr:'v1'.repeat(200)},'INVALID_EXPRESSION']
  ])assert.throws(()=>solve({...algebraTask,v2:rule}),e=>e.detail?.code===code,JSON.stringify(rule))
})

test('实验条件 | 显示单位与计算分离，限制错误单位、标签及伪独立状态',()=>{
  const s=fromTask(beam)
  assert.deepEqual(s.displayUnits,{m:'mg',q:'μC',E:'V/m',B:'mT'})
  assert.equal(s.parameters.q,2e-6)
  const lab=labs.get(s.model)
  assert.throws(()=>lab.solve({...s,displayUnits:{q:'kg'}}),e=>e.detail.code==='INVALID_UNIT')
  assert.throws(()=>lab.solve({...s,independent:true,ratios:{D:1}}),e=>e.detail.code==='INVALID_SOURCE')
  const task={...ramp,k:{expr:'1+2*weight'},variables:{weight:{label:'单块配重与甲的质量比',value:1}}}
  assert.equal(fromTask(task).variables.weight.label,task.variables.weight.label)
  task.variables.weight.label='n'
  assert.throws(()=>fromTask(task),e=>e.detail.code==='INVALID_VARIABLE')
})
