import assert from 'node:assert/strict'
import {test} from 'node:test'
import {project,extent,regionView,imageryURL,feedURL,googleURL} from './public/regions.js'
import {normaliseReports} from './public/observations.js'
import {realPanel,realStage,geographicAction,stationPanel,setRealLayer} from './public/real.js'
import {roadRequest} from './public/road-data.js'
import {profiles} from './public/profiles.js'
import worker from './worker.mjs'
test('Entire metro and state bounding boxes fit portrait, desktop and landscape maps',()=>{
 for(let id of Object.keys(extent))for(let region of ['metro','state']){
 let [s,w,n,e]=extent[id][region]
 for(let [width,height] of [[320,380],[412,650],[1100,480],[1920,960],[715,240],[360,610]]){
  const {z,lat,lng}=regionView(id,region,width,height)
  const [x,y]=project(lat,lng,z)
  for(let [a,b] of [[s,w],[n,e],...(region==='state'?extent[id]:profiles[id]).places.map(p=>p.slice(1))]){
   let [xx,yy]=project(a,b,z)
   assert(Math.abs(x-xx)<width/2-1)
   assert(Math.abs(y-yy)<height/2-1)
  }
  assert(z>=3&&z<=17)
  const link=new URL(feedURL({lat,lng,z}))
  assert.equal(link.host,'embed.waze.com')
  assert.equal(+link.searchParams.get('zoom'),z)
  assert.equal(new URL(googleURL({lat,lng,z})).searchParams.get('layer'),'traffic')
 }
 }
})
test('Sentinel city tiles match observed row and column order and NASA uses correct Web Mercator coordinates',()=>{
 for(const [id,row,col] of [['hyderabad',461,735],['bengaluru',474,732]]){
  const centre=regionView(id,'metro',1070,538)
  const [x,y]=project(centre.lat,centre.lng,10)
  assert.equal(Math.floor(y/256),row)
  assert.equal(Math.floor(x/256),col)
  assert.equal(imageryURL('S2','2025',10,col,row),'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2025_3857/default/g/10/'+row+'/'+col+'.jpg')
 }
 const nasa=new URL(imageryURL('VIIRS_SNPP','2025-12-17',9,367,230))
 assert.equal(nasa.searchParams.get('BBOX'),'8688138.383,1956787.924,8766409.900,2035059.441')
 assert.equal(nasa.searchParams.get('TIME'),'2025-12-17')
 assert.equal(imageryURL('MODIS_Terra','2025-02-30',5,23,14),null)
 assert.equal(imageryURL('MODIS_Terra','2025-02-20',10,23,14),null)
})
test('City and state pages are independent of simulated scores, vehicles, and lab alerts',()=>{
 const render=()=>{}
 setRealLayer('traffic')
 for(let id of Object.keys(profiles)){
  geographicAction('realCity',render)
  for(let layer of ['traffic','satellite','directions','streets']){
   geographicAction('realLayer'+layer,render)
   let page=realPanel(id)
   assert(page.includes(profiles[id].name))
   assert(!/simulated|simulate jam|generated demand/i.test(page))
   if(layer==='traffic'){
    assert.doesNotMatch(page,/Street map only/)
    assert.match(page,/Open Google Maps traffic/)
    assert.match(page,/layer=traffic/)
    assert.match(page,/Connect TomTom/)
    assert(page.includes('liveFrame'))
    assert.match(page,/Waze community reports/)
    assert.match(page,/reportPlace/)
    assert(!page.includes('id="streets"'))
   }
   if(layer==='satellite')assert(page.includes('Google Maps satellite'))
  }
  geographicAction('realState',render);setRealLayer('directions')
  assert(realPanel(id).includes(profiles[id].state))
  assert.equal(realStage(),'stateRoute')
  assert(roadRequest(extent[id],'trip',0,1).includes(extent[id].places[1][2].toString()))
 }
})
test('Observation filter rejects stale records, duplicates and unrelated stations',()=>{
 const now=1800000000
 let base={obsTime:now-500,icaoId:'VOBL',rawOb:'VOBL 120500Z 00000KT',temp:23}
 let data=[base,{...base,obsTime:now-6100},{...base,obsTime:now-200,temp:24}]
 let obs=normaliseReports(data,'bengaluru',now)
 assert.equal(obs.length,1);assert.equal(obs[0].temperature,24)
 assert.equal(obs[0].wind,null);assert.equal(obs[0].weather,null)
 assert.deepEqual(normaliseReports(data,'hyderabad',now),[])
 assert.deepEqual(normaliseReports(data,'bengaluru',now+6000),[])
})
test('Station API handles real report schema and unavailable upstream without fabricated values',async()=>{
 let old=globalThis.fetch
 try{
 const req=new Request('https://example.com/api/stations?city=hyderabad')
 globalThis.fetch=async url=>{
  assert(String(url).includes('aviationweather.gov/api/data/metar'))
  return Response.json([{icaoId:'VOHS',rawOb:'VOHS 010000Z',obsTime:Math.floor(Date.now()/1000),temp:22,wspd:5}])
 }
 const data=await (await worker.fetch(req,{})).json()
 assert.equal(data.observations[0].code,'VOHS')
 globalThis.fetch=async()=>new Response(null,{status:204})
 assert.equal((await worker.fetch(req,{})).status,503)
 }finally{globalThis.fetch=old}
})
test('Statewide routes use real endpoints and no simulation delay fallback', async()=>{
 const ui=await import('./public/streets.js'),geo=await import('./public/geo.js')
 const els={}
 const find=k=>els[k]??={innerHTML:'',style:{},children:[],append(x){this.children.push(x)},contains(){return false},querySelector(){return null}}
 const wrap={clientWidth:1030,clientHeight:500,querySelector:find}
 let old=globalThis.fetch,requested=''
 try{
 globalThis.ResizeObserver=class{observe(){}disconnect(){}}
 globalThis.Image=class{dataset={};style={};remove(){}}
 globalThis.document={querySelector:find}
 globalThis.fetch=async url=>{
 requested=url
 return Response.json({routes:[{duration:600,legs:[{summary:'A'}],geometry:{coordinates:[[78.487,17.385],[79.59,17.969]]}},{duration:900,legs:[{summary:'B'}],geometry:{coordinates:[[78.487,17.385],[79.21,17.64],[79.59,17.969]]}}]})
 }
 ui.watchStage('stateRoute')
 geo.configureMap('hyderabad','state')
 geo.mountGeo(wrap,extent.hyderabad)
 const previous=geo.getViewport().scale
 ui.startStreets(new Proxy({},{get(){throw Error('Simulation data accessed')}}),0,false)
 await new Promise(r=>setTimeout(r,60))
 const html=find('#watchPanel').innerHTML
 assert.match(requested,/scope=state/)
 assert.match(html,/Warangal/)
 assert.match(html,/OSRM road distances only/)
 assert(!/simulated|Simulate jam|[0-9] min|Use detour/i.test(html))
 assert.equal(geo.getViewport().scale,previous)
 }finally{globalThis.fetch=old;delete globalThis.document;delete globalThis.ResizeObserver;delete globalThis.Image}
})
test('Traffic checks distinguish stopped traffic, closures, missing data and quota errors',async()=>{
 const {parseSegment,lookup,connect}=await import('./public/traffic.js')
 const reading=value=>parseSegment({flowSegmentData:value})
 assert.deepEqual(reading({currentSpeed:0,freeFlowSpeed:45,roadClosure:false}),{speed:0,free:45})
 assert.deepEqual(reading({roadClosure:true}),{closed:true})
 assert.equal(reading({currentSpeed:0,freeFlowSpeed:0}),null)
 assert.equal(reading({currentSpeed:null,freeFlowSpeed:45}),null)
 assert.equal(reading({confidence:0,currentSpeed:32,freeFlowSpeed:45}),null)
 const old=globalThis.fetch
 try{
  connect('test-only')
  for(const [status,pattern] of [[401,/key/],[403,/denied/],[404,/No road/],[429,/limit/],[500,/unavailable/],[204,/No speed/]]){
   globalThis.fetch=async()=>new Response(null,{status})
   assert.match((await lookup({lat:13,lng:77})).error,pattern)
  }
 }finally{connect('');globalThis.fetch=old}
})
test('Live traffic follows pins and regions, gates the overlay and retries after a failed check',async()=>{
 const geo=await import('./public/geo.js')
 const old=globalThis.fetch
 const wait=ms=>new Promise(r=>setTimeout(r,ms))
 const selectors={'#trafficState':{},'#fullTraffic':{},'#regionLocation':{}}
 const tiles={children:[],append(img){this.children.push(img)},isConnected:true}
 const parts={'.geoTiles':tiles,'.geoPins':{},'.geoDetail':{},'.geoError':{}}
 const wrap=tiles.parentElement={clientWidth:1462,clientHeight:516,querySelector:k=>parts[k]}
 const flow=()=>tiles.children.filter(t=>t.className==='flows')
 const maps=()=>new URL(selectors['#fullTraffic'].href).searchParams
 const status=()=>selectors['#trafficState'].innerHTML
 const requests=[]
 try{
  globalThis.ResizeObserver=class{observe(){}disconnect(){}}
  globalThis.Image=class{dataset={};style={};complete=true;remove(){tiles.children=tiles.children.filter(x=>x!==this)}}
  globalThis.document={querySelector:k=>selectors[k]||null}
  globalThis.fetch=async url=>{requests.push(url);return new Response(null,{status:403})}
  geo.connect('');geo.setScope('feed')
  for(const id of ['hyderabad','bengaluru'])for(const region of ['state','metro']){
   const p=region==='state'?extent[id]:profiles[id]
   geo.configureMap(id,region)
   geo.mountGeo(wrap,p)
   assert.equal(maps().get('layer'),'traffic')
   assert.equal(maps().get('zoom'),String(regionView(id,region,1462,516).z))
   geo.geoAction('geoPin',0)
   assert.equal(maps().get('center'),p.places[0].slice(1).map(x=>x.toFixed(5)).join(','))
   assert.equal(flow().length,0)
  }
  assert.equal(requests.length,0)
  geo.connect('test-only')
  geo.geoAction('geoReload')
  await wait(40)
  assert.match(status(),/denied/)
  assert.equal(flow().length,0)
  assert.equal(requests.at(-1).host,'api.tomtom.com')
  assert(requests.at(-1).pathname.endsWith('/14/json'))
  assert.equal(requests.at(-1).searchParams.get('point'),'12.917600,77.622800')
  assert(!selectors['#fullTraffic'].href.includes('test-only'))
  globalThis.fetch=async()=>Response.json({flowSegmentData:{currentSpeed:13,freeFlowSpeed:40,confidence:.85}})
  geo.geoAction('geoReload')
  await wait(40)
  assert.match(status(),/13 km\/h · 40 km\/h/)
  assert.match(status(),/IST/)
  assert(flow().length>0)
  assert(flow().every(img=>img.src.includes('/traffic/map/4/tile/flow/relative0/')))
  flow()[0].onerror()
  assert.match(parts['.geoError'].textContent,/traffic tiles failed/)
  geo.geoAction('geoPin',1)
  assert(!status().includes('13 km/h'))
  geo.connect('');geo.geoAction('geoFit')
  assert.equal(flow().length,0)
 }finally{
  geo.unmount();geo.connect('');globalThis.fetch=old
  delete globalThis.document;delete globalThis.Image;delete globalThis.ResizeObserver
 }
})

test('Imagery fallback endpoint allows fixed sources only and rejects non-image upstream errors',async()=>{
 const old=globalThis.fetch
 try{
  let count=0
  const read=params=>worker.fetch(new Request('https://site.test/api/imagery?'+params),{})
  globalThis.fetch=async url=>{
   count++
   assert.equal(new URL(url).host,'tiles.maps.eox.at')
   return new Response(new Uint8Array([255,216,255,217]),{headers:{'Content-Type':'image/jpeg'}})
  }
  for(const input of ['source=S2&z=12&x=2','source=S2&z=30&x=23&y=22','source=S2&z=5&x=32&y=0','source=other&z=6&x=22&y=1','source=VIIRS_SNPP&day=2099-02-03&z=6&x=45&y=28'])assert.equal((await read(input)).status,400)
  assert.equal(count,0)
  const query='source=S2&z=10&x=735&y=461'
  const response=await read(query)
  assert.equal(response.status,200)
  assert.equal(response.headers.get('content-type'),'image/jpeg')
  assert.equal(count,1)
  globalThis.fetch=async()=>new Response('<html>problem</html>')
  assert.equal((await read(query)).status,502)
  globalThis.fetch=async()=>{throw Error('offline')}
  assert.equal((await read(query)).status,503)
 }finally{globalThis.fetch=old}
})
test('Satellite recovers from black NASA scenes, network errors, pan, retry, zoom and loss of both sources',async()=>{
 const geo=await import('./public/geo.js')
 const {hasPixels}=await import('./public/imagery.js')
 const tiles={dataset:{},children:[],append(img){this.children.push(img)}}
 const elements={'.geoTiles':tiles,'.geoPins':{},'.geoDetail':{},'.geoError':{},'.attribution':{},'#imageStatus':{},'#satelliteLink':{},'#regionLocation':{}}
 const get=k=>elements[k]
 const wrap={clientWidth:1070,clientHeight:538,isConnected:true,querySelector:get}
 let black=true
 const note=()=>get('#imageStatus').textContent
 const all=event=>{for(const img of tiles.children.slice())img[event]?.()}
 try{
  globalThis.ResizeObserver=class{observe(){}disconnect(){}}
  globalThis.Image=class{dataset={};style={};remove(){tiles.children=tiles.children.filter(x=>x!==this)}}
  globalThis.document={querySelector:get,createElement:()=>({getContext:()=>({drawImage(){},getImageData:()=>({data:black?[0,0,0,255]:[70,120,20,255]})})})}
  assert(!hasPixels([1,0,0,255,0,0,0,255]))
  assert(hasPixels([62,10,15,255]))
  geo.setScope('imagery')
  geo.configureMap('hyderabad','metro',true,'2025-12-17','VIIRS_SNPP')
  geo.mountGeo(wrap,profiles.hyderabad)
  assert(tiles.children.length>0)
  assert(tiles.children.every(img=>img.src.includes('gibs.earthdata.nasa.gov')))
  assert.equal(new Set(tiles.children.map(img=>img.src)).size,tiles.children.length)
  all('onload')
  assert(tiles.children.every(img=>img.src.includes('s2cloudless-2025')))
  all('onload')
  assert.match(note(),/unavailable.*Showing Sentinel-2/)
  assert.match(get('.attribution').innerHTML,/Copernicus/)
  black=false
  geo.geoAction('geoRetry')
  all('onload')
  assert.match(note(),/Showing Suomi NPP · VIIRS · 2025-12-17/)
  assert(!note().includes('unavailable'))
  geo.unmount()
  geo.configureMap('bengaluru','state',true,'2025-12-17','S2')
  geo.mountGeo(wrap,extent.bengaluru)
  geo.geoAction('geoPin',1)
  assert.equal(geo.mapPosition().z,14)
  assert.equal(new URL(get('#satelliteLink').href).searchParams.get('center'),'12.29600,76.64000')
  wrap.onkeydown({key:'ArrowRight',preventDefault(){}})
  assert.equal(get('#regionLocation').value,-1)
  all('onerror')
  assert(tiles.children.every(img=>img.src.startsWith('/api/imagery?source=S2')))
  all('onerror')
  assert(tiles.children.every(img=>img.src.includes('MODIS_Terra')))
  all('onerror');all('onerror');all('onload')
  assert.match(note(),/Satellite imagery unavailable.*OpenStreetMap/)
  assert(tiles.children.every(img=>img.className==='osm'))
  geo.geoAction('geoRetry');all('onload')
  assert.match(note(),/^Showing Sentinel-2/)
  geo.geoAction('geoFit')
  assert(geo.mapPosition().z<10)
 }finally{
  geo.unmount();geo.resetGeo();delete globalThis.document;delete globalThis.Image;delete globalThis.ResizeObserver
 }
})
test('Live traffic opens Waze without a key, keeps Google traffic in sync and handles unavailable frames',async()=>{
 const ui=await import('./public/real.js')
 const geo=await import('./public/geo.js')
 const host={dataset:{},clientWidth:344,clientHeight:391,replaceChildren(node){this.firstChild=node}}
 const els={'#liveFrame':host,'#fullTraffic':{},'#reportPlace':{},'#frameNotice':{},'#regionLocation':{value:'1'}}
 const src=()=>new URL(host.firstChild.src)
 const render=()=>{}
 const old=globalThis.document
 try{
  globalThis.document={querySelector:k=>els[k],createElement:tag=>({tag})}
  geo.connect('')
  for(const city of Object.keys(profiles)){
   setRealLayer('traffic')
   geographicAction('realCity',render)
   assert.match(realPanel(city),/id="liveFrame"/)
   ui.mountReal()
   for(const region of ['metro','state']){
    geographicAction(region==='metro'?'realCity':'realState',render)
    realPanel(city);els['#liveFrame'].dataset={};ui.mountReal()
    const all=regionView(city,region,344,391)
    assert.equal(src().hostname,'embed.waze.com')
    assert.equal(src().href,feedURL(all))
    const data=region==='metro'?profiles[city]:extent[city]
    for(const [i,[name,lat,lng]] of data.places.entries()){
     ui.geographicChange('reportPlace',i,render)
     const target={lat,lng,z:region==='metro'?14:12}
     assert.equal(src().href,feedURL(target))
     assert.equal(els['#fullTraffic'].href,googleURL(target))
     assert(host.firstChild.title.includes(name))
    }
    const previous=host.firstChild
    geographicAction('realWazeReload',render)
    assert.notEqual(host.firstChild,previous)
    host.firstChild.onerror()
    assert.equal(els['#frameNotice'].hidden,false)
    previous.onload()
    assert.equal(els['#frameNotice'].hidden,false)
    host.firstChild.onload()
    assert.equal(els['#frameNotice'].hidden,true)
    geographicAction('realFit',render)
    assert.equal(src().href,feedURL(all))
   }
   geo.connect('testing-only')
   const panel=realPanel(city)
   assert(!panel.includes('testing-only'))
   assert.match(panel,/id="trafficState"/)
   geographicAction('realReports',render)
   assert.match(realPanel(city),/id="liveFrame"/)
   geo.connect('')
   realPanel(city)
  }
 }finally{ui.unmountReal();geo.connect('');globalThis.document=old}
})
test('Weather uses a second NOAA station feed after an outage and rejects stale or mismatched readings',async()=>{
 const {readStationText}=await import('./public/observations.js')
 const saved=globalThis.fetch
 const stamp=new Date().toISOString().slice(0,16)
 const header=stamp.replaceAll('-','/').replace('T',' ')
 const report=header+'\nVOHS '+stamp.slice(8,10)+stamp.slice(11).replace(':','')+'Z 10007KT 5000 HZ FEW100 26/17 Q1018 NOSIG'
 const now=Math.floor(Date.now()/1000)
 assert.equal(readStationText(report,'VOHY',now),null)
 assert.equal(readStationText(report,'VOHS',now+6000),null)
 assert.equal(readStationText(report,'VOHS',now-500),null)
 assert.equal(readStationText('error','VOHS',now),null)
 try{
  globalThis.fetch=async url=>String(url).endsWith('/VOHS.TXT')?new Response(report):new Response(null,{status:503})
  const response=await worker.fetch(new Request('https://site.test/api/stations?city=hyderabad'),{})
  assert.equal(response.status,200)
  const {observations}=await response.json()
  assert.equal(observations.length,1)
  assert.equal(observations[0].wind,7)
  assert.equal(observations[0].temperature,26)
  assert.equal(observations[0].visibility,null)
 }finally{globalThis.fetch=saved}
})

test('Historical charts use published city averages and stay independent of the simulation clock',async()=>{
 const {historicalCharts,roadCharts}=await import('./public/road-charts.js')
 const {twinPanel}=await import('./public/twin.js')
 const {City}=await import('./public/engine.js')
 const sim=new City()
 for(const [city,expected] of [['hyderabad',['32m 37s','34m 53s','39m 28s','55.5%','66.4%','85.7%']],['bengaluru',['36m 09s','41m 06s','45m 27s','74.4%','94.2%','115.2%']],
  ['mumbai',['28m 51s','32m 26s','35m 30s','63.2%','82.7%','102.7%']],
  ['chennai',['31m 15s','33m 54s','41m 06s','58.6%','69.4%','100.9%']],
  ['kolkata',['35m 18s','39m 28s','44m 27s','58.9%','77.8%','96.5%']],
  ['new-delhi',['24m 00s','25m 58s','31m 45s','60.2%','71.7%','107.4%']]]){
  const data=historicalCharts(city)
  for(const value of expected)assert(data.includes(value))
  assert(data.includes('2025'))
  assert(data.includes('https://www.tomtom.com/traffic-index/city/'+city+'/'))
  const panel=roadCharts(city)
  assert(panel.includes(data)&&panel.includes('Connect TomTom'))
  for(const time of [90,150]){
   sim.run(time)
   const html=twinPanel(sim,5,city,true)
   assert(html.includes(panel))
   assert.doesNotMatch(html,/Traffic volume|Avg. travel time|Completed trips by exit direction/)
   assert.match(html,/ID identifies a simulated vehicle/)
  }
 }
})
test('TomTom charts use road values, handle zero speed, closed roads and missing travel times',async()=>{
 const {liveCharts}=await import('./public/road-charts.js')
 const {parseSegment}=await import('./public/traffic.js')
 const draw=values=>liveCharts(parseSegment({flowSegmentData:values}),'Test road',123456)
 const good={currentSpeed:0,freeFlowSpeed:52,confidence:.93}
 const zero=draw(good)
 assert.match(zero,/>0<\/b>/)
 assert.match(zero,/No travel time reported/)
 const valid=draw({...good,currentSpeed:19,currentTravelTime:145,freeFlowTravelTime:60})
 for(const value of ['2m 25s','1m 00s','19','52','IST'])assert(valid.includes(value))
 assert.doesNotMatch(valid,/2025|veh\/min/)
 assert.match(draw({roadClosure:true}),/road closure/)
 assert.equal(parseSegment({flowSegmentData:{...good,confidence:-1}}),null)
})
test('Live charts prevent stale responses, separate cities, and keep API credentials out of the UI',async()=>{
 const api=await import('./public/road-charts.js')
 const {connect}=await import('./public/traffic.js')
 const old=globalThis.fetch,doc=globalThis.document
 const host={innerHTML:''},els={'#roadResults':host}
 const read=()=>host.innerHTML
 const point=()=>new URL(requests.at(-1)).searchParams.get('point')
 const requests=[]
 let release
 try{
  globalThis.document={querySelector:id=>els[id]}
  globalThis.fetch=async url=>{
   requests.push(url)
   if(requests.length===2)return new Promise(r=>release=r)
   if(requests.length===3)return new Response(null,{status:401})
   return Response.json({flowSegmentData:{currentSpeed:23,freeFlowSpeed:44,currentTravelTime:133,freeFlowTravelTime:68}})
  }
  connect('test-only')
  assert(!api.roadCharts('hyderabad').includes('test-only'))
  await api.refreshRoadCharts('hyderabad')
  assert.match(read(),/HITEC City/)
  assert.match(read(),/2m 13s/)
  const delayed=api.refreshRoadCharts('hyderabad',false,1)
  assert.equal(point(),'17.440100,78.348900')
  await api.refreshRoadCharts('hyderabad',false,0)
  release(Response.json({flowSegmentData:{currentSpeed:78,freeFlowSpeed:99}}))
  await delayed
  assert.match(read(),/HITEC City/)
  assert.doesNotMatch(read(),/Gachibowli|test-only|>78</)
  await api.refreshRoadCharts('bengaluru')
  assert.equal(point(),'12.917600,77.622800')
  assert.match(read(),/rejected the key/)
  assert.doesNotMatch(read(),/roadTrack|HITEC City|2025|test-only/)
  els['#junctionArea']={value:'4'}
  await api.refreshRoadCharts('bengaluru')
  assert.match(read(),/Whitefield/)
  assert.equal(point(),'12.969800,77.750000')
  await api.refreshRoadCharts('bengaluru')
  assert.equal(requests.length,4)
  connect('');api.clearRoadCharts()
  assert.match(api.roadCharts('bengaluru'),/2025/)
 }finally{connect('');api.clearRoadCharts();globalThis.fetch=old;globalThis.document=doc}
})
