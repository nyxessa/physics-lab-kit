import {checkRatios} from './similarity.js'
export const sources={given:'题给',diagram:'图读',demo:'演示尺度',variant:'变式',ratio:'题给比值',formula:'题设关系'}
export class KitError extends Error {
  constructor(code,path,hint){
    super(hint)
    this.detail={code,path,hint}
  }
}

export function fields(value,path,required,optional=[]){
  if(!value||typeof value!=='object'||Array.isArray(value))
    throw new KitError('OBJECT_REQUIRED',path,'请提供 JSON 对象')
  for(const key of required)if(!Object.hasOwn(value,key))
    throw new KitError('MISSING_FIELD',path+'.'+key,'请补充该字段，使用 models 核对单位与来源')
  for(const key of Object.keys(value))if(!required.includes(key)&&!optional.includes(key))
    throw new KitError('UNKNOWN_FIELD',path+'.'+key,'只接受 '+[...required,...optional].join('、')+'。请核对所选模型能否表达全部条件。')
}


export function verifyScene(scene,spec){
  const keys=Object.keys(spec.parameters)
  fields(scene,'$',['format','version','model','title','parameters','sources'],['ratios','relations','variables','displayUnits','independent'])
  if(scene.format!=='physics-lab-kit.scene'||scene.version!==1||scene.model!==spec.model)
    throw new KitError('INVALID_FORMAT','$','请使用 '+spec.model+' 场景 v1')
  if(typeof scene.title!=='string'||!scene.title.trim())throw new KitError('INVALID_TITLE','$.title','请填写标题')
  fields(scene.parameters,'$.parameters',keys)
  fields(scene.sources,'$.sources',keys)
  checkRatios(scene)
  for(const key of keys){
    const {min,max,choices,label,unit}=spec.parameters[key],n=scene.parameters[key]
    if(choices?!Object.hasOwn(choices,n)||typeof n!=='string':!Number.isFinite(n)||n<min||n>max)
      throw new KitError('INVALID_PARAMETER','$.parameters.'+key,label+' 请填写 '+(choices?Object.keys(choices).join(' 或 '):min+' 至 '+max+' '+unit))
    const source=scene.sources[key]
    if(typeof source!=='string'||!Object.hasOwn(sources,source)||choices&&source==='demo')
      throw new KitError('INVALID_SOURCE','$.sources.'+key,'请按题设注明来源，碰撞类型必须明确')
  }
}

export function consistent(ok){
  if(!ok)throw new KitError('CHECK_FAILED','$','独立复核未通过，请检查单位、方向及数值尺度')
}

export const near=(x,y,scale=1)=>Number.isFinite(x)&&Number.isFinite(y)&&
  Math.abs(x-y)<=1e-10*Math.max(scale,Math.abs(x),Math.abs(y))
