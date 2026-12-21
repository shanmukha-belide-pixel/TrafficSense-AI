import assert from 'node:assert/strict'
import {test} from 'node:test'
import {random,graph,search,key,plan,algorithms,infer,schedule,model,predict,tree,classify,monte,game,update} from './public/ai.js'
import {City,safety,scenario,scenarios,defaults,sizes,trainEpisode,compare} from './public/engine.js'
test('All nine searches connect the grid. A* matches uniform cost on obstructed and congested networks',()=>{
 let g=graph(),rng=random(123)
 for(let i in algorithms)assert.equal(search(g,0,11,+i,6,3).p.at(-1),11)
 assert.equal(search(g,0,11,3,4).p.length,0)
 for(let trial=0;trial<70;trial++){
 for(let e of Object.values(g)){e.load=100*rng();e.blocked=rng()<.22}
 let a=search(g,0,11,6),b=search(g,0,11,2)
 assert(Math.abs(a.c-b.c)<1e-8)
 a.p.slice(1).forEach((n,i)=>assert(!g[key(n,a.p[i])].blocked))
 }
 g['0-1'].accident=true;g['0-4'].blocked=true;assert.equal(plan(g,0,11).p.length,0)
})
test('Every green change requires minimum green, three yellow seconds, and an empty all-red clearance',()=>{
 let s={age:0,phase:'Green',axis:0}
 for(let i=0;i<15;i++){
 safety(s,1,defaults,i<14)
 assert.equal(s.phase,i<6?'Green':i<9?'Yellow':i<14?'All red':'Green')
 assert.equal(s.axis,i<14?0:1);s.age++
 }
})
test('Ten scenarios maintain spacing, clearance, nonconflicting movements and vehicle conservation',()=>{
 for(let p of scenarios){
 let c=new City(scenario(p,defaults)).run(90);c.activate()
 for(let t=0;t<460;t++){
 let prev=c.signals.map(s=>[s.phase,s.age,s.axis])
 c.tick()
 c.signals.forEach((s,i)=>{
 if(prev[i][2]!==s.axis){assert.equal(prev[i][0],'All red');assert(prev[i][1]>=2);assert.equal(s.occupied,false)}
 if(s.phase==='Yellow'&&prev[i][0]==='Green')assert(prev[i][1]>=defaults.min)
 let crossing=c.inbound[i].filter(l=>l.cars.some(v=>v.p>l.len-10)).map(l=>l.d%2)
 assert(new Set(crossing).size<=1)
 })
 let count=0
 for(let l of c.all){count+=l.cars.length;for(let k=1;k<l.cars.length;k++)assert(l.cars[k-1].p-sizes[l.cars[k-1].type]-l.cars[k].p>=2.49999,p+' '+c.time)}
 assert.equal(count+c.totals.done,c.serial)
 }
 for(let m of c.missions){assert(m.done>m.created);assert.equal(m.steps.length,m.route.p.length)}
 }
})
test('Emergency priority, replanning and disabled agent behavior',()=>{
 let c=new City().run(80);assert(c.dispatch(0,11,4,3));let m=c.missions[0]
 c.g[key(0,m.route.p[1])].blocked=true
 c.run(350);assert(m.steps.some(s=>s.text.includes('Replanned')));assert(m.done)
 c.toggle(6);assert.equal(c.dispatch(0,11,4,3),false)
 c.toggle(0);c.toggle(3);assert(c.agents[0].enabled&&c.agents[3].enabled)
})
test('Rule chaining, CSP backtracking, Bayesian normalization and decision tree learning',()=>{
 assert(infer(['Emergency']).ok);assert(infer(['Blocked'],'Exclude').ok);assert(!infer(['Overdue'],'Hold').ok)
 let s=schedule([15,2],[15,0],0);assert(s.values[0]>s.values[1]);assert(s.trace.some(t=>t.msg.startsWith('Pruned')))
 let p=predict(model,[2,1,1,1,1,2]);assert(Math.abs(p.p.reduce((x,y)=>x+y)-1)<1e-10);assert.equal(p.choice,2)
 let t=tree([{x:[0],y:0},{x:[1],y:1}]);assert.equal(classify(t.root,[1]),1)
})
test('Q-learning, reproducible simulations, minimax, pruning and MCTS',()=>{
 let q={};assert.equal(update(q,'s',1,4,'x',.5,.9).after,2)
 trainEpisode(defaults,q,190);assert(Object.keys(q).length>1)
 let trial=compare(defaults,q);assert.deepEqual(trial,compare(defaults,q))
 let leaves=[3,5,6,9,1,2,0,4];assert.equal(game(leaves,true).result,game(leaves,false).result)
 assert(game(leaves,true).visited<8);assert.equal(monte(leaves,31,42).at(-1).counts[0],31)
})
test('3D junction telemetry counts only the last minute and accounts for completed trips by direction',async()=>{
 const {metrics,twinPanel}=await import('./public/twin.js')
 const sim=new City().run(300)
 for(let i=0;i<12;i++){
  const m=metrics(sim,i)
  assert.equal(m.volume,m.bins.flat().reduce((sum,v)=>sum+v,0))
  assert(m.occupancy>=0&&m.occupancy<=100)
  assert.equal(m.queue,sim.signals[i].q.reduce((x,y)=>x+y,0))
 }
 const {byDirection,done,journey}=sim.totals
 assert.equal(byDirection.reduce((sum,[count])=>sum+count,0),done)
 assert.equal(byDirection.reduce((sum,[,time])=>sum+time,0),journey)
 sim.signals[5].passes=[[240,1],[241,2],[291,3],[300,1]]
 assert.deepEqual(metrics(sim,5).bins,[[1,0],[0,0],[0,0],[0,0],[0,0],[0,2]])
 const html=twinPanel(sim,5,'bengaluru',false)
 assert.match(html,/BLR-J06/)
 assert.match(html,/Resume simulation/)
 assert.equal((html.match(/data-action="twinNode:/g)||[]).length,12)
})
test('The perspective scene tracks interpolated vehicles, signals and overlays across desktop and phone dimensions',async()=>{
 const {cityVehicles,camera}=await import('./public/cityscape.js')
 const {captureCars,vehiclePositions}=await import('./public/motors.js')
 const sim=new City().run(300)
 captureCars(sim,5,1000)
 const now=performance.now()
 sim.run(1)
 let start=vehiclePositions(sim,5,now),end=vehiclePositions(sim,5,now+1000)
 assert(start.length>4&&end.some((p,i)=>p.front!==start[i].front))
 const text=[]
 let shapes=0
 const check=(...args)=>{assert(args.every(Number.isFinite));shapes++}
 const ctx=new Proxy({lineTo:check,moveTo:check,measureText:()=>({width:45}),fillText:v=>text.push(v),createLinearGradient:()=>({addColorStop(){}})},{get:(o,k)=>o[k]??(()=>{})})
 for(const [w,h] of [[340,295],[1050,460],[1720,720]]){
  const P=camera(w,h)
  assert.deepEqual(P([0,0]).slice(0,2),[w/2,h*.445])
  cityVehicles(ctx,w,h,1,sim,5,true,now)
  assert(shapes>200)
  assert.equal(text.filter(v=>v.endsWith(w<520?'/min':' veh/min')).length,4)
  text.length=0
  cityVehicles(ctx,w,h,1.25,sim,5,false,now)
  assert.equal(text.length,0)
 }
})
test('3D vehicles stay inside the three marked lanes, including restored vehicles without a valid stripe',async()=>{
 const {laneCentre}=await import('./public/cityscape.js')
 for(let type=0;type<sizes.length;type++)for(const stripe of [0,1,2,3,-1,1.5,null,undefined,NaN]){
  const centre=laneCentre({id:119,type,stripe})
  assert([1.5,4.5,7.5].includes(centre))
  if([0,1,2].includes(stripe))assert.equal(centre,1.5+stripe*3)
  // The widest body plus trim is 1.14 m either side of the vehicle centre.
  assert(centre-1.14>.17&&centre+1.14<8.84)
 }
})
test('Both cameras mask the projected building faces before painting moving vehicles',async()=>{
 const {camera,buildingMasks,cityVehicles}=await import('./public/cityscape.js')
 const sim=new City().run(300)
 for(const [w,h,zoom,bearings] of [[1528,549,1,null],[374,295,.78,[40,113,216,300]],[990,465,1.52,[342,85,176,255]]]){
  const masks=buildingMasks(camera(w,h,zoom,bearings))
  assert.equal(masks.length,4)
  const calls=[]
  let outline=[],depth=0
  const ctx=new Proxy({
   beginPath(){outline=[]},moveTo(x,y){outline.push([x,y])},lineTo(x,y){outline.push([x,y])},
   save(){depth++},restore(){depth--},
   clip(rule){assert.equal(rule,'evenodd');calls.push(outline)},
   fill(){assert.equal(calls.length,4);assert(depth>0)},
   createLinearGradient(){return {addColorStop(){}}}
  },{get:(o,k)=>o[k]??(()=>{})})
  cityVehicles(ctx,w,h,zoom,sim,5,false,0,0,bearings)
  assert.equal(depth,0)
  assert.deepEqual(calls,masks.map(face=>face.map(([x,y])=>[x,y])))
  for(const face of calls){
   assert(face.flat().every(Number.isFinite))
   assert.equal(face.length,6)
  }
 }
})
test('Every named area has a stable, distinct streetscape with matching building masks',async()=>{
 const {profiles}=await import('./public/profiles.js')
 const {sceneFor,areaFor,focusFor}=await import('./public/districts.js')
 const {camera,buildingMasks}=await import('./public/cityscape.js')
 const seen=new Set()
 for(const [city,profile] of Object.entries(profiles)){
  assert.equal(profile.places.length,12)
  for(const [area] of profile.places.entries()){
   const focus=focusFor(area),scene=sceneFor(city,area,focus)
   assert.equal(areaFor(focus),area)
   assert.deepEqual(scene,sceneFor(city,area,focus))
   assert.notDeepEqual(scene.blocks,sceneFor(city,area,focus,1).blocks)
   const layout=JSON.stringify(scene.blocks.map(b=>[b.kind,b.floors,b.front,b.w,b.h]))
   assert(!seen.has(layout))
   seen.add(layout)
   const buildings=scene.blocks.filter(b=>!['park','water'].includes(b.kind))
   for(const b of buildings)assert(b.front>13&&b.H>0&&b.wall&&b.accent)
   for(const bearings of [scene.bearings,[341,87,188,264]]){
    const masks=buildingMasks(camera(370,295,1,bearings),scene.blocks)
    assert.equal(masks.length,buildings.length)
    assert(masks.flat(2).every(Number.isFinite))
   }
  }
 }
 assert.equal(seen.size,72)
})
test('Road edits update both lanes and never compress a queue past a stop line',()=>{
 const sim=new City(),road=sim.g['5-6']
 const [out,back]=sim.all.filter(l=>l.road===road)
 const car=(id,p)=>({id,p,type:0,wait:0,stopped:0})
 out.cars=[car(1,out.len-10),car(2,50)]
 back.cars=[car(3,back.len-6)]
 assert(sim.resizeRoad('5-6',400))
 assert.equal(out.len,400);assert.equal(back.len,400)
 assert.equal(out.cars[0].p,390);assert.equal(back.cars[0].p,394)
 back.cars=Array.from({length:22},(_,i)=>car(3+i,390-i*7))
 assert.equal(sim.resizeRoad('5-6',100),false)
 assert.equal(out.len,400);assert.equal(road.length,400)
 assert.equal(out.cars[0].p,390)
 back.cars=[]
 assert(sim.resizeRoad('5-6',100))
 assert.equal(out.cars[0].p,90)
 assert(out.cars[1].p>=13&&out.cars[1].p<=83.5)
})

test('Controller comparisons share arrivals, initial conditions and clearance rules across all six cities',async()=>{
 const {compareSignals,comparisonCSV,duration,scenarios:cases}=await import('./public/comparison.js')
 const {profiles}=await import('./public/profiles.js')
 for(const [index,city] of Object.keys(profiles).entries()){
  const mode=Object.keys(cases)[index%4]
  const run=compareSignals(city,mode,index,42)
  assert.equal(run.frames.length,duration+1)
  assert.deepEqual(...run.frames[0])
  const csv=comparisonCSV(run).split('\r\n')
  assert.equal(csv.length,483)
  assert.equal(csv[0].split(',').length,13)
  assert(csv.every(row=>row.split(',').length===csv[0].split(',').length))
  for(const [t,[a,b]] of run.frames.entries()){
   assert.equal(a.vehicles,b.vehicles)
   assert.equal(a.share,16)
   assert(b.share>=6&&b.share<=26)
   for(const [i,r] of [a,b].entries()){
    assert(Number.isFinite(r.wait)&&r.wait>=0)
    assert(r.vehicles>=r.done+r.stopped&&r.stopped>=r.outside)
    if(t===0)continue
    const p=run.frames[t-1][i]
    assert(p.done<=r.done&&p.vehicles<=r.vehicles)
    if(p.signal.axis!==r.signal.axis){
     assert.equal(p.signal.phase,'All red')
     assert.equal(r.signal.phase,'Green')
    }
   }
  }
 }
})
test('Comparison is reproducible and the result changes with arrival demand',async()=>{
 const {compareSignals,comparisonCSV}=await import('./public/comparison.js')
 const run=seed=>comparisonCSV(compareSignals('hyderabad','surge',5,seed))
 const initial=run(42)
 assert.equal(run(42),initial)
 assert.notEqual(run(43),initial)
})

test('Backward chaining rejects cycles but still checks alternative proofs',()=>{
 const cycle=[['B','A'],['A','B'],['A','A']]
 const result=infer([],'A',cycle)
 assert.equal(result.ok,false)
 assert.deepEqual(result.facts,[])
 assert(result.proof.some(step=>step.startsWith('Skip cycle')))
 const alternate=infer(['Emergency'],'A',[...cycle,['Emergency','B']])
 assert(alternate.ok&&alternate.facts.includes('A'))
 assert.equal(infer(['A'],'A',cycle).ok,true)
})

test('Training counts local junction crossings without retaining dashboard events',()=>{
 const lite=new City(defaults,{},true).run(100)
 const full=new City(defaults).run(100)
 assert.deepEqual(lite.signals.map(s=>s.served),full.signals.map(s=>s.served))
 assert(lite.signals.every(s=>s.served>0&&!s.passes))
 const {trace}=trainEpisode(defaults,{},190)
 assert.equal(trace.length,20)
 assert(trace.some(t=>t.served>0)&&trace.some(t=>t.served===0))
 for(const [i,t] of trace.entries()){
  if(i)assert.equal(t.servedBefore,trace[i-1].servedBefore+trace[i-1].served)
  assert(t.stoppedShare>=0&&t.stoppedShare<=1)
  const local=t.served+(t.q-t.queue)+.1*(t.w-t.wait)-.12*t.queue-t.stoppedShare
  assert.equal(t.r,local-(t.invalid?2:0)-(t.wait>defaults.wait?3:0))
 }
})

test('The preview clock cannot move vehicles in a saved lab session',async()=>{
 const {captureCars,vehiclePositions}=await import('./public/motors.js')
 const lab=new City().run(180),home=new City().run(276)
 captureCars(lab,5,1000,0)
 lab.run(1)
 const before=vehiclePositions(lab,5,400).map(c=>c.front)
 captureCars(home,5,1000,0)
 home.run(1)
 assert.deepEqual(vehiclePositions(lab,5,400).map(c=>c.front),before)
 assert.notDeepEqual(vehiclePositions(home,5,0).map(c=>c.front),vehiclePositions(home,5,600).map(c=>c.front))
})

test('AI Concepts Mapping links point to the named source declarations',async()=>{
 const {readFileSync}=await import('node:fs')
 const read=path=>readFileSync(path,'utf8').split(/\r?\n/)
 const links=[...read('README.md').join('\n').matchAll(/\[`(\w+)(?:\(\))?`\]\((public\/(?:engine|ai)\.js)#L(\d+)\)/g)]
 assert(links.length>=16)
 for(const [,name,path,line] of links){
  const declaration=read(path)[Number(line)-1].trim().replace(/^export (?:function|class) /,'')
  assert.equal(declaration.split(/[({ ]/)[0],name,path+' line '+line)
 }
})

test('Route Advisor recommends the best path from initial to final path relative to selected path',async()=>{
 const {inspectPath,recommendBestRoute}=await import('./public/detours.js')
 const g=graph(),baseline=search(g,0,11,6,12,2,'Clear').p
 assert(baseline.length>=4)
 const bottleneck=key(baseline[0],baseline[1])
 g[bottleneck].extra=100
 const congested=recommendBestRoute(g,0,11,baseline,'Clear')
 assert(congested.bestPath.length>=4)
 assert.equal(congested.matchesSelected,false)
 assert(congested.saving>0)
 assert(!congested.bestPath.slice(1).some((n,i)=>key(congested.bestPath[i],n)===bottleneck))
 const matched=recommendBestRoute(g,0,11,congested.bestPath,'Clear')
 assert.equal(matched.matchesSelected,true)
 assert.equal(matched.saving,0)
 assert(matched.nextBest===null||matched.nextBest.c>=matched.bestCost)
 g['7-11'].blocked=true;g['10-11'].blocked=true
 const closed=recommendBestRoute(g,0,11,baseline,'Clear')
 assert.equal(closed.bestPath.length,0)
 assert.equal(recommendBestRoute(g,0,0,baseline,'Clear'),null)
 const bfsGraph=graph(),bfsPath=search(bfsGraph,0,11,0,12,2,'Clear').p
 const bfsRec=recommendBestRoute(bfsGraph,0,11,null,'Clear',0,6,2)
 assert.equal(bfsRec.alg,0)
 assert.equal(bfsRec.algName,'Breadth-first')
 assert.deepEqual(bfsRec.bestPath,bfsPath)
 const limited=recommendBestRoute(bfsGraph,0,11,null,'Clear',3,3,2)
 assert.equal(limited.algName,'Depth-limited')
 assert.equal(limited.bestPath.length,0)
 assert(limited.optimal.p.length>=4)
 const dfsWatch=inspectPath(bfsGraph,0,11,null,'Clear',1,12,2)
 assert.deepEqual(dfsWatch.path,search(bfsGraph,0,11,1,12,2,'Clear').p)
})

test('Route network map draws only the selected path without background grid roads or extra overlays',async()=>{
 const {draw}=await import('./public/map.js')
 const prev={doc:globalThis.document,dpr:globalThis.devicePixelRatio,img:globalThis.Image}
 const strokes=[]
 const ctx={
  lineCap:'butt',lineWidth:1,strokeStyle:'',fillStyle:'',shadowColor:'',shadowBlur:0,font:'',textAlign:'',textBaseline:'',
  setTransform(){},clearRect(){},fillRect(){},beginPath(){},closePath(){},setLineDash(){},moveTo(){},lineTo(){},arc(){},
  fill(){},rect(){},roundRect(){},fillText(){},save(){},restore(){},translate(){},rotate(){},
  measureText:()=>({width:40}),stroke(){strokes.push(this.strokeStyle)}
 }
 globalThis.devicePixelRatio=1
 globalThis.document={body:{classList:{contains:()=>false}}}
 globalThis.Image=class{constructor(){this.style={};this.dataset={}}}
 try{
  const canvas={
   width:0,height:0,clientWidth:700,clientHeight:420,
   parentElement:{querySelector:()=>({children:[],append(){}})},
   getContext:()=>ctx
  }
  const sim=new City(defaults,{},true).run(30)
  draw(canvas,sim,{route:true,city:'hyderabad',start:0,end:2,path:[0,1,2],bestPath:[0,1,5,6,2],alternate:[0,4,5,6,2]})
  assert.equal(strokes.filter(s=>s==='#28d3ff').length,2)
  assert.equal(strokes.filter(s=>s==='#30e5a5').length,0)
  assert.equal(strokes.filter(s=>s==='#12253de6').length,2)
  assert.equal(strokes.filter(s=>s==='#627793'||s==='#1c2a40cc').length,0)
 }finally{
  globalThis.document=prev.doc;globalThis.devicePixelRatio=prev.dpr;globalThis.Image=prev.img
 }
})

test('Python AI client uses backend when present and skips GitHub Pages static origins cleanly',async()=>{
 const {pythonState,probePythonBackend,callPythonAI}=await import('./public/ai-client.js')
 const prevFetch=globalThis.fetch,prevLoc=globalThis.location
 try{
  globalThis.location={protocol:'https:',hostname:'shanmukha-belide-pixel.github.io',search:''}
  let calls=0
  globalThis.fetch=async()=>{calls++;return new Response(JSON.stringify({runtime:'python',version:'3.14.3'}),{status:200})}
  assert.equal(await probePythonBackend(true),false)
  assert.equal(calls,0)
  globalThis.location={protocol:'http:',hostname:'127.0.0.1',search:''}
  assert.equal(await probePythonBackend(true),true)
  assert.equal(pythonState.version,'3.14.3')
  globalThis.fetch=async(url,opt)=>{
   assert.equal(url,'/api/ai/infer')
   assert.equal(JSON.parse(opt.body).goal,'Priority')
   return new Response(JSON.stringify({ok:true,backend:'python',ms:0.42,facts:['Emergency','Preempt','Priority'],okResult:true}),{status:200})
  }
  const res=await callPythonAI('infer',{facts:['Emergency'],goal:'Priority'})
  assert.equal(res.backend,'python')
 }finally{
  Object.assign(pythonState,{checked:false,available:false,version:'',runtime:'browser',endpoints:[]})
  globalThis.fetch=prevFetch;globalThis.location=prevLoc
 }
})
