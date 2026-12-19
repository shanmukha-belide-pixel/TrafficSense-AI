import {stations as stationCodes} from './observations.js'
import {imageControls} from './imagery.js'
import {trafficBar,trafficFooter} from './traffic.js'
import {extent,regionView,feedURL,googleURL,imageDay,validImageDate} from './regions.js'
import {profiles} from './profiles.js'
import {mapHTML,connected,configureMap,resetGeo,geoAction,mountGeo,unmount} from './geo.js'
import {$,esc,ic,btn,badge,row,actions,info,box,panel,pad,layout,sel,record,format,stack} from './ui.js'

let reports=false,reportPlace=-1,frameTimer
const usingReports=()=>layer==='traffic'&&(!connected()||reports)
let layer='traffic',region='metro',sensor='S2',day=imageDay(),city='hyderabad',observer=null,obs={},requested={},busy={}
const names={traffic:'Live traffic',streets:'Streets',satellite:'Satellite',directions:'Directions'}
const symbols={traffic:'Radio',streets:'Map',satellite:'Layers',directions:'Route'}
const stations={VOHS:'Rajiv Gandhi International Airport',VOHY:'Begumpet Airport',VOBL:'Kempegowda International Airport',VOBG:'HAL Airport',VABB:'Chhatrapati Shivaji Maharaj International Airport',VOMM:'Chennai International Airport',VECC:'Netaji Subhas Chandra Bose International Airport',VIDP:'Indira Gandhi International Airport'}
const external=(url,label)=>'<a class="link" target="_blank" rel="noopener noreferrer" href="'+esc(url)+'">'+label+'</a>'
const viewSize=()=>region==='state'?profiles[city].state:profiles[city].name
const labels=()=>region==='state'?extent[city].places:profiles[city].places
export const realStage=()=>layer==='directions'?(region==='state'?'stateRoute':'realRoute'):layer==='traffic'?'feed':layer==='satellite'?'imagery':'region'
export function setRealLayer(value,fromHome=false){
 if(!Object.hasOwn(names,value))return
 if(fromHome){region='metro';reportPlace=-1}
 reports=false;layer=value;resetGeo()
}
export function geographicChange(name,value,render){
 if(name==='imageDate'){
  if(!validImageDate(value)){render();return}
  day=value
 }
 if(name==='instrument'&&['S2','VIIRS_SNPP','MODIS_Terra'].includes(value))sensor=value
 if(name==='reportPlace'){
  const i=Number(value)
  if(!Number.isInteger(i)||(!labels()[i]&&i!==-1&&!(i===-2&&region==='metro')))return
  reportPlace=i;mountFrame(true);return
 }
 if(name==='regionLocation'){if(+value<0)geoAction('geoFit');else geoAction('geoPin',+value);return}
 render()
}
export function geographicAction(name,render){
 if(name==='realWazeReload')return mountFrame(true)
 if(name==='realReload')return geoAction('geoReload')
 if(name==='realReports'&&connected()){
  reports=!reports
  if(reports){
   const selected=Number($('#regionLocation')?.value)
   reportPlace=labels()[selected]?selected:region==='state'?-1:-2
  }
 }
 if(/^realArea[0-9]+$/.test(name))return geographicChange('reportPlace',name.slice(8),render)
 if(name==='realRefresh'){
  refreshReports(true)
  return
 }
 if(name==='realCity'||name==='realState'){
  region=name==='realState'?'state':'metro';reportPlace=-1
  
  resetGeo()
 }
 if(name==='realFit'){
  if(usingReports()){reportPlace=-1;return mountFrame(true)}
  geoAction('geoFit');return
 }
 if(name==='realYesterday')day=imageDay()
 if(name.startsWith('realLayer'))setRealLayer(name.slice(9))
 render()
}
function controls(){
 const buttons=Object.entries(names).map(([key,name])=>btn('realLayer'+key,name,symbols[key],layer===key?'active':'')).join('')
 return '<div class="mapToolbar"><div class="mapTabs">'+buttons+'</div>'+actions(btn('realFit','','LocateFixed','ghost','Fit entire '+viewSize())+btn('expand','','Maximize','ghost','Toggle full screen'))+'</div>'
}
function footer(){
 if(layer==='traffic')return usingReports()?'':trafficFooter()
 if(layer==='directions')return '<div id="watchPanel"></div><div class="feedFooter"><small>Automatic traffic detours require TomTom Routing access.</small>'+btn('cityFlow',connected()?'Manage connection':'Connect TomTom','Layers')+'</div>'
 const find=sel('regionLocation',[[-1,region==='state'?'Find a city':'Find an area'],...labels().map((v,i)=>[i,v[0]])],-1,'Find a place')
 if(layer==='satellite')return imageControls(sensor,day,find,regionView(city,region,960,520),extent[city][region])
 return '<div class="feedFooter">'+find+'<small>OpenStreetMap · Street geography</small>'+btn('realLayertraffic','Live traffic','Radio')+'</div>'
}
export function realPanel(id){
 if(city!==id)reportPlace=-1
 if(!connected())reports=false
 city=id
 let p=profiles[id],state=region==='state'
 const top='<div class="title"><div><h1>'+viewSize()+'</h1><p>'+(state?(id==='new-delhi'?'National Capital Territory · India':'Statewide map · India'):p.state+', India')+'</p></div><div class="viewSwitch">'+btn('realCity','Full city','MapPin',!state?'sel':'')+btn('realState',id==='new-delhi'?'Full NCT':'Full state','Map',state?'sel':'')+'</div></div>'
 let body=mapHTML(layer==='satellite')
 if(layer==='traffic'){
  if(usingReports())body=reportPanel()
  else body=trafficBar(regionView(id,region,960,520),labels(),viewSize())+body
 }
 return top+'<section class="card mapcard geoCard wideMap">'+controls()+body+footer()+'</section>'
}
// A city-centre preset makes local reports legible even on a narrow screen.
// Explicit full-region requests always fit the entire selected extent.
function reportLocation(w,h){
 if(reportPlace===-1)return regionView(city,region,w,h)
 const [,lat,lng]=reportPlace===-2?extent[city].places[0]:labels()[reportPlace]
 return {lat,lng,z:reportPlace===-2||region==='state'?12:14}
}
function reportPanel(){
 const locations=[[-1,'All of '+viewSize()],...labels().map(([name],i)=>[i,name])]
 if(region==='metro')locations.unshift([-2,'City centre'])
 const select=sel('reportPlace',locations,reportPlace,'Traffic map area')
 const href=googleURL(reportLocation(640,520))
 const maps='<a class="trafficLink" id="fullTraffic" target="_blank" rel="noopener noreferrer" aria-label="Open Google Maps traffic" href="'+esc(href)+'">Google Maps traffic</a>'
 const quick=labels().slice(0,4).map(([name],i)=>btn('realArea'+i,esc(name),'','quickArea')).join('')
 const provider=connected()?btn('realReports','TomTom speeds','Layers'):btn('cityFlow','Connect TomTom','Layers')
 return '<div class="reportTools">'+select+maps+btn('realWazeReload','','RefreshCw','ghost','Reload Waze reports')+'</div>'+
  '<div id="liveFrame"></div><div id="frameNotice" role="status" hidden></div>'+
  '<div class="quickAreas" role="group" aria-label="Quick locations">'+quick+'</div>'+
  '<div class="feedFooter reportFooter"><div><b>Waze community reports</b><small>Reports vary by area. Check Google Maps for traffic colours.</small></div>'+provider+'</div>'
}
function mountFrame(force=false){
 const el=$('#liveFrame')
 if(!el)return
 const size=reportLocation(el.clientWidth||640,el.clientHeight||520)
 const href=feedURL(size)
 const select=$('#reportPlace'),maps=$('#fullTraffic')
 if(select)select.value=String(reportPlace)
 if(maps)maps.href=googleURL(size)
 document.querySelectorAll?.('.quickArea').forEach((button,i)=>button.setAttribute('aria-pressed',String(i===reportPlace)))
 if(!force&&el.dataset.view===href)return
 clearTimeout(frameTimer)
 el.dataset.view=href
 const notice=$('#frameNotice')
 if(notice)notice.hidden=true
 const frame=document.createElement('iframe')
 frame.title='Waze Live Map for '+(labels()[reportPlace]?.[0]||viewSize())
 frame.allowFullscreen=true;frame.referrerPolicy='strict-origin-when-cross-origin'
 const warn=()=>{
  if(el.firstChild!==frame||!notice)return
  notice.hidden=false
  notice.textContent='Waze is taking longer than expected. Reload or use Google Maps traffic.'
 }
 frame.onload=()=>{if(el.firstChild===frame){clearTimeout(frameTimer);if(notice)notice.hidden=true}}
 frame.onerror=warn
 frame.src=href
 frameTimer=setTimeout(warn,12000)
 el.replaceChildren(frame)
}
export function unmountReal(){observer?.disconnect();observer=null;clearTimeout(frameTimer)}
export function mountReal(){
 unmount();unmountReal()
 const el=$('#liveFrame')
 if(el){
  mountFrame()
  if(typeof ResizeObserver!=='undefined'){observer=new ResizeObserver(()=>mountFrame());observer.observe(el)}
 }else if($('#streets')){
  configureMap(city,region,layer==='satellite',day,sensor)
  mountGeo($('#streets'),{...profiles[city],places:labels()})
 }
 refreshReports()
}
const when=n=>new Date(n*1000).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})+' IST'
function reportsBody(){
 const list=obs[city]?.filter(r=>Date.now()/1000-r.measured<5400)
 if(!list?.length)return info(busy[city]?'Checking airport station reports…':'No recent station report is available. Refresh to check again.')
 return list.map(r=>'<div class="airport"><div class="between"><h3>'+esc(stations[r.code]||r.code)+'</h3>'+badge(r.code,'cyan')+'</div><small>'+when(r.measured)+'</small><div class="stationStats">'+(r.temperature!=null?'<b>'+format(r.temperature)+' °C</b>':'')+(r.wind!=null?'<span>Wind '+format(r.wind)+' kt</span>':'')+(r.visibility!=null?'<span>Visibility '+esc(r.visibility)+' mi</span>':'')+'</div><details><summary>Original weather report</summary><div class="code">'+esc(r.raw)+'</div></details></div>').join('')
}
export function stationPanel(){
 return panel('Airport observations · '+profiles[city].name,pad('<div id="stationReadings" class="stack">'+reportsBody()+'</div>'+info('Measurements apply to the reporting airports. Source · '+external('https://aviationweather.gov/data/metar/?ids='+stationCodes[city].join('%2C'),'NOAA airport reports'))),btn('realRefresh','','RefreshCw','ghost','Refresh reports'),'CloudSun')
}
export async function refreshReports(force=false){
 const id=city,el=$('#stationReadings')
 if(!el||busy[id]||document.hidden||typeof window==='undefined')return
 if(!force&&Date.now()-(requested[id]||0)<(obs[id]?.some(r=>Date.now()/1000-r.measured<5400)?300000:60000)){el.innerHTML=reportsBody();return}
 requested[id]=Date.now();busy[id]=true;el.innerHTML=reportsBody()
 try{
  const res=await fetch('/api/stations?city='+id,{signal:AbortSignal.timeout(8000)})
  if(res.ok){let data=await res.json();if(Array.isArray(data.observations))obs[id]=data.observations}
 }catch{}finally{busy[id]=false;if(id===city&&$('#stationReadings'))$('#stationReadings').innerHTML=reportsBody()}
}
