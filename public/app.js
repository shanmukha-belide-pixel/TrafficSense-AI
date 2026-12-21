import {showcase,setDemoArea,mountShowcase,playFrame,leaveShowcase,demoAction} from './showcase.js'
import {homePage} from './home.js'
import {areaFor,focusFor} from './districts.js'
import {profiles,cityConfig} from './profiles.js'
import {roadCharts,refreshRoadCharts,changeChartMode} from './road-charts.js'
import {twinPanel,twinUpdate,twinAction,twinFrame} from './twin.js'
import {realStage,geographicChange,geographicAction,mountReal,unmountReal,refreshReports,setRealLayer} from './real.js'
import {configureMap,geoAction} from './geo.js'
import {scenarioLab} from './cities.js'
import {watchStage,startStreets,streetAction,streetChange,streetView,streetLocation,streetBearings,drawStreets} from './streets.js'
import {inspectPath,segmentName,recommendBestRoute} from './detours.js'
import {captureCars} from './motors.js'
import {cityID,changeMode} from './cities.js'
import {citySelect,cityMode,viewToggle,changeCity,simulationCityPresets,fromPreset,cityDashboard,mountCity,refreshCity,selectTrial,areaSelect,cityAction} from './cities.js'
import {avg,sum,key,classes,inputs,model,predict,algorithms,search,plan,load,blocked,cost,ids,tree,classify,infer,rules,junction,clamp} from './ai.js'
import {City,defaults,scenario,scenarios,agentInfo,axes,types,trainEpisode,compare} from './engine.js'
import {pythonState,probePythonBackend,onPythonState,callPythonAI} from './ai-client.js'
import {view,track,resetView,zoom,draw,attach,remaining} from './map.js'
import {$,$$,esc,ic,btn,badge,chip,row,actions,stack,info,box,bar,panel,pad,layout,sel,field,fields,input,range,check,nodes,roadList,table,record,stats,pct,live,legend,node,steps,format,duration,chart,spark,plot} from './ui.js'
import {lab,labAction,labChange,labDraw,stopLab} from './lab.js'
let reportLab=false,useTwin=true,useStreets=true,watched=null,advice=null,adviceAt=-1,previousAlert='',lastAdvisorKey='',pyAdvisorSig='',pyAdvisorMs=null
const pages=[
 ['Home','House'],['Command Center','LayoutDashboard'],['Live Simulation','Map'],['AI Agents','Bot'],['Route Optimization','Route'],['Signal Scheduling','TrafficCone'],['Emergency Control','Siren'],['Knowledge & Logic','BrainCircuit'],['Traffic Prediction','ChartNoAxesCombined'],['Reinforcement Learning','GraduationCap'],['AI Algorithm Lab','FlaskConical'],['Analytics & Reports','ChartColumn'],['Settings','Settings'],['About','Info'],['Signal comparison','ArrowRightLeft']]
const slug=i=>pages[i][0].toLowerCase().replace(/ & /g,'-').replaceAll(' ','-')
const read=(k,d)=>{try{return JSON.parse(localStorage.getItem('ts2.'+k))??d}catch{return d}}
let failed=false
function save(k,v){try{localStorage.setItem('ts2.'+k,JSON.stringify(v))}catch{if(!failed){failed=true;toast('Browser storage is unavailable. Changes will last for this session.',true)}}}
let cfg=read('cfg',{...defaults,preset:scenarios[0]}),custom=read('custom',[]),learn=read('learn',{Q:{},history:[]}),sessions=read('sessions',[]),bench=read('bench',null)
if(!cfg||!Array.isArray(cfg.rates)||cfg.rates.length!==4||!cfg.rates.every(Number.isFinite))cfg={...defaults,preset:scenarios[0]}
if(!Array.isArray(custom))custom=[]
if(!Array.isArray(sessions))sessions=[]
if(!learn?.Q||!Array.isArray(learn.history))learn={Q:{},history:[]}
let sim=new City(cfg,learn.Q),run=true,screen=1,focus=5,road='5-6',historyWindow=300,trainTimer=null,trainTarget=0,toastTimer,source=0,dest=11,alg=6,route=null,frame=0,replay=null,picking='start',compareRoutes=[],category=4,priority=cfg.priority,goal='Priority',query='',lastRead=0
const modes=['Adaptive','Fixed time','Q-learning','Manual'],weathers=['Clear','Rain','Heavy rain'],speedOptions=[.5,1,2,4,8,16].map(v=>[v,v+'×'])
const brand='<div class="brand"><img src="logo.svg?v=2" alt=""><span>TrafficSense <span>AI</span></span></div>'
const goto=(i,t,icon='',cl='')=>btn('go:'+i,t||pages[i][0],icon,cl)
function snapshot(){
 save('cfg',sim.cfg);save('learn',learn)
 if(!simReady)return
 let {time,serial,g,signals,totals,history,events,missions,evaluations,samples,records,prediction,pending}=sim
 save('current',{laneVersion:1,randomState:sim.rng.state(),time,serial,g,signals,totals,history,events,missions,evaluations,samples,records,prediction,pending,run,agents:sim.agents,lanes:sim.all.map(l=>l.cars.map(v=>({...v,mission:missions.indexOf(v.mission)})))})
}
function restore(s){
 let {lanes,agents,g,run:running,laneVersion,...rest}=s
 if(!Array.isArray(lanes)||lanes.length!==sim.all.length||!lanes.every(Array.isArray)||
    !Array.isArray(agents)||agents.length<9||agents.length>sim.agents.length||rest.signals?.length!==sim.signals.length||
    !['missions','history','samples','pending','records','events','evaluations'].every(k=>Array.isArray(rest[k]))||
    !rest.totals||!Number.isFinite(rest.time)||!Object.keys(sim.g).every(k=>g?.[k]))throw Error('Incomplete session')
 Object.assign(sim,rest);run=running!==false
 for(const k of Object.keys(sim.g)){
  if(!Number.isFinite(g[k].length)||g[k].length<100||g[k].length>600)throw Error('Invalid road length')
  Object.assign(sim.g[k],g[k])
 }
 if(laneVersion===1)sim.syncRoadLengths()
 sim.all.forEach((l,i)=>l.cars=lanes[i].map(v=>({...v,mission:sim.missions[v.mission]})))
 // Older snapshots stored the edited graph but kept cars on the original lengths.
 if(laneVersion!==1)for(const [k,edge] of Object.entries(sim.g)){
  const lane=sim.all.find(l=>l.road===edge)
  if(lane.len!==edge.length&&!sim.resizeRoad(k,edge.length))edge.length=lane.len
 }
 sim.agents.forEach((a,i)=>{if(agents[i])Object.assign(a,agents[i])})
 sim.rng=random(s.randomState??cfg.seed);sim.scan()
}
import {random} from './ai.js'

let recovered=false,simReady=false
const savedSession=read('current',null)
function ensureSim(){
 if(simReady)return
 simReady=true
 if(!savedSession){sim.run(300);sim.activate();return}
 try{restore(savedSession)}catch{
  sim=new City(cfg,learn.Q);run=true
  sim.run(300);sim.activate();recovered=true
 }
}
if(savedSession)ensureSim()
function toast(s,force=false){if(!sim.cfg.notify&&!force)return;clearTimeout(toastTimer);$('#toast').textContent=s;$('#toast').className='show';toastTimer=setTimeout(()=>$('#toast').className='',3400)}
function modal(title,html){let el=$('#dialog');el.innerHTML=bar(title,btn('close','','X','ghost','Close'))+pad(html);if(!el.open)el.showModal()}
let pendingLab=false
function isReal(){return screen===1&&cityMode()}
function inLab(){return screen>=2&&screen<=10||screen===11&&reportLab||screen===1&&!cityMode()}
const runtimeTag=()=>pythonState.available?'Python '+esc(pythonState.version)+' AI backend':inLab()||screen===14?'Simulation lab':'Real-world data'
function nav(){
 let link=i=>'<a href="#'+slug(i)+'" class="'+(screen===i?'active':'')+'" title="'+pages[i][0]+'">'+ic(pages[i][1])+'<span>'+(i===9?'Reinforcement Learning':pages[i][0])+'</span>'+(i===3&&inLab()?'<span class="count">'+sim.agents.filter(a=>a.enabled).length+'</span>':'')+'</a>'
 let group=(s,arr)=>'<div class="navlabel">'+s+'</div>'+arr.map(link).join('')
 $('#sidebar').innerHTML=brand+'<nav>'+group('Overview',[0,1])+'<div class="navlabel">Simulation lab</div>'+[2,14,3,4,5,6,7,8,9,10].map(link).join('')+group('Reports',[11])+'</nav><div class="foot">'+link(12)+link(13)+'<div class="online">'+ic(pythonState.available?'Cpu':inLab()||screen===14?'FlaskConical':'Layers')+'<span>'+runtimeTag()+'</span></div></div>'
 $('#header').innerHTML=btn('menu','','PanelLeft','ghost','Toggle navigation')+'<span class="sep"></span><span class="muted crumb">Workspace</span>'+ic('ChevronRight','crumb muted')+'<span class="crumb">'+pages[screen][0]+'</span><div class="push row clock">'+ic('Clock3')+'<span id="clock"></span></div>'+citySelect()+btn('switchTheme','',sim.cfg.theme==='Dark'?'Sun':'Moon','ghost themeSwitch','Switch to '+(sim.cfg.theme==='Dark'?'light':'dark')+' mode')+'<span class="sep"></span>'+(inLab()?btn('notifications','','Bell','ghost bell '+(sim.time>lastRead?'new':''),'Simulation notifications'):btn('sources','','Info','ghost','Data sources'))+'<button data-action="go:12" class="avatar" title="Preferences">TS</button>'
 clock()
}
function clock(){if($('#clock'))$('#clock').innerText=new Date().toLocaleTimeString('en-US',{hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:true})}
function heading(sub='',right='',name=pages[screen][0],status=false){
 return '<div class="title"><div>'+row('<h1>'+name+'</h1>'+(status?badge(run?'Simulating':'Paused',run?'live':'amber',true):''))+(sub?'<p>'+sub+'</p>':'')+'</div>'+actions(right)+'</div>'
}
function controls(){
 return sel('scenario',[...scenarios,...simulationCityPresets().map(c=>c.name),...custom.map(c=>c.name)],sim.cfg.preset,'Traffic scenario')+btn('pause',run?'Pause':'Resume',run?'Pause':'Play','primary')+btn('reset','','RotateCcw','','Reset simulation')
}
const metrics=[['Active Vehicles','CarFront','cyan','n',''],['Avg. Wait Time','Timer','purple','wait','s'],['Congestion','Gauge','amber','congestion','%'],['Vehicles Processed','CircleCheckBig','green','done','']]
function cards(){
 return layout('metrics',...metrics.map(([name,icon,col,k,unit],idx)=>{
 let o=sim.obs,t=sim.history,x=k==='done'?sim.totals.done:o[k],base=t.findLast(r=>r.time<=sim.time-60)?.[k],delta=base?(x-base)*100/base:null,good=idx===1||idx===2?delta<=0:delta>=0
 return box('<div class="metric-top">'+chip(icon,col)+name+'</div><div class="value">'+format(x)+'<span class="unit">'+unit+'</span></div>'+spark(t.slice(-30).map(r=>r[k]),col,'spark'+k)+'<div class="delta">'+(delta==null?'Collecting baseline':'<b class="'+(good?'green':'red')+'">'+ic(delta>=0?'TrendingUp':'TrendingDown')+Math.abs(delta).toFixed(1)+'%</b> vs 1 min ago')+'</div>','metric')
 }))
}
function mapPanel(kind='city'){
 let routeMode=kind==='route',detail=kind==='detail',title=routeMode?'Route network · '+esc(profiles[cityID()].name):detail?'Intersection simulator':kind==='em'?'Emergency corridor':'Live Traffic Map'
 const tiles=routeMode?'<div class="geoTiles"></div>':'',attr=routeMode?'<div class="attribution">© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors</div>':''
 const legendHtml=routeMode?'<span><i class="purple"></i>Explored</span><span><i class="amber"></i>Frontier</span><span><i class="cyan"></i>Selected route</span>':'<span><i class="green"></i>Low</span><span><i class="amber"></i>Moderate</span><span><i class="red"></i>High</span>'
 return panel(title,'<div class="mapbox'+(routeMode?' realMap':'')+'">'+tiles+'<canvas id="network" aria-label="Interactive traffic map with twelve junctions"></canvas><div class="zoom">'+btn('zoomIn','','Plus','','Zoom in')+btn('zoomOut','','Minus','','Zoom out')+btn('fit','','LocateFixed','','Fit network')+'</div><div class="mapkey">'+legendHtml+'</div><div id="selection"></div>'+attr+'</div>',actions((detail?btn('streetJunction','Street view','Map'):'')+(!routeMode&&!detail?btn('layers','<span class="hide-phone">Layers</span>','Layers','','Map layers'):'')+btn('expand','','Maximize','ghost','Toggle full screen')),routeMode?'Route':'Map','mapcard '+(detail||routeMode||kind==='em'?'bigmap':''))
}
function feedRows(events,verbose=false){
 return events.map(e=>{let [name,,,icon,col]=agentInfo[e.id]
 return '<div class="feedrow">'+chip(icon,col)+'<div><div class="between"><h3>'+name+'</h3><time>'+duration(e.time)+'</time></div><p>'+esc(e.decision)+'</p>'+(verbose?'<p>'+esc(e.obs)+' • '+esc(e.why)+'</p><p>'+esc(e.action)+' · To '+e.to+'</p>':'')+'</div></div>'}).join('')||info('Waiting for agent observations.')
}
function feed(){
 let unique=sim.events.filter((e,i,a)=>i===a.findIndex(x=>x.id===e.id)).slice(0,5)
 return feedRows(unique)
}
function signalTable(n=12){
 if(n===5)return table(['Junction','Phase','Signal','Queue'],sim.signals.slice(0,n).map((s,i)=>[junction(i),axes[s.axis],badge(s.phase,s.phase==='Green'?'green':s.phase==='Yellow'?'amber':'red',true),sum(s.q)]))
 return table(['Junction','Phase','Signal','Queue','Timer'],sim.signals.slice(0,n).map((s,i)=>[junction(i),axes[s.axis],badge(s.phase,s.phase==='Green'?'green':s.phase==='Yellow'?'amber':'red',true),sum(s.q),remaining(s,sim.cfg)+' s']))
}
function distribution(){
 let o=sim.obs
 return stack(o.counts.map((n,i)=>n||i<5?record(types[i],n+' · '+Math.round(n*100/(o.n||1))+'%')+pct(n*100/(o.n||1),['cyan','purple','blue','green','red'][i]||'amber'):'').join(''))
}
function evaluated(){
 let e=sim.evaluations;return e.length?(100*e.filter(v=>v.actual===v.y).length/e.length).toFixed(1)+'%':'Pending'
}
function overview(){
 return stats([['Avg. journey',format(sim.totals.journey/(sim.totals.done||1))+' s'],['Active signals',sim.signals.length],['Emergency vehicles',sim.obs.emergency],['Active agents',sim.agents.filter(a=>a.enabled).length+'/'+sim.agents.length],['Forecast accuracy',evaluated()]])
}
function flowPanel(){
 return panel('Traffic Flow',pad(legend([['Vehicles entered','cyan'],['Vehicles processed','purple']]))+chart('flow'),sel('window',[[60,'Last minute'],[300,'Last 5 min'],[900,'Last 15 min']],historyWindow,'Traffic flow interval'),'Activity')
}
function dashboard(){
 if(cityMode())return cityDashboard()
 return heading('Real-time overview of the simulated traffic network',viewToggle()+controls(),'Command Center',true)+live('cards',cards())+layout('split',mapPanel(),panel('AI Agent Activity','<div class="feedbody" data-live="feed">'+feed()+'</div><div class="feedfoot">'+goto(3,'View all agents','','link')+'</div>',badge(sim.agents.filter(a=>a.enabled).length+' active','green',true),'Bot','feed'))+layout('split',flowPanel(),panel('Signal Status',live('signals',signalTable(5)),goto(5,'View all','','link'),'TrafficCone'))+box(live('overview',overview()))+layout('two',panel('Vehicle distribution',pad(live('dist',distribution()))),panel('Operations log',pad(live('events',feedRows(sim.events.slice(0,4),true))),btn('notifications','Alerts','Bell','link')))+benchmark()+scenarioLab()
}
function timingFields(){
 let c=sim.cfg;return fields(field('Control mode',sel('mode',modes,c.mode)),field('Fixed green (s)',input('fixed',c.fixed,c.min,c.max)),field('Minimum green (s)',input('min',c.min,4,15)),field('Maximum green (s)',input('max',c.max,16,60)),field('Fairness limit (s)',input('wait',c.wait,12,120)),field('Emergency priority',sel('priority',[[1,'Standard'],[2,'High'],[3,'Critical']],c.priority)))
}
function trafficFields(){
 let c=sim.cfg
 return fields(field('Simulation speed',sel('speed',speedOptions,c.speed)),field('Weather',sel('weather',weathers,c.weather)))+'<h3>Arrivals per lane / min</h3>'+fields(...['Northbound','Eastbound','Southbound','Westbound'].map((n,i)=>range('rate'+i,n,c.rates[i],0,55)))+check('peak','Peak-hour arrivals',c.peak)
}
const placeName=i=>profiles[cityID()]?.places?.[areaFor(i)]?.[0]||''
const placeLabel=i=>placeName(i)?junction(i)+' · '+placeName(i):junction(i)
const namedNodes=()=>ids.map(i=>[i,placeLabel(i)])
const namedRoads=()=>Object.values(sim.g).map(e=>[key(e.i,e.j),placeLabel(e.i)+' – '+placeLabel(e.j)])
function roadControl(edit=false){
 let e=sim.g[road]
 return field('Road segment',sel('road',screen===4?namedRoads():roadList(sim.g),road))+(edit?fields(field('Distance (m)',input('length',e.length,100,600)),field('Added congestion (%)',input('extra',e.extra,0,100))):'')+actions(btn('block',e.blocked?'Unblock road':'Block road','CircleStop',e.blocked?'primary':'')+btn('accident',e.accident?'Clear accident':'Add accident','TriangleAlert',e.accident?'primary':''))+info(blocked(e)?'Closed in both directions. New traffic waits upstream and routes exclude this segment.':'Open in both directions.')
}
function manual(){
 return fields(field('Junction',sel('focus',nodes,focus)),field('Request green',sel('manual',[[-1,'Automatic'],[0,'North–South'],[1,'East–West']],sim.signals[focus].manual??-1)))+info('A manual request switches to manual control. Minimum green, clearance, emergency and fairness checks stay active.')
}
function simulation(){
 const controlsPanel=panel('Traffic controls',pad(trafficFields()+field('Signal controller',sel('mode',modes,sim.cfg.mode))+actions(btn('quickEm','Add ambulance','Ambulance','danger')+btn('saveScenario','Save scenario','Save'))))
 const override=panel('Signal override',pad(manual()+live('detail',details())))
 const roadPanel=panel('Road conditions',pad(roadControl()))
 if(useTwin||useStreets)return heading((useTwin?'Simulated vehicles and signals':'Simulated streets, vehicles and signals')+' · '+profiles[cityID()].name,controls(),'Live Simulation',true)+twinPanel(sim,focus,cityID(),run,useTwin?null:streetView())+layout('two',controlsPanel,override)+live('detour',detourPanel())+roadPanel+box(live('overview',overview()))
 return heading('12 connected junctions · Select a signal to inspect it.',btn('showTwin','3D junction','Layers3')+controls(),'Live Simulation',true)+layout('split',mapPanel('detail'),controlsPanel)+live('detour',detourPanel())+layout('two',roadPanel,override)+box(live('overview',overview()))
}
function details(){
 let s=sim.signals[focus];return stack(record(junction(focus),s.phase+' • '+axes[s.axis]+' • '+remaining(s,sim.cfg)+' s')+record('N–S / E–W queues',s.q.join(' / '))+record('Longest stops',s.w.join(' / ')+' s')+info('Requested '+axes[s.request??s.axis]+' because of '+(s.reason||'initialization')+'. Scores '+(s.scores||[0,0]).map(x=>x.toFixed(1)).join(' / ')+'. Green budgets '+s.timing.join(' / ')+' seconds.'))
}
function signalPage(){
 return heading('Green phases are separated by 3 seconds of yellow and at least 2 seconds of all red.',controls())+layout('split',panel('Intersection schedules',live('signals',signalTable())),stack(panel('Signal policy',pad(timingFields()))+panel('Phase requests',pad(manual()+live('detail',details())))))+panel('Constraint satisfaction',pad(info('The scheduler tries short, medium and long green intervals. It rejects pairs above the cycle budget and scores the valid pairs using queues, wait and emergency demand. Timers are estimates. Occupied intersections delay release.')+goto(10,'Open algorithm lab','FlaskConical')))
}
function agentCard(a){
 let [name,type,task,icon,col]=agentInfo[a.id],e=a.log[0],status=!a.enabled?'Disabled':!run?'Paused':!e||sim.time-e.time>20?'Idle':'Active'
 return box(row(chip(icon,col)+'<div><h3>'+name+'</h3><small>AG-'+String(a.id+1).padStart(2,'0')+' · '+type+'</small></div>')+row(badge(status,status==='Active'?'green':'amber',true)+'<small>'+task+'</small>')+'<hr>'+[['Observation',e?.obs],['Decision',e?.decision],['Reason',e?.why],['Action',e?.action]].map(([k,v])=>record(k,esc(v||'Awaiting input'))).join('')+record('Executions',a.count+' • '+a.ms.toFixed(3)+' ms')+actions(btn('inspect:'+a.id,'Inspect','Eye')+([0,3].includes(a.id)?badge('Core agent','cyan'):btn('toggle:'+a.id,a.enabled?'Disable':'Enable'))),'agent')
}
function agentPage(){
 return heading('Shared observations and decisions from the multi-agent coordinator.',controls(),'AI Agents',true)+live('agents',layout('grid',...sim.agents.map(agentCard)))+panel('Communication log',pad(live('events',feedRows(sim.events.slice(0,15),true))))
}
function pathFields(){return fields(field('Origin',sel('source',namedNodes(),source)),field('Destination',sel('destination',namedNodes(),dest)))}
function resultBlock(){
 if(!route)return info('Cyan marks the selected route on the map. Compare paths with AG-10 Route Advisor above ('+esc(algorithms[alg])+'), or click Start to animate '+esc(algorithms[alg])+'.')
 let r=route,done=frame>=r.trace.length,s=r.trace[frame-1]
 return stack(row(badge(done?r.p.length?'Route found':'No solution':'Exploring',done&&!r.p.length?'red':'cyan')+'<small>'+frame+' / '+r.trace.length+' expansions</small>')+stats([['Distance',done&&r.p.length?r.l+' m':'—'],['Time / cost',done&&r.p.length?format(r.c)+' s':'—'],['Visited',new Set(r.trace.slice(0,frame).map(v=>v.i)).size],['Execution',r.ms.toFixed(3)+' ms']])+(done&&r.p.length?steps(r.p.map(placeLabel)):'')+info('Traversal • '+r.trace.slice(0,frame).map(t=>placeLabel(t.i)).join(' → '))+info('Frontier • '+(s?.frontier.map(placeLabel).join(', ')||'Empty'))+info([2,6].includes(r.alg)?'Minimum travel time under the current weights. A* uses grid distance × the cheapest edge, a lower bound.':'This method does not guarantee the lowest travel time.')+info('Each edge costs distance / 12 m/s, adjusted for congestion and weather. Results use the network at search time.'))
}
function routeComparison(){
 return compareRoutes.length?panel('Search comparison',table(['Method','Result','Distance','Travel cost','Expanded','Compute'],compareRoutes.map(r=>[algorithms[r.alg],r.p.length?'Found':'Unreachable',r.p.length?r.l+' m':'—',r.p.length?format(r.c)+' s':'—',r.trace.length,r.ms.toFixed(3)+' ms']))):''
}
function getRouteAdvice(logDecision=false){
 const selectedPath=route?.p?.length>=2&&route.p[0]===source&&route.p.at(-1)===dest?route.p:watched
 const rec=recommendBestRoute(sim.g,source,dest,selectedPath,sim.cfg.weather,alg,sim.cfg.limit,sim.cfg.width)
 const advisor=sim.agents[9]
 if(!rec||!advisor?.enabled)return rec
 const sig=cityID()+':'+alg+':'+sim.cfg.limit+':'+sim.cfg.width+':'+source+'->'+dest+':'+rec.initialPath.join('-')+'=>'+rec.bestPath.join('-')+':'+Math.round(rec.bestCost*10)+':'+Math.round(rec.initialCost*10)
 if(logDecision&&lastAdvisorKey!==sig){
  lastAdvisorKey=sig
  const fromName=placeLabel(source),toName=placeLabel(dest),algLabel=rec.algName
  const bestText=rec.bestPath.map(placeLabel).join(' → ')
  const decision=!rec.bestPath.length?algLabel+' found no open route from '+fromName+' to '+toName:rec.matchesSelected?algLabel+' matches selected path ('+format(rec.bestCost)+' s)':algLabel+' suggests '+bestText
  const why=!rec.bestPath.length?(rec.optimal.p.length?'No solution under '+algLabel+'; A* takes '+format(rec.optimal.c)+' s':'All corridors from initial to final path are blocked'):rec.matchesSelected?'Evaluated with '+algLabel+' under current traffic':rec.initialBlocked?'Selected path is closed; '+algLabel+' reroutes around blockage':rec.saving>0.05?algLabel+' saves '+format(rec.saving)+' s vs selected path':rec.saving<-0.05?algLabel+' adds '+format(-rec.saving)+' s vs selected path':algLabel+' weighted time '+format(rec.bestCost)+' s'
  advisor.run(sim,algLabel+' · '+fromName+' → '+toName,()=>[decision,why,rec.bestPath.length?bestText:'Wait for corridor clearance'])
 }
 if(pythonState.available&&pyAdvisorSig!==sig){
  pyAdvisorSig=sig
  callPythonAI('advise',{g:sim.g,from:source,to:dest,selectedPath,weather:sim.cfg.weather,alg,limit:sim.cfg.limit,width:sim.cfg.width}).then(res=>{
   if(!res||pyAdvisorSig!==sig)return
   pyAdvisorMs=res.ms
   if(screen===4)replaceLive('advisor',advisorPanel())
  })
 }
 return rec
}
function advisorPanel(){
 const advisor=sim.agents[9],algLabel=algorithms[alg]
 if(!advisor?.enabled)return box(stack('<div class="between">'+row(chip('Navigation','amber')+'<h3>Route Advisor · AG-10</h3>')+row(badge(algLabel,'cyan')+badge('Disabled','amber',true))+'</div>'+info('Enable AG-10 Route Advisor to evaluate your route using '+esc(algLabel)+'.')+actions(btn('toggle:9','Enable AG-10','Navigation','primary')+btn('inspect:9','Agent log','Bot'))),'watchCard advisorCard')
 const rec=getRouteAdvice(true)
 if(!rec)return box(stack('<div class="between">'+row(chip('Navigation','green')+'<h3>Route Advisor · AG-10</h3>')+row(badge(algLabel,'cyan')+badge('Standby','cyan',true))+'</div>'+info('Choose distinct Origin and Destination junctions so AG-10 can suggest a route using '+esc(algLabel)+'.')),'watchCard advisorCard')
 const optimalDiff=rec.bestPath.length&&rec.optimal?.p?.length?rec.bestCost-rec.optimal.c:0
 const tag=!rec.bestPath.length?badge('No path found','red',true):rec.matchesSelected?badge(optimalDiff<=0.05?'Optimal match':'Matches selected',optimalDiff<=0.05?'green':'cyan',true):rec.saving>0.05?badge(Number.isFinite(rec.saving)?'Saves '+format(rec.saving)+' s':'Faster path','green',true):rec.saving<-0.05?badge('Slower route','amber',true):badge('Alternate path','cyan',true)
 const note=optimalDiff>0.1&&rec.optimal?.p?.length?' (A* lowest time: '+format(rec.optimal.c)+' s.)':''
 const limitNote=alg===3?' within depth limit '+sim.cfg.limit:alg===7?' (stopped at local minimum)':alg===8?' with beam width '+sim.cfg.width:''
 const summary=!rec.bestPath.length?esc(algLabel)+' could not find an open path from '+placeLabel(rec.from)+' to '+placeLabel(rec.to)+limitNote+'.'+(rec.optimal?.p?.length?' A* finds a route in '+format(rec.optimal.c)+' s.':' All corridors are blocked.'):rec.matchesSelected?esc(algLabel)+' matches your selected path ('+format(rec.bestCost)+' s, '+rec.bestExpansions+' expansions).'+(note||(rec.nextBest?' Next-best backup takes '+format(rec.nextBest.c)+' s.':'')):rec.initialBlocked?'The selected path is blocked'+(rec.hot?' at '+placeLabel(rec.hot.i)+' – '+placeLabel(rec.hot.j):'')+'. '+esc(algLabel)+' suggests a detour in '+format(rec.bestCost)+' s.'+note:rec.saving>0.05?esc(algLabel)+' saves '+format(rec.saving)+' s compared to the selected path'+(rec.hot?' by bypassing congestion at '+placeLabel(rec.hot.i)+' – '+placeLabel(rec.hot.j):'')+'.'+note:rec.saving<-0.05?esc(algLabel)+' suggests a '+rec.bestDist+' m path taking '+format(rec.bestCost)+' s (+'+format(-rec.saving)+' s vs selected path).'+(note):esc(algLabel)+' suggests an equal-time route ('+format(rec.bestCost)+' s, '+rec.bestDist+' m) from '+placeLabel(rec.from)+' to '+placeLabel(rec.to)+'.'+note
 const rowHtml=(labelText,nodes,costVal,distVal,cl)=>'<div class="watched '+cl+'"><div><small class="bestMeta">'+labelText+'</small><b>'+(nodes.length?nodes.map(placeLabel).join(' → '):'Unavailable')+'</b></div><span>'+(Number.isFinite(costVal)?format(costVal)+' s · '+distVal+' m':'Closed')+'</span></div>'
 return box(stack('<div class="between">'+row(chip('Navigation','green')+'<h3>Route Advisor · AG-10</h3>')+row(badge(algLabel,'cyan')+tag+(pythonState.available&&pyAdvisorMs!=null?badge('Python '+pyAdvisorMs.toFixed(1)+' ms','green'):''))+'</div>'+info(summary)+rowHtml('Selected / initial path',rec.initialPath,rec.initialCost,rec.initialDist,'cyan')+(rec.bestPath.length?rowHtml(esc(algLabel)+' suggested path',rec.bestPath,rec.bestCost,rec.bestDist,rec.saving<-0.05?'amber':'green'):'')+actions((rec.bestPath.length?btn('applyBestRoute',(rec.matchesSelected?'Animate ':'Use ')+algLabel+' route','Navigation',rec.matchesSelected?'':'primary'):'')+btn('inspect:9','Agent log','Bot'))),'watchCard advisorCard')
}
function evaluateRoute(force=false){
 if(!force&&adviceAt>=0&&sim.time>=adviceAt&&sim.time-adviceAt<4)return
 adviceAt=sim.time
 advice=screen===4?inspectPath(sim.g,source,dest,watched,sim.cfg.weather,alg,sim.cfg.limit,sim.cfg.width):inspectPath(sim.g,source,dest,watched,sim.cfg.weather)
 if(!advice)return
 watched=advice.path
 if(!advice.hot){previousAlert='';return}
 let name=segmentName(advice.hot)
 if(advice.alternative&&advice.saving>0&&previousAlert!==name&&sim.agents[2].enabled){
  previousAlert=name
  sim.agents[2].run(sim,name+' • '+(blocked(advice.hot)?'Road closed':Math.round(load(advice.hot))+'% load'),()=>['Detour available at '+name,Number.isFinite(advice.saving)?'Saves '+format(advice.saving)+' s at current speeds':'Avoids a closure',advice.alternative.p.map(placeLabel).join(' → ')])
 }
}
function detourPanel(){
 evaluateRoute(screen===4)
 let r=advice
 if(!r)return box(info('Choose different endpoints to monitor traffic.'))
 let title='Route monitor',color='cyan',desc='No heavy traffic on this route. Checking every four simulated seconds.'
 if(r.hot){
  title=(blocked(r.hot)?'Road closed':'Heavy traffic')+' · '+placeLabel(r.hot.i)+' – '+placeLabel(r.hot.j)
  color='amber'
  desc=r.unreachable?'No open path between these endpoints.':!r.alternative?'No open detour avoids this section.':!Number.isFinite(r.time)?'A detour is available around the closure.':r.saving>0?'The alternative saves '+format(r.saving)+' s.':'The current path is still quickest. Bypassing the slowdown adds '+format(-r.saving)+' s.'
 }
 const path=(nodes,seconds,cl)=>'<div class="watched '+cl+'"><b>'+nodes.map(placeLabel).join(' → ')+'</b><span>'+(Number.isFinite(seconds)?format(seconds)+' s':'Closed')+'</span></div>'
 return box(stack('<div class="between">'+row(chip('Route',color)+'<h3>'+title+'</h3>')+badge('Auto check','green',true)+'</div>'+info(desc)+path(r.path,r.time,'cyan')+(r.alternative?path(r.alternative.p,r.alternative.c,'green'):'')+actions((r.alternative?btn('useDetour','Use detour','Route',r.saving>0?'primary':''):'')+(screen===2?goto(4,'Change route','Map'):btn('showWatch','Show active route','Eye'))+btn('streetPlanner','City directions','MapPin'))),'watchCard')
}
function routePage(){
 return heading('Select an origin and destination on the '+esc(profiles[cityID()].name)+' map to compare your selected route against AG-10 Route Advisor.',btn('streetPlanner','City directions','MapPin')+btn('compareRoutes','Compare algorithms','GitBranch'))+layout('two',live('advisor',advisorPanel()),live('detour',detourPanel()))+layout('split',mapPanel('route'),panel('Route planner',pad(pathFields()+field('Search algorithm',sel('alg',algorithms.map((a,i)=>[i,a]),alg))+fields(field('Depth limit',input('limit',sim.cfg.limit,1,12)),field('Beam width',input('width',sim.cfg.width,1,12)))+actions(btn('search','Start','Play','primary')+btn('pauseSearch',replay?'Pause':'Resume','Pause')+btn('clearSearch','','RotateCcw','','Reset search'))+live('result',resultBlock()))))+panel('Road weights & obstacles',pad(roadControl(true)))+routeComparison()
}
function missions(){
 return stack(sim.missions.map(m=>box(stack(row(chip('Siren','red')+'<h3>'+types[m.type]+' • '+junction(m.start)+' to '+junction(m.end)+'</h3>')+record('Dispatch',duration(m.created)+' • Priority '+m.priority)+record('Status',m.status)+record(m.done?'Response time':'Estimated time remaining',format(m.done?m.done-m.created:sum(m.route.p.slice(m.k+1).map((n,k)=>cost(sim.g[key(n,m.route.p[m.k+k])],sim.cfg.weather))))+' s')+steps(m.route.p.map(junction))+m.steps.map(v=>record(duration(v.time),v.text)).join('')+'<details><summary>Signal plan</summary>'+m.route.actions.map(x=>info(x.pre+' → '+x.action+' → '+x.effect)).join('')+'</details>'))).join('')||info('No emergencies in this session. Dispatch a vehicle to begin a corridor plan.'))
}
function emergency(){
 return heading('Emergency requests follow the same clearance and signal safety rules.',controls())+layout('split',mapPanel('em'),panel('Dispatch vehicle',pad(field('Vehicle type',sel('category',types.slice(4).map((t,i)=>[i+4,t]),category))+pathFields()+field('Priority',sel('emPriority',[[1,'Standard'],[2,'High'],[3,'Critical']],priority))+btn('dispatch','Dispatch vehicle','Siren','primary')+info('A* selects an open path. The next junction receives a priority request when the vehicle enters its detection zone. Timing estimates exclude queue delays.'))))+panel('Emergency event history',pad(live('missions',missions())))
}
function knowledgeTable(){
 return table(['Entity','Relationship','Object'],(sim.agents[5].enabled?sim.knowledgeRows():sim.knowledge||[]).filter(r=>r.join(' ').toLowerCase().includes(query.toLowerCase())))
}
function proof(){
 let f=sim.facts(focus),r=infer(f,goal)
 return stack(info('Facts for '+junction(focus))+steps(f.map(x=>x+'('+junction(focus)+')').concat(f.length?[]:['No exceptions']))+'<h3>Forward chaining</h3>'+info(r.steps.join(' • ')||'No new facts.')+steps(r.facts)+'<h3>Backward chaining</h3>'+info(r.proof.join(' → '))+badge(goal+'('+junction(focus)+') '+(r.ok?'proved':'unproved'),r.ok?'green':'amber'))
}
function logic(){
 return heading('Explore junction facts, first-order rules and the conclusions they support.')+layout('two',panel('Inference engine',pad(fields(field('Junction',sel('focus',nodes,focus)),field('Goal',sel('goal',['Priority','Exclude','Preempt','Hold'],goal)))+live('proof',proof()))),panel('Traffic rules',pad(info('For every junction x, apply each implication to its observed facts. Grounding a rule at one junction gives a propositional implication.')+rules.map(([a,b])=>record('∀x · '+a+'(x)','⇒ '+b+'(x)')).join('')+'<hr>'+info('Dense means six or more vehicles on an axis inside the detection zone. Overdue means a stop has reached the configured limit. Hold prevents an immediate conflicting green.'))))+panel('Traffic knowledge base',live('knowledge',knowledgeTable()),'<input placeholder="Filter facts" id="query" aria-label="Filter facts" value="'+esc(query)+'">')
}
function forecastBlock(){
 let p=sim.prediction;if(!p)return info('Waiting for the first prediction.')
 return stack(classes.map((n,i)=>record(n,(100*p.p[i]).toFixed(1)+'%')+pct(p.p[i]*100,['green','amber','red'][i])).join('')+info(classes[p.choice]+' is the most likely congestion level in 30 simulated seconds. Evidence values below update every 10 seconds.')+stats([['Measured accuracy',evaluated()],['Evaluated forecasts',sim.evaluations.length]]))
}
function networkBlock(){
 let p=sim.prediction
 return stack(layout('diagram',node('Congestion class',true),ic('GitBranch','cyan'),layout('row',...inputs.map((n,i)=>node(n+' · '+(p?['Low / Medium / High','Clear / Wet','Off-peak / Peak','No / Yes','No / Yes','Low / Moderate / High'][i].split(' / ')[p.x[i]]:'—')))))+info('The class is the parent of six conditionally independent observations. Bayes’ rule multiplies each prior by the observed likelihoods, then normalizes the three scores.'))
}
function prediction(){
 return heading('A discrete Bayesian network fitted on 1,500 synthetic examples.',controls())+layout('two',panel('Congestion forecast',pad(live('forecast',forecastBlock()))),panel('Bayesian network',pad(live('bayes',networkBlock()))))+panel('Conditional probability table',table(['Evidence','Value',...classes],[['Class prior','—',...model.map(m=>m.prior.toFixed(3))],...inputs.flatMap((n,i)=>model[0].table[i].map((_,j)=>[n,['Low / Medium / High','Clear / Wet','Off-peak / Peak','No / Yes','No / Yes','Low / Moderate / High'][i].split(' / ')[j],...model.map(m=>m.table[i][j].toFixed(3))]))]))+panel('Historical evaluation',live('eval',evaluationTable()))+info('Forecast labels use the share of stopped vehicles. Low is below 23%, moderate is 23% to under 50%, and high starts at 50%. Evaluation uses subsequent simulation observations only.')
}
function evaluationTable(){return table(['Simulation time','Predicted','Observed','Outcome'],sim.evaluations.slice().reverse().map(r=>[duration(r.t),classes[r.y],classes[r.actual],badge(r.y===r.actual?'Correct':'Miss',r.y===r.actual?'green':'amber')]))}
function learningFields(){let c=sim.cfg;return fields(field('Learning rate',input('alpha',c.alpha,.01,1,.01)),field('Discount factor',input('gamma',c.gamma,0,1,.01)),field('Exploration',input('epsilon',c.epsilon,0,1,.01)),field('Episodes per run',input('episodes',c.episodes,1,500)))}
function trainBlock(){return stack(stats([['Episodes',learn.history.length],['Q states',Object.keys(learn.Q).length],['Mean reward',learn.history.at(-1)?.reward.toFixed(3)??'—']])+pct(100*learn.history.length/(trainTarget||learn.history.length||1))+info(trainTimer?'Training to episode '+trainTarget:trainTarget&&learn.history.length<trainTarget?'Paused at episode '+learn.history.length:'Ready for training'))}
function qTable(){return table(['N–S · E–W · phase · waits','Hold','Switch','Policy'],Object.entries(learn.Q).map(([k,v])=>[k,v[0].toFixed(3),v[1].toFixed(3),v[1]>v[0]?'Switch':'Hold']))}
function treeBlock(){
 if(!sim.samples.length)return info('Waiting for signal decisions.')
 let t=tree(sim.samples),acc=avg(sim.samples.map(s=>+(classify(t.root,s.x)===s.y)))
 return stack(info('CART splits '+sim.samples.length+' observed phase requests by Gini impurity. Training agreement '+(acc*100).toFixed(1)+'%.'),)+table(['Depth','Split / action','Samples'],t.trace.map(x=>[x.depth,('　'.repeat(x.depth))+(x.j==null?(x.label?'Switch':'Hold'):['Current queue','Other queue','Other wait','Phase age'][x.j]+' ≤ '+x.v),x.n]))
}
function learning(){
 return heading('Train an action policy on seeded traffic episodes and inspect what it learns.')+layout('two',panel('Q-learning controls',pad(learningFields()+actions(btn('train',trainTimer?'Pause training':trainTarget>learn.history.length?'Resume training':'Start training',trainTimer?'Pause':'Play','primary')+btn('resetLearn','Reset','RotateCcw')+btn('applyPolicy','Use policy','Check'))+live('train',trainBlock()))),panel('Reward history',chart('reward')+pad(info('Each episode runs 20 decisions at 12 junctions. Each junction earns credit for vehicles it serves and shorter queues or waits. Its stopped traffic share, long waits and unsafe requests reduce the reward. The signal controller enforces clearance on every request.'))))+layout('two',panel('Q-table',pad(info('Queues are binned as 0–1, 2–5 or 6+. Phase 0 is N–S. The last two bits flag waits above 15 s. Unseen states use adaptive control.'))+live('qtable',qTable())),panel('Decision tree',live('tree',pad(treeBlock())),btn('fitTree','Refit','RefreshCw')))
}
function benchmark(){
 return panel('Signal performance',bench?table(['Method','Avg. wait','Processed','Congestion','Wait improvement'],bench.rows.map(r=>[r.mode,format(r.wait)+' s',r.done,format(r.congestion)+'%',bench.rows[0].wait?format((1-r.wait/bench.rows[0].wait)*100)+'%':'—']))+pad(info('Last comparison • '+esc(bench.preset)+' • Seed '+bench.seed+' • 240 s per method. Same arrival draws and starting network. '+(bench.trained?'Learned Q values used where available.':'No trained Q values. Q-learning uses the adaptive fallback.'))):pad(info('Run three 240-second trials with the same network, vehicle arrivals and random seed. Improvement is measured against fixed-time average wait.')),btn('bench','Run comparison','Play'))
}
function analytics(){
 if(!reportLab)return heading('TomTom traffic data for the selected city.',btn('reportSwitch','Simulation report','FlaskConical')+btn('print','Print','Printer'))+panel('Road traffic',roadCharts(cityID()),'','ChartColumn')
 return heading('Current simulated session • '+duration(sim.time),btn('reportSwitch','Real traffic','Radio')+btn('csv','CSV','Download')+btn('json','JSON','Download')+btn('print','Print','Printer','primary'))+live('cards',cards())+box(live('overview',overview()))+benchmark()+layout('two',flowPanel(),panel('Average and maximum wait (s)',chart('wait')+pad(legend([['Average','cyan'],['Maximum','amber']]))),panel('Congestion history (%)',chart('congestion')),panel('Active traffic volume',chart('volume')),panel('Learning rewards',chart('reward')),panel('Signal phase distribution',pad(live('stages',stages()))))+panel('Emergency responses',pad(live('missions',missions())))+panel('Route executions',table(['Time','Algorithm','Origin','Destination','Cost','Compute'],sim.records.map(r=>[duration(r.time),algorithms[r.alg],placeLabel(r.i),placeLabel(r.j),r.path.length?format(r.cost)+' s':'No path',r.ms.toFixed(3)+' ms'])))+panel('Agent performance',table(['Agent','Executions','Latest duration'],sim.agents.map(a=>[agentInfo[a.id][0],a.count,a.ms.toFixed(3)+' ms'])))+panel('Previous sessions',table(['Scenario','Duration','Processed','Max. wait'],sessions.map(s=>[esc(s.preset),duration(s.time),s.done,format(s.max)+' s'])))
}
function stages(){
 let a=sim.totals.stages;return stack(a.map((n,i)=>record(['Green','Yellow','All red'][i],n+' signal-seconds')+pct(100*n/(sum(a)||1),['green','amber','red'][i])).join(''))
}
function settings(){
 return heading('Preferences save automatically in this browser.')+layout('two',panel('Environment',pad(trafficFields()+fields(field('Theme',sel('theme',['Dark','Light'],sim.cfg.theme)),field('Seed for next reset',input('seed',sim.cfg.seed,1,999999)))+check('notify','Activity notifications',sim.cfg.notify))),panel('Signal controller',pad(timingFields()+info('Requests are reviewed once per simulated second. Fairness limits apply to pending phases. Vehicles may wait longer when roads are blocked or queues are full.'))),panel('Search parameters',pad(fields(field('Depth limit',input('limit',sim.cfg.limit,1,12)),field('Beam width',input('width',sim.cfg.width,1,12))))),panel('Learning parameters',pad(learningFields())))+panel('Saved scenarios',pad(actions(btn('saveScenario','Save current scenario','Save'))+custom.map((v,i)=>row('<b>'+esc(v.name)+'</b>'+actions(btn('custom:'+i,'Replay','Play')+btn('delete:'+i,'','Trash2','danger','Delete scenario')))).join('')))+box(row(btn('wipe','Reset local application data','Trash2','danger')+info('Remove all saved sessions, policies, preferences and scenarios.')))
}
function home(){return homePage(cityID())}
const homeSims=new Map(),homeFocus=focusFor(0),homeLoc={area:0,place:0}
let homePaused=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false
function homeMotionLabel(){
 const button=$('#homeMotion')
 if(!button)return
 button.title=(homePaused?'Play':'Pause')+' 3D simulation'
 button.setAttribute('aria-label',button.title)
 button.innerHTML=ic(homePaused?'CirclePlay':'CirclePause')
 button.parentElement?.classList.toggle('homePaused',homePaused)
}
function homeSim(city=cityID()){
 let s=homeSims.get(city)
 if(!s){s=new City(cityConfig(city,'daily',defaults),{},true).run(90);homeSims.set(city,s)}
 return s
}
// A separate clock keeps pauses and time away from Home out of the simulation.
let homeClock=0,homeLast=null,homeModel=null
function paintHome(now=performance.now()){
 const canvas=$('#home3d'),rect=canvas?.getBoundingClientRect?.()
 if(!canvas||document.hidden||rect&&(rect.bottom<=0||rect.top>=innerHeight)){
  homeLast=null
  return
 }
 const s=homeSim()
 if(homeModel!==s){
  homeModel=s;homeLast=null;homeClock=0
  captureCars(s,homeFocus,1000,0);s.run(1)
 }
 if(!homePaused&&homeLast!==null){
  const start=Math.floor(homeClock/1000)
  homeClock+=Math.max(0,Math.min(160,now-homeLast))
  if(Math.floor(homeClock/1000)>start){
   captureCars(s,homeFocus,1000,(start+1)*1000)
   s.run(1)
  }
 }
 homeLast=now
 twinFrame(s,homeFocus,!homePaused,homeClock,null,cityID(),homeLoc,{canvas,zoom:1,labels:false})
}
function architecture(){return panel('System architecture',pad(steps(['Traffic environment','Vehicle detection','Shared state','Coordinator','Planning & prediction','Safety controller','Signal actions','Feedback & learning'])+info('The coordinator checks phase requests against emergency needs and fairness limits. Safe transitions update vehicle movement, producing the next observations.')))}
function about(){return heading('Multi-agent intelligent traffic management, route optimization and predictive control.')+box(stack('<h2>TrafficSense AI</h2><p>Smarter Signals. Safer Roads. Better Cities.</p>'+info('The Command Center offers Waze traffic reports, OpenStreetMap geography, Sentinel-2 and NASA imagery, NOAA airport observations and historical TomTom city figures. The optional TomTom key enables current road speeds and traffic-aware route comparisons. Live Simulation presents a modelled 3D junction with simulated sensor readings. Street view shows one 3D simulation for the selected area. Approach angles use available road data. Buildings, lanes and vehicles are modelled. The 12-junction view shows the complete simulated network. Vehicle positions, movement and signal timings are simulated. It has no connection to signal infrastructure. The first session begins after a five-minute simulated warm-up. Forecast training data are synthetic.')+info('Vehicles travel along straight corridors. Emergency vehicles can turn along planned routes. Occupied intersections hold all red until clear. Closures stop new entries while vehicles already on the road can leave. Map traffic colors combine occupancy and stopped vehicles. The congestion percentage is the share currently stopped.')+info('The model integrates four motion steps per simulated second. Time counters in the log denote simulation time. Detection, safety checks and optional agents share browser memory. Session snapshots and training results stay in local storage. City profiles, weather history and comparison runs use a hosted SQLite database.')))+architecture()+panel('Source and documentation',pad(info('The download includes this web app, setup instructions and automated tests. You can run it locally without an API key.')+'<a class="link" href="https://github.com/shanmukha-belide-pixel/TrafficSense-AI/archive/refs/heads/main.zip">'+ic('Download')+'Download source code</a>'))+panel('Using the simulator',pad(info('Open Live Simulation to change arrivals, weather and control mode. In Route Optimization, click two junctions and start the search. Use Analytics to run equal-seed comparisons or download results.')+actions(goto(2,'Launch Simulation','Play','primary')+goto(10,'Algorithm Lab','FlaskConical'))))}
function refreshCharts(){
 let history=sim.history.slice(-Math.round(historyWindow/5)),flow=history.map((r,i)=>{let prev=sim.history[sim.history.length-history.length+i-1];return {...r,in:r.entered-(prev?.entered||0),out:r.done-(prev?.done||0)}})
 plot('flow',flow,[['in','cyan','Entered'],['out','purple','Processed']])
 plot('wait',history,[['wait','cyan','Average'],['max','amber','Maximum']]);plot('volume',history,[['n','blue','Active']]);plot('congestion',history,[['congestion','amber','Stopped %']]);plot('reward',learn.history,[['reward','green','Reward']],r=>'Ep '+r.n)
}
function paint(){
 let el=$('#network')
 if(el){
 let done=route&&frame>=route.trace.length,t=route?.trace[frame-1]
 draw(el,sim,{detail:screen===2,route:screen===4,city:screen===4?cityID():null,start:source,end:dest,explored:route?.trace.slice(0,frame).map(t=>t.i),path:done?route.p:t?.p||(!route?advice?.path:null),frontier:t?.frontier})
 }
 if(screen===10)labDraw()
}
function selected(){
 let el=$('#selection');if(!el)return
 let i=view.selected,s=sim.signals[i]
 el.innerHTML=s?'<div class="selection">'+placeLabel(i)+' · '+sum(s.q)+' queued · '+axes[s.axis]+' '+s.phase+btn('deselect','','X','ghost','Dismiss')+'</div>':''
}
function render(){
 const keepExpanded=(isReal()&&!!$('.wideMap.expanded'))||(screen===2&&!!$('.mapcard.expanded'))
 if(screen===2||screen===4)evaluateRoute(true)
 unmountReal()
 watchStage(screen===2&&!useTwin&&useStreets?'junction':isReal()?realStage():'',areaFor(focus))
 if(!isReal())configureMap(cityID(),'metro')
 document.body.classList.toggle('light',sim.cfg.theme==='Light')
 nav();document.title=pages[screen][0]+' | TrafficSense AI'
 $('#page').innerHTML=[home,dashboard,simulation,agentPage,routePage,signalPage,emergency,logic,prediction,learning,()=>lab(sim,render),analytics,settings,about,()=>showcase(cityID())][screen]()
 if(inLab()&&!(screen===2&&(useTwin||useStreets)))$('#page').insertAdjacentHTML?.('afterbegin','<section class="labBanner">'+ic('FlaskConical')+'<span>Simulation lab · Vehicles, signal states and delays are simulated.</span>'+btn('backToReal','View real data','','link push')+'</section>')
 if(keepExpanded){
  $('.mapcard')?.classList.add('expanded')
  const toggle=$('.mapcard [data-action="expand"]')
  if(toggle)toggle.innerHTML=ic('Minimize')
 }
 if(screen===14)mountShowcase()
 if(isReal())mountReal()
 else mountCity()
 startStreets(sim,focus,run)
 refreshRoadCharts(cityID(),false,screen===2&&(useTwin||useStreets)?areaFor(focus):null)
 homeLast=null
 if(screen===0){
  homeMotionLabel()
  if(typeof requestAnimationFrame==='function')requestAnimationFrame(()=>{if(screen===0)paintHome()})
  else paintHome()
 }
 if(screen===2&&$('#city3d'))twinFrame(sim,focus,run,performance.now(),streetBearings(),cityID(),streetLocation())
 if($('#network'))attach($('#network'),i=>{
 if(screen===4){watched=null;if(picking==='start'){source=i;picking='end'}else{dest=i;picking='start'}clearRoute();render();return}
 focus=i;view.selected=i;if($('#focus')){$('#focus').value=i;$('#manual').value=sim.signals[i].manual??-1}selected();refresh()
 })
 selected();paint();refreshCharts()
}
function replaceLive(n,html){let el=$('[data-live="'+n+'"]');if(el){let old=el.querySelector('.scroll'),s=old?.scrollTop||0,t=old?.scrollLeft||0,opened=Array.from(el.querySelectorAll('details')).map(e=>e.open);el.innerHTML=html;let next=el.querySelector('.scroll');if(next){next.scrollTop=s;next.scrollLeft=t}el.querySelectorAll('details').forEach((e,i)=>e.open=!!opened[i])}}
function refresh(){
 if(screen===2&&(useTwin||useStreets))twinUpdate(sim,focus,cityID())
 let blocks={advisor:advisorPanel,detour:detourPanel,cards,overview,feed,signals:()=>signalTable(screen===1?5:12),events:()=>feedRows(sim.events.slice(0,screen===3?15:4),true),dist:distribution,agents:()=>layout('grid',...sim.agents.map(agentCard)),detail:details,forecast:forecastBlock,bayes:networkBlock,proof,knowledge:knowledgeTable,eval:evaluationTable,missions,stages}
 for(let el of $$('[data-live]')){let k=el.dataset.live;if(blocks[k]&&!el.contains(document.activeElement)&&!el.querySelector('button:hover'))replaceLive(k,blocks[k]())}
 selected();paint();refreshCharts()
}
function navigate(){
 if(screen===14)leaveShowcase()
 reportLab=false
 const [path,query='']=location.hash.slice(1).split('?')
 let i=pages.findIndex((_,i)=>slug(i)===path)
 if(i===14&&screen===2)setDemoArea(cityID(),areaFor(focus))
 if(i===2){
  const mode=new URLSearchParams(query).get('view')
  useTwin=mode!=='street'&&mode!=='network';useStreets=mode!=='network'
 }
 $('.expanded')?.classList.remove('expanded')
 screen=i<0?0:i;if(screen===1&&!cityMode()&&!pendingLab)changeMode('city');pendingLab=false;if(screen>=2&&screen<=10||screen===11&&reportLab||screen===1&&!cityMode())ensureSim();document.body.classList.remove('open');$('#dialog').close();view.selected=null;resetView();stopReplay();stopLab();window.scrollTo(0,0)
 if(!syncScenario())render()
}
function syncScenario(){
 if(!inLab())return false
 const current=fromPreset(sim.cfg.preset,sim.cfg)
 if(!current||current.city===cityID())return false
 const next=simulationCityPresets().find(p=>p.city===cityID()&&p.mode===current.cityMode)
 reset(next.name,false,true)
 return true
}
function selectCity(id){
 if(!Object.hasOwn(profiles,id)||id===cityID())return
 changeCity(id)
 if(!syncScenario())render()
}
function reset(name=sim.cfg.preset,keep=false,preservePause=false){
 ensureSim()
 watched=null;advice=null;adviceAt=-1;previousAlert='';lastAdvisorKey=''

 sessions.unshift({preset:sim.cfg.preset,time:sim.time,done:sim.totals.done,max:sim.totals.max,history:sim.history.slice(-60),emergencies:sim.missions.map(m=>[m.created,m.done])});sessions=sessions.slice(0,8);save('sessions',sessions)
 let saved=custom.find(v=>v.name===name),c=keep?{...sim.cfg}:saved?{...saved.cfg,preset:name}:fromPreset(name,sim.cfg)||scenario(name,sim.cfg)
 let roads=keep?sim.g:saved?.g
 if(fromPreset(name,c)&&c.city!==cityID())changeCity(c.city)
 c.theme=sim.cfg.theme;sim=new City(c,learn.Q);track(sim,0)
 if(roads)for(let [k,e] of Object.entries(roads))Object.assign(sim.g[k],{length:e.length,extra:e.extra,blocked:e.blocked,accident:e.accident})
 sim.syncRoadLengths();sim.run(90);captureCars(sim,focus,0)
 sim.activate();sim.scan();if(!preservePause)run=true;clearRoute();view.selected=null;render();snapshot();toast(keep?'Simulation restarted after a 90 s warm-up':name+' loaded after a 90 s warm-up')
}
function stopReplay(){clearInterval(replay);replay=null}
function clearRoute(){stopReplay();route=null;frame=0;compareRoutes=[]}
function replayRoute(){
 if(!route)return startRoute()
 if(frame>=route.trace.length)frame=0
 stopReplay()
 replay=setInterval(()=>{frame++;if(frame>=route.trace.length){stopReplay();if($('#pauseSearch'))$('#pauseSearch').innerHTML=ic('Play')+'Replay'}
 replaceLive('result',resultBlock());paint()},420)
 render()
}
function startRoute(){
 route=sim.solve(source,dest,alg);frame=0;if(route?.p.length)watched=route.p
 if(!route)return toast('Enable the corresponding route agent in AI Agents.',true)
 replayRoute()
}
function trainer(){
 if(trainTimer){clearInterval(trainTimer);trainTimer=null;render();return}
 if(!sim.agents[8].enabled)return toast('Enable Adaptive Learning first.',true)
 if(trainTarget<=learn.history.length)trainTarget=learn.history.length+sim.cfg.episodes
 trainTimer=setInterval(()=>{
 let n=learn.history.length+1,r=sim.agents[8].run(sim,'Training episode '+n,()=>{
 let e=trainEpisode(sim.cfg,learn.Q,sim.cfg.seed+n)
 return ['Updated '+Object.keys(learn.Q).length+' states','Mean reward '+e.reward.toFixed(3),'Applied 240 Q updates',e]})
 if(!r){clearInterval(trainTimer);trainTimer=null;return}
 learn.history.push({n,reward:r.reward});learn.trace=r.trace
 if(n%5===0)save('learn',learn)
 if(screen===9){replaceLive('train',trainBlock());if(n%4===0)replaceLive('qtable',qTable());refreshCharts()}
 if(n>=trainTarget){clearInterval(trainTimer);trainTimer=null;save('learn',learn);toast('Training complete');if(screen===9)render()}
 },80)
 render()
}
function report(type){
 let data={scenario:sim.cfg,summary:sim.totals,observations:sim.obs,traffic:sim.history,roads:sim.g,signals:sim.signals,agentDecisions:sim.events,routeResults:sim.records,emergencies:sim.missions,predictions:sim.evaluations,benchmark:bench,rewards:learn.history,previous:sessions}
 let body=JSON.stringify(data,null,2)
 if(type==='csv'){
 let quote=x=>'"'+String(x??'').replaceAll('"','""')+'"'
 let rows=(title,a)=>{if(!a?.length)return '';let keys=Object.keys(a[0]);return title+'\n'+keys.join(',')+'\n'+a.map(r=>keys.map(k=>quote(typeof r[k]==='object'?JSON.stringify(r[k]):r[k])).join(',')).join('\n')+'\n\n'}
 body=rows('Traffic',sim.history)+rows('Summary',[sim.totals])+rows('Trials',bench?.rows)+rows('Agents',sim.events)+rows('Signals',sim.signals)+rows('Roads',Object.values(sim.g))+rows('Emergency',sim.missions)+rows('Routes',sim.records)+rows('Learning',learn.history)+rows('Prediction',sim.evaluations)
 }
 let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([body],{type:type==='csv'?'text/csv':'application/json'}));a.download='TrafficSense-'+sim.time+'.'+type;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
document.addEventListener('click',e=>{
 let link=e.target.closest('a');if(link)document.body.classList.remove('open')
 let b=e.target.closest('[data-action]');if(!b)return
 let [a,x]=b.dataset.action.split(':'),i=+x,dialog=$('#dialog')
 if(!['pickCity','homeMotion','menu','sources','switchTheme','close'].includes(a)&&!a.startsWith('overview')&&!a.startsWith('real')&&!a.startsWith('geo')&&!a.startsWith('demo'))ensureSim()
 if(screen===14&&a.startsWith('demo'))return demoAction(a,null,render)
 if(a==='pickCity'){selectCity(x);return}
 if(a==='homeMotion'){
  homePaused=!homePaused;homeLast=null
  homeMotionLabel();paintHome();return
 }
 if(a==='homeJunction'){
  focus=focusFor(0);captureCars(sim,focus,0);location.hash=slug(2);return
 }
 if(a==='reportSwitch'){reportLab=!reportLab;if(!syncScenario())render();return}
 if(a==='chartRefresh')return refreshRoadCharts(cityID(),true)
 if(a==='chartMode'){changeChartMode();render();return}
 if(a==='labOverview'){pendingLab=true;changeMode('sim');location.hash=slug(1);return}
 if(a==='backToReal'||a.startsWith('overview')){
  changeMode('city');setRealLayer(a==='overviewSatellite'?'satellite':a==='overviewRoutes'?'directions':'traffic',screen===0)
  if(screen===1)render();else location.hash=slug(1);return
 }
 if(a==='citySim'){changeMode('sim');if(!syncScenario())render();return}
 if(a==='sources'){modal('Data sources',info('Live traffic opens Waze community reports. Google Maps traffic opens the selected area separately. A TomTom Traffic API key enables road colours and speed readings here. OpenStreetMap supplies streets. EOX supplies the 2025 Sentinel-2 mosaic. NASA GIBS supplies dated satellite images. NOAA distributes timestamped airport observations. TomTom 2025 figures are historical.')+info('Directions use OSRM road distances or TomTom current travel estimates with an active Routing key. The separate simulation lab does not provide live observations.'));return}
 if(a.startsWith('real'))return geographicAction(a,render)
 if(a==='geoFit'&&isReal())return geoAction('geoFit')
 if(screen===2&&['streetJunction','streetNetwork','showTwin'].includes(a)){
  globalThis.history?.replaceState?.(null,'','#'+slug(2)+(a==='streetJunction'?'?view=street':a==='streetNetwork'?'?view=network':''))
 }
 if(a==='showTwin'){useTwin=true;captureCars(sim,focus,0);render();return}
 if(a==='twinNode'){focus=i;captureCars(sim,focus,0);render();return}
 if(a.startsWith('twin')){
  twinAction(a,i)
  if(a==='twinSensor'||a==='twinLabels')render()
  else twinFrame(sim,focus,run,performance.now(),streetBearings(),cityID(),streetLocation())
  return
 }
 if(a==='streetNetwork'||a==='streetJunction'){useTwin=false;useStreets=a==='streetJunction';resetView();render();return}
 if(a==='streetPlanner'){changeMode('city');setRealLayer('directions');location.hash=slug(1);return}
 if(a==='geoFit'||a.startsWith('street'))return streetAction(a,i)
 if(a.startsWith('city')||a.startsWith('geo'))return cityAction(a,i,{modal,render,reset,cfg:sim.cfg,toast})
 if(a.startsWith('lab'))return labAction(a,sim,render)
 switch(a){
 case 'go':location.hash=slug(i);break
 case 'switchTheme':sim.cfg.theme=sim.cfg.theme==='Dark'?'Light':'Dark';snapshot();render();break
 case 'menu':document.body.classList.toggle(innerWidth>1120?'mini':'open');requestAnimationFrame(()=>{paint();refreshCharts()});break
 case 'pause':run=!run;track(sim,0);captureCars(sim,focus,0);render();snapshot();break
 case 'reset':reset(sim.cfg.preset,true);break
 case 'close':dialog.close();break
 case 'notifications':lastRead=sim.time;$('.bell').classList.remove('new');modal('Notifications',info('Simulation clock • '+duration(sim.time))+feedRows(sim.events.filter(v=>[6,4,7,3].includes(v.id)).slice(0,10),true));break
 case 'layers':modal('Map layers',field('Display',sel('layer',['Traffic','Heatmap','Signals'],view.layer))+info('Traffic shows road density. Heatmap highlights queues. Signals shows individual vehicles and phase timers.')+btn('close','Done','Check','primary'));break
 case 'zoomIn':zoom(1.3);break
 case 'zoomOut':zoom(1/1.3);break
 case 'fit':resetView();break
 case 'expand':{let on=$('.mapcard').classList.toggle('expanded');b.innerHTML=ic(on?'Minimize':'Maximize');break}
 case 'deselect':view.selected=null;selected();break
 case 'inspect':modal(agentInfo[i][0],info(agentInfo[i][2]+' • '+agentInfo[i][1])+feedRows(sim.agents[i].log,true));break
 case 'toggle':sim.toggle(i);if(i===8&&trainTimer)trainer();render();snapshot();break
 case 'accident':case 'block':{let p=a==='block'?'blocked':'accident';sim.g[road][p]=!sim.g[road][p];clearRoute();render();snapshot();break}
 case 'dispatch':case 'quickEm':{let done=a==='quickEm'?sim.dispatch(focus,focus===11?0:11,4,sim.cfg.priority):sim.dispatch(source,dest,category,priority)
 if(!done)return toast('Dispatch unavailable. Check endpoints, road capacity, closures and the planning agent.',true)
 run=true;sim.scan();render();toast('Emergency vehicle dispatched');snapshot();break}
 case 'saveScenario':modal('Save scenario',field('Scenario name','<input id="customName" maxlength="45" placeholder="My traffic scenario">')+info('Saves the seed, rates, weather, road conditions and controller settings for replay.')+btn('saveCustom','Save','Save','primary'));break
 case 'saveCustom':{let name=$('#customName').value.trim();if(!name||scenarios.includes(name)||simulationCityPresets().some(c=>c.name===name)||custom.some(v=>v.name===name)){$('#customName').setCustomValidity('Enter a unique name.');$('#customName').reportValidity();return}
 custom.push({name,cfg:structuredClone(sim.cfg),g:structuredClone(sim.g)});save('custom',custom);dialog.close();render();toast('Scenario saved');break}
 case 'custom':reset(custom[i].name);location.hash=slug(2);break
 case 'delete':if(sim.cfg.preset===custom[i].name)sim.cfg.preset=scenarios[0];custom.splice(i,1);save('custom',custom);render();break
 case 'useDetour':case 'showWatch':{
 if(a==='useDetour'&&!advice?.alternative){toast('Route conditions have changed. Check the latest suggestion.',true);render();break}
 if(a==='useDetour')watched=advice.alternative.p
 clearRoute();evaluateRoute(true)
 if(screen!==4)location.hash=slug(4)
 else render()
 toast(a==='useDetour'?'Detour selected. Monitoring the new route.':'Active route highlighted in blue.')
 break}
 case 'applyBestRoute':{
 const rec=getRouteAdvice(false)
 if(!rec?.bestPath?.length){toast('No open route found with '+algorithms[alg]+' between the selected junctions.',true);break}
 watched=rec.bestPath
 route=search(sim.g,source,dest,alg,sim.cfg.limit,sim.cfg.width,sim.cfg.weather)
 frame=0
 if(sim.agents[9]?.enabled)sim.agents[9].run(sim,algorithms[alg]+' · '+placeLabel(source)+' → '+placeLabel(dest),()=>['Applied '+algorithms[alg]+' route',rec.saving>0&&Number.isFinite(rec.saving)?'Saves '+format(rec.saving)+' s vs selected path':'Travel time '+format(rec.bestCost)+' s',rec.bestPath.map(placeLabel).join(' → ')])
 replayRoute()
 toast(algorithms[alg]+' route applied from '+placeLabel(source)+' to '+placeLabel(dest)+'.')
 break}
 case 'search':startRoute();break
 case 'clearSearch':clearRoute();watched=null;render();break
 case 'pauseSearch':if(replay){stopReplay();render()}else replayRoute();break
 case 'compareRoutes':compareRoutes=algorithms.map((_,j)=>search(sim.g,source,dest,j,sim.cfg.limit,sim.cfg.width,sim.cfg.weather));render();$('#page').lastElementChild.scrollIntoView({behavior:'smooth'});break
 case 'bench':b.disabled=true;b.textContent='Running trials…';setTimeout(()=>{bench={seed:sim.cfg.seed,preset:sim.cfg.preset,trained:!!learn.history.length,rows:compare(sim.cfg,learn.Q,sim.g)};save('bench',bench);render()},40);break
 case 'train':trainer();break
 case 'fitTree':replaceLive('tree',pad(treeBlock()));toast('Decision tree fitted to current samples');break
 case 'resetLearn':if(trainTimer)trainer();learn={Q:{},history:[]};sim.Q=learn.Q;trainTarget=0;save('learn',learn);render();break
 case 'applyPolicy':if(!learn.history.length||!sim.agents[8].enabled)return toast('Enable Adaptive Learning and train a policy first.',true);sim.cfg.mode='Q-learning';snapshot();toast('Q-learning enabled for live signals');break
 case 'csv':case 'json':report(a);break
 case 'print':window.print();break
 case 'wipe':modal('Reset local application data?',info('This deletes local TrafficSense sessions, scenarios, settings and trained policies in this browser. Saved city comparisons in the hosted database remain available.')+actions(btn('close','Cancel')+btn('confirmWipe','Delete all data','Trash2','danger')));break
 case 'confirmWipe':clearInterval(trainTimer);window.onpagehide=null;for(let k of ['current','custom','learn','sessions','cfg','bench','city',...Object.keys(profiles).map(id=>'trials.'+id)])localStorage.removeItem('ts2.'+k);location.reload();break
 }
 paint()
})
document.addEventListener('pointermove',e=>{if(e.buttons&&e.target.id==='network')paint()})
document.addEventListener('wheel',e=>{if(e.target.id==='network'&&(e.ctrlKey||view.zoom>1))paint()},{passive:true})
document.addEventListener('input',e=>{
 let el=e.target
 if(el.id==='demoScrub')return demoAction(el.id,el.value,render)
 if(el.type==='range')$('#'+el.id+'Out').textContent=el.value
 if(el.id==='customName')el.setCustomValidity('')
 if(el.id==='query'){query=el.value;replaceLive('knowledge',knowledgeTable())}
})
document.addEventListener('change',e=>{
 let el=e.target,k=el.id,v=el.value,n=+v,c=sim.cfg
 if(!['cityPicker','cityScenario','geoArea','imageDate','instrument','reportPlace','regionLocation','tripA','tripB','flowArea'].includes(k)&&!k.startsWith('demo'))ensureSim()
 if(screen===14&&k.startsWith('demo'))return demoAction(k,v,render)
 if(k.startsWith('lab'))return labChange(el,sim,render)
 if(el.type==='number'&&(!v||!el.validity.valid)){toast('Enter a valid number from '+el.min+' to '+el.max+'.',true);render();return}
 if(k.startsWith('rate')){c.rates=[...c.rates];c.rates[+k.slice(4)]=n}
 else switch(k){
 case 'imageDate':case 'instrument':case 'reportPlace':case 'regionLocation':geographicChange(k,v,render);return
 case 'tripA':case 'tripB':streetChange(k,n);return
 case 'junctionArea':focus=focusFor(n);view.selected=focus;captureCars(sim,focus,0);render();return
 case 'flowArea':refreshRoadCharts(cityID(),false,n);return
 case 'cityPicker':selectCity(v);return
 case 'cityScenario':selectTrial(v);return
 case 'geoArea':areaSelect(el);return
 case 'scenario':reset(v);return
 case 'layer':view.layer=v;paint();return
 case 'window':historyWindow=n;refreshCharts();return
 case 'twinFocus':case 'focus':focus=n;view.selected=n;captureCars(sim,focus,0);break
 case 'road':road=v;break
 case 'length':
  if(!sim.resizeRoad(road,n)){el.value=sim.g[road].length;toast('Traffic needs more space. Try a longer road or wait for the queue to clear.',true);return}
  track(sim,0);captureCars(sim,focus,0);clearRoute();break
 case 'extra':sim.g[road][k]=n;clearRoute();break
 case 'manual':sim.signals[focus].manual=n<0?null:n;c.mode=sim.signals.some(s=>s.manual!=null)?'Manual':'Adaptive';break
 case 'category':category=n;break
 case 'emPriority':priority=n;break
 case 'goal':goal=v;break
 case 'source':source=n;watched=null;clearRoute();break
 case 'destination':dest=n;watched=null;clearRoute();break
 case 'alg':alg=n;watched=null;clearRoute();break
 case 'peak':c.peak=el.checked;c.rates=c.peak?[32,41,12,17]:defaults.rates.slice();break
 case 'query':return
 default:if(k in defaults)c[k]=el.type==='checkbox'?el.checked:typeof defaults[k]==='number'?n:v;else return
 }
 c.fixed=clamp(c.fixed,c.min,c.max);snapshot()
 if(!k.startsWith('rate')&&(screen===4&&['width','limit','weather'].includes(k)||!['seed','alpha','gamma','epsilon','episodes','fixed','wait','notify','weather','speed','width','limit'].includes(k))){if(screen===4&&['width','limit'].includes(k)){watched=null;clearRoute()}render()}
})
document.addEventListener('keydown',e=>{
 if(screen===14&&e.key==='Escape'&&document.body.classList.contains('presenting'))demoAction('demoPresent',null,render)
 if((e.key==='Enter'||e.key===' ')&&e.target.closest?.('[data-action^="twinNode:"]')){
  e.preventDefault();focus=Number(e.target.closest('[data-action]').dataset.action.split(':')[1])
  captureCars(sim,focus,0);render()
 }
})
window.onhashchange=navigate;window.onresize=()=>{if(innerWidth<=1120)document.body.classList.remove('mini');if(screen===0&&$('#home3d'))paintHome();paint();refreshCharts()}
window.onpagehide=snapshot;document.addEventListener('keydown',e=>{if(e.key==='Escape'){const expand=$('.expanded [data-action="expand"]');if(expand)expand.innerHTML=ic('Maximize');$('.expanded')?.classList.remove('expanded');document.body.classList.remove('open');paint()}})
navigate()
onPythonState(()=>{nav();if(screen===4||screen===10)render()})
probePythonBackend()
if(!simReady&&typeof requestAnimationFrame==='function')setTimeout(ensureSim,120)
if(recovered)toast('The previous simulation could not be restored. A new run has started with your preferences.',true)
let elapsed=0
setInterval(()=>{
 clock()
 if(!run||!inLab())return;elapsed+=sim.cfg.speed/4;let n=Math.floor(elapsed);if(n){elapsed-=n;if($('#network'))track(sim,Math.max(250,1000/sim.cfg.speed));if(screen===2&&(useTwin||useStreets))captureCars(sim,focus,Math.max(250,1000/sim.cfg.speed));sim.run(n);refresh()}
},250)
let lastPaint=0
function animate(now){
 if(now-lastPaint>32){
  if(screen===14){playFrame(now);lastPaint=now}
  const homeTwin=screen===0&&$('#home3d')&&!homePaused,twin=screen===2&&$('#city3d'),streets=$('#streets')
  if(homeTwin)paintHome(now)
  if(twin)twinFrame(sim,focus,run,now,streetBearings(),cityID(),streetLocation())
  if(streets)drawStreets(now)
  if(homeTwin||twin||streets)lastPaint=now
 }
 if(now-lastPaint>54&&$('#network')&&(run||view.zoom>1)&&screen!==4){paint();lastPaint=now}
 requestAnimationFrame(animate)
}
if(typeof requestAnimationFrame==='function')requestAnimationFrame(animate)
setInterval(snapshot,8000)
setInterval(()=>{refreshCity();refreshRoadCharts(cityID());if(isReal())refreshReports()},60000)
document.addEventListener('visibilitychange',()=>{
 if(screen===14&&document.hidden)playFrame(0)
 refreshRoadCharts(cityID())
 if(!document.hidden&&isReal()){refreshCity();refreshReports()}
})
