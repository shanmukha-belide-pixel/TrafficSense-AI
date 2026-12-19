// A replayable, paired experiment. Keep the classroom runs independent of the
// user's saved network, training history and simulation clock.
import {City,defaults} from './engine.js'
import {cityConfig} from './profiles.js'
import {clamp,avg} from './ai.js'

export const duration=240
export const scenarios={daily:'Daily traffic',surge:'Office rush',peak:'Evening peak',rain:'Heavy rain'}
const warmup=60, cycle=42, green=32

class Trial extends City{
 constructor(cfg,coordinated){
  super({...cfg,mode:'Fixed time'}, {},true)
  this.coordinated=coordinated
  this.counts=[0,0]
  this.share=16
  this.waiting=this.entries.map(()=>[])
  this.outsideSeconds=0
  const speed=cfg.weather==='Heavy rain'?7:12
  const links=Object.values(this.g)
  const travel=step=>avg(links.filter(e=>e.j-e.i===step).map(e=>e.length))/speed
  const east=travel(1),south=travel(4)
  // A green wave with phase offsets for vehicles going east and south.
  this.offsets=this.signals.map((s,i)=>Math.round(i%4*east+Math.floor(i/4)*south))
 }
 // Each simulation draws the same arrivals and vehicle types. If a road is
 // full, keep its arrivals in order and count time spent outside the network.
 spawn(lane,type){
  const queue=this.waiting[this.entries.indexOf(lane)]
  this.counts[lane.d%2]++
  if(!queue.length&&super.spawn(lane,type))return true
  queue.push(type)
  return false
 }
 step(){
  for(const [i,q] of this.waiting.entries())if(q.length&&super.spawn(this.entries[i],q[0]))q.shift()
  super.tick()
  this.scan()
  this.outside=this.waiting.reduce((total,q)=>total+q.length,0)
  this.outsideSeconds+=this.outside
 }
 totalWait(){
  return this.totals.wait+this.outsideSeconds+this.vehicles.reduce((s,v)=>s+v.wait,0)
 }
 begin(){
  for(let j=0;j<warmup;j++)this.step()
  this.baseWait=this.totalWait()
  this.baseDone=this.totals.done
  if(this.coordinated)this.cfg.mode='Manual'
 }
 advance(t){
  if(this.coordinated){
   // Use the last observation window only, with no knowledge of future traffic.
   if(t%cycle===0){
    const [ns,ew]=this.counts
    this.share=ns+ew?clamp(Math.round(green*ns/(ns+ew)),this.cfg.min,green-this.cfg.min):16
    this.counts=[0,0]
   }
   this.signals.forEach((s,i)=>{
    const local=(this.time+cycle*4-this.offsets[i])%cycle
    // The engine still enforces yellow, all-red, occupancy and fairness rules.
    s.manual=local>=this.share&&local<cycle-5?1:0
   })
  }
  this.step()
 }
 snapshot(focus){
  const s=this.signals[focus],cars=[]
  for(const l of this.all){
   if(l.i!==focus&&l.j!==focus)continue
   for(const v of l.cars){
    const front=l.j===focus?v.p-l.len:v.p
    if(Math.abs(front)<=100)cars.push({v:{id:v.id,type:v.type,stripe:v.stripe,stopped:v.stopped},front,d:l.d})
   }
  }
  const vehicles=this.serial+this.outside-this.baseDone
  return {cars,signal:{phase:s.phase,axis:s.axis},share:this.share,vehicles,
   wait:(this.totalWait()-this.baseWait)/Math.max(1,vehicles),done:this.totals.done-this.baseDone,
   stopped:this.obs.stuck+this.outside,outside:this.outside}
 }
}
export function compareSignals(city,scenario,focus,seed=42){
 const cfg=cityConfig(city,scenario, {...defaults,seed})
 const pair=[new Trial(cfg,false),new Trial(cfg,true)]
 for(const run of pair)run.begin()
 const frames=[pair.map(run=>run.snapshot(focus))]
 for(let t=0;t<duration;t++){
  for(const run of pair){
   run.cfg.rates=scenario==='surge'&&t<150?[6,32,6,27]:cfg.rates
   run.advance(t)
  }
  frames.push(pair.map(run=>run.snapshot(focus)))
 }
 return {city,scenario,seed,focus,weather:cfg.weather,frames}
}
export function comparisonCSV(result){
 const rows=['city,scenario,seed,junction,second,controller,vehicles,mean_wait_s,stopped,waiting_to_enter,completed,planned_ns_green_s,planned_ew_green_s']
 result.frames.forEach((pair,t)=>pair.forEach((r,i)=>rows.push([
  result.city,result.scenario,result.seed,'J'+String(result.focus+1).padStart(2,'0'),t,i?'coordinated':'fixed',
  r.vehicles,r.wait.toFixed(3),r.stopped,r.outside,r.done,r.share,green-r.share].join(','))))
 return rows.join('\r\n')
}
