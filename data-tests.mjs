import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import server from './worker.mjs'
import {profiles,cityConfig,reading} from './public/profiles.js'
import {trials} from './public/cities.js'
import {project,inverse} from './public/geo.js'
import {defaults} from './public/engine.js'
const create=()=>{
 const sqlite=new DatabaseSync(':memory:')
 sqlite.exec(readFileSync('drizzle/0000_city_data.sql','utf8'))
 const DB={prepare(sql){let stmt=sqlite.prepare(sql);return {bind(...args){return {first:()=>stmt.get(...args),run:()=>stmt.run(...args),all:()=>({results:stmt.all(...args)})}}}},batch:q=>q.map(x=>x.run())}
 return (route,body)=>server.fetch(new Request('https://example.com/api/'+route,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{}),{DB})
}
test('SQL migration, separate city profiles, validation and durable trial reads',async()=>{
 let req=create()
 assert.equal((await req('city?city=x')).status,400)
 for(let id in profiles){
  let r=await (await req('city?city='+id)).json()
  assert.deepEqual(r.profile,profiles[id]);assert.equal(r.runs.length,0)
  let rows=trials(id,defaults)
  for(let v of rows)assert.equal((await req('runs?city='+id,v)).status,201)
  assert.equal((await req('runs?city='+id,{...rows[0],stopped:200})).status,400)
  assert.equal((await (await req('city?city='+id)).json()).runs.length,3)
  assert(rows[2].avg_wait>rows[0].avg_wait)
 }
})
test('Weather estimates are validated, cached in SQL and readable when upstream goes offline',async()=>{
 let req=create(),old=globalThis.fetch,calls=0
 try{
  let s={current:{temperature_2m:25,precipitation:2,time:Math.floor(Date.now()/1000),interval:900}}
  assert.equal(reading(s,s.current.time+99999),null)
  globalThis.fetch=()=>{calls++;return Response.json(s)}
  let r=await (await req('weather?city=hyderabad')).json()
  assert.equal(r.current.rainfall,2)
  globalThis.fetch=()=>{calls++;throw new Error('offline')}
  let r2=await (await req('weather?city=hyderabad')).json()
  assert.equal(calls,1);assert.deepEqual(r,r2)
  assert.equal((await (await req('weather?city=bengaluru')).json()).current,null)
 }finally{globalThis.fetch=old}
})
test('Street coordinates round trip, profile demand and date-independent rainfall settings',()=>{
 for(let p of Object.values(profiles))for(let [,lat,lon] of p.places)for(let z of [10,12,15,18]){
 let [a,b]=inverse(...project(lat,lon,z),z)
 assert(Math.abs(a-lat)<1e-7&&Math.abs(b-lon)<1e-7)
 }
 assert.equal(cityConfig('hyderabad','rain',defaults).weather,'Heavy rain')
 assert.equal(cityConfig('bengaluru','wet',defaults).weather,'Rain')
 assert(cityConfig('bengaluru','daily',defaults).rates[0]>cityConfig('hyderabad','daily',defaults).rates[0])
})
test('Home links all cities to their local preview and dated traffic figures',async()=>{
 const {homePage}=await import('./public/home.js')
 const previews=new Set()
 for(const [id,p] of Object.entries(profiles)){
  const html=homePage(id)
  assert.equal((html.match(/aria-pressed="true"/g)||[]).length,1)
  assert(html.includes('pickCity:'+id+'" aria-pressed="true"'))
  assert(html.includes(p.name+' · 2025 traffic'))
  assert(html.includes(p.places[0][0]))
  assert(html.includes(p.delay.toFixed(1)+'%'))
  for(const action of ['overviewTraffic','overviewSatellite','overviewRoutes','labOverview','homeJunction','sources'])assert(html.includes('data-action="'+action+'"'))
  assert(html.includes('id="home3d"'))
  const image=html.match(/<img src="([^"]+)"/)[1]
  assert.equal(image,'preview-'+id+'.webp')
  const buffer=readFileSync('public/'+image)
  assert.equal(buffer.toString('ascii',8,12),'WEBP')
  previews.add(buffer.toString('base64'))
 }
 assert.equal(previews.size,Object.keys(profiles).length)
})

test('Cloudflare serves assets, retries failed setup and preserves data on cold starts',async()=>{
 const {statements}=await import('./schema.mjs')
 assert.deepEqual(statements,readFileSync('drizzle/0000_city_data.sql','utf8').replaceAll('\r\n','\n').split('--> statement-breakpoint').map(s=>s.trim()))
 const sqlite=new DatabaseSync(':memory:')
 const env={
  ASSETS:{fetch:()=>new Response('Home')},
  DB:{prepare(sql){const stmt=sqlite.prepare(sql)
   return {run:()=>stmt.run(),bind(...args){return {first:()=>stmt.get(...args),run:()=>stmt.run(...args),all:()=>({results:stmt.all(...args)})}}}
  },batch:queries=>queries.map(q=>q.run())}
 }
 const cf=(await import('./cloudflare.mjs')).default
 const req=new Request('https://example.org/api/city?city=hyderabad')
 assert.equal(await (await cf.fetch(new Request('https://example.org/'),env)).text(),'Home')
 assert.equal((await cf.fetch(req,{})).status,503)
 assert.equal((await (await cf.fetch(req,env)).json()).profile.name,profiles.hyderabad.name)
 assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM city_profiles').get().n,1)
 const cold=(await import('./cloudflare.mjs?cold')).default
 assert.equal((await cold.fetch(new Request('https://example.org/api/city?city=mumbai'),env)).status,200)
 assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM city_profiles').get().n,2)
 sqlite.close()
})
