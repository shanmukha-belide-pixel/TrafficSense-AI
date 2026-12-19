import {profiles,reading,weatherURL} from './public/profiles.js'
import {roadRequest} from './public/road-data.js'
import {normaliseReports,stationURL,stations,readStationText,stationTextURL} from './public/observations.js'
import {extent,imageryURL} from './public/regions.js'
const json=(obj,status=200)=>Response.json(obj,{status,headers:{'cache-control':'no-store'}})
export async function api(request,env){
 const u=new URL(request.url),id=u.searchParams.get('city'),db=env.DB
 if(request.method==='GET'&&u.pathname==='/api/imagery'){
  const q=u.searchParams,source=q.get('source')
  if(!['z','x','y'].every(k=>/^\d{1,5}$/.test(q.get(k))))return json({error:'Invalid coordinates'},400)
  const url=imageryURL(source,q.get('day'),+q.get('z'),+q.get('x'),+q.get('y'))
  if(!url)return json({error:'Invalid image request'},400)
  try{
   const seconds=source==='S2'?86400:900
   const tile=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(8000),headers:{Accept:'image/jpeg','User-Agent':'TrafficSenseAI/1.0 ('+u.origin+')'},cf:{cacheTtlByStatus:{'200-299':seconds,'400-599':0},cacheEverything:true}})
   if(!tile.ok||!/^image\/jpeg\b/i.test(tile.headers.get('content-type')||''))return json({error:'No imagery'},502)
   return new Response(tile.body,{headers:{'Content-Type':'image/jpeg','Cache-Control':'private, max-age='+seconds,'X-Content-Type-Options':'nosniff'}})
  }catch{return json({error:'Imagery service unavailable'},503)}
 }
 if(!Object.hasOwn(profiles,id))return json({error:'Unknown city'},400)
 const profile=profiles[id],now=Math.floor(Date.now()/1000),dataset='TomTom Traffic Index 2025 • City v2'
 if(request.method==='GET'&&u.pathname==='/api/stations'){
  const options=(accept,ms)=>({headers:{'User-Agent':'TrafficSenseAI/1.0 ('+u.origin+')','Accept':accept},cf:{cacheTtlByStatus:{'200':300,'400-599':0},cacheEverything:true},signal:AbortSignal.timeout(ms)})
  try{
   const upstream=await fetch(stationURL(id),options('application/json',3500))
   if(upstream.ok&&upstream.status!==204){
    const observations=normaliseReports(await upstream.json(),id,now)
    if(observations.length)return json({observations,checked:now})
   }
  }catch{}
  const rows=await Promise.all(stations[id].map(async code=>{
   try{
    const res=await fetch(stationTextURL(code),options('text/plain',3000))
    if(res.ok)return readStationText(await res.text(),code,now)
   }catch{}
   return null
  }))
  const observations=rows.filter(Boolean)
  return observations.length?json({observations,checked:now}):json({error:'Station observations unavailable'},503)
 }
 if(request.method==='GET'&&u.pathname==='/api/streets'){
  let src
  try{src=roadRequest(u.searchParams.get('scope')==='state'?extent[id]:profile,u.searchParams.get('kind'),Number(u.searchParams.get('a')),Number(u.searchParams.get('b')),Number(u.searchParams.get('via')??-1))}catch{return json({error:'Invalid area'},400)}
  try{
   const response=await fetch(src,{headers:{'User-Agent':'TrafficSenseAI/1.0 ('+u.origin+')','Accept':'application/json'},cf:{cacheTtlByStatus:{'200-299':86400,'400-599':0},cacheEverything:true},signal:AbortSignal.timeout(u.searchParams.get('kind')==='junction'?7000:12500)})
   if(!response.ok)return json({error:'Street service unavailable'},502)
   const body=await response.json()
   if(!body.routes&&!body.elements)return json({error:'Missing road data'},502)
   return Response.json(body,{headers:{'Cache-Control':'private, max-age=86400'}})
  }catch{return json({error:'Street service unavailable'},502)}
 }
 if(request.method==='GET'&&u.pathname==='/api/city'){
  const cached=await db.prepare('SELECT dataset,record FROM city_profiles WHERE city=?').bind(id).first()
  if(cached?.dataset!==dataset)await db.prepare('INSERT OR REPLACE INTO city_profiles(city,dataset,record) VALUES(?,?,?)').bind(id,dataset,JSON.stringify(profile)).run()
  const row=await db.prepare('SELECT record FROM city_profiles WHERE city=?').bind(id).first()
  const {results:runs}=await db.prepare('SELECT * FROM scenario_runs WHERE city=? ORDER BY created DESC LIMIT 12').bind(id).all()
  return json({profile:JSON.parse(row.record),runs,dataset})
 }
 if(request.method==='GET'&&u.pathname==='/api/weather'){
  const old=await db.prepare('SELECT measured,rainfall,temperature FROM weather_readings WHERE city=? ORDER BY measured DESC LIMIT 1').bind(id).first()
  let current=old??null
  if(!old||now-old.measured>=900){
   try{
    const res=await fetch(weatherURL(profile),{signal:AbortSignal.timeout(5500)})
    if(res.ok){
     const w=reading(await res.json(),now)
     if(w&&(!old||w.measured>=old.measured)){
      await db.batch([db.prepare('INSERT OR REPLACE INTO weather_readings (city,measured,rainfall,temperature) VALUES (?,?,?,?)').bind(id,w.measured,w.rainfall,w.temperature),db.prepare('DELETE FROM weather_readings WHERE measured<?').bind(now-2592000)])
      current=w
     }
    }
   }catch{}
  }
  const {results:history}=await db.prepare('SELECT measured,rainfall,temperature FROM weather_readings WHERE city=? ORDER BY measured DESC LIMIT 12').bind(id).all()
  return json({current,history})
 }
 if(request.method==='POST'&&u.pathname==='/api/runs'){
  if(!request.headers.get('Content-Type')?.startsWith('application/json')||request.headers.get('Sec-Fetch-Site')==='cross-site'||Number(request.headers.get('Content-Length'))>1024)return json({error:'Invalid submission'},400)
  let data=await request.json().catch(()=>null)
  if(!data||!['daily','rain','peak'].includes(data.scenario)||![data.seed,data.stopped,data.processed,data.avg_wait].every(v=>Number.isFinite(v)&&v>=0&&v<=1000000)||data.stopped>100||!Number.isInteger(data.processed)||!Number.isInteger(data.seed))return json({error:'Invalid simulation result'},400)
  await db.batch([db.prepare('INSERT INTO scenario_runs (id,city,created,scenario,seed,stopped,processed,avg_wait) VALUES (?,?,?,?,?,?,?,?)').bind(crypto.randomUUID(),id,now,data.scenario,data.seed,data.stopped,data.processed,data.avg_wait),db.prepare('DELETE FROM scenario_runs WHERE id IN (SELECT id FROM scenario_runs WHERE city=? ORDER BY created DESC LIMIT -1 OFFSET 100)').bind(id)])
  return json({saved:true},201)
 }
 return json({error:'Not found'},404)
}
export default {
 async fetch(request,env){
  let path=new URL(request.url).pathname
  if(path.startsWith('/api/')){
   try{return await api(request,env)}catch{return json({error:'City database unavailable'},503)}
  }
  if(path==='/')path='/index.html'
  if(!Object.hasOwn(assets,path))return new Response('Not found',{status:404})
  const [type,value]=assets[path]
  const bytes=Uint8Array.from(atob(value),v=>v.charCodeAt(0))
  return new Response(request.method==='HEAD'?null:bytes,{headers:{'Content-Type':type,'Cache-Control':'private, max-age=0, must-revalidate','X-Content-Type-Options':'nosniff',...(path.endsWith('.zip')?{'Content-Disposition':'attachment; filename="TrafficSense-AI.zip"'}:{})}})
 }
}
