// Keep credentials out of saved settings, first-party requests and external links.
import {googleURL} from './regions.js'
import {esc,btn,sel} from './ui.js'

let generation=0
export const credentialVersion=()=>generation
let key='',pending,timer,revision=0,lastCheck=0,view,host
export const connected=()=>Boolean(key)
export function connect(value){
 stopTraffic()
 generation++
 key=value.trim()
}
export function routeURL(start,end){
 if(!key)return ''
 return 'https://api.tomtom.com/routing/1/calculateRoute/'+start.join(',')+':'+end.join(',')+'/json?traffic=true&maxAlternatives=2&computeTravelTimeFor=all&sectionType=traffic&instructionsType=text&language=en-US&key='+encodeURIComponent(key)
}
export function tileURL(path){
 return key?'https://api.tomtom.com/traffic/map/4/tile/flow/relative0/'+path+'?tileSize=256&key='+encodeURIComponent(key):''
}
export function trafficBar(size,places,title){
 const place=sel('regionLocation',[[-1,'All of '+title],...places.map((p,i)=>[i,p[0]])],-1,'Focus on a place')
 const maps='<a class="trafficLink" id="fullTraffic" target="_blank" rel="noopener noreferrer" href="'+esc(googleURL(size))+'">Google Maps traffic</a>'
 const status='<b>Checking road speeds…</b>'
 return '<div class="trafficBar"><div class="trafficState" role="status" id="trafficState">'+status+'</div><div class="trafficTools">'+place+maps+btn('cityFlow','Manage TomTom','Layers')+btn('realReload','','RefreshCw','','Refresh traffic')+'</div></div>'
}
export function trafficFooter(){
 const legend='<div class="flowLegend"><span>Free flow</span><span>Slow</span><span>Heavy</span><span>Very slow</span><span>Closed</span><small>Uncoloured roads have no displayed traffic data.</small></div>'
 return '<div class="feedFooter">'+legend+btn('realReports','Waze community reports','Radio')+'</div>'
}

export function parseSegment(data){
 const segment=data?.flowSegmentData
 if(!segment)return null
 const {roadClosure,currentSpeed,freeFlowSpeed,confidence}=segment
 if(roadClosure===true)return {closed:true}
 if(!Number.isFinite(currentSpeed)||currentSpeed<0||!Number.isFinite(freeFlowSpeed)||freeFlowSpeed<=0||(confidence!==undefined&&(!Number.isFinite(confidence)||confidence<=0||confidence>1)))return null
 const result={speed:currentSpeed,free:freeFlowSpeed}
 const {currentTravelTime,freeFlowTravelTime}=segment
 if(Number.isInteger(currentTravelTime)&&currentTravelTime>0&&Number.isInteger(freeFlowTravelTime)&&freeFlowTravelTime>0){
  result.seconds=currentTravelTime;result.freeSeconds=freeFlowTravelTime
 }
 return result
}
const errors={
 400:'No road reading here. Try another location.',
 401:'TomTom rejected the key. Check your credentials.',
 403:'Access denied. Check the key and Traffic API permissions.',
 404:'No road reading here. Try another location.',
 429:'TomTom request limit reached. Try again later.'
}
export async function lookup(point,signal){
 const url=new URL('https://api.tomtom.com/traffic/services/4/flowSegmentData/relative0/'+(point.z??12)+'/json')
 url.search=new URLSearchParams({point:point.lat.toFixed(6)+','+point.lng.toFixed(6),unit:'kmph',key})
 const res=await fetch(url,{cache:'no-store',signal})
 if(!res.ok)return {error:errors[res.status]||'TomTom is unavailable. Try refreshing.',block:![400,404].includes(res.status)}
 const reading=res.status===204?null:parseSegment(await res.json())
 return reading||{error:'No speed reading here. Try another location.'}
}
export function stopTraffic(){
 clearTimeout(timer);pending?.abort();revision++;view=host=null;lastCheck=0
}
function message(title,note,retry=false){
 if(host)host.innerHTML='<b>'+esc(title)+'</b><small>'+esc(note)+'</small>'+(retry?btn('realReports','View Waze reports','Radio','link'):'')
}
async function update(ready){
 const token=++revision
 const controller=pending=new AbortController()
 const timeout=setTimeout(()=>controller.abort(),9000)
 lastCheck=Date.now()
 try{
  const result=await lookup(view,controller.signal)
  if(token!==revision)return
  if(result.error)message('Road speed unavailable',result.error,true)
  else{
   const time=new Date().toLocaleTimeString('en-IN',{timeZone:'Asia/Kolkata',hour:'2-digit',minute:'2-digit'})
   message(result.closed?'Road closed':result.speed+' km/h · '+result.free+' km/h in free flow','Road near map centre · TomTom · Checked '+time+' IST')
  }
  ready(!result.block)
 }catch{
  if(token!==revision)return
  message('Road speed unavailable',controller.signal.aborted?'Request timed out. Try refreshing.':'Could not reach TomTom. Check your connection.',true)
  ready(false)
 }finally{clearTimeout(timeout)}
}
export function syncTraffic(position,selection,ready,force=false){
 const link=document.querySelector('#fullTraffic')
 if(!link)return
 link.href=googleURL(position)
 const select=document.querySelector('#regionLocation')
 if(select)select.value=selection
 if(!key)return
 const state=document.querySelector('#trafficState')
 if(!state)return
 if(!force&&state===host&&view?.lat===position.lat&&view.lng===position.lng&&view.z===position.z&&Date.now()-lastCheck<300000)return
 clearTimeout(timer);pending?.abort();revision++
 host=state;view={...position};lastCheck=Date.now()
 message('Checking road speeds…','Road near map centre · TomTom')
 timer=setTimeout(()=>update(ready),force?0:500)
}
