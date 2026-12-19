import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const store=new Map()
globalThis.localStorage={setItem:(k,v)=>store.set(k,v),getItem:k=>store.get(k),removeItem:k=>store.delete(k)}
globalThis.window=globalThis
globalThis.fetch=async()=>new Response(null,{status:503})
globalThis.location={hash:''};globalThis.scrollTo=()=>{}
globalThis.devicePixelRatio=1
globalThis.getComputedStyle=()=>({getPropertyValue:()=> '#012345'})
globalThis.Path2D=class{moveTo(){} bezierCurveTo(){} lineTo(){} closePath(){}}
const ctx=new Proxy({createLinearGradient:()=>({addColorStop(){}}),measureText:()=>({width:70}),createRadialGradient:()=>({addColorStop(){}})},{get:(t,k)=>t[k]||(()=>{})})
const elements={},events={},timers=[]
const el=id=>elements[id]??={innerHTML:'',dataset:{},setAttribute(k,v){this[k]=v},replaceChildren(frame){this.firstChild=frame},classList:{add(){},toggle(){},remove(){}},getContext:()=>ctx,clientWidth:700,clientHeight:420,close(){},showModal(){},querySelector(){},querySelectorAll(){return []},nextElementSibling:{style:{}},scrollIntoView(){},lastElementChild:{scrollIntoView(){}}}
globalThis.document={body:el('body'),addEventListener:(k,v)=>events[k]=v,querySelector:k=>['#page','#sidebar','#header','#clock','#dialog','#toast'].includes(k)||el('#page').innerHTML.includes('id="'+k.slice(1)+'"')?el(k):null,querySelectorAll:()=>[],createElement:()=>el('canvas')}
globalThis.setInterval=(f,t)=>{timers.push(f);return timers.length}
globalThis.clearInterval=()=>{}
globalThis.setTimeout=(f,t)=>f()
await import('./public/app.js')
let check=()=>{
 let page=el('#page').innerHTML
 assert(!page.includes('NaN')&&!page.includes('undefined'),page.match(/.{0,40}(NaN|undefined).{0,40}/)?.[0])
 assert(page.length>500)
 let ids=[...page.matchAll(/ id="([^"]+)"/g)].map(x=>x[1]);assert.equal(new Set(ids).size,ids.length)
}
function click(action){events.click({target:{closest:k=>k==='a'?null:{dataset:{action}}}});check()}
function change(id,value,type='select-one'){events.change({target:{id,value:String(value),type,validity:{valid:true}}});check()}
let pages=[...el('#sidebar').innerHTML.matchAll(/href="(.*?)"/g)].map(x=>x[1])
assert.equal(pages.length,15)
assert.equal(pages[3],'#signal-comparison')
pages.push(...pages.splice(3,1))
assert.match(el('#page').innerHTML,/About TrafficSense AI/)
const visit=hash=>{location.hash='#'+hash.replace(/^#/,'');window.onhashchange();check()}
const follow=action=>{click(action);visit(location.hash)}
const previousRun=store.get('ts2.current')
follow('go:14')
assert.match(el('#page').innerHTML,/Coordinated signals/)
assert.match(el('#demoStory').innerHTML,/Final result/)
click('demoPlay')
assert.equal(el('#demoTime').textContent,'0:00')
change('demoScrub',117,'range')
assert.equal(el('#demoTime').textContent,'1:57')
change('demoSpeed',4)
click('demoEnd')
assert.equal(el('#demoTime').textContent,'4:00')
change('demoScenario','rain')
assert.match(el('#demoStory').innerHTML,/Heavy rain/)
click('demoSeed')
assert.match(el('#page').innerHTML,/Seed 43/)
assert.equal(store.get('ts2.current'),previousRun)
visit('home')
assert.match(el('#page').innerHTML,/id="home3d"/)
assert.equal(el('#homeMotion')['aria-label'],'Pause 3D simulation')
click('homeMotion')
assert.equal(el('#homeMotion')['aria-label'],'Play 3D simulation')
click('homeMotion')
assert.equal(el('#homeMotion')['aria-label'],'Pause 3D simulation')
for(let k=0;k<4;k++)timers[0]()
assert.equal(store.get('ts2.current'),previousRun)
click('pickCity:mumbai')
assert.match(el('#page').innerHTML,/preview-mumbai.webp/)
assert.match(el('#page').innerHTML,/Mumbai · 2025 traffic/)
assert.equal(store.get('ts2.city'),'mumbai')
follow('homeJunction')
assert.match(el('#page').innerHTML,/BOM-J06/)
assert.match(el('#page').innerHTML,/Marine Drive/)
change('twinFocus',6);follow('go:14')
assert.match(el('#page').innerHTML,/selected>Bandra Kurla Complex/)
change('cityPicker','chennai')
assert.match(el('#page').innerHTML,/selected>T. Nagar/)
visit('live-simulation');change('twinFocus',5)
visit('home');change('cityPicker','chennai')
assert.match(el('#page').innerHTML,/preview-chennai.webp/)
follow('overviewRoutes')
assert.match(el('#page').innerHTML,/watchPanel/)
click('realState')
visit('home');follow('overviewSatellite')
assert.match(el('#page').innerHTML,/Chennai/)
assert.match(el('#page').innerHTML,/imageStatus/)
visit('home');follow('overviewTraffic')
assert.equal(el('#reportPlace').value,'-1')
visit('home');follow('labOverview')
assert.match(el('#page').innerHTML,/cityWeather/)
change('cityPicker','hyderabad')
assert.match(el('#page').innerHTML,/cityWeather/)
assert.match(el('#page').innerHTML,/Weather model · Hyderabad/)
visit('home');follow('go:11')
assert.match(el('#page').innerHTML,/Hyderabad · City averages/)
visit('live-simulation?view=network')
assert.match(el('#page').innerHTML,/id="network"/)
visit('live-simulation')
assert.match(el('#page').innerHTML,/id="city3d"/)

for(let [i,path] of pages.entries()){
 location.hash=path;window.onhashchange();check();console.log(path,el('#page').innerHTML.length)
 if(i===1){
  assert(el('#page').innerHTML.includes('Hyderabad'))
  click('realState');assert(el('#page').innerHTML.includes('Telangana'))
  click('realLayersatellite');assert(el('#page').innerHTML.includes('Sentinel-2'))
  change('instrument','VIIRS_SNPP');assert(el('#page').innerHTML.includes('imageDate'))
  change('imageDate','2025-01-06');assert(el('#page').innerHTML.includes('2025-01-06'))
  click('realYesterday');change('instrument','S2');assert(!el('#page').innerHTML.includes('imageDate'))
  click('realLayerstreets');assert(el('#page').innerHTML.includes('Warangal'))
  click('realLayerdirections');assert(el('#page').innerHTML.includes('watchPanel'))
  click('realLayertraffic');click('realCity');assert(el('#page').innerHTML.includes('Open Google Maps traffic'))
  assert(el('#page').innerHTML.includes('liveFrame'))
  assert(!el('#page').innerHTML.includes('Street map only'))
  click('realArea0');assert(el('#liveFrame').firstChild.src.includes('lat=17.44350'))
  change('reportPlace',1);assert(el('#fullTraffic').href.includes('17.44010'))
  click('realFit');assert.equal(el('#reportPlace').value,'-1')
  click('realWazeReload');assert(el('#liveFrame').firstChild.src.includes('embed.waze.com'))
  click('cityFlow');assert(el('#dialog').innerHTML.includes('flowKey'));assert(el('#dialog').innerHTML.includes('https://my.tomtom.com/keys'))
  click('switchTheme');assert(el('#header').innerHTML.includes('Switch to dark'))
  change('cityPicker','bengaluru');assert(el('#page').innerHTML.includes('Bengaluru'))
  click('cityDaily');assert.equal(JSON.parse(store.get('ts2.cfg')).preset,'Bengaluru · Daily traffic')
  change('cityPicker','hyderabad');click('cityRain');assert.equal(JSON.parse(store.get('ts2.cfg')).weather,'Heavy rain')
  click('citySim');click('pause');click('pause');click('bench');click('switchTheme')
 }
 if(i===2){
 assert(el('#page').innerHTML.includes('city3d'))
 assert(el('#page').innerHTML.includes('Traffic data analytics'))
 click('twinSensor:2');click('twinLabels');click('twinPlus');click('twinReset')
 change('twinFocus',3);assert(el('#page').innerHTML.includes('BLR-J04')||el('#page').innerHTML.includes('HYD-J04'))
 click('twinNode:5');click('streetJunction')
 const has=id=>el('#page').innerHTML.includes('id="'+id+'"')
 const singleStreet=()=>{
  assert(['junctionArea','city3d','twinCharts','sensorMap','junctionReadout'].every(has))
  assert(!has('streets')&&!has('motors')&&!has('network'))
  assert.doesNotMatch(el('#page').innerHTML,/streetLayout|Map only|3D \+ map/)
 }
 singleStreet()
 click('twinLabels');click('twinPlus');click('twinReset');singleStreet()
 click('showTwin');assert(has('city3d')&&!has('streets'))
 location.hash='#live-simulation?view=street';window.onhashchange();check()
 singleStreet()
 for(const [city,first,second,code] of [['mumbai','Marine Drive','Bandra Kurla Complex','BOM'],['chennai','T. Nagar','Marina Beach','MAA'],['kolkata','Park Street','Salt Lake','CCU'],['new-delhi','Connaught Place','Karol Bagh','DEL']]){
  change('cityPicker',city);singleStreet()
  assert(el('#page').innerHTML.includes(code+'-J06'))
  assert(el('#page').innerHTML.includes('selected>'+first+'</option>'))
  change('junctionArea',1);singleStreet()
  assert(el('#page').innerHTML.includes(code+'-J07'))
  click('showTwin')
  assert(el('#page').innerHTML.includes('selected>J07 · '+second+'</option>'))
  change('twinFocus',5);click('streetJunction');singleStreet()
  assert(el('#page').innerHTML.includes('selected>'+first+'</option>'))
 }
 change('cityPicker','bengaluru');singleStreet();assert(el('#page').innerHTML.includes('Silk Board')&&has('city3d'))
 change('cityPicker','hyderabad');assert(el('#page').innerHTML.includes('HITEC City')&&has('city3d'))
 click('streetNetwork');assert(el('#page').innerHTML.includes('id="network"'))
 click('streetJunction');singleStreet()
 click('reset');window.onpagehide()
 const reset=JSON.parse(store.get('ts2.current'))
 assert.equal(reset.time,90);assert(reset.lanes.flat().length>0)
 click('pause');change('cityPicker','chennai')
 assert.match(el('#page').innerHTML,/MAA-J06/)
 assert.equal(JSON.parse(store.get('ts2.current')).run,false)
 assert.equal(JSON.parse(store.get('ts2.cfg')).preset,'Chennai · Heavy rain')
 change('cityPicker','hyderabad')
 timers[0]();window.onpagehide();assert.equal(JSON.parse(store.get('ts2.current')).time,90)
 click('pause');change('speed',4);timers[0]();window.onpagehide();assert.equal(JSON.parse(store.get('ts2.current')).time,91)
 click('quickEm');window.onpagehide();assert.equal(JSON.parse(store.get('ts2.current')).missions[0].start,5)
 click('block');click('block');change('weather','Heavy rain');change('speed',4)}
 if(i===3){click('toggle:7');click('toggle:7');click('inspect:1')}
 if(i===4){
 change('road','0-1');click('block');assert(el('#page').innerHTML.includes('useDetour'))
 click('useDetour');click('block');click('search');for(let j=0;j<10;j++)timers.at(-1)();click('compareRoutes');click('clearSearch')}
 if(i===5){change('manual',1);change('mode','Adaptive')}
 if(i===6)click('dispatch')
 if(i===7)change('goal','Hold')
 if(i===9){click('train');timers.at(-1)();click('train')}
 if(i===11){
  assert.match(el('#page').innerHTML,/TomTom Traffic Index/)
  assert(!el('#page').innerHTML.includes('Current simulated session'))
  change('cityPicker','bengaluru');assert.match(el('#page').innerHTML,/Bengaluru · City averages · 2025/)
  change('cityPicker','hyderabad');assert.match(el('#page').innerHTML,/Hyderabad · City averages · 2025/)
  click('reportSwitch');assert.match(el('#page').innerHTML,/Current simulated session/)
  click('reportSwitch');assert.match(el('#page').innerHTML,/TomTom Traffic Index/)
 }
 if(i===10)for(let m=0;m<12;m++){change('lab-topic',m);click('labNext');click('labReset');click('labNext')}
 timers[0]()
}
window.onpagehide()
let snapshot=JSON.parse(store.get('ts2.current'))
assert(snapshot.time>=90)
await import('./public/app.js?restored')
window.onpagehide()
assert.deepEqual(JSON.parse(store.get('ts2.current')),snapshot)
store.set('ts2.current',JSON.stringify({time:907,lanes:[]}))
visit('home')
await import('./public/app.js?incomplete')
assert.match(el('#page').innerHTML,/How TrafficSense works/)
window.onpagehide()
assert.equal(JSON.parse(store.get('ts2.current')).time,300)
console.log('Page generation, lab modes, event handlers and persistence passed')
