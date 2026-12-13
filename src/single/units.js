const distance={'m':1,'cm':100,'mm':1000,'米':1,'厘米':100,'毫米':1000}
const speed={'m/s':1,'km/h':3.6,'cm/s':100,'米/秒':1,'千米/时':3.6}
const mass={kg:1,g:1000,mg:1e6,千克:1,克:1000}
const resistance={Ω:1,ohm:1,欧姆:1,'kΩ':0.001}
export const units={H:distance,h:distance,a:distance,b:distance,d:distance,L:distance,D:distance,m:mass,
  q:{C:1,mC:1e3,'μC':1e6,'µC':1e6,uC:1e6,nC:1e9},B:{T:1,mT:1000},
  v0:speed,v1:speed,v2:speed,m1:mass,m2:mass,E:{V:1,mV:1000,伏:1},Ey:{'N/C':1,'V/m':1},r:resistance,R:resistance,
  g:{'m/s²':1,'m/s^2':1,'m/s2':1,'米/秒²':1}}
export const unitTable=(model,key)=>units[model==='field-transfer'&&key==='E'?'Ey':key]
