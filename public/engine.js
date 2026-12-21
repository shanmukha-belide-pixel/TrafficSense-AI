import {avg,sum,clamp,random,ids,graph,key,neighbor,direction,junction,search,plan,schedule,infer,model,predict,level,classes,state,update,algorithms} from './ai.js'
export const defaults={seed:42,rates:[12,15,11,13],weather:'Clear',mode:'Adaptive',speed:1,min:6,max:28,fixed:16,wait:40,priority:2,alpha:.2,gamma:.92,epsilon:.18,episodes:50,limit:6,width:2,notify:true,theme:'Dark',peak:false}
export const scenarios=['Normal traffic','Morning rush hour','Evening rush hour','Heavy congestion','Emergency ambulance','Road accident','Road construction','Heavy rainfall','Multiple emergency vehicles','Random conditions']
export function scenario(name,base){
 let s={...base,rates:defaults.rates.slice(),peak:false,weather:'Clear',preset:name},rng=random(base.seed)
 switch(scenarios.indexOf(name)){
 case 1:s.rates=[32,41,12,17];s.peak=true;break
 case 2:s.rates=[12,15,38,41];s.peak=true;break
 case 3:s.rates=[41,44,40,40];s.peak=true;break
 case 7:s.weather='Heavy rain';break
 case 9:s.rates=s.rates.map(()=>Math.floor(10+rng()*32));s.weather=rng()<.5?'Rain':'Clear'
 }return s
}
export const agentInfo=[
 ['Vehicle Detection','Simple reflex','Scan lanes and classify vehicles','ScanLine','cyan'],
 ['Route Search','Goal-based','Explore connected roads','Network','blue'],
 ['Route Optimization','Utility-based','Minimize travel time','Route','purple'],
 ['Signal Scheduling','Utility-based','Allocate safe green intervals','TrafficCone','green'],
 ['Logical Reasoning','Rule-based','Infer priorities and restrictions','BrainCircuit','amber'],
 ['Traffic Knowledge','Knowledge-based','Link roads, signals and vehicles','Database','blue'],
 ['Emergency Planning','Goal-based planning','Coordinate green corridors','Siren','red'],
 ['Congestion Prediction','Probabilistic','Forecast congestion risk','ChartNoAxesCombined','cyan'],
 ['Adaptive Learning','Learning','Estimate action values','GraduationCap','purple'],['Route Advisor','Utility-based','Suggest best route from initial to final path','Navigation','green']]
export const axes=['N–S','E–W'],types=['Car','Motorcycle','Bus','Truck','Ambulance','Fire engine','Police'],sizes=[4,2.3,9,7,5,8,4]
export const isOpen=e=>!e||(!e.blocked&&!e.accident)
export function safety(s,want,cfg,occupied){
 if(s.phase==='Green'&&s.age>=cfg.min&&want!==s.axis&&[0,1].includes(want)){s.phase='Yellow';s.age=0;s.target=want}
 else if(s.phase==='Yellow'&&s.age>=3){s.phase='All red';s.age=0}
 else if(s.phase==='All red'&&s.age>=2&&!occupied){s.axis=s.target;s.phase='Green';s.age=0}
}
class Agent{
 constructor(i){this.id=i;this.enabled=true;this.count=0;this.log=[];this.ms=0}
 run(sim,obs,fn,to='Coordinator'){
 if(!this.enabled)return
 let t=performance.now(),[decision,why,action,value]=fn()
 this.ms=performance.now()-t;this.count++
 let event={id:this.id,time:sim.time,obs,decision,why,action,to}
 this.log.unshift(event);this.log.length=Math.min(18,this.log.length);sim.events.unshift(event);sim.events.length=Math.min(150,sim.events.length)
 return value
 }}
export class City{
 constructor(config={},Q={},lite=false){
 this.cfg={...defaults,...config};this.Q=Q;this.lite=lite;this.rng=random(this.cfg.seed)
 this.g=graph();this.time=0;this.serial=0;this.lanes={};this.entries=[];this.events=[];this.missions=[];this.agents=agentInfo.map((_,i)=>new Agent(i))
 this.history=[];this.samples=[];this.evaluations=[];this.pending=[];this.records=[];this.totals={done:0,wait:0,journey:0,max:0,stages:[0,0,0]}
 this.signals=ids.map(i=>({axis:i%2,phase:'Green',age:0,target:1-i%2,manual:null,served:0,holds:[0,0],timing:[16,16]}))
 for(let i of ids)for(let d=0;d<4;d++){
 let j=neighbor(i,d),prev=neighbor(i,(d+2)%4)
 let l={i,d,j,road:this.g[key(i,j)],len:j<0?100:this.g[key(i,j)].length,cars:[]};this.lanes[i+':'+d]=l
 if(prev<0){let a={i:-1,j:i,d,len:112,cars:[]};this.entries.push(a);this.lanes['in'+i+':'+d]=a}
 }
 this.all=Object.values(this.lanes);this.inbound=ids.map(i=>this.all.filter(l=>l.j===i))
 if(config.preset===scenarios[5])this.g['5-6'].accident=true
 if(config.preset===scenarios[6])this.g['1-5'].blocked=true
 this.scan()
 }
 activate(){
 let n=scenarios.indexOf(this.cfg.preset)
 if(n===4||n===8)this.dispatch(0,11,4,this.cfg.priority)
 if(n===8)this.dispatch(8,3,5,3)
 }
 toggle(i){if(i!==0&&i!==3)this.agents[i].enabled=!this.agents[i].enabled}
 spawn(l,type,mission){
 let tail=l.cars.at(-1),pos=mission?l.len-16:0
 if(tail)pos=Math.min(pos,tail.p-sizes[tail.type]-3)
 if(pos<0)return false
 const stripe=tail?((tail.stripe??tail.id)+1)%3:this.serial%3
 l.cars.push({id:++this.serial,stripe,type,p:pos,wait:0,stopped:0,mission,since:this.time,speed:0})
 return true
 }
 dispatch(start,end,type,priority){
 if(start===end||!this.agents[6].enabled)return false
 let route=this.agents[6].run(this,types[type]+' • '+junction(start)+' to '+junction(end),()=>{
 let r=plan(this.g,start,end,this.cfg.weather)
 return [r.p.length?'Corridor requested at '+junction(start):'No available corridor',r.p.length?r.p.map(junction).join(' → ')+' • '+Math.round(r.c)+' s free-flow estimate':'All paths blocked','A* planning',r]},'Signal Scheduling')
 if(!route.p.length)return false
 let d=direction(start,route.p[1]),l=this.inbound[start].find(l=>l.d===d&&isOpen(l.road))||this.inbound[start].find(l=>isOpen(l.road))
 let m={type,priority,start,end,route,k:0,created:this.time,done:null,steps:[],status:'Approaching '+junction(start)}
 if(!l||!this.spawn(l,type,m)){
 this.agents[6].run(this,junction(start),()=>['Dispatch held','No free approach space','Request rejected'])
 return false
 }
 this.missions.unshift(m);return true
 }
 // Keep traffic on the same side of each stop line after a road edit.
 // Both directions must fit before either lane is updated.
 resizeRoad(key,length){
  const road=this.g[key]
  if(!road||!Number.isFinite(length)||length<100||length>600)return false
  const changes=[]
  for(const lane of this.all.filter(l=>l.road===road)){
   let limit=length
   const positions=[]
   for(const v of lane.cars){
    const remaining=lane.len-v.p
    const target=remaining<=10?length-remaining:v.p<=13?v.p:
     13+(v.p-13)*(length-23)/(lane.len-23)
    const p=Math.min(limit,target)
    if(p<0||p<Math.min(13,v.p)||remaining<=10&&p<target)return false
    positions.push(p)
    limit=p-sizes[v.type]-2.5
   }
   changes.push({lane,positions})
  }
  road.length=length
  for(const {lane,positions} of changes){
   lane.len=length
   lane.cars.forEach((v,i)=>v.p=positions[i])
  }
  this.scan()
  return true
 }
 syncRoadLengths(){
  for(const lane of this.all)if(lane.road)lane.len=lane.road.length
 }
 scan(){
 let vehicles=[],byDir=[0,0,0,0],counts=types.map(()=>0),stuck=0
 for(let e of Object.values(this.g))e.load=0
 for(let l of this.all){
 let queue=0
 for(let v of l.cars){vehicles.push(v);counts[v.type]++;byDir[l.d]++;if(v.stopped){queue++;stuck++}}
 if(l.road)l.road.load+=(queue*4+l.cars.length*1.65)
 }
 this.vehicles=vehicles
 this.obs={n:vehicles.length,byDir,counts,stuck,emergency:sum(counts.slice(4)),wait:avg(vehicles.map(v=>v.wait)),max:Math.max(0,...vehicles.map(v=>v.wait)),congestion:100*stuck/(vehicles.length||1)}
 this.signals.forEach((s,i)=>{
 s.q=[0,0];s.w=[0,0];s.density=[0,0];s.em=null;s.occupied=false
 for(let l of this.inbound[i]){
 let a=l.d%2
 for(let v of l.cars){if(v.p>l.len-90){s.density[a]++;if(v.stopped)s.q[a]++;s.w[a]=Math.max(s.w[a],v.stopped)}
 if(v.p>l.len-10)s.occupied=true
 if(v.mission&&v.p>l.len-95&&(!s.em||v.mission.priority>s.em.m.priority))s.em={a,m:v.mission,id:v.id,d:l.d}
 }}
 for(let d=0;d<4;d++)if(this.lanes[i+':'+d].cars.some(v=>v.p<13))s.occupied=true
 })
 }
 facts(i){
 let s=this.signals[i],x=[]
 if(Math.max(...s.density)>=6)x.push('Dense')
 if(Math.max(...s.w)>=this.cfg.wait)x.push('Overdue')
 if(s.em)x.push('Emergency')
 if(this.inbound[i].some(l=>!isOpen(l.road)))x.push('Blocked')
 if(s.phase!=='Green'||s.manual!=null&&s.manual!==s.axis)x.push('Conflict')
 return x
 }
 coordinate(){
 this.scan()
 let {obs:o,cfg:c,agents:A,time:t}=this,focused=Math.floor(t/5)%12
 if(!this.lite){
 A[0].run(this,o.byDir.join(' / ')+' by direction',()=>[o.n+' vehicles detected',o.stuck+' queued • '+o.emergency+' emergency','Shared lane counts',o],'Traffic Knowledge')
 if(t%7===0)A[5].run(this,o.n+' vehicle records',()=>{this.knowledge=this.knowledgeRows();return ['Network state updated',this.knowledge.length+' related facts','Published road and signal facts']},'Logical Reasoning')
 if(t%5===0)A[4].run(this,junction(focused)+' • '+(this.facts(focused).join(', ')||'Normal flow'),()=>{
 let r=infer(this.facts(focused));return [r.ok?'Priority raised at '+junction(focused):'Rules checked at '+junction(focused),r.steps.join(' • ')||'No additional priority required','Sent constraints']},'Signal Scheduling')
 if(t%15===0)this.solve(0,11,0);if(t%15===7)this.solve(0,11,6)
 if(t%10===0)this.forecast()
 }
 for(let [i,s] of this.signals.entries()){
 let a=s.axis,b=1-a,em=s.em?.a??-1
 for(let k of [0,1])s.holds[k]=s.density[k]&&(a!==k||s.phase!=='Green')?s.holds[k]+1:0
 let decision=()=>{
 const info=schedule(s.q,s.w,em,c.min,c.max);s.timing=info.values;s.scores=info.scores
 let want=a,reason='current phase has capacity'
 if(c.mode==='Fixed time'){s.timing=[c.fixed,c.fixed];if(s.age>=c.fixed){want=b;reason='fixed interval elapsed'}}
 else if(c.mode==='Manual'){want=s.manual??a;reason='manual phase request'}
 else {
 if(s.age>=Math.max(12,s.timing[a])||(s.age>=10&&s.density[b]&&s.scores[b]>s.scores[a]+10)){want=b;reason='phase budget or queue priority'}
 if(c.mode==='Q-learning'&&A[8].enabled){
 let q=this.Q[state(s.q,s.w,a)];if(q){want=q[1]>q[0]?b:a;reason='learned values '+q.map(x=>x.toFixed(1)).join(' / ')}
 }}
 if(A[4].enabled&&c.mode==='Adaptive'&&s.age>=10&&s.density[b]>=6&&s.density[a]<4&&infer(this.facts(i)).ok){want=b;reason='high density rule'}
 if(s.age>=c.max&&s.density[b]){want=b;reason='maximum green reached'}
 if(em>=0&&A[6].enabled){want=em;reason='emergency priority '+s.em.m.priority}
 if(s.holds[b]>=c.wait||s.age>=c.max&&s.holds[b]>=c.min){want=b;reason='fairness limit'}
 s.request=want;s.reason=reason
 if(!this.lite&&t%3===0&&i===Math.floor(t/3)%12) return [(want===a?'Maintain ':'Request ')+axes[want]+' at '+junction(i),reason+' • scores '+s.scores.map(v=>v.toFixed(1)).join(' / '),'Green budgets '+s.timing.join(' / ')+' s']
 }
 if(!this.lite&&t%3===0&&i===Math.floor(t/3)%12)A[3].run(this,'Queues '+s.q.join(' / ')+' • waits '+s.w.join(' / ')+' s',decision,'Safety controller')
 else decision()
 if(!this.lite&&t%11===0&&i===focused)A[8].run(this,junction(i)+' • '+s.q.join(' / ')+' queued',()=>{
 let k=state(s.q,s.w,a),q=this.Q[k];return [q?'Policy evaluated at '+junction(i):'Training sample captured',q?'Q values '+q.map(n=>n.toFixed(2)).join(' / '):'Queue and wait state '+k,'Recorded safe policy example']},'Signal Scheduling')
 if(!this.lite&&s.phase==='Green'&&s.age>=c.min&&t%4===0)if(A[8].enabled)this.samples.push({x:[s.q[a],s.q[b],Math.round(s.w[b]),s.age],y:+(s.request!==a)})
 }
 if(this.samples.length>600)this.samples.splice(0,this.samples.length-600)
 if(!this.lite&&t%5===0){
 let a=this.totals,last=this.history.at(-12)
 this.history.push({time:t,n:o.n,wait:o.wait,congestion:o.congestion,max:o.max,done:a.done,flow:a.done-(last?.done||0),entered:this.serial,journey:a.journey/(a.done||1)})
 if(this.history.length>720)this.history.shift()
 }
 }
 solve(i,j,alg){
 let id=alg<5?1:2
 return this.agents[id].run(this,junction(i)+' to '+junction(j)+' • '+this.cfg.weather,()=>{
 let r=search(this.g,i,j,alg,this.cfg.limit,this.cfg.width,this.cfg.weather)
 this.records.unshift({time:this.time,i,j,alg,cost:r.c,path:r.p,ms:r.ms});if(this.records.length>100)this.records.pop()
 return [r.p.length?(id===1?'Path found to ':'Route optimized to ')+junction(j):'No path found',algorithms[alg]+' • '+r.trace.length+' expansions • '+Math.round(r.c)+' s',r.p.map(junction).join(' → ')||'Check closures',r]},'Coordinator')
 }
 forecast(){
 let o=this.obs,es=Object.values(this.g)
 for(let p of this.pending.filter(p=>p.t<=this.time))this.evaluations.push({...p,actual:level(o.congestion)})
 this.pending=this.pending.filter(p=>p.t>this.time)
 if(this.evaluations.length>180)this.evaluations.shift()
 this.agents[7].run(this,o.n+' vehicles • '+this.cfg.weather,()=>{
 let x=[o.n<110?0:o.n<205?1:2,+(this.cfg.weather!=='Clear'),+this.cfg.peak,+es.some(e=>e.accident),+es.some(e=>e.blocked),level(this.history.at(-3)?.congestion||0)]
 let p=predict(model,x);this.prediction={...p,x};this.pending.push({t:this.time+30,y:p.choice})
 return [classes[p.choice]+' congestion predicted',Math.round(Math.max(...p.p)*100)+'% probability in 30 s','Scheduled evaluation']})
 }
 knowledgeRows(){
 return [['City','weather',this.cfg.weather],['Regulation','minimum green',this.cfg.min+' s'],['Regulation','clearance','3 s yellow + 2 s all red'],...Object.values(this.g).map(e=>[junction(e.i),e.accident?'accident':e.blocked?'closed':'connects to',junction(e.j)]),...this.signals.flatMap((s,i)=>[[junction(i),'signal',axes[s.axis]+' '+s.phase],[junction(i),'queue',sum(s.q)+' waiting']]),...this.all.flatMap(l=>l.cars.map(v=>[types[v.type]+' '+v.id,'approaches',l.j<0?'Exit':junction(l.j)]))]
 }
 tick(){
 // One second, four collision-limited integration substeps.
 this.coordinate()
 for(let l of this.entries){
 let r=this.rng(),k=this.rng();if(r<this.cfg.rates[l.d]/60)this.spawn(l,k<.72?0:k<.85?1:k<.93?2:3)
 }
 for(let s of this.signals){safety(s,s.request,this.cfg,s.occupied);s.age++;this.totals.stages[['Green','Yellow','All red'].indexOf(s.phase)]++}
 let speed=this.cfg.weather==='Clear'?12:this.cfg.weather==='Rain'?9:7
 for(let sub=0;sub<4;sub++){
 let transfers=[]
 for(let l of this.all){
 let ahead=Infinity
 for(let v of l.cars){
 let m=v.mission,s=this.signals[l.j],d=l.d,limit=ahead
 if(s&&m&&m.k<m.route.p.length-1){
 let dest=m.route.p[m.k+1]
 if(!isOpen(this.g[key(l.j,dest)])){
 let reroute=plan(this.g,l.j,m.end,this.cfg.weather)
 if(reroute.p.length){m.route=reroute;m.k=0;dest=reroute.p[1];m.steps.push({time:this.time,text:'Replanned at '+junction(l.j)})}
 else m.status='Waiting for an open route'
 }
 d=direction(l.j,dest)??d
 }
 // Divert the ordinary queue ahead of a replanned emergency movement.
 if(s&&!m&&s.em?.d===l.d&&!isOpen(this.lanes[l.j+':'+l.d].road)){
 let path=s.em.m.route.p,at=s.em.m.k
 if(path[at]===l.j&&path[at+1]!=null)d=direction(l.j,path[at+1])??d
 }
 let finish=m&&l.j===m.end,next=s&&!finish?this.lanes[l.j+':'+d]:null,tail=next?.cars.at(-1)
 // Account for the rear of a long vehicle on the far side of the junction.
 if(tail)limit=Math.min(limit,l.len+tail.p-sizes[tail.type]-2.5)
 if(s&&v.p<=l.len-10){
 let green=s.phase==='Green'&&s.axis===l.d%2
 let turn=s.em&&s.em.a===s.axis&&s.em.d!==l.d&&(!isOpen(this.lanes[l.j+':'+s.em.d].road)||this.inbound[l.j].some(x=>x.cars[0]?.id===s.em.id))
 if(!green||turn||d!==l.d&&s.occupied||!isOpen(next?.road)||tail&&tail.p-sizes[tail.type]<14||m&&s.em&&v.id!==s.em.id&&s.em.a===l.d%2&&s.em.d!==l.d)limit=Math.min(limit,l.len-10)
 }
 let move=Math.max(0,Math.min(speed*.25,limit-v.p))
 v.p+=move;v.speed=move*4
 if(move<.01){v.wait+=.25;v.stopped+=.25}else v.stopped=0
 ahead=v.p-sizes[v.type]-2.5
 if(v.p>=l.len)transfers.push({l,v,next,finish})
 }}
 for(let {l,v,next,finish} of transfers){
 let m=v.mission
 if(l.cars[0]!==v)continue
 // Count actual crossings in training too. Only the dashboard needs the event log.
 if(l.j>=0){
  const signal=this.signals[l.j]
  signal.served=(signal.served??0)+1
  if(!this.lite){
   const passes=signal.passes??=[]
   while(passes.length&&passes[0][0]<=this.time-59)passes.shift()
   passes.push([this.time+1,l.d])
  }
 }
 l.cars.shift();v.p-=l.len
 if(m){m.steps.push({time:this.time+1,text:'Cleared '+junction(l.j)+' • priority released'});m.k++
 m.status=finish?'Arrived':'Approaching '+junction(next.j)
 if(finish){m.done=this.time+1;this.agents[6].run(this,types[m.type]+' at '+junction(m.end),()=>['Corridor released','Journey completed in '+(m.done-m.created)+' s','Normal scheduling restored'])}}
 if(next)next.cars.push(v)
 else{let a=this.totals;a.done++;a.wait+=v.wait;a.max=Math.max(a.max,v.wait);a.journey+=this.time+1-v.since
 if(!this.lite){
  const trips=a.byDirection??=[[0,0],[0,0],[0,0],[0,0]]
  trips[l.d][0]++;trips[l.d][1]+=this.time+1-v.since
 }
 }
 }
 }
 this.time++
 }
 run(n){for(let k=0;k<n;k++)this.tick();this.scan();return this}
}
export function trainEpisode(cfg,Q,seed){
 let rng=random(seed+93),c=new City({...cfg,mode:'Manual',seed},Q,true),reward=0,changes=0,trace=[]
 c.run(20)
 for(let step=0;step<20;step++){
 let rows=c.signals.map((s,i)=>{
 let k=state(s.q,s.w,s.axis),row=Q[k]||[0,0],explore=rng()<cfg.epsilon,a=explore?+(rng()<.5):+(row[1]>row[0])
 s.manual=a?1-s.axis:s.axis
 return {i,k,a,explore,servedBefore:s.served,invalid:a&&(s.age<cfg.min||s.phase!=='Green'),q:sum(s.q),w:Math.max(...s.w)}
 })
 c.run(4)
 for(let x of rows){
 const s=c.signals[x.i],ns=state(s.q,s.w,s.axis)
 const served=s.served-x.servedBefore,queue=sum(s.q),wait=Math.max(...s.w)
 const stoppedShare=queue/Math.max(1,sum(s.density))
 const r=served+(x.q-queue)+.1*(x.w-wait)-.12*queue-stoppedShare
          -(x.invalid?2:0)-(wait>cfg.wait?3:0)
 let u=update(Q,x.k,x.a,r,ns,cfg.alpha,cfg.gamma);reward+=r;changes++
 if(!x.i)trace.push({...x,...u,r,ns,served,queue,wait,stoppedShare})
 }
 }
 return {reward:reward/changes,trace}
}
export function compare(cfg,Q,roads){
 return ['Fixed time','Adaptive','Q-learning'].map(mode=>{
 let c=new City({...cfg,mode},Q,true)
 if(roads)for(let k in roads){let {length,extra,blocked,accident}=roads[k];Object.assign(c.g[k],{length,extra,blocked,accident})}
 c.syncRoadLengths();c.activate();c.run(240);let t=c.totals
 return {mode,wait:(t.wait+sum(c.vehicles.map(v=>v.wait)))/(c.serial||1),done:t.done,congestion:c.obs.congestion}
 })
}
