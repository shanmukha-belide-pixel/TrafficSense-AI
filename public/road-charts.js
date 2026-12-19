// Real-road charts have no dependency on the simulation, its clock or its samples.
import {profiles} from './profiles.js'
import {connected,lookup,credentialVersion} from './traffic.js'
import {btn,esc,sel,$} from './ui.js'

const minutes=s=>Math.floor(s/60)+'m '+String(s%60).padStart(2,'0')+'s'
const pct=n=>n.toFixed(1)+'%'
const time=ms=>new Date(ms).toLocaleTimeString('en-IN',{timeZone:'Asia/Kolkata',hour:'2-digit',minute:'2-digit'})+' IST'
const places={}
let request=null,last=null,showHistory=false
function bars(label,series,format){
 const max=Math.max(1,...series.map(([,value])=>value))
 return '<div class="roadSeries"><strong>'+label+'</strong>'+series.map(([name,value])=>
  '<div class="roadValue"><span>'+name+'</span><b>'+format(value)+'</b></div><div class="roadTrack" aria-hidden="true"><i style="width:'+100*value/max+'%"></i></div>'
 ).join('')+'</div>'
}
export function historicalCharts(city){
 const p=profiles[city]
 return '<div class="roadSource"><b>'+p.name+' · City averages · 2025</b><a class="link" href="https://www.tomtom.com/traffic-index/city/'+city+'/" target="_blank" rel="noopener noreferrer">TomTom Traffic Index</a></div>'+
 '<div class="roadPair">'+bars('Travel time per 10 km',[['Annual avg.',p.seconds],['Morning rush',p.amTime],['Evening rush',p.pmTime]],minutes)+
 bars('Congestion',[['Annual avg.',p.delay],['Morning rush',p.am],['Evening rush',p.pm]],pct)+'</div>'+
 '<div class="roadNote">Congestion measures extra travel time compared with free flow.</div>'
}
export function liveCharts(reading,place,checked){
 const source='<div class="roadSource"><b>Road near '+esc(place)+'</b><span>TomTom · Checked '+time(checked)+'</span></div>'
 if(reading.error)return source+'<p class="roadNote">Live data unavailable. '+esc(reading.error)+'</p>'
 if(reading.closed)return source+'<p class="roadNote">TomTom reports a road closure. No speed comparison is shown.</p>'
 const speeds=bars('Speed · km/h',[['Current',reading.speed],['Free flow',reading.free]],v=>String(v))
 const times=reading.seconds!=null&&reading.freeSeconds!=null?
  bars('Segment travel time',[['Current',reading.seconds],['Free flow',reading.freeSeconds]],minutes):
  '<div class="roadSeries">No travel time reported for this road.</div>'
 return source+'<div class="roadPair">'+speeds+times+'</div><div class="roadNote">One road segment · Refreshes every 5 minutes while visible.</div>'
}
export function roadCharts(city,linkedArea=false){
 const live=connected()&&!showHistory
 const index=places[city]??0
 const selector=live&&!linkedArea?sel('flowArea',profiles[city].places.map(([name],i)=>[i,name]),index,'Road speed location'):''
 const tools=selector+(live?btn('chartRefresh','','RefreshCw','ghost','Refresh road data'):'')+
  (connected()?btn('chartMode',live?'2025 averages':'Live road','','link'):'')+
  btn('cityFlow',connected()?'Manage key':'Connect TomTom','Layers','link')
 return '<div id="twinCharts" class="roadCharts"><div class="roadControls">'+tools+'</div><div id="roadResults" aria-live="polite">'+(live?'<div class="roadNote">Checking TomTom…</div>':historicalCharts(city))+'</div></div>'
}
export function changeChartMode(){showHistory=!showHistory}
export function clearRoadCharts(){
 request?.controller.abort();request=null;last=null;showHistory=false
}
export async function refreshRoadCharts(city,force=false,selection=null){
 const el=$('#roadResults')
 if(selection!==null&&profiles[city].places[selection])places[city]=selection
 if(!el||!connected()||showHistory||document.hidden){
  request?.controller.abort();request=null
  if(!connected())clearRoadCharts()
  return
 }
 const index=Number($('#junctionArea')?.value??places[city]??0)
 const location=profiles[city].places[index]
 if(!location)return
 const [name,lat,lng]=location
 const id=[credentialVersion(),city,index].join('/')
 if(request&&request.id!==id){request.controller.abort();request=null}
 if(!force&&request?.id===id)return
 if(!force&&last?.id===id&&Date.now()-last.checked<(last.reading.error?60000:300000)){
  el.innerHTML=liveCharts(last.reading,name,last.checked)
  return
 }
 request?.controller.abort()
 const ticket=request={id,controller:new AbortController()}
 const timeout=setTimeout(()=>ticket.controller.abort(),9000)
 el.innerHTML='<div class="roadNote">Checking the road near '+esc(name)+'…</div>'
 let reading
 try{
  reading=await lookup({lat,lng,z:14},ticket.controller.signal)
 }catch{
  reading={error:ticket.controller.signal.aborted?'Request timed out. Try refreshing.':'Could not reach TomTom. Check your connection.'}
 }finally{clearTimeout(timeout)}
 if(request!==ticket)return
 request=null
 if(!connected()||showHistory||id!==[credentialVersion(),city,index].join('/'))return
 last={id,reading,checked:Date.now()}
 const target=$('#roadResults')
 if(target)target.innerHTML=liveCharts(reading,name,last.checked)
}
