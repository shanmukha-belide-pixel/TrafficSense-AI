import {paintImages,releaseImages} from './imagery.js'
import {connected,connect as configureKey,routeURL,tileURL,syncTraffic,stopTraffic} from './traffic.js'
export {connected,routeURL as liveURL}
import {ic,btn,esc} from './ui.js'
import {project,inverse,regionView,imageDay} from './regions.js'
export {project,inverse}
let areaCode='hyderabad',areaSize='metro',satellite=false,date=imageDay(),fitted=true,sensor='S2'
export function configureMap(id,region,space=false,day=imageDay(),instrument='S2'){
 if(id!==areaCode||areaSize!==region||satellite!==space)resetGeo()
 areaCode=id;areaSize=region;satellite=space;date=day;sensor=instrument
 if(satellite&&position)position.z=selection>=0?(sensor==='S2'?14:11):Math.min(position.z,sensor==='S2'?14:11)
}
export function resetBounds(){if(canvas){fit();drawGeo()}}
let viewport=null,scope="cities",observer,position=null,flowAllowed=false,selection=-1,canvas=null,city,layerTime=0
export function connect(key){configureKey(key);flowAllowed=false;layerTime=Date.now()}
export function resetGeo(){position=null;selection=-1;fitted=true}
export function unmount(){if(canvas?.querySelector('.geoTiles')?.dataset?.stage)releaseImages(canvas);stopTraffic();flowAllowed=false;viewport=null;observer?.disconnect();canvas=null}
export const getViewport=()=>viewport
export const mapPosition=()=>position&&{...position}
export function centerMap(lat,lng,z){
 position={lat,lng,z};selection=-1;fitted=false;drawGeo()
}
export function setScope(name){
 if(scope!==name){scope=name;resetGeo()}
}
export function fitTrips(paths){
 if(!canvas||!paths.length)return
 // Long state routes can exceed the JavaScript argument limit with Math.min(...points).
 let a=Infinity,b=-Infinity,c=Infinity,d=-Infinity,z=17
 for(const path of paths)for(const [lat,lng] of path.pts){
  a=Math.min(a,lat);b=Math.max(b,lat);c=Math.min(c,lng);d=Math.max(d,lng)
 }
 if(!Number.isFinite(a+b+c+d))return
 while(z>3){
  let [x,y]=project(a,c,z),[u,v]=project(b,d,z)
  if(Math.abs(x-u)<canvas.clientWidth-90&&Math.abs(y-v)<canvas.clientHeight-110)break
  z--
 }
 const [,north]=project(b,c,z),[,south]=project(a,c,z)
 centerMap(inverse(0,(north+south)/2,z)[0],(c+d)/2,z)
}
export function mapHTML(space=false){
 const credit=space?'':'<a href="https://www.openstreetmap.org/copyright" rel="noopener" target="_blank">© OpenStreetMap contributors</a>'+(connected()&&scope!=='region'&&scope!=='junction'?' · © TomTom':'')
 return '<div id="streets" tabindex="0" aria-label="'+(space?'Satellite':'Street')+' map. Drag or use arrow keys to pan. Plus and minus change zoom."><div class="geoTiles"></div><canvas id="motors" aria-hidden="true"></canvas><div class="geoPins"></div><div class="geoError" hidden></div><div class="geoDetail"></div><div class="zoom">'+btn('geoPlus','','Plus','','Zoom in')+btn('geoMinus','','Minus','','Zoom out')+btn('geoFit','','LocateFixed','','Recenter map')+'</div><div class="attribution">'+credit+'</div></div>'
}
function fit(){
 let w=canvas.clientWidth,h=canvas.clientHeight
 position=regionView(areaCode,areaSize,w,h,satellite?(sensor==='S2'?14:11):17);fitted=true
 selection=-1
}
function pan(dx,dy){
 let {z,lat,lng}=position,[x,y]=project(lat,lng,z),[a,b]=inverse(x-dx,y-dy,z)
 selection=-1;position.lat=Math.max(-82,Math.min(82,a));fitted=false
 position.lng=((b+540)%360)-180
 drawGeo()
}
function zoomGeo(d){
 position.z=Math.max(3,Math.min(satellite?(sensor==='S2'?14:11):19,position.z+d));fitted=false
 drawGeo()
}
export function geoAction(action,num){
 if(!canvas)return
 if(action==='geoRetry'&&satellite){
  releaseImages(canvas)
  delete canvas.querySelector('.geoTiles').dataset.stage
 }
 if(action==='geoRefresh'||action==='geoReload'){
  if(satellite||scope==='region'||scope==='junction')return
  if(action==='geoRefresh'&&Date.now()-layerTime<300000)return
  layerTime=Date.now()
  for(const img of Array.from(canvas.querySelector('.geoTiles').children))if(img.dataset.failed)img.remove()
  if(scope==='feed'){flowAllowed=false;syncTraffic(position,selection,allowFlow,true)}
 }
 if(action==='geoPlus')return zoomGeo(1)
 if(action==='geoMinus')return zoomGeo(-1)
 if(action==='geoFit'){
  if(!satellite)for(const img of Array.from(canvas.querySelector('.geoTiles').children))if(img.dataset.failed)img.remove()
  fit()
 }
 if(action==='geoDismiss')selection=-1
 if(action==='geoPin'){
  const place=city.places[num];if(!place)return
  selection=num;fitted=false
  let [,lat,lng]=place;position={lat,lng,z:satellite?(sensor==='S2'?14:11):areaSize==='state'?12:14}
 }
 drawGeo()
}
function allowFlow(value){
 if(flowAllowed===value)return
 flowAllowed=value
 drawGeo()
}
function drawGeo(){
 if(!canvas||!position)return
 let {z,lat,lng}=position,[x,y]=project(lat,lng,z),w=canvas.clientWidth,h=canvas.clientHeight
 if(!w||!h)return
 if(scope==='feed')syncTraffic(position,selection,allowFlow)
 if(scope==='region'||scope==='imagery'){const place=document.querySelector('#regionLocation');if(place)place.value=selection}
 let left=Math.round(x-w/2),top=Math.round(y-h/2),layer=canvas.querySelector('.geoTiles'),pins=canvas.querySelector('.geoPins')
 if(satellite)paintImages(canvas,position,{left,top,w,h},sensor,date,selection)
 else drawStreetsLayer(layer,z,w,h,left,top)
 viewport={canvas:canvas.querySelector('#motors'),width:w,height:h,scale:256*2**z/(40075017*Math.cos(lat*Math.PI/180)),xy:p=>{let [u,v]=project(p[0],p[1],z);return [u-left,v-top]}}
 let used=[],markers=[]
 pins.innerHTML=scope==="junction"?"":city.places.map(([name,a,b],i)=>{
  let [u,v]=project(a,b,z);u-=left;v-=top
  if(u<0||v<0||u>w||v>h||markers.some(([x,y])=>Math.hypot(u-x,v-y)<22||Math.abs(u-x)<53&&Math.abs(v-y+30)<16))return ''
  let labeled=u>48&&u<w-50&&v>42&&!used.some(([x,y])=>Math.abs(u-x)<106&&Math.abs(v-y)<40)&&!markers.some(([x,y])=>Math.abs(u-x)<60&&Math.abs(v-y-30)<20)
  markers.push([u,v])
  if(labeled)used.push([u,v])
  return '<button class="geoPin '+(selection===i?'selected':'')+'" aria-label="'+name+'" title="'+name+'" data-action="geoPin:'+i+'" style="left:'+u+'px;top:'+v+'px">'+(labeled?'<span>'+name+'</span>':'')+'</button>'
 }).join('')
 const place=city.places[selection]
 canvas.querySelector('.geoDetail').innerHTML=place&&scope!=='feed'?'<div class="selection"><div><b>'+esc(place[0])+'</b><br><a href="https://www.openstreetmap.org/?mlat='+place[1]+'&mlon='+place[2]+'#map=16/'+place[1]+'/'+place[2]+'" target="_blank" rel="noopener">Open street map</a></div>'+btn('geoDismiss','','X','ghost','Close place')+'</div>':''
}
function drawStreetsLayer(layer,z,w,h,left,top){
 let old=new Map(Array.from(layer.children).map(el=>[el.dataset.tile,el]))
 const status=()=>{
  if(!layer.isConnected)return
  let all=Array.from(layer.children),error=layer.parentElement.querySelector('.geoError'),msg=''
  if(all.filter(t=>t.className!=='flows').every(t=>t.dataset.failed))msg='Street tiles unavailable. Try another map view.'
  else if(all.some(t=>t.className!=='flows'&&t.dataset.failed))msg='Some map tiles could not be loaded'
  else if(all.some(t=>t.className==='flows'&&t.dataset.failed))msg='Some traffic tiles failed. Refresh or check TomTom access.'
  else if(all.some(t=>t.className==='flows'&&!t.complete))msg='Loading traffic colours…'
  error.hidden=!msg;error.textContent=msg
 }
 for(let i=Math.floor(left/256);i<=Math.floor((left+w-1)/256);i++)for(let j=Math.floor(top/256);j<=Math.floor((top+h-1)/256);j++){
  if(j<0||j>=2**z)continue
  const xTile=((i%2**z)+2**z)%2**z
  const path=z+'/'+xTile+'/'+j+'.png'
  for(let style of connected()&&scope!=='junction'&&scope!=='region'&&(scope!=='feed'||flowAllowed)?['osm','flows']:['osm']){
   let id=style+path+(style==='flows'?layerTime:''),img=old.get(id)
   if(!img){
    img=new Image();img.dataset.tile=id;img.alt='';img.draggable=false;img.className=style;img.referrerPolicy='strict-origin-when-cross-origin'
    img.onerror=()=>{img.dataset.failed=1;img.hidden=true;status()};img.onload=status
    img.src=style==='osm'?'https://tile.openstreetmap.org/'+path:tileURL(path)
    layer.append(img)
   }
   old.delete(id)
   img.style.transform='translate('+(256*i-left)+'px,'+(256*j-top)+'px)'
  }
 }
 for(let el of old.values())el.remove()
 status()
}
export function mountGeo(el,p){
 if(!el||typeof ResizeObserver==='undefined')return
 unmount();canvas=el;city=p;if(!position)fit()
 let drag,gesture,pointers=new Map()
 el.onpointerdown=e=>{
  if(el.classList?.contains('modelJunction')||e.target.closest('a,button'))return
  el.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY];pointers.set(e.pointerId,drag)
  if(pointers.size===2){let [a,b]=pointers.values();gesture=Math.hypot(a[0]-b[0],a[1]-b[1])}
 }
 el.onpointermove=e=>{
  if(!drag||!pointers.has(e.pointerId))return
  pointers.set(e.pointerId,[e.clientX,e.clientY])
  if(pointers.size>1){let [a,b]=pointers.values(),d=Math.hypot(a[0]-b[0],a[1]-b[1]);if(d>gesture*1.5||d<gesture*.64){zoomGeo(d>gesture?1:-1);gesture=d}return}
  pan(e.clientX-drag[0],e.clientY-drag[1]);drag=[e.clientX,e.clientY]
 }
 el.onpointerup=el.onpointercancel=e=>{pointers.delete(e.pointerId);drag=pointers.values().next().value||null}
 el.ondblclick=e=>{if(!el.classList?.contains('modelJunction')&&!e.target.closest('button,a'))zoomGeo(1)}
 el.onwheel=e=>{if(e.ctrlKey&&!el.classList?.contains('modelJunction')){e.preventDefault();zoomGeo(e.deltaY<0?1:-1)}}
 el.onkeydown=e=>{
  if(el.classList?.contains('modelJunction'))return
  let move={ArrowUp:[0,70],ArrowDown:[0,-70],ArrowLeft:[70,0],ArrowRight:[-70,0]}[e.key]
  if(move){e.preventDefault();pan(...move)}
  if(e.key==='+'||e.key==='=')zoomGeo(1)
  if(e.key==='-')zoomGeo(-1)
 }
 observer=new ResizeObserver(()=>{if(el!==canvas)return;if(fitted)fit();drawGeo()});observer.observe(el);drawGeo()
}
