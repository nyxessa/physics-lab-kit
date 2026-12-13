import {landing} from './landing.js'
import {checkRatios} from './similarity.js'

const format='physics-lab-kit.scene'
const version=1
const model='horizontal-projectile'
const scope='只支持水平抛出、恒定重力、水平地面和无阻力的质点运动，首次触地即止。不支持斜抛、阻力或落地后的碰撞。'
import {fields,KitError,sources} from './shared.js'
export {fields,KitError,sources}
export const parameters={
  H:{label:'高度 H',unit:'m',exclusiveMin:true,min:0},
  v0:{label:'水平速率 v₀',unit:'m/s',exclusiveMin:false,min:0},
  g:{label:'重力加速度 g',unit:'m/s²',exclusiveMin:true,min:0}
}
const ends={
  a:{label:'左端 a',unit:'m',min:0},
  b:{label:'右端 b',unit:'m',min:0}
}
export const catalog={
  format,version,models:[{model,scope,parameters,
    target:{optional:true,...ends,includeA:'boolean',includeB:'boolean',constraint:'0 ≤ a ≤ b，两个布尔值分别指定是否计入端点'},
    sources,required:['format','version','model','title','parameters','sources'],
    derived:{T:'√(2H/g) (s)',X:'v0·T (m)',speeds:'a/T 至 b/T (m/s)，继承目标开闭性',hit:'是否命中，未设目标时与 speeds 均为 null'},
    instructions:'标题为非空纯文本。sources 必须为每个独立量标注来源。T、X 与可行速率由模型计算。'
  }]
}

function quantities(values,path,spec){
  for(const [key,{exclusiveMin,unit}] of Object.entries(spec)){
    const n=values[key]
    if(!Number.isFinite(n)||n<0||(exclusiveMin&&n===0))
      throw new KitError('INVALID_NUMBER',path+'.'+key,`请输入${exclusiveMin?'正':'非负'}有限数，单位 ${unit}`)
  }
}

export function solveScene(scene){
  if(scene?.format!==format)throw new KitError('INVALID_FORMAT','$.format','请使用 '+format+'，不接受五页播放器存档')
  if(scene.version!==version)throw new KitError('UNSUPPORTED_VERSION','$.version','仅支持场景版本 1')
  if(scene.model!==model)throw new KitError('UNSUPPORTED_MODEL','$.model',model+' '+scope)
  fields(scene,'$',catalog.models[0].required,['target','ratios','relations','variables','displayUnits','independent'])
  if(typeof scene.title!=='string'||!scene.title.trim())throw new KitError('INVALID_TITLE','$.title','请填写非空标题')
  const keys=Object.keys(parameters)
  fields(scene.parameters,'$.parameters',keys)
  quantities(scene.parameters,'$.parameters',parameters)
  const {target}=scene
  if(target!==undefined){
    fields(target,'$.target',['a','b','includeA','includeB'])
    quantities(target,'$.target',ends)
    if(target.b<target.a)throw new KitError('INVALID_INTERVAL','$.target.b','右端 b 必须大于或等于左端 a')
    for(const key of ['includeA','includeB'])if(typeof target[key]!=='boolean')
      throw new KitError('BOOLEAN_REQUIRED','$.target.'+key,'请用 true 或 false 明确是否计入端点')
    keys.push('a','b')
  }
  fields(scene.sources,'$.sources',keys)
  checkRatios(scene)
  for(const key of keys)if(typeof scene.sources[key]!=='string'||!Object.hasOwn(sources,scene.sources[key]))
    throw new KitError('INVALID_SOURCE','$.sources.'+key,'请标明来源 given、diagram、demo 或 variant')
  try{
    return landing(scene.parameters,target)
  }catch(error){
    if(error instanceof RangeError)throw new KitError('NUMERIC_RANGE','$',error.message)
    throw error
  }
}
