import {test} from 'node:test'
import assert from 'node:assert/strict'
import {graph,key} from './public/ai.js'
import {crossing,rankRoutes,inspectPath,osrmRoutes,tomtomRoutes,sample,bottleneck,bearingCrossing,distance} from './public/detours.js'
import {roadRequest} from './public/road-data.js'
import {profiles} from './public/profiles.js'
import {City} from './public/engine.js'
import {drawCrossing,drawTrips,captureCars} from './public/motors.js'
import worker from './worker.mjs'

const createFixture=()=>({routes:[
 {geometry:{coordinates:[[78.4,17.42],[78.41,17.42],[78.42,17.42]]},duration:360,legs:[{summary:'A',steps:[{name:'A',intersections:[{location:[78.41,17.42],bearings:[0,90,180,270]}]}]}]},
 {geometry:{coordinates:[[78.4,17.42],[78.41,17.425],[78.42,17.42]]},duration:430,legs:[{summary:'B'}]}
]})
const junction={elements:[
 {nodes:[1,2,3],tags:{name:'First'},geometry:[{lat:17.42,lon:78.409},{lat:17.42,lon:78.41},{lat:17.42,lon:78.411}]},
 {nodes:[4,2,5],tags:{name:'Second'},geometry:[{lat:17.419,lon:78.41},{lat:17.42,lon:78.41},{lat:17.421,lon:78.41}]}
]}
test('Route watch finds a faster path around a jam, avoids closures, handles unreachable goals and returns to normal',()=>{
 const g=graph(),from=0,to=11
 const normal=inspectPath(g,from,to,null,'Clear')
 assert(!normal.alternative)
 let bottleneck=g[key(normal.path[0],normal.path[1])]
 bottleneck.extra=100
 const congested=inspectPath(g,from,to,normal.path,'Clear')
 assert(congested.saving>0);assert.notEqual(congested.alternative.p[1],normal.path[1])
 bottleneck.blocked=true
 let blocked=inspectPath(g,from,to,normal.path,'Clear')
 assert.equal(blocked.time,Infinity);assert(blocked.alternative.p.length)
 g['0-1'].blocked=g['0-4'].blocked=true
 assert.equal(inspectPath(g,from,to,normal.path,'Clear').unreachable,true)
 g['0-1'].blocked=g['0-4'].blocked=false;bottleneck.extra=0
 assert.equal(inspectPath(g,from,to,normal.path,'Clear').time,normal.time)
 assert.equal(inspectPath(g,0,0,null,'Clear'),null)
})
test('OSRM polylines and localized jam costs produce an actionable alternative',()=>{
 const routes=osrmRoutes(createFixture()),xy=sample(routes[0],routes[0].length/2)
 assert(distance(xy,[17.42,78.41])<.1)
 assert(!rankRoutes(routes,0,[0,0]).recommend)
 let slowdown=rankRoutes(routes,0,[90,10]);assert(slowdown.recommend)
 const jam=bottleneck(routes,0)
 let result=rankRoutes(routes,0,[0,0],jam)
 assert(result.recommend);assert.equal(result.other.i,1);assert.equal(result.saving,830)
 assert(!rankRoutes(routes,1,[0,0],jam).recommend)
 assert(!rankRoutes(routes,0,[0,0],routes[0].pts[0]).recommend)
 assert(!rankRoutes([routes[0]],0,[85]).recommend)
 assert.equal(bearingCrossing(routes).legs.length,4)
})
test('Live data compares delay with free-flow values and never invents savings',()=>{
 let data=createFixture()
 let routes=tomtomRoutes({routes:data.routes.map((v,i)=>({legs:[{points:v.geometry.coordinates.map(([longitude,latitude])=>({longitude,latitude}))}],summary:{noTrafficTravelTimeInSeconds:v.duration,liveTrafficIncidentsTravelTimeInSeconds:i?480:730}}))})
 let r=rankRoutes(routes,0,[0,100])
 assert(r.recommend);assert.equal(r.saving,250);assert(!rankRoutes(routes,1,[0,100]).recommend)
})
test('Topology extraction retains connected streets, rejects one-way and missing approaches',()=>{
 let [j]=crossing(junction,[17.42,78.41])
 assert.equal(j.legs.length,4);assert(j.legs[0].pts.at(-1)[0]>17.42)
 let altered=structuredClone(junction);altered.elements[0].tags.oneway='yes'
 assert.equal(crossing(altered,j.center).length,0)
 assert.equal(crossing({elements:[junction.elements[0]]},j.center).length,0)
})
test('Street overlay draws actual simulated lanes, vehicle bodies and route markers',()=>{
 let count=0,texts=[]
 let ctx=new Proxy({fillText:t=>texts.push(t),measureText:()=>({width:50}),translate(x,y){assert(Number.isFinite(x+y));count++}},{get:(obj,k)=>obj[k]||(()=>{})})
 globalThis.devicePixelRatio=1
 let view={canvas:{getContext:()=>ctx},width:900,height:610,scale:3.4,xy:p=>[450+(p[1]-78.41)*300000,305-(p[0]-17.42)*320000]}
 let sim=new City().run(180)
 captureCars(sim,5,1000);sim.tick()
 drawCrossing(view,crossing(junction,[17.42,78.41])[0],sim,5)
 assert(count>36)
 assert(texts.some(t=>t.includes('J06')))
 texts=[]
 const visible=drawCrossing(view,crossing(junction,[17.42,78.41])[0],sim,5,false)
 assert(visible>0)
 assert.deepEqual(texts,[])
 let routes=osrmRoutes(createFixture())
 view.scale=.26;view.xy=p=>[450+(p[1]-78.41)*25000,305-(p[0]-17.42)*28000]
 let before=count
 drawTrips(view,{routes,chosen:0,elapsed:10,rank:rankRoutes(routes,0,[100,0]),incident:bottleneck(routes,0)})
 assert(count>before)
})
test('Map lookup limits requests to known areas and recovers from service failure',async()=>{
 const url=roadRequest(profiles.hyderabad,'trip',0,3)
 assert(url.includes('78.3772,17.4435;78.4483,17.4375'))
 assert.throws(()=>roadRequest(profiles.bengaluru,'trip',0,0))
 let old=fetch
 try{
  let call=path=>worker.fetch(new Request('https://example.com/api/streets?city=hyderabad&'+path),{})
  globalThis.fetch=async()=>Response.json(createFixture())
  assert.equal((await call('kind=trip&a=0&b=3')).status,200)
  assert.equal((await call('kind=trip&a=0&b=21')).status,400)
  globalThis.fetch=async()=>{throw Error('offline')}
  assert.equal((await call('kind=junction&a=0')).status,502)
 }finally{globalThis.fetch=old}
})
test('City map controls, injected jam, detour selection and simulator street rendering',async()=>{
 const ui=await import('./public/streets.js')
 const geo=await import('./public/geo.js')
 const mockCanvas={width:800,height:500,getContext:()=>new Proxy({measureText:()=>({width:70})},{get:(o,k)=>o[k]??(()=>{})})}
 const els={}
 const find=k=>k==='#motors'?mockCanvas:(els[k]??={style:{},children:[],append(x){this.children.push(x)},contains(){return false},querySelector(){return null}})
 const wrap={clientWidth:800,clientHeight:500,querySelector:find}
 let old=globalThis.fetch
 try{
  globalThis.ResizeObserver=class{observe(){}disconnect(){}}
  globalThis.Image=class{dataset={};style={};remove(){}}
  globalThis.document={querySelector:find}
  let localCross=structuredClone(junction)
  for(const way of localCross.elements)for(const p of way.geometry){p.lat+=17.4435-17.42;p.lon+=78.3772-78.41}
  globalThis.fetch=async url=>Response.json(url.includes('kind=junction')?localCross:createFixture())
  let sim=new City().run(150)
  ui.watchStage('trip');geo.mountGeo(wrap,profiles.hyderabad)
  ui.startStreets(sim,5,true)
  await new Promise(r=>setTimeout(r,70))
  ui.drawStreets(50)
  assert.match(find('#watchPanel').innerHTML,/Active/)
  ui.streetAction('streetJam')
  assert.match(find('#watchPanel').innerHTML,/Use detour/)
  ui.streetAction('streetPick',1)
  assert.doesNotMatch(find('#watchPanel').innerHTML,/Use detour/)
  geo.unmount();ui.watchStage('junction');ui.startStreets(sim,5,true)
  await new Promise(r=>setTimeout(r,30))
  assert.equal(geo.getViewport(),null)
  assert.match(find('#junctionStatus').innerHTML,/OpenStreetMap streets/)
 }finally{
  globalThis.fetch=old;delete globalThis.document;delete globalThis.ResizeObserver;delete globalThis.Image
 }
})
test('Charminar shows moving model traffic while streets load and when all services fail, then recovers',async()=>{
 const ui=await import('./public/streets.js')
 const geo=await import('./public/geo.js')
 const {cityConfig}=await import('./public/profiles.js')
 const sim=new City(cityConfig('hyderabad','daily',{seed:42})).run(90)
 const wait=ms=>new Promise(r=>setTimeout(r,ms))
 const {twinPanel}=await import('./public/twin.js')
 const {vehiclePositions}=await import('./public/motors.js')
 const requests=[],parts={}
 const find=k=>parts[k]??={}
 const singleScene=()=>{
  const html=twinPanel(sim,5,'hyderabad',true,ui.streetView())
  assert.equal(html.match(/id="city3d"/g)?.length,1)
  assert.doesNotMatch(html,/id="streets"|id="motors"|streetLayout|pairedScene/)
  assert.match(html,/Charminar/)
  assert.equal(geo.getViewport(),null)
 }
 let release,old=globalThis.fetch
 try{
  globalThis.ResizeObserver=class{observe(){}disconnect(){}}
  globalThis.Image=class{dataset={};style={};remove(){const l=find('.geoTiles');l.children=l.children.filter(i=>i!==this)}}
  globalThis.document={querySelector:find}
  globalThis.fetch=async url=>{
   requests.push(url)
   if(url.includes('kind=junction&a=6'))return new Promise(resolve=>release=resolve)
   return new Response(null,{status:502})
  }
  ui.watchStage('')
  ui.watchStage('junction')
  ui.startStreets(sim,5,true)
  ui.streetChange('junctionArea',6)
  singleScene()
  assert.match(find('#junctionStatus').innerHTML,/Looking up/)
  const previous=vehiclePositions(sim,5).map(v=>v.front)
  assert(previous.length>0)
  sim.run(3)
  assert.notDeepEqual(vehiclePositions(sim,5).map(v=>v.front),previous)
  release(new Response(null,{status:502}))
  await wait(1250)
  assert(requests.some(url=>url.includes('kind=trip&a=6')))
  assert.match(find('#junctionStatus').innerHTML,/Retry streets/)
  singleScene()
  assert.equal(ui.streetBearings(),null)
  assert.match(find('#junctionStatus').innerHTML,/standard road angles/)
  const local=structuredClone(junction)
  for(const way of local.elements)for(const p of way.geometry){p.lat+=17.3616-17.42;p.lon+=78.4747-78.41}
  globalThis.fetch=async url=>Response.json(url.includes('kind=junction')?local:createFixture())
  await ui.streetAction('streetRetry')
  singleScene()
  assert.equal(ui.streetBearings().filter(Number.isFinite).length,4)
  assert.match(find('#junctionStatus').innerHTML,/OpenStreetMap streets/)
  assert.equal(bearingCrossing(osrmRoutes(createFixture()),[17.3616,78.4747]),null)
  let late
  globalThis.fetch=async url=>url.includes('kind=junction&a=1')?new Promise(resolve=>late=resolve):Response.json(local)
  ui.streetChange('junctionArea',1)
  ui.streetChange('junctionArea',6)
  late(Response.json({elements:[]}))
  await wait(10)
  singleScene()
 }finally{
  ui.watchStage('');geo.unmount();globalThis.fetch=old
  delete globalThis.document;delete globalThis.ResizeObserver;delete globalThis.Image
 }
})

test('Street mode adapts the 3D camera to four mapped approaches on phones and desktops',async()=>{
 const {camera}=await import('./public/cityscape.js')
 const {approachBearings}=await import('./public/streets.js')
 const point=[17.4435,78.3772],bearings=[39,126,215,310]
 const angles=approachBearings(bearingCrossing([{crossings:[{point,bearings}]}],point))
 assert.deepEqual(angles.map(Math.round),bearings)
 for(const [w,h] of [[363,287],[740,411]]){
  const adapted=camera(w,h,1,angles),defaultView=camera(w,h)
  assert.deepEqual(adapted([0,0]),defaultView([0,0]))
  for(const corner of [[12,0],[0,12],[-12,0],[0,-12]]){
   assert(adapted(corner).every(Number.isFinite))
   assert.notDeepEqual(adapted(corner),defaultView(corner))
  }
 }
})
