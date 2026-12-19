import {credentialVersion} from './traffic.js'
import {extent} from './regions.js'
import {profiles} from './profiles.js'
import {roadRequest} from './road-data.js'
import {cityID} from './cities.js'
import {getViewport,centerMap,fitTrips,setScope,connected,liveURL} from './geo.js'
import {rankRoutes,bottleneck,linePath,distance,crossing,bearingCrossing,osrmRoutes,tomtomRoutes,sample} from './detours.js'
import {drawTrips} from './motors.js'
import {load,blocked,avg,clamp,junction} from './ai.js'
import {$,esc,btn,ic,actions,badge,info,field,fields,sel,row,bar,panel,stack,record,format} from './ui.js'

let id='',a=0,b=3,area=0,place=0,kind='',crossings=[],reason='',pending=false,autoZoom=true,lastDraw=0,move=true,version=0,refreshAt=0,session=null
const cities=()=>kind==='stateRoute'?extent[cityID()]:profiles[cityID()]
const choices=()=>cities().places.map(([name],i)=>[i,name])
const minutes=t=>Math.max(1,Math.round(t/60))+' min'
const cache=new Map()
let lastOSRM=0
function empty(){return {routes:[],chosen:0,elapsed:0,incident:null,isLive:false,liveFailed:false,rank:null,hot:null,at:0}}
let state=empty(),realState=empty(),labState=empty()
const real=()=>kind==='realRoute'||kind==='stateRoute'
let routeKey=-1
let areaState='',savedStart=0,savedEnd=3
async function read(url,ms){
 const res=await fetch(url,{signal:AbortSignal.timeout(ms),referrerPolicy:'strict-origin-when-cross-origin'})
 if(!res.ok)throw Error('Street data unavailable')
 return res.json()
}
async function getRoads(name,city,start,end,via=-1,force=false){
 const statewide=kind==='stateRoute',places=statewide?extent[city]:profiles[city]
 const params=new URLSearchParams({city,kind:name,a:start,b:end,via,scope:statewide?'state':'metro'})
 const k=params.toString()
 if(!force&&cache.has(k))return cache.get(k)
 const url=roadRequest(places,name,start,end,via)
 const forCrossing=kind==='junction'
 const stillNeeded=()=>city===id&&(forCrossing?kind==='junction'&&start===area:
  (kind==='trip'||real())&&statewide===(kind==='stateRoute')&&a===start&&b===end)
 const task=(async()=>{
  if(name==='trip'){
   let next=Math.max(Date.now(),lastOSRM+1100);lastOSRM=next
   if(next>Date.now())await new Promise(r=>setTimeout(r,next-Date.now()))
  }
  if(!stillNeeded())throw Error('Area changed')
  let data
  const junction=name==='junction'
  try{data=await read('/api/streets?'+params,junction?7800:14000)}catch{if(!stillNeeded())throw Error('Area changed');data=await read(url,junction?4500:11000)}
  return name==='trip'?osrmRoutes(data):crossing(data,profiles[city].places[start].slice(1))
 })()
 cache.set(k,task)
 try{return await task}catch(e){if(cache.get(k)===task)cache.delete(k);throw e}
}
function distinctRoute(first,second){
 return [2,3,4,5,6,7,8].some(k=>{
  const xy=sample(second,second.length*k/10)
  return first.pts.every(p=>distance(p,xy)>180)
 })
}
async function paths(city,x,y,force){
 const places=cities().places,requestVersion=version
 let routes=await getRoads('trip',city,x,y,-1,force)
 if(requestVersion!==version)return []
 if(!routes.length)throw Error()
 if(routes.length===1){
  const start=places[x].slice(1),end=places[y].slice(1)
  let mid=places.map(([n,...p],i)=>({i,d:distance(p,start)+distance(p,end),off:routes[0].pts.reduce((nearest,pt)=>Math.min(nearest,distance(pt,p)),Infinity)})).filter(v=>v.i!==x&&v.i!==y&&v.off>500&&v.d<routes[0].length*1.6).sort((l,r)=>l.d-r.d)[0]
  if(mid)try{
   let alt=(await getRoads('trip',city,x,y,mid.i))[0]
   if(alt&&alt.length<routes[0].length*2.2&&distinctRoute(routes[0],alt))routes=[routes[0],{...alt,name:'via '+places[mid.i][0]}]
  }catch{}
 }
 return routes.slice(0,3)
}
function updateRanking(){
 if(!state.routes.length||!session)return
 if(real()){
  state.rank=rankRoutes(state.routes,state.chosen,[],null)
  state.hot=null;state.incident=null;state.at=0
  return
 }
 const roads=Object.values(session.sim.g),rains=session.sim.cfg.weather!=='Clear'
 let flows=state.routes.map((r,i)=>{
  const edges=[roads[(i*5+1)%roads.length],roads[(i*5+5)%roads.length],roads[(i*5+8)%roads.length]]
  const levels=edges.map(e=>blocked(e)?100:load(e))
  return Math.min(170,Math.round(.55*Math.max(...levels)+.45*avg(levels)+(rains?25:0)))
 })
 state.rank=rankRoutes(state.routes,state.chosen,flows,state.incident)
 state.at=session.sim.time
 state.hot=!state.isLive&&state.rank.current.high?state.routes[state.chosen].focus:null
}
function tripLink(){
 const places=cities().places
 const ref='https://www.google.com/maps/dir/?api=1&origin='+places[a].slice(1).join('%2C')+'&destination='+places[b].slice(1).join('%2C')+'&travelmode=driving'
 return '<a class="link" href="'+esc(ref)+'" target="_blank" rel="noopener">Check trip on Google Maps</a>'
}
function realTrip(r,t){
 if(!r)return info(pending?'Looking up routes…':'No route was returned. Change the endpoints or retry.')+actions((pending?'':btn('streetRetry','Retry','RefreshCw'))+tripLink())
 const live=state.isLive&&Date.now()-state.checked<360000
 let alternatives=state.routes.map((path,i)=>{
  const eta=live?'<small>'+minutes(t.costs[i].seconds)+'</small>':''
  return '<button class="tripOption '+(i===state.chosen?'chosen':live&&t.recommend&&i===t.other.i?'suggested':'')+'" data-action="streetPick:'+i+'" title="'+esc(path.name)+'"><i class="dot"></i><span>'+(i===state.chosen?'Active':live&&t.recommend&&i===t.other.i?'Suggested':'Alternative')+'</span><b>'+format(path.length/1000)+' km</b>'+eta+'</button>'
 }).join('')
 const status=live?'TomTom traffic estimate · '+new Date(state.checked).toLocaleTimeString('en-IN',{timeZone:'Asia/Kolkata',hour:'2-digit',minute:'2-digit'})+' IST':state.isLive?'Previous traffic estimate expired.':(state.liveFailed?'TomTom routing unavailable. ':'')+'OSRM road distances only. Current travel times unavailable.'
 const note=!live?'Check live conditions before travelling.':t.recommend?'Save about '+minutes(t.saving)+' via '+esc(state.routes[t.other.i].name):t.current.high?'High delay. No faster alternative found.':'Monitoring travel times for a faster detour.'
 return '<div class="tripOptions">'+alternatives+'</div><div class="roadName">Via '+esc(r.name)+'</div><div class="routeNotice">'+ic('Route')+'<div><b>'+status+'</b><div>'+note+'</div></div>'+(live&&t.recommend?btn('streetPick:'+t.other.i,'Use detour','Route','primary'):'')+'</div>'+actions(tripLink()+btn('streetRetry','Refresh routes','RefreshCw','link push'))
}
function currentTrip(){
 const r=state.routes[state.chosen],t=state.rank
 if(real())return realTrip(r,t)
 if(pending&&!r)return row(ic('Route','cyan')+info('Finding connected roads and alternatives…'))
 if(!r)return info(esc(reason||'Choose two different areas to start monitoring.'))+actions(btn('streetRetry','Retry','RefreshCw')+btn('go:4','Use junction network','Network'))
 const alt=t.other?state.routes[t.other.i]:null,hot=t.current.high
 let title=state.incident&&hot?'Simulated traffic jam':hot?'High traffic detected':'Monitoring traffic'
 let advise=t.recommend?'Save '+minutes(t.saving)+' via '+esc(alt.name):hot?alt?'No faster detour right now.':'No other route returned for this trip.':'An alert appears when a faster detour avoids high traffic.'
 let status=state.isLive?'TomTom traffic · '+new Date(state.checked).toLocaleTimeString('en-IN',{timeZone:'Asia/Kolkata',hour:'2-digit',minute:'2-digit'})+' IST':(state.liveFailed?'Routing key unavailable · ':'')+'OSRM roads · Simulated traffic'
 if(!hot&&state.incident)advise='The active route bypasses the simulated jam.'
 let alternatives=state.routes.map((path,i)=>{
  let eta=t.costs[i].seconds
  return '<button class="tripOption '+(i===state.chosen?'chosen':t.recommend&&i===t.other.i?'suggested':'')+'" data-action="streetPick:'+i+'" title="'+esc(path.name)+'"><i class="dot"></i><span>'+(i===state.chosen?'Active':t.recommend&&i===t.other.i?'Suggested':'Alternative')+'</span><b>'+minutes(eta)+'</b><small>'+format(path.length/1000)+' km</small></button>'
 }).join('')
 return '<div class="tripOptions">'+alternatives+'</div><div class="roadName">Via '+esc(r.name)+'</div><div class="routeNotice '+(hot?'busy':'')+'">'+ic(hot?'TriangleAlert':'Radar')+'<div><b>'+title+'</b><div>'+advise+'</div></div>'+(t.recommend?btn('streetPick:'+t.other.i,'Use detour','Route','primary'):'')+'</div>'+row('<small>'+esc(status)+' · Simulated cars</small>'+btn('streetJam',state.incident?'Clear jam':'Simulate jam','TrafficCone','link push')) 
}
function renderTrip(){
 const el=$('#watchPanel')
 if(!el)return
 el.innerHTML='<div class="tripControls">'+field('From',sel('tripA',choices(),a))+btn('streetSwap','','ArrowRightLeft','ghost','Swap endpoints')+field('To',sel('tripB',choices(),b))+btn('streetFit','','LocateFixed','ghost','Fit routes')+(real()?'':btn('streetMove','',move?'Pause':'Play','ghost',move?'Pause cars':'Resume cars'))+'</div><div id="tripStatus" aria-live="polite">'+currentTrip()+'</div>'
}
function updateTrip(){
 let el=$('#tripStatus')
 if(el&&!el.querySelector('button:hover')&&!el.contains(document.activeElement))el.innerHTML=currentTrip()
}
async function requestTrip(force=false){
 let token=++version,city=id,x=a,y=b
 const generation=routeKey=credentialVersion()
 pending=true;reason='';renderTrip()
 let routes,live=false,failed=false
 try{
  if(connected()){
   try{
    const p=cities().places
    routes=tomtomRoutes(await read(liveURL(p[x].slice(1),p[y].slice(1)),10000))
    if(!routes.length)throw Error()
    live=true
   }catch{failed=true}
  }
  if(token!==version)return
  if(!live)routes=await paths(city,x,y,force)
  if(token!==version)return
  if(generation!==credentialVersion()){state=empty();requestTrip();return}
  const last=state.routes[state.chosen]
  // For live refreshes, match the watched corridor by its geometry, even when result order changes.
  let chosen=0
  if(last&&live){
   const mismatch=r=>[.2,.4,.6,.8].reduce((sum,v)=>sum+distance(sample(last,last.length*v),sample(r,r.length*v)),0)
   chosen=routes.indexOf(routes.slice().sort((p,q)=>mismatch(p)-mismatch(q))[0])
  }else if(live){
   chosen=routes.findIndex(r=>r.base===Math.min(...routes.map(x=>x.base)))
  }
  state={...state,chosen,routes,isLive:live,liveFailed:failed,checked:Date.now(),generation}
  for(let i=0;i<routes.length;i++)routes[i].focus=bottleneck(routes,i)
  updateRanking()
  if(autoZoom){fitTrips(routes);autoZoom=false}
 }catch{
  if(token!==version)return
  state=empty();reason='Routing service unavailable. The street map and the offline junction planner are still available.'
 }finally{
  if(token===version){pending=false;refreshAt=Date.now()+300000;renderTrip()}
 }
}
function recenter(){
 if(state.routes.length)fitTrips(state.routes)
}
// The four legs are ordered north, east, south, west by the street parser.
export function approachBearings(cross){
 if(cross?.legs?.length!==4)return null
 const [lat,lng]=cross.center
 return cross.legs.map(leg=>{
  const [a,b]=sample(leg,20)
  return (360+Math.atan2((b-lng)*Math.cos(lat*Math.PI/180),a-lat)*180/Math.PI)%360
 })
}
export const streetLocation=()=>kind==='junction'?{area,place}:null
export const streetBearings=()=>kind==='junction'?approachBearings(crossings[place]):null
function showStreet(){
 const el=$('#junctionStatus');if(!el)return
 const chosen=crossings[place],areaLabel=cities().places[area]
 const distanceText=chosen?Math.round(distance(areaLabel.slice(1),chosen.center))+' m from '+areaLabel[0]:''
 const streetName=chosen?[...new Set(chosen.legs.map(l=>l.name).filter(Boolean))].join(' × '):''
 const content=chosen?(streetName||'Four-way junction')+' · '+distanceText+' · '+(chosen.approx?'OSRM approach bearings':'OpenStreetMap streets'):
   pending?'Looking up nearby streets…':'Using standard road angles. No suitable crossing was found nearby.'
 const style=$('#junctionType')
 if(style)style.textContent=chosen?(chosen.approx?'Estimated approaches':'Mapped approaches'):'Modelled junction'
 el.innerHTML='<small>'+esc(content)+'</small>'+actions((crossings.length>1?btn('streetNext','Next junction','SkipForward','link'):'')+(!pending&&(!chosen||chosen.approx)?btn('streetRetry','Retry streets','RefreshCw','link'):''))
}
const mapped=new Map()
async function requestCross(force=false){
 const token=++version,city=id,idx=area,key=city+'-'+idx,origin=cities().places[idx].slice(1)
 place=0
 crossings=mapped.get(key)||[]
 pending=force||!crossings.length
 showStreet()
 if(!pending)return
 const active=()=>token===version&&kind==='junction'
 // The routing service can supply a nearby intersection before detailed ways arrive.
 // Do not withhold the simulation while either independent service is slow.
 const ways=getRoads('junction',city,idx,0,-1,force).then(list=>{
  if(!active()||!list.length)return
  crossings=list;place=0;mapped.set(key,list);pending=false;showStreet()
 })
 const bearings=getRoads('trip',city,idx,idx===3?0:3,-1,force).then(routes=>{
  if(!active()||crossings.length)return
  const one=bearingCrossing(routes,origin)
  if(one){crossings=[one];place=0;showStreet()}
 })
 await Promise.allSettled([ways,bearings])
 if(!active())return
 pending=false;showStreet()
}
export function streetView(){
 return {
  selector:sel('junctionArea',choices(),area,'Intersection area'),
  caption:'<div class="streetInfo"><div class="junctionStrip"><b id="junctionType">Modelled junction</b></div><div id="junctionStatus"></div></div>'
 }
}
export function watchStage(next,selectedArea=null){
 if(id!==cityID()){
  id=cityID();areaState='';a=0;b=3;area=0;place=0;state=empty();realState=empty();labState=empty();crossings=[];kind='';autoZoom=true;version++;pending=false
 }
 if(kind!==next){
  if(real()){realState=state;areaState=kind;savedStart=a;savedEnd=b}
  if(kind==='trip')labState=state
  version++;pending=false;kind=next;autoZoom=!real()
  if(real()){
   if(areaState!==kind||realState.id&&realState.id!==id){realState=empty();a=0;b=kind==='stateRoute'?1:3}
   else {a=savedStart;b=savedEnd}
   realState.id=id
  }else {a=0;b=3}
  state=real()?realState:labState
 }
 if(kind==='junction'&&selectedArea!==null&&area!==selectedArea){
  version++;pending=false;area=selectedArea;place=0;crossings=[];autoZoom=true
 }
 setScope(kind)
}
export function startStreets(sim,focus,run){
 session={sim,focus,run}
 if(!['trip','junction','realRoute','stateRoute'].includes(kind))return
 if(kind==='junction'){
  showStreet()
  if(typeof ResizeObserver==='undefined')return
  if(!pending&&autoZoom)requestCross()
  autoZoom=false
 }else{
  if((pending&&routeKey!==credentialVersion())||(state.routes.length&&state.generation!==credentialVersion())){
   version++;pending=false;state=empty()
  }
  renderTrip()
  if(typeof ResizeObserver==='undefined')return
  if(!pending&&(!state.routes.length||connected()&&Date.now()>refreshAt))requestTrip()
  else if(autoZoom&&state.routes.length){recenter();autoZoom=false}
 }
}
export function streetAction(action,i){
 if(action==='streetFit'||action==='geoFit'){if(kind==='trip'&&!state.routes.length){const city=cities();centerMap(city.lat,city.lng,12);return}return recenter()}
 if(action==='streetRetry')return kind==='junction'?requestCross(true):requestTrip(true)
 if(action==='streetNext'&&crossings.length>1){place=(place+1)%crossings.length;showStreet();return}
 if(action==='streetSwap'){[a,b]=[b,a];state=empty();autoZoom=true;return requestTrip()}
 if(action==='streetPick'&&state.routes[i]){state.chosen=i;updateRanking();recenter()}
 if(action==='streetJam'&&!real()&&state.routes.length){state.incident=state.incident?null:state.routes[state.chosen].focus;updateRanking()}
 if(action==='streetMove'&&!real())move=!move
 renderTrip()
}
export function streetChange(name,i){
 if(name==='junctionArea'){area=i;requestCross();return}
 if(name==='tripA'){if(i===b)b=a;a=i}
 else {if(i===a)a=b;b=i}
 state=empty();autoZoom=true;requestTrip()
}
export function drawStreets(now){
 const view=getViewport()
 const dt=clamp(now-lastDraw,0,150)/1000;lastDraw=now
 if(!view||!session||!['trip','realRoute','stateRoute'].includes(kind)||document.hidden)return
 if(!real()&&move)state.elapsed+=dt
 if(!real()&&state.routes.length&&(session.sim.time-state.at>=5||session.sim.time<state.at)){updateRanking();updateTrip()}
 if(real()&&state.isLive&&Date.now()-state.checked>=360000){state=empty();reason='The last travel estimates expired.';renderTrip()}
 if(connected()&&!pending&&Date.now()>refreshAt)requestTrip()
 drawTrips(view,state,!real())
}
