import {test} from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'

const {outputFiles}=await build({entryPoints:['src/single/landing.js'],bundle:true,format:'esm',write:false})
const {landing}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'))
const params={H:20,v0:6,g:10}
const zone={a:10,b:14,includeA:true,includeB:true}
const solve=(changes={},target=zone)=>landing({...params,...changes},target)
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-10,`${x} ≠ ${y}`)

test('平抛 | 首触地截断，轨迹与独立分运动方程一致',()=>{
  const {T,X,hit,speeds,sample}=solve()
  assert.deepEqual([T,X,hit],[2,12,true])
  assert.deepEqual(speeds,{min:5,max:7,includeMin:true,includeMax:true,kind:'interval'})
  for(let i=-1;i<=102;i++){
    const t=Math.max(0,Math.min(T,i/50)),p=sample(i/50)
    near(p.x,6*t);near(p.y,20-5*t*t)
    near(p.vx,6);near(p.vy,-10*t)
    assert.ok(p.y>=0)
  }
  const vertical=landing({...params,v0:0})
  assert.deepEqual([vertical.X,vertical.hit,vertical.speeds],[0,null,null])
})

test('平抛 | 两端独立开闭，端点两侧不按显示精度取整',()=>{
  for(const includeA of [true,false])for(const includeB of [true,false]){
    const hit=v0=>solve({v0},{...zone,includeA,includeB}).hit
    assert.deepEqual([5-1e-10,5,5+1e-10,7-1e-10,7,7+1e-10].map(hit),
      [false,includeA,true,true,includeB,false])
    const point=solve({v0:5},{...zone,b:10,includeA,includeB})
    assert.equal(point.hit,includeA&&includeB)
    assert.equal(point.speeds.kind,point.hit?'single':'empty')
  }
  assert.ok(solve({v0:0},{...zone,a:0,b:0}).hit)
  const narrow={...zone,b:10.000000000000002,includeB:false}
  assert.ok(solve({v0:5},narrow).hit)
  assert.equal(solve({v0:narrow.b/2},narrow).hit,false)
})

test('平抛 | 减半高度与四倍高度，时间、射程和命中速率联动',()=>{
  const half=solve({H:10})
  near(half.T,Math.SQRT2);near(half.X,6*Math.SQRT2)
  assert.equal(half.hit,false)
  const base=solve({H:13,g:9.8}),scaled=solve({H:52,g:9.8})
  near(scaled.T/base.T,2);near(scaled.X/base.X,2)
  near(scaled.speeds.min/base.speeds.min,.5);near(scaled.speeds.max/base.speeds.max,.5)
  for(const v0 of [base.speeds.min,base.speeds.max])assert.ok(solve({H:13,g:9.8,v0}).hit)
})
