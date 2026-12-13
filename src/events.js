// 所有候选时刻必须相对于同一个起点，Infinity 表示当前没有候选。
// 同一精度内的事件成批交给调用者，由对应物理模型决定处理顺序。
export function nextBatch(times,tolerance=1e-12){
  const time=Math.min(...times)
  if(!Number.isFinite(time))return null
  const due=times.map(t=>t-time<=tolerance)
  return {time,due}
}

// 在已知单调的区间内找函数从负到正的零点，含端点。
export function risingRoot(offset,start,end,tolerance=1e-12){
  if(end<start || !(tolerance>0))throw new RangeError('无效区间或容差')
  const left=offset(start),right=offset(end)
  if(left===0)return start
  if(right===0)return end
  if(!(left<0 && right>0))return null
  while(end-start>tolerance){
    const mid=(start+end)/2
    if(mid===start||mid===end)break
    const value=offset(mid)
    if(value===0)return mid
    if(value>0)end=mid
    else start=mid
  }
  return (start+end)/2
}
