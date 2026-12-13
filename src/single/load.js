import {CircuitModel} from '../../vendor/physical-modelvis/src/models/circuit.ts'
import {consistent,near,verifyScene} from './shared.js'
import {fmt} from './explanation.js'

const circuit=new CircuitModel()
export const spec={
  model:'dc-load',title:'闭合电路 · 最大输出功率',subject:'电学　/　闭合电路',
  scope:'稳恒直流，电源电动势 E 和内阻 r 恒定，外电路为单个可调纯电阻 R。忽略导线电阻。',
  parameters:{
    E:{label:'电动势 E',unit:'V',min:0.1,max:50},
    r:{label:'电源内阻 r',unit:'Ω',min:0,max:10},
    R:{label:'负载电阻 R',unit:'Ω',min:0.1,max:1e5}
  },
  example:{model:'dc-load',E:'6 V',r:'2 Ω',R:'4 Ω'},
  operation:'调节外阻，比较电流、输出功率和效率。内阻大于零时，可比较功率相同的两组外阻。'
}
export function solve(scene){
  verifyScene(scene,spec)
  const {E,r,R}=scene.parameters
  // 上游基类要求一个 body，电路求解器仅读取 circuit 约束。
  const {current:I,terminalVoltage:U,outputPower:P,efficiency}=circuit.solve({
    id:'load',model:'circuit',bodies:[{id:'source',mass:{value:1,unit:'kg'},position:{x:0,y:0},velocity:{x:0,y:0}}],
    constraints:{circuit:{emf:E,internalResistance:r,resistors:[{connection:'series',resistance:R}]}},
    timeConfig:{duration:1,sampleCount:2}
  }).diagnostics.maxValues
  // 上游峰值来自离散扫描，临界条件用解析式。
  const maxPower=r>0?E*E/(4*r):null
  const otherR=r>0&&R!==r?r*r/R:null
  consistent(near(I*R,U)&&near(U+I*r,E)&&near(P,U*I)&&near(E*I,P+I*I*r)&&near(100*efficiency,100*U/E)
    &&(r===0||P<=maxPower*(1+1e-12))&&(otherR===null||near(P,E*E*otherR/(otherR+r)**2)))
  return {I,U,P,efficiency,internalPower:I*I*r,maxPower,otherR}
}

export function describe(scene,result){
  const {r,R}=scene.parameters
  const {I,U,P,efficiency,maxPower,otherR}=result
  const formulas=['I = E/(R+r)，U = IR，P = UI = E²R/(R+r)²，η = R/(R+r)。']
  let answer='电流 '+fmt(I)+' A，路端电压 '+fmt(U)+' V，输出功率 '+fmt(P)+' W，效率 '+fmt(100*efficiency)+'%。'
  if(r>0){
    formulas.push('r > 0 时，由 (R+r)² ≥ 4Rr 得 P ≤ E²/(4r)，等号只在 R = r 成立。R < r 时随 R 增大而增功，R > r 时相反。两不同外阻等功率时 R₁R₂ = r²。')
    answer+='在全部正外阻中，R = r = '+fmt(r)+' Ω 时功率最大，为 '+fmt(maxPower)+' W。'
    if(otherR!==null)answer+='另一等功率外阻为 '+fmt(otherR)+' Ω。'
    if(R===r)answer+='当前恰在峰值，效率 50%。'
  }else{
    formulas.push('r = 0 时，P = E²/R 随正外阻增大而减小。')
    answer+='理想电源在 R > 0 时没有有限最大输出功率。'
  }
  return {answer,formulas}
}
