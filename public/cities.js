import {clearRoadCharts,historicalCharts} from './road-charts.js'
import {realPanel,stationPanel} from './real.js'
import {profiles,reading,weatherURL,cityConfig} from './profiles.js'
import {City} from './engine.js'
import {mapHTML,connected,connect,resetGeo,mountGeo,geoAction,unmount} from './geo.js'
import {$,esc,ic,btn,chip,badge,actions,info,box,row,panel,pad,layout,sel,table,record,pct,format,field,stack} from './ui.js'
let current='hyderabad',mode='city',weather={},reports={},status={},experiments={},weatherHistory={},busy=false,ready={},lastRequest={},selectedMode='daily'
try{let pref=localStorage.getItem('ts2.city');if(Object.hasOwn(profiles,pref))current=pref}catch{}
const profile=()=>ready[current]||profiles[current]
const at=n=>new Date(n*1000).toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Kolkata'})+' IST'
const date=n=>new Date(n*1000).toLocaleDateString('en-IN',{day:'numeric',month:'short',timeZone:'Asia/Kolkata'})
const time=n=>Math.floor(n/60)+'m '+n%60+'s'
const cases={daily:'Daily traffic',peak:'Evening rush',rain:'Heavy rain',wet:'Light rain'}
const source=()=>'<a class="link" target="_blank" rel="noopener" href="https://www.tomtom.com/traffic-index/city/'+current+'/">TomTom Traffic Index 2025</a>'
const weatherCredit='<a class="link" target="_blank" rel="noopener" href="https://open-meteo.com/">Open-Meteo</a>'
const recent=w=>w&&Math.abs(Date.now()/1000-w.measured)<3600
export const cityID=()=>current
export const citySelect=()=>'<div class="cityPicker">'+ic('MapPin')+sel('cityPicker',Object.entries(profiles).map(([id,p])=>[id,p.name]),current,'Select city')+'</div>'
export const cityMode=()=>mode==='city'
export function changeMode(v){mode=v}
export const viewToggle=()=>'<div class="viewSwitch">'+btn('cityMap','Real data','Map',mode==='city'?'sel':'')+btn('citySim','Simulation','Activity',mode==='sim'?'sel':'')+'</div>'
export function changeCity(v){
 if(!Object.hasOwn(profiles,v))return
 current=v;resetGeo();selectedMode='daily'
 try{localStorage.setItem('ts2.city',current)}catch{}
}
export function simulationCityPresets(){
 return Object.entries(profiles).flatMap(([city,p])=>Object.entries(cases).map(([v,n])=>({city,mode:v,name:p.name+' · '+n})))
}
export function fromPreset(name,cfg){
 let p=simulationCityPresets().find(p=>p.name===name)
 return p?cityConfig(p.city,p.mode,cfg):null
}
function metrics(){
 const p=profile(),w=weather[current],fresh=recent(w)
 let items=[['Avg. congestion','Gauge','amber',p.delay+'%','2025 · Extra travel time'],['10 km drive','Timer','purple',time(p.seconds),'2025 · City average'],['Rush hour speed','CarFront','cyan',p.speed+' <span class="unit">km/h</span>','2025 · Both peaks'],['Precipitation','CloudRain','blue',fresh?String(w.rainfall)+' <span class="unit">mm</span>':w===undefined?'…':'—',fresh?'15 min · '+at(w.measured):w===undefined?'Checking weather':'Weather unavailable']]
 return layout('metrics cityMetrics',...items.map(([n,icon,color,v,desc])=>box('<div class="metric-top">'+chip(icon,color)+n+'</div><div class="value">'+v+'</div><small>'+desc+'</small>','metric')))
}
function weatherText(){
 let w=weather[current],p=profile()
 if(!recent(w))return info(w===undefined?'Checking current weather…':'No current estimate. You can still run a heavy rain scenario.')
 return stack(row(chip(w.rainfall>0?'CloudRain':'CloudSun','blue')+'<div><h3>'+format(w.temperature)+' °C · '+(w.rainfall>0?'Precipitation detected':'Dry conditions')+'</h3><small>'+at(w.measured)+' · '+weatherCredit+'</small></div>')+info(w.rainfall>0?'The model estimates '+w.rainfall+' mm in 15 minutes. Try the heavy rain scenario to explore slower traffic.':'Select heavy rain to see how slower road speeds affect queues in '+p.name+'.')+btn('cityWeatherRun','Simulate these conditions','CloudSun'))
}
function dbState(){
 let s=status[current]
 return s==='ok'?badge('Database connected','green',true):s==='offline'?badge('Local data','amber',true):badge('Connecting','cyan',true)
}
function historyTable(){
 let list=reports[current]||[]
 return list.length?table(['Saved in IST','Scenario','Seed','Avg. wait','Processed','Stopped'],list.map(r=>[date(r.created)+' · '+at(r.created),cases[r.scenario],r.seed,format(r.avg_wait)+' s',r.processed,format(r.stopped)+'%'])):pad(info(status[current]==='offline'?'Database unavailable. Trials can run locally.':'Run a scenario comparison to save results for this city.'))
}
function weatherTable(){
 let rows=weatherHistory[current]||[]
 return rows.length?table(['Estimate time','Temperature','Precipitation / 15 min'],rows.map(w=>[date(w.measured)+' · '+at(w.measured),format(w.temperature)+' °C',w.rainfall+' mm'])):pad(info('Weather estimates will appear here as they become available.'))
}
export function cityDashboard(){
 let p=profile()
 const historic=panel('Historical traffic',historicalCharts(current),'','ChartNoAxesCombined')
 return realPanel(current)+layout('two',stationPanel(),historic)
}
export function scenarioLab(){
 const p=profile()
 return layout('two',panel('Weather model · '+p.name,pad('<div id="cityWeather">'+weatherText()+'</div><hr>'+info('Rainfall is a model estimate at the city centre. Any effects on traffic are simulated.')+'<div id="weatherRows">'+weatherTable()+'</div>'),btn('cityRefresh','','RefreshCw','ghost','Refresh weather'),'CloudRain'),panel('Scenario comparison',pad(info('Compare three 4-minute simulations using the same seed. Heavy rain reduces vehicle speeds and increases demand.')+'<div id="trialResult">'+resultBlock()+'</div>'+btn('cityRun',busy?'Running…':'Compare scenarios','Play','primary')+'<hr>'+field('Launch a simulation',sel('cityScenario',Object.entries(cases),selectedMode))+btn('cityLaunch','Open simulation','Map')),'','FlaskConical'))+panel('Saved simulations · '+p.name,'<div id="cityRuns">'+historyTable()+'</div>','<div id="cityDb">'+dbState()+'</div>','Database')
}
function resultBlock(){
 let r=experiments[current]
 if(!r)return ''
 let {rows,stored}=r,diff=rows[2].avg_wait-rows[0].avg_wait
 return stack(table(['Simulation','Avg. wait','Processed'],rows.map(v=>[cases[v.scenario],format(v.avg_wait)+' s',v.processed]))+info('Rain changed average wait by '+(diff>0?'+':'')+format(diff)+' s versus daily traffic. '+(stored===true?'Saved to database.':stored===false?'Saved locally only.':'Saving…')))
}
function fill(id,html){let el=$('#'+id);if(el)el.innerHTML=html}
function redrawData(){
 if(!$('#cityWeather'))return
 fill('cityMetrics',metrics());fill('cityDb',dbState());fill('cityRuns',historyTable());fill('cityWeather',weatherText());fill('weatherRows',weatherTable());fill('trialResult',resultBlock())
}
async function get(url,params={}){
 let res=await fetch(url,{signal:AbortSignal.timeout(8500),...params})
 if(!res.ok)throw Error('Request unavailable')
 return res.json()
}
async function loadDB(id){
 try{
 let data=await get('/api/city?city='+id)
 if(!data.profile||!Array.isArray(data.runs))throw Error()
 ready[id]=data.profile;reports[id]=data.runs;status[id]='ok'
 }catch{status[id]='offline';try{reports[id]=JSON.parse(localStorage.getItem('ts2.trials.'+id))||[]}catch{}}
 if(id===current)redrawData()
}
async function fetchWeather(id){
 let w=null
 try{
 let data=await get('/api/weather?city='+id)
 w=data.current;weatherHistory[id]=data.history
 }catch{}
 if(!recent(w))try{w=reading(await get(weatherURL(profiles[id])),Date.now()/1000)}catch{}
 weather[id]=w||null
 if(w&&!weatherHistory[id]?.length)weatherHistory[id]=[w]
 if(id===current)redrawData()
}
function reload(id,force=false){
 if(!force&&lastRequest[id]&&Date.now()-lastRequest[id]<600000)return
 lastRequest[id]=Date.now();loadDB(id);fetchWeather(id)
}
export function mountCity(){
 unmount()
 if(typeof ResizeObserver==='undefined')return
 let el=$('#streets')
 if(el)mountGeo(el,profile())
 if($('#cityWeather'))reload(current)
}
export function refreshCity(){
 if(typeof ResizeObserver!=='undefined'&&!document.hidden){
  if($('#cityWeather'))reload(current)
  if(connected())geoAction('geoRefresh')
 }
}
export function areaSelect(el){if(+el.value<0)geoAction('geoFit');else geoAction('geoPin',+el.value);el.value=-1}
export function selectTrial(v){if(Object.hasOwn(cases,v))selectedMode=v}
export function trials(id,cfg){
 return ['daily','peak','rain'].map(mode=>{
 const c=new City({...cityConfig(id,mode,cfg),mode:'Adaptive'}, {},true).run(240)
 return {scenario:mode,seed:cfg.seed,stopped:c.obs.congestion,processed:c.totals.done,avg_wait:(c.totals.wait+c.obs.wait*c.obs.n)/(c.serial||1)}
 })
}
export async function cityAction(a,i,{modal,render,reset,cfg,toast}){
 if(a.startsWith('geo'))return geoAction(a,i)
 if(a==='citySim'||a==='cityMap'){mode=a==='citySim'?'sim':'city';render();return}
 if(a==='cityRefresh'){
  weather[current]=undefined;redrawData();reload(current,true);return
 }
 if(a==='cityLaunch'||a==='cityWeatherRun'||a==='cityRain'||a==='cityDaily'){
  let w=weather[current]
  if(a==='cityWeatherRun'&&!recent(w))return toast('Refresh the weather estimate first.',true)
  let chosen=a==='cityRain'?'rain':a==='cityDaily'?'daily':a==='cityWeatherRun'?(w.rainfall>=1?'rain':w.rainfall>0?'wet':'daily'):selectedMode
  let v=cityConfig(current,chosen,cfg)
  reset(v.preset);location.hash='live-simulation';return
 }
 if(a==='cityFlow'){
  modal('Connect TomTom',info('Sign in to MyTomTom and open API &amp; SDK Keys. Copy My first API key or a project key with Traffic API access. Traffic-aware directions also need the Routing API.')+
   '<a class="link" target="_blank" rel="noopener noreferrer" href="https://my.tomtom.com/keys">Open MyTomTom keys</a>'+
   field('TomTom API key','<input id="flowKey" type="password" autocomplete="off" spellcheck="false" placeholder="Paste your key here">')+
   info('Requests go directly to TomTom and count toward your quota. This tab keeps the key in memory until disconnect or reload.')+
   actions(btn('cityConnect','Connect','Layers','primary')+(connected()?btn('cityDisconnect','Disconnect','','danger'):''))
  );return
 }
 if(['cityConnect','cityDisconnect'].includes(a)){
  let k=$('#flowKey')
  if(a==='cityConnect'&&!k.value.trim()){k.setCustomValidity('Enter a key to continue.');k.reportValidity();k.oninput=()=>k.setCustomValidity('');return}
  clearRoadCharts()
  connect(a==='cityConnect'?k.value:'')
  $('#dialog').close();$('#dialog').innerHTML='';render();return
 }
 if(a==='cityRun'&&!busy){
  let id=current
  busy=true
  let button=$('[data-action="cityRun"]');button.disabled=true;button.textContent='Running trials…'
  await new Promise(r=>setTimeout(r,40))
  let rows=trials(id,cfg)
  experiments[id]={rows};redrawData()
  try{
   await Promise.all(rows.map(r=>get('/api/runs?city='+id,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(r)})))
   experiments[id].stored=true;await loadDB(id)
  }catch{
   experiments[id].stored=false;status[id]='offline';reports[id]=[...rows.map(r=>({...r,created:Date.now()/1000})),...(reports[id]||[])].slice(0,12)
   try{localStorage.setItem('ts2.trials.'+id,JSON.stringify(reports[id]))}catch{toast('Browser storage also unavailable.',true)}
  }
  busy=false;redrawData()
  let el=$('[data-action="cityRun"]');if(el){el.disabled=false;el.innerHTML=ic('Play')+'Compare scenarios'}
 }
}
