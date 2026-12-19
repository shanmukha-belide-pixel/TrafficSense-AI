import {sample,distance,linePath} from './detours.js'
import {clamp,junction} from './ai.js'
import {sizes,axes} from './engine.js'


const palette=['#e73f39','#2179aa','#c3ced2','#202f43','#f3f1e9','#953339','#487295','#a9b1bb','#17838a','#f0c555','#e7e7de']
export function vehiclePaint(id,type){
 return type>=4?(type===4?'#f8fafb':type===5?'#da4337':'#2d6fca'):type===2?'#e18139':palette[(id*13+Math.floor(id/11))%palette.length]
}
export function vehicle(c,x,y,angle,len,id,type=0,stopped=false,time=0){
 c.save();c.translate(x,y);c.rotate(angle)
 const w=len*(type===1?.36:type===2?.32:type===3?.39:.53)
 const rect=(x,y,l,h,col,r=0)=>{
  c.fillStyle=col
  if(!r||!c.roundRect)c.fillRect(x*len,y*w,l*len,h*w)
  else {c.beginPath();c.roundRect(x*len,y*w,l*len,h*w,r*w);c.fill()}
 }
 let color=vehiclePaint(id,type)
 rect(-.54,-.48,1.1,1.13,'#010811ab',.26)
 rect(-.5,-.5,1,1,'#081726',.25)
 rect(-.46,-.44,.92,.88,color,.18)
 rect(-.31,-.40,.58,.80,'#142c43',.14)
 rect(-.225,-.33,.30,.66,color,.10)
 rect(.13,-.295,.09,.59,'#6593ad',.06)
 if(type===2||type===3){rect(-.47,-.42,.66,.84,color,.09);rect(-.39,-.26,.41,.52,'#18273c40',.04)}
 for(let s of [-.37,.19]){
  rect(.375,s,.095,.18,'#fffbe4',.04)
  rect(-.49,s,.09,.18,stopped?'#ff1e38':'#b62225',.04)
 }
 if(type>=4){
  rect(-.04,-.44,.12,.45,time%600<300?'#ff2432':'#fdcaca')
  rect(-.04,0,.12,.44,time%600<300?'#99daff':'#036fff')
 }
 c.restore()
}
function ribbon(c,pts,width,color,dash=[]){
 c.beginPath();c.lineJoin='round';c.lineCap='round'
 for(let p of pts)c.lineTo(p[0],p[1])
 c.lineWidth=width;c.strokeStyle=color;c.setLineDash(dash);c.stroke();c.setLineDash([])
}
function text(c,p,title,color='#fff'){
 c.font='600 12px Inter, sans-serif';c.textAlign='center';c.textBaseline='middle'
 let w=c.measureText(title).width+18;c.fillStyle='#071524eb';c.beginPath();if(c.roundRect)c.roundRect(p[0]-w/2,p[1]-12,w,24,6);else c.rect(p[0]-w/2,p[1]-12,w,24);c.fill();c.fillStyle=color;c.fillText(title,...p)
}
function dot(c,[x,y],r,col){
 c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=col;c.fill();c.lineWidth=2;c.strokeStyle='#091728';c.stroke()
}
export function context(panel){
 let {width:w,height:h,canvas}=panel,dpr=Math.min(2,globalThis.devicePixelRatio||1)
 if(!canvas||!w||!h)return
 if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)}
 let ctx=canvas.getContext('2d')
 if(!ctx)return
 ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h)
 return ctx
}
function pose(view,line,s,inward=false){
 let p=view.xy(sample(line,s)),a=view.xy(sample(line,s-2)),b=view.xy(sample(line,s+2))
 let angle=Math.atan2(b[1]-a[1],b[0]-a[0])+(inward?Math.PI:0)
 return [...p,angle]
}
export function drawTrips(view,state,showCars=true){
 const c=context(view)
 if(!c||!state.routes.length)return
 const {routes,chosen,rank,incident,elapsed}=state
 const alt=rank.recommend?rank.other.i:-1,primary=routes[chosen]
 for(let i of [...routes.keys()].filter(i=>i!==chosen).concat(chosen)){
  const pts=routes[i].pts.map(view.xy),active=i===chosen,detour=i===alt
  let shade=active?'#21c9ff':detour?'#30f2aa':'#ac98ef'
  ribbon(c,pts,active||detour?8:5,'#101b2dcc')
  ribbon(c,pts,active?4.8:detour?4:2.6,shade,active||detour?[]:[5,5])
 }
 const hot=incident||primary.location||state.hot
 if(hot&&rank.current.high){
  let affected=primary.pts.filter(p=>distance(p,hot)<155)
  if(affected.length>1)ribbon(c,affected,6,'#ff5869')
 }
 if(showCars)for(let i of [chosen,alt]){
  if(i<0)continue
  let route=routes[i],pxLength=route.length*view.scale
  let count=clamp(Math.floor(pxLength/80),2,28)
  const speed=Math.min(85,route.length/rank.costs[i].seconds*clamp(4/view.scale,1,18))
  route.progress=((route.progress||0)+Math.max(0,elapsed-(route.lastTime??elapsed))*speed)%route.length
  route.lastTime=elapsed
  for(let j=0;j<count;j++){
   const s=(route.progress+route.length*((j+.3)/count))%route.length
   let [x,y,a]=pose(view,route,s)
   if(x<-15||y<-15||x>view.width+15||y>view.height+15)continue
   vehicle(c,x,y,a,clamp(13+view.scale*4,13,20),i*3+j,0,false,elapsed*1000)
  }
 }
 let a=view.xy(primary.pts[0]),b=view.xy(primary.pts.at(-1))
 for(let [p,label,col] of [[a,'A','#64edc3'],[b,'B','#f99dba']]){
  dot(c,p,12,col);c.fillStyle='#061924';c.font='bold 13px Inter, sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText(label,...p)
 }
 if(hot&&rank.current.high){
  const p=view.xy(hot);dot(c,p,6,'#ff5869')
  text(c,[p[0],p[1]-23],incident?'Simulated jam':state.isLive?'Delay':'Simulated delay','#ff95a4')
 }
}
// A separate metric diagram keeps the same queues and signal clock visible during
// network lookups. Its coordinates are never projected onto geographic streets.
const schematic={center:[0,0],legs:[[1,0],[0,1],[-1,0],[0,-1]].map(p=>linePath([[0,0],p.map(n=>n*220/111195)]))}
export function drawDiagram(view,sim,focus,labels=true,now=performance.now()){
 const scale=clamp(Math.min(view.width,view.height)/138,2.6,5.8)
 const xy=([lat,lon])=>[view.width/2+lon*111195*scale,view.height/2-lat*111195*scale]
 return drawCrossing({...view,scale,xy},schematic,sim,focus,labels,now)
}
// A preview and a saved lab can have identical car IDs but different clocks.
const motion=new WeakMap()
export function captureCars(sim,focus,duration,stamp=performance.now()){
 const before=new Map()
 motion.set(sim,{before,stamp,span:duration,focus})
 for(let l of sim.all){
  if(l.i!==focus&&l.j!==focus)continue
  for(let v of l.cars)before.set(v.id,l.j===focus?v.p-l.len:v.p)
 }
}
export function vehiclePositions(sim,focus,now=performance.now(),range=95){
 const {before,span,stamp,focus:source}=motion.get(sim)??{}
 const fraction=span&&source===focus?clamp((now-stamp)/span,0,1):1
 const result=[]
 for(const l of sim.all){
  if(l.i!==focus&&l.j!==focus)continue
  for(const v of l.cars){
   const target=l.j===focus?v.p-l.len:v.p,prior=fraction<1?(before.get(v.id)??target):target
   const front=prior+(target-prior)*fraction
   if(Math.abs(front)<range)result.push({v,front,d:l.d})
  }
 }
 return result
}
function approachArrows(c,view,legs,s){
 const k=view.scale
 if(k<.75)return
 c.save()
 for(let i=0;i<4;i++){
  const color=i%2!==s.axis||s.phase==='All red'?'#ff6557':s.phase==='Yellow'?'#ffc753':'#59eb8c'
  const values=[]
  for(let n=Math.min(54,legs[i].length);n>=6;n-=1){
   const [x,y,a]=pose(view,legs[i],n)
   values.push([x-Math.sin(a)*k*.72,y+Math.cos(a)*k*.72])
  }
  if(values.length<3)continue
  const w=Math.max(k*.66,1.6)
  ribbon(c,values,w,color)
  const [x,y]=values.at(-1),[u,v]=values.at(-3)
  c.save();c.translate(x,y);c.rotate(Math.atan2(y-v,x-u))
  c.fillStyle=color;c.beginPath();c.moveTo(2*w,0);c.lineTo(-1.5*w,1.5*w);c.lineTo(-1.5*w,-1.5*w);c.closePath();c.fill();c.restore()
 }
 c.restore()
}
export function drawCrossing(view,cross,sim,focus,labels=true,now=performance.now()){
 const c=context(view);if(!c||!cross)return
 let {legs,center}=cross,origin=view.xy(center),s=sim.signals[focus],k=view.scale
 let segments=legs.map(l=>l.pts.map(view.xy)),width=Math.max(3,k*10)
 // Accent the modelled carriageways while retaining the OSM street geometry and the surrounding map.
 for(let path of segments)ribbon(c,path,width+2,'#101d2ecc')
 for(let path of segments)ribbon(c,path,width,'#344357fa')
 for(let path of segments)ribbon(c,path,Math.max(.75,.23*k),'#d8e2e799',[3*k,3*k])
 if(k>.5){
  for(let leg of legs)for(let j=-4;j<=4;j++){
   let [x,y,a]=pose(view,leg,8.25)
   c.save();c.translate(x,y);c.rotate(a);c.fillStyle='#f0f7ffd6';c.fillRect(-k,k*j,2*k,.48*k);c.restore()
  }
 }
 if(labels)approachArrows(c,view,legs,s)
 // Use the very same interpolated model positions and frame timestamp as the 3D scene.
 let shown=0
 const tags=[]
 for(const {v,d,front} of vehiclePositions(sim,focus,now,Infinity)){
  const longitudinal=front-sizes[v.type]*.5,inward=longitudinal<0,leg=legs[(d+(inward?2:0))%4]
  if(Math.abs(longitudinal)>leg.length)continue
  const [x,y,angle]=pose(view,leg,Math.abs(longitudinal),inward)
  if(x < -15||x>view.width+15||y < -15||y>view.height+15)continue
  shown++
  const offset=2.38*k
  vehicle(c,x+Math.sin(angle)*offset,y-Math.cos(angle)*offset,angle,Math.max(1.8,sizes[v.type]*k*1.17),v.id,v.type,v.stopped,now)
  if(labels&&k>2&&view.width>=460&&Math.abs(longitudinal)>26){
   let tx=x+Math.sin(angle)*k*9,ty=y-Math.cos(angle)*k*9
   if(tx>27&&tx<view.width-57&&ty>18&&ty<view.height-38&&tags.every(([u,w])=>Math.abs(tx-u)>56||Math.abs(ty-w)>30))tags.push([tx,ty,v.id])
  }
 }
 for(const [x,y,id] of tags.slice(0,8))text(c,[x,y],String(id))
 for(let i=0;i<4;i++){
  let [x,y,a]=pose(view,legs[i],11),color=s.axis!==i%2||s.phase==='All red'?'#ff485e':s.phase==='Yellow'?'#ffbc42':'#30e99a'
  dot(c,[x-Math.sin(a)*k*6.7,y+Math.cos(a)*k*6.7],clamp(k*2.2,3.8,7),color)
 }
 if(labels&&k>.18)text(c,[origin[0],origin[1]-Math.max(46,20*k)],junction(focus)+' · '+axes[s.axis]+' · '+remaining(s,sim.cfg)+'s')
 return shown
}

export function remaining(s,cfg){return Math.max(0,(s.phase==='Green'?(s.request!==s.axis?cfg.min:s.timing[s.axis]):s.phase==='Yellow'?3:2)-s.age)}
