import {googleURL,imageryURL,imageDay} from './regions.js'
import {btn,sel,esc} from './ui.js'

const sources={S2:'Sentinel-2 · 2025 mosaic',VIIRS_SNPP:'Suomi NPP · VIIRS',MODIS_Terra:'Terra · MODIS'}
const link=(url,name)=>'<a href="'+esc(url)+'" rel="noopener noreferrer" target="_blank">'+name+'</a>'
const credits={
 S2:link('https://maps.eox.at/','EOX Maps')+' · '+link('https://cloudless.eox.at/','EOxCloudless')+' by EOX IT Services GmbH · Contains modified Copernicus Sentinel data 2025 · '+link('https://creativecommons.org/licenses/by-nc-sa/4.0/','CC BY-NC-SA 4.0'),
 nasa:link('https://www.earthdata.nasa.gov/data/tools/worldview','NASA GIBS · ESDIS'),
 streets:link('https://www.openstreetmap.org/copyright','© OpenStreetMap contributors')
}
export function imageControls(sensor,day,find,view,bounds){
 const options=sel('instrument',Object.entries(sources),sensor,'Satellite imagery source')
 const calendar=sensor==='S2'?'':'<input aria-label="Satellite image date UTC" type="date" id="imageDate" min="2015-01-01" max="'+imageDay(0)+'" value="'+day+'">'+btn('realYesterday','Yesterday')
 const external=sensor==='S2'?'':link('https://worldview.earthdata.nasa.gov/?v='+[bounds[1],bounds[0],bounds[3],bounds[2]].join(',')+'&t='+day,'NASA Worldview')
 return '<div class="feedFooter imageTools"><div class="actions">'+options+calendar+find+btn('geoRetry','Retry','RefreshCw')+'</div><div class="actions">'+external+'<a id="satelliteLink" target="_blank" rel="noopener noreferrer" href="'+esc(googleURL(view,true))+'">Google Maps satellite ↗</a></div></div><div class="imageNote" id="imageStatus" role="status">Loading '+sources[sensor]+'…</div>'
}
// Reject NASA no-data images even when the endpoint returns HTTP 200 and a valid JPEG.
export function hasPixels(pixels){
 for(let i=0;i<pixels.length;i+=4)if(pixels[i+3]&&Math.max(pixels[i],pixels[i+1],pixels[i+2])>8)return true
 return false
}
function validScene(img){
 const thumb=document.createElement('canvas')
 thumb.width=thumb.height=32
 const ctx=thumb.getContext('2d',{willReadFrequently:true})
 ctx.drawImage(img,0,0,32,32)
 return hasPixels(ctx.getImageData(0,0,32,32).data)
}
function discard(img){
 clearTimeout(img.timer);img.onload=img.onerror=null;img.remove()
}
export function releaseImages(el){
 if(el)for(const img of Array.from(el.querySelector('.geoTiles').children))discard(img)
}
function loadTile(img,source,day,z,x,y,layer){
 const streets=source==='streets'
 const url=streets?'https://tile.openstreetmap.org/'+z+'/'+x+'/'+y+'.png':imageryURL(source,day,z,x,y)
 const backup='/api/imagery?source='+source+'&day='+(source==='S2'?'2025':day)+'&z='+z+'&x='+x+'&y='+y
 if(!streets&&source!=='S2')img.crossOrigin='anonymous'
 function finish(result){
  clearTimeout(img.timer)
  img.onload=img.onerror=null
  img.hidden=result!=='loaded'
  img.dataset.result=result
  layer.checkTiles?.()
 }
 function attempt(retry){
  img.hidden=true
  img.onload=()=>{
   try{
    if(!streets&&source!=='S2'&&!validScene(img))return finish('empty')
    finish('loaded')
   }catch{fail()}
  }
  function fail(){
   clearTimeout(img.timer)
   if(!streets&&!retry)return attempt(true)
   finish('failed')
  }
  img.onerror=fail
  img.timer=setTimeout(fail,retry||streets?10000:12000)
  img.src=retry?backup:url
 }
 attempt(false)
}
// Change the entire layer on failure so a mosaic can never be mistaken for a dated observation.
export function paintImages(el,position,{left,top,w,h},requested,date,selection){
 const layer=el.querySelector('.geoTiles'),credit=el.querySelector('.attribution'),error=el.querySelector('.geoError')
 const note=document.querySelector('#imageStatus'),linkEl=document.querySelector('#satelliteLink'),place=document.querySelector('#regionLocation')
 if(linkEl)linkEl.href=googleURL(position,true)
 if(place)place.value=selection
 const chain=requested==='S2'?['S2','MODIS_Terra','streets']:[requested,'S2','streets']
 const z=position.z
 function paint(index){
  const source=chain[index],day=requested==='S2'?imageDay():date
  const mosaic=source==='S2',streets=source==='streets'
  const nativeZ=Math.min(z,mosaic?14:streets?19:9),size=256*2**(z-nativeZ)
  const label=streets?'OpenStreetMap streets':mosaic?'Sentinel-2 · 2025 mosaic':sources[source]+' · '+day+' UTC'
  const reason=index?(streets?'Satellite imagery unavailable. ':sources[requested]+' unavailable. '):''
  const description=streets?'Use Retry to check imagery again.':mosaic?'Cloud-reduced imagery from 2025. Select a NASA sensor for a specific date.':'Daily NASA imagery. Clouds may obscure the ground.'
  layer.dataset.stage=String(index)
  credit.innerHTML=credits[streets?'streets':mosaic?'S2':'nasa']
  const old=new Map(Array.from(layer.children).map(img=>[img.dataset.tile,img]))
  const check=()=>{
   if(!el.isConnected||layer.dataset.stage!==String(index))return
   const tiles=Array.from(layer.children)
   const waiting=tiles.some(img=>!img.dataset.result)
   const gaps=tiles.some(img=>img.dataset.result&&img.dataset.result!=='loaded')
   if(!waiting&&gaps&&!streets){paint(index+1);return}
   let detail=description
   if(!waiting&&gaps)detail='Some streets could not load. Check your connection or open Google Maps satellite.'
   if(note)note.textContent=reason+(waiting?'Loading ':'Showing ')+label+(waiting?'…':'. '+detail)
   error.hidden=!index&&!waiting
   error.textContent=waiting?'Loading '+label+'…':gaps?'Map coverage incomplete · Try Google Maps satellite':reason+'Showing '+label+'.'
  }
  layer.checkTiles=check
  for(let i=Math.floor(left/size);i<=Math.floor((left+w-1)/size);i++){
   for(let j=Math.max(0,Math.floor(top/size));j<=Math.min(2**nativeZ-1,Math.floor((top+h-1)/size));j++){
    const id=[source,day,nativeZ,i,j].join('/')
    let img=old.get(id)
    if(!img){
     img=new Image()
     img.dataset.tile=id;img.alt='';img.draggable=false
     img.className=streets?'osm':'orbital'
     img.referrerPolicy='strict-origin-when-cross-origin'
     layer.append(img)
     loadTile(img,source,day,nativeZ,((i%2**nativeZ)+2**nativeZ)%2**nativeZ,j,layer)
    }
    old.delete(id)
    img.style.width=img.style.height=size+'px'
    img.style.transform='translate('+(i*size-left)+'px,'+(j*size-top)+'px)'
   }
  }
  for(const img of old.values())discard(img)
  check()
 }
 paint(Number(layer.dataset.stage)||0)
}
