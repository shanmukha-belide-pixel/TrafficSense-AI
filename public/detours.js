import {algorithms,search,load,blocked,cost,key,junction,clamp} from './ai.js'

// Monitor the selected path rather than replacing the user's route on each tick.
export function inspectPath(g,from,to,path,weather,alg=6,limit=12,width=2){
 const solve=edges=>search(edges,from,to,alg,limit,width,weather)
 if(from===to)return null
 if(!path?.length||path[0]!==from||path.at(-1)!==to){
  const baseline=Object.fromEntries(Object.entries(g).map(([k,e])=>[k,{...e,load:0,extra:0,blocked:false,accident:false}]))
  path=solve(baseline).p
  if(!path.length)return {path:[],time:Infinity,unreachable:true}
 }
 let links=path.slice(1).map((n,i)=>g[key(path[i],n)])
 const closed=links.some(blocked),risk=links.filter(e=>blocked(e)||load(e)>=60).sort((a,b)=>Number(blocked(b))-Number(blocked(a))||load(b)-load(a))
 const time=closed?Infinity:links.reduce((n,e)=>n+cost(e,weather),0)
 if(!risk.length)return {path,time}
 const route=solve(g)
 if(!route.p.length)return {path,time,unreachable:true,hot:risk[0]}
 let choices=risk.map(e=>{
  let alt=solve({...g,[key(e.i,e.j)]:{...e,blocked:true}})
  return {alt,hot:e}
 }).filter(o=>o.alt.p.length).sort((a,b)=>a.alt.c-b.alt.c)
 let choice=choices[0]
 if(!choice)return {path,time,hot:risk[0]}
 return {path,time,hot:choice.hot,alternative:choice.alt,saving:time-choice.alt.c}
}
export const segmentName=e=>junction(e.i)+' – '+junction(e.j)
export function pathSummary(g,path,weather){
 if(!path?.length)return {cost:Infinity,dist:0,blocked:true,hot:[]}
 let total=0,dist=0,closed=false,hot=[]
 for(let i=1;i<path.length;i++){
  const e=g[key(path[i-1],path[i])]
  if(!e||blocked(e)){closed=true;if(e)hot.push(e);continue}
  if(load(e)>=60)hot.push(e)
  total+=cost(e,weather);dist+=e.length
 }
 return {cost:closed?Infinity:total,dist,blocked:closed,hot}
}
export function recommendBestRoute(g,from,to,selectedPath,weather,alg=6,limit=12,width=2){
 if(from===to)return null
 const suggested=search(g,from,to,alg,limit,width,weather)
 const optimal=alg===6?suggested:search(g,from,to,6,12,2,weather)
 const baselineEdges=Object.fromEntries(Object.entries(g).map(([k,e])=>[k,{...e,load:0,extra:0,blocked:false,accident:false}]))
 const validSelected=selectedPath?.length>=2&&selectedPath[0]===from&&selectedPath.at(-1)===to
 let initialPath=validSelected?selectedPath:search(baselineEdges,from,to,alg,limit,width,weather).p
 if(!initialPath.length)initialPath=search(baselineEdges,from,to,6,12,2,weather).p
 const initial=pathSummary(g,initialPath,weather)
 const matchesSelected=suggested.p.length>0&&suggested.p.length===initialPath.length&&suggested.p.every((n,i)=>n===initialPath[i])
 const bestCost=suggested.p.length?suggested.c:Infinity
 const saving=suggested.p.length?(initial.blocked?Infinity:initial.cost-suggested.c):0
 let nextBest=null
 if(suggested.p.length>1){
  const candidates=[]
  for(let i=1;i<suggested.p.length;i++){
   const k=key(suggested.p[i-1],suggested.p[i])
   const alt=search({...g,[k]:{...g[k],blocked:true}},from,to,alg,limit,width,weather)
   if(alt.p.length)candidates.push(alt)
  }
  candidates.sort((a,b)=>a.c-b.c)
  nextBest=candidates[0]||null
 }
 return {
  from,to,alg,algName:algorithms[alg],
  initialPath,initialCost:initial.cost,initialDist:initial.dist,initialBlocked:initial.blocked,
  bestPath:suggested.p,bestCost,bestDist:suggested.l,bestExpansions:suggested.trace.length,
  optimal,matchesSelected,saving,nextBest,
  hot:initial.hot[0]||null
 }
}
export function distance(a,b){
 return Math.hypot((a[0]-b[0])*111195,(a[1]-b[1])*111195*Math.cos(a[0]*Math.PI/180))
}
export function linePath(coords){
 let pts=[],distances=[],length=0
 for(const xy of coords){
  if(!xy?.every(Number.isFinite)||xy.length!==2||Math.abs(xy[0])>90||Math.abs(xy[1])>180)throw Error('Invalid road geometry')
  let d=pts.length?distance(pts.at(-1),xy):0
  if(pts.length&&d<.05)continue
  length+=d;distances.push(length);pts.push(xy)
 }
 if(pts.length<2)throw Error('Missing street geometry')
 return {pts,distances,length}
}
export function sample(line,meters){
 let {pts,distances,length}=line,lo=0,hi=pts.length-1
 meters=clamp(meters,0,length)
 while(hi-lo>1){let m=(lo+hi)>>1;if(distances[m]<meters)lo=m;else hi=m}
 let f=(meters-distances[lo])/(distances[hi]-distances[lo])
 return pts[lo].map((v,i)=>v+(pts[hi][i]-v)*f)
}
function validRoutes(list){
 if(!list.length)throw Error('No driving route')
 return list.filter(r=>r.base>0&&r.length>5&&Number.isFinite(r.base))
}
export function osrmRoutes(data){
 const list=(data.routes||[]).map(r=>{
  const steps=r.legs.flatMap(l=>l.steps||[])
  let name=r.legs.map(l=>l.summary).filter(Boolean).join(' · ')||steps.filter(s=>s.name).sort((a,b)=>b.distance-a.distance)[0]?.name
  let crossings=steps.flatMap(s=>(s.intersections||[]).filter(i=>i.bearings?.length===4).map(i=>({point:[i.location[1],i.location[0]],bearings:i.bearings,name:s.name})))
  return {...linePath(r.geometry.coordinates.map(([x,y])=>[y,x])),base:r.duration,name:name||'Local streets',crossings}
 })
 return validRoutes(list)
}
export function tomtomRoutes(data){
 return validRoutes((data.routes||[]).map((r,i)=>{
  let s=r.summary,seconds=s.liveTrafficIncidentsTravelTimeInSeconds??s.travelTimeInSeconds
  let base=s.noTrafficTravelTimeInSeconds||Math.max(1,seconds-(s.trafficDelayInSeconds||0))
  const pts=r.legs.flatMap(l=>l.points.map(p=>[p.latitude,p.longitude]))
  let streets=r.guidance?.instructions?.map(t=>t.street).filter(Boolean)||[]
  let jam=(r.sections||[]).filter(s=>s.sectionType==='TRAFFIC').sort((a,b)=>(b.delayInSeconds||0)-(a.delayInSeconds||0))[0]
  let location=jam?pts[Math.floor((jam.startPointIndex+jam.endPointIndex)/2)]:null
  return {...linePath(pts),base,seconds,location,name:[...new Set(streets)].slice(0,3).join(', ')||'Driving route '+(i+1)}
 }))
}
// Distance to each road, sampled in metres. Shared bottlenecks affect all routes that pass through them.
function gap(r,p){
 let best=Infinity
 for(let i=1;i<r.pts.length;i++){
  let a=r.pts[i-1],b=r.pts[i],x=(b[0]-a[0]),y=(b[1]-a[1])
  let t=clamp(((p[0]-a[0])*x+(p[1]-a[1])*y)/(x*x+y*y),0,1)
  best=Math.min(best,distance(p,[a[0]+x*t,a[1]+y*t]))
 }
 return best
}
export function bottleneck(routes,index){
 const route=routes[index],other=routes.filter((_,i)=>index!==i)
 let best=-1,point
 for(let n=2;n<19;n++){
  let xy=sample(route,route.length*n/20)
  let d=other.length?Math.max(...other.map(r=>gap(r,xy))):1-Math.abs(n-10)/10
  if(d>best){best=d;point=xy}
 }
 return point
}
export function rankRoutes(routes,selected,traffic,incident=null){
 if(!routes.length)return null
 let costs=routes.map((r,i)=>{
  const load=traffic[i]||0
  let extra=incident&&gap(r,incident)<75?900:0
  let seconds=(r.seconds??r.base*(1+load/100))+extra
  return {i,seconds,delay:seconds-r.base,high:!!extra||(r.seconds!=null?seconds>=r.base*1.25:load>=60)}
 })
 let current=costs[selected],other=costs.filter(x=>x.i!==selected).sort((a,b)=>a.seconds-b.seconds)[0]
 let saving=other?current.seconds-other.seconds:0
 return {current,other,costs,saving,recommend:!!other&&current.high&&saving>=30}
}
// Convert a two-way OSM street network into four connected, outward-oriented road traces.
export function crossing(data,origin){
 let graph=new Map(),coords=new Map()
 for(let way of data.elements||[]){
  if(!way.geometry||!way.nodes||['yes','1','-1'].includes(way.tags?.oneway)||way.tags?.junction==='roundabout'||['private','no'].includes(way.tags?.access))continue
  way.nodes.forEach((id,j)=>{
   let p=way.geometry[j];if(!p)return
   coords.set(id,[p.lat,p.lon]);if(!graph.has(id))graph.set(id,new Map())
   for(let k of [j-1,j+1])if(way.geometry[k])graph.get(id).set(way.nodes[k],way.tags?.name||'')
  })
 }
 const options=[]
 for(let [id,links] of graph){
  const center=coords.get(id)
  if(links.size!==4||distance(center,origin)>950)continue
  let legs=[]
  for(let [next,name] of links){
   let prev=id,arr=[center],seen=new Set([id]),d=0
   while(coords.has(next)&&!seen.has(next)&&d<170){
    seen.add(next)
    let point=coords.get(next)
    d+=distance(arr.at(-1),point);arr.push(point)
    let hops=[...(graph.get(next)||new Map())].filter(([n])=>n!==prev&&!seen.has(n))
    if(!hops.length)break
    let a=arr.at(-2),b=point
    let score=([n,label])=>{
     let c=coords.get(n)
     return c?Math.cos(Math.atan2(b[0]-a[0],b[1]-a[1])-Math.atan2(c[0]-b[0],c[1]-b[1]))+(name&&name===label?0.1:0):-1
    }
    hops.sort((a,b)=>score(b)-score(a))
    if(score(hops[0])<.65)break
    prev=next;next=hops[0][0]
   }
   if(d<42)break
   let path=linePath(arr),p=sample(path,20)
   let angle=Math.atan2((p[1]-center[1])*Math.cos(p[0]*Math.PI/180),p[0]-center[0])*180/Math.PI
   legs.push({...path,name,angle:(angle+360)%360})
  }
  if(legs.length!==4)continue
  legs.sort((a,b)=>a.angle-b.angle)
  let angles=legs.map((e,k)=>(legs[(k+1)%4].angle-e.angle+360)%360)
  if(angles.some(a=>a<54||a>126))continue
  if(legs[3].angle>315)legs.unshift(legs.pop())
  let score=Math.min(...legs.map(l=>Math.min(l.length,140)))+new Set(legs.map(e=>e.name).filter(Boolean)).size*32-distance(center,origin)*.13-angles.reduce((n,v)=>n+Math.abs(90-v),0)
  options.push({center,legs,score})
 }
 return options.sort((a,b)=>b.score-a.score)
}
export function bearingCrossing(routes,origin){
 const options=routes.flatMap(r=>r.crossings||[])
 if(origin)options.sort((a,b)=>distance(origin,a.point)-distance(origin,b.point))
 for(let item of options){
  if(origin&&distance(item.point,origin)>1800)continue
  const bearings=item.bearings.slice().sort((a,b)=>a-b)
  if(bearings.some((b,i)=>Math.abs(((bearings[(i+1)%4]-b+360)%360)-90)>24))continue
  if(bearings[3]>315)bearings.unshift(bearings.pop())
  const center=item.point
  return {center,approx:true,legs:bearings.map((a,i)=>{
   let rad=a*Math.PI/180
   return {...linePath([center,[center[0]+140*Math.cos(rad)/111195,center[1]+140*Math.sin(rad)/111195/Math.cos(center[0]*Math.PI/180)]]),name:i===0?item.name:''}
  })}
 }
 return null
}
