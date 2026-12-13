// 保持场景与程序分离。非执行脚本中的 JSON 不能闭合 script，替换回调保留 $& 等原文。
export function render(template,scene){
  const data=JSON.stringify(scene).replaceAll('<','\\u003c')
  return template.replace('__SCENE__',()=>data)
}
