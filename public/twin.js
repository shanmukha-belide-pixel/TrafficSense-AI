import {profiles} from './profiles.js'
import {sceneFor,areaFor} from './districts.js'
import {roadCharts} from './road-charts.js'
import {cityBackdrop,cityVehicles} from './cityscape.js'
import {junction,clamp} from './ai.js'
import {sizes,axes} from './engine.js'
import {btn,ic,sel,$,nodes} from './ui.js'

const channels=['Traffic cameras','LiDAR','Loop detectors']
const colours=['#ff6269','#33bdff','#57df8d']
const captions=['Queued vehicles','Lane occupancy','Vehicles / min']
let district,lastCanvas=null,selected=0,zoom=1,labels=true,backplate=null,foreground=null,signature='',frameKey='',lastTime=0,animTime=0
const countPasses=(s,now)=>(s.passes||[]).filter(([time])=>time>now-60)
function occupancy(sim,i){
 let used=0
 for(const l of sim.inbound[i])for(const v of l.cars)used+=Math.min(sizes[v.type],Math.max(0,60-l.len+v.p))
 return Math.round(100*used/(60*sim.inbound[i].length))
}
export function metrics(sim,focus){
 const s=sim.signals[focus],bins=Array.from({length:6},()=>[0,0])
 const passages=countPasses(s,sim.time)
 for(const [time,dir] of passages)bins[5-Math.floor((sim.time-time)/10)][dir%2]++
 const perDir=Array.from({length:4},(_,i)=>{
  const [n,total]=sim.totals.byDirection?.[i]||[0,0]
  return n?total/n/60:null
 })
 return {bins,perDir,volume:passages.length,occupancy:occupancy(sim,focus),queue:s.q[0]+s.q[1],phase:s.phase==='All red'?s.phase:axes[s.axis]+' '+s.phase}
}
function statLabels(data,focus,city){
 const signal=data.phase.endsWith('Green')?'#60eb99':data.phase.endsWith('Yellow')?'#ffca59':'#ff7277'
 return '<div>Digital twin<b>'+profiles[city].code+'-'+junction(focus)+'</b></div><div>Signal<b style="color:'+signal+'">'+data.phase+'</b></div><div>Occupancy<b>'+data.occupancy+'%</b></div>'
}
function sensorMap(sim,focus){
 const scale=[18,60,45][selected],colour=colours[selected]
 const data=sim.signals.map((s,i)=>[s.q[0]+s.q[1],occupancy(sim,i),countPasses(s,sim.time).length][selected])
 const pts=data.map((_,i)=>[49+i%4*61+Math.floor(i/4)*19,43+Math.floor(i/4)*45-i%4*8])
 let roads='',pins=''
 for(let i=0;i<12;i++){
  const [x,y]=pts[i]
  for(let k of [i%4===3?-1:i+1,i+4]){
   if(!pts[k])continue
   const [u,v]=pts[k]
   roads+='<path d="M'+x+' '+y+'L'+u+' '+v+'" stroke="#111c2a" stroke-width="9"/><path d="M'+x+' '+y+'L'+u+' '+v+'" stroke="'+colour+'" stroke-opacity=".46" stroke-width="1.5" stroke-dasharray="4 3"/>'
  }
  const r=3+Math.min(1,data[i]/scale)*4
  pins+='<g transform="translate('+x+' '+y+')" data-action="twinNode:'+i+'" tabindex="0" role="button" aria-label="Select '+junction(i)+'"><title>'+junction(i)+' · '+data[i]+' '+captions[selected].toLowerCase()+'</title><circle r="15" fill="'+colour+'" opacity=".12"/><circle r="'+r+'" fill="'+colour+'" stroke="#07131d" stroke-width="1.2"/>'+(focus===i?'<circle r="10" fill="none" stroke="#f7cc61" stroke-width="2.3"/>':'')+'<text x="11" y="-5">'+junction(i)+'</text></g>'
 }
 const fill='<defs><pattern id="twinBlocks" width="54" height="44" patternUnits="userSpaceOnUse" patternTransform="rotate(-26)"><path fill="#263343" d="M2 1h14v9H2zM18 1h9v13h-9zM29 1h21v12H29zM0 15h25v4H0zM37 15h14v4H37zM2 25h7v17H2zM11 25h21v9H11zM36 24h14v17H36zM11 36h21v6H11z"/></pattern></defs><rect width="320" height="154" fill="url(#twinBlocks)"/>'
 return '<svg viewBox="0 0 320 154" aria-label="Select a model junction">'+fill+roads+pins+'</svg><div class="sensorCaption">'+junction(focus)+' · '+captions[selected]+' <b style="color:'+colour+'">'+data[focus]+(selected===1?'%':'')+'</b></div>'
}
function queued(sim,focus){
 const [ns,ew]=sim.signals[focus].q
 return (ns+ew)+' queued'
}
export function twinPanel(sim,focus,city,running,street=null){
 const data=metrics(sim,focus)
 const sensors=channels.map((s,i)=>'<button type="button" data-action="twinSensor:'+i+'" aria-pressed="'+(selected===i)+'"><i style="background:'+colours[i]+'"></i>'+s+'</button>').join('')
 const tabs=btn('showTwin','3D junction','Layers3',street?'':'active')+btn('streetJunction','Street view','Map',street?'active':'')+btn('streetNetwork','12 junctions','Network')
 const area=street?'<div class="streetPicker">'+ic('MapPin')+street.selector+'</div>':''
 const tools=sel('twinFocus',street?nodes:nodes.map(([i,name])=>[i,name+' · '+profiles[city].places[areaFor(i)][0]]),focus,'View junction')+btn('pause','',running?'Pause':'Play','ghost twinPause',running?'Pause simulation':'Resume simulation')+btn('twinLabels',labels?'Hide overlays':'Show overlays','Eye','ghost')+btn('expand','','Maximize','ghost','Toggle full screen')
 const scene='<div class="twinScene"><canvas id="city3d" role="img" aria-label="Animated 3D simulation of '+junction(focus)+' in '+profiles[city].places[areaFor(focus)][0]+', '+profiles[city].name+'"></canvas><div id="twinBadge">'+statLabels(data,focus,city)+'</div><div class="zoom">'+btn('twinPlus','','Plus','','Zoom in')+btn('twinMinus','','Minus','','Zoom out')+btn('twinReset','','LocateFixed','','Reset camera')+'</div></div>'
 const body=street?'<div class="streetTools">'+area+'<span id="junctionReadout">'+queued(sim,focus)+'</span></div>'+scene+street.caption:scene
 return '<section class="card mapcard twinCard'+(street?' twinStreet':'')+'"><div class="twinBar"><div class="mapTabs">'+tabs+'</div><div class="actions">'+tools+'</div></div>'+body+
 '<div class="idLegend">Modelled surroundings · '+(labels?'ID identifies a simulated vehicle. Rates show simulated vehicles per minute.':'Simulated traffic and signals.')+btn('go:14','Compare signals','ArrowRightLeft','link')+'</div>'+
 '<div class="twinPanels"><section><h3>'+ic('Radio')+'IoT sensor network overlay<small>Simulated</small></h3><div class="sensorLayout"><div class="sensorSwitch">'+sensors+'</div><div id="sensorMap">'+sensorMap(sim,focus)+'</div></div></section><section><h3>'+ic('ChartColumn')+'Traffic data analytics<small>TomTom</small></h3>'+roadCharts(city,true)+'</section></div></section>'
}
export function twinUpdate(sim,focus,city){
 const b=$('#twinBadge'),readout=$('#junctionReadout')
 if(readout)readout.textContent=queued(sim,focus)
 if(!$('#twinCharts'))return
 const m=metrics(sim,focus)
 if(b)b.innerHTML=statLabels(m,focus,city)
 if(!$('#sensorMap').contains?.(document.activeElement))$('#sensorMap').innerHTML=sensorMap(sim,focus)
}
export function twinAction(a,i){
 if(a==='twinSensor'&&channels[i])selected=i
 if(a==='twinLabels')labels=!labels
 if(a==='twinReset')zoom=1
 if(a==='twinPlus'||a==='twinMinus')zoom=clamp(zoom+(a==='twinPlus'?.12:-.12),.78,1.52)
 frameKey=''
}
export function twinFrame(sim,focus,running,now,bearings=null,city=sim.cfg.city||'hyderabad',location=null,options=null){
 const canvas=options?.canvas??$('#city3d')
 if(!canvas||document.hidden)return
 let w=canvas.clientWidth,h=canvas.clientHeight
 if(!w||!h)return
 const dpr=Math.min(2,globalThis.devicePixelRatio||1,2400/w)
 const wet=sim.cfg.weather!=='Clear'
 const area=location?.area??areaFor(focus),place=location?.place??0
 const viewZoom=options?.zoom??zoom,showLabels=options?.labels??labels
 const sig=[city,area,place,focus,w,h,dpr,viewZoom,wet,bearings?.join()].join('/')
 const tick=[sig,focus,sim.time,showLabels,running].join('/')
 if(!running&&frameKey===tick&&canvas.width===Math.round(w*dpr)&&canvas===lastCanvas)return
 lastCanvas=canvas
 if(!backplate||sig!==signature){
  backplate=document.createElement('canvas')
  backplate.width=Math.round(w*dpr);backplate.height=Math.round(h*dpr)
  foreground=document.createElement('canvas')
  foreground.width=backplate.width;foreground.height=backplate.height
  const bg=backplate.getContext('2d'),fg=foreground.getContext('2d')
  bg.setTransform(dpr,0,0,dpr,0,0)
  fg.setTransform(dpr,0,0,dpr,0,0)
  district=sceneFor(city,area,focus,place)
  cityBackdrop(bg,w,h,viewZoom,wet,bearings,fg,district)
  signature=sig
 }
 if(canvas.width!==backplate.width||canvas.height!==backplate.height){
  canvas.width=backplate.width;canvas.height=backplate.height
 }
 const c=canvas.getContext('2d')
 c.setTransform(1,0,0,1,0,0)
 c.drawImage(backplate,0,0)
 c.setTransform(dpr,0,0,dpr,0,0)
 if(running&&!options?.canvas)animTime+=Math.max(0,Math.min(100,now-lastTime))*sim.cfg.speed
 if(!options?.canvas)lastTime=now
 frameKey=tick
 cityVehicles(c,w,h,viewZoom,sim,focus,showLabels,now,options?.canvas?now:animTime,bearings,foreground,district)
}
