import {clamp} from './ai.js'
import {compareSignals,comparisonCSV,duration,scenarios} from './comparison.js'
import {cityBackdrop,cityVehicles} from './cityscape.js'
import {sceneFor,focusFor} from './districts.js'
import {profiles} from './profiles.js'
import {btn,ic,sel,$} from './ui.js'

const time=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')
const fmt=v=>v.toFixed(1)
let experiment,background,foreground,scene,signature='',area=0,scenario='surge',speed=8
let position=duration,playing=false,last=0,frame=-1,lastDrawn=-1,seed=42
const side=(name,i)=>'<section class="card compareSide side'+i+'"><div class="sideHeading"><h2><i></i>'+name+'</h2><span id="demoLight'+i+'"></span></div>'+
 '<canvas id="demoRoad'+i+'" role="img" aria-label="'+name+' junction simulation"></canvas>'+
 '<div class="runStats" id="demoStats'+i+'"></div></section>'
const pattern={
 daily:'Everyday demand, scaled by the selected city’s historical congestion.',
 surge:'Extra east–west arrivals for 2½ minutes, followed by normal demand.',
 peak:'Elevated demand across all four approaches for the full run.',
 rain:'Higher arrival rates and slower traffic at 7 metres per second.'
}
export function setDemoArea(city,index){
 area=profiles[city].places[index]?index:0
 if(experiment?.city!==city)experiment=null
}
export function showcase(city){
 if(!experiment||experiment.city!==city||experiment.focus!==focusFor(area)||experiment.scenario!==scenario||experiment.seed!==seed){
  if(experiment&&experiment.city!==city)area=0
  experiment=compareSignals(city,scenario,focusFor(area),seed)
  experiment.ceiling=Math.max(10,Math.ceil(Math.max(...experiment.frames.flat().map(r=>r.wait))/10)*10)
  position=duration;playing=false
 }
 const p=profiles[city]
 last=0;lastDrawn=-1;frame=-1
 return '<div class="title demoHeading"><div><h1>Signal comparison</h1><p>'+p.name+' · 12 simulated junctions · Same arrivals, two signal plans</p></div>'+
  '<div class="actions">'+btn('demoPresent',document.body.classList.contains?.('presenting')?'Exit':'Present',document.body.classList.contains?.('presenting')?'Minimize':'Maximize')+btn('demoCSV','Export CSV','Download')+'</div></div>'+
  '<div class="card demoToolbar"><div class="demoFilters"><label>'+ic('MapPin')+sel('demoArea',p.places.map(([name],i)=>[i,name]),area,'Displayed junction')+'</label>'+
  sel('demoScenario',Object.entries(scenarios),scenario,'Traffic scenario')+btn('demoSeed','New trial','RefreshCw')+'</div>'+
  '<div class="demoPlayback"><button type="button" class="primary" id="demoButton" data-action="demoPlay"></button>'+
  '<div class="demoScrub"><span id="demoTime"></span><input id="demoScrub" aria-label="Simulation second" type="range" min="0" max="'+duration+'" value="'+Math.floor(position)+'"><span>4:00</span></div>'+
  sel('demoSpeed',[1,2,4,8,16].map(n=>[n,n+'×']),speed,'Replay speed')+btn('demoEnd','','SkipForward','','Show final results')+'</div></div>'+
  '<div class="demoPair">'+side('Fixed timer',0)+side('Coordinated signals',1)+'</div>'+
  '<section class="card demoAnalysis"><div class="demoGraph"><div class="demoKey"><h2>Mean wait · seconds</h2><span class="side0"><i></i>Fixed</span><span class="side1"><i></i>Coordinated</span></div>'+
  '<div id="demoGraph"></div></div><div class="demoStory" id="demoStory"></div></section>'+
  '<details class="card demoMethod"><summary>How the comparison works · Seed '+seed+'</summary>'+
  '<p><b>'+scenarios[scenario]+'</b> · '+pattern[scenario]+'</p>'+
  '<p>Both runs start from the same 60-second warm-up and receive the same sequence of vehicles. The pictures show '+p.places[area][0]+'. The numbers cover the entire simulated network.</p>'+
  '<p>The fixed timer requests 16 seconds of green in each direction. The coordinated plan divides 32 seconds according to recent arrivals and staggers neighbouring signals using estimated travel times. Both enforce yellow and all-red intervals. The timing shown is a target and can change for clearance.</p>'+
  '<p>Mean wait includes stopped time during the four minutes, including time waiting to enter. It covers vehicles present at the start and all new arrivals. Completed trips count exits. Use New trial to test another arrival sequence. These results describe the model, not measured city traffic.</p></details>'
}
function refreshPlay(){
 const button=$('#demoButton')
 if(button)button.innerHTML=ic(playing?'Pause':'Play')+(playing?'Pause':position===duration?'Play demo':position?'Resume':'Start')
}
function graph(t){
 const el=$('#demoGraph'),rows=experiment.frames
 const ceiling=experiment.ceiling
 const line=i=>rows.slice(0,t+1).map((pair,x)=>x*4+','+(160-160*pair[i].wait/ceiling).toFixed(2)).join(' ')
 const labels=[0,60,120,180,240].map(t=>'<span>'+time(t)+'</span>').join('')
 el.innerHTML='<div class="demoAxis"><span>'+ceiling+'</span><span>'+ceiling/2+'</span><span>0</span></div>'+
  '<div><svg viewBox="0 0 960 160" preserveAspectRatio="none" role="img" aria-label="Average waiting time so far for fixed and coordinated signals">'+
  [0,80,160].map(y=>'<path d="M0 '+y+'H960" stroke="var(--border)" vector-effect="non-scaling-stroke"/>').join('')+
  [0,1].map(i=>'<polyline class="side'+i+'" '+(i?'':'stroke-dasharray="7 4" ')+'points="'+line(i)+'" fill="none" stroke="var(--tone)" stroke-width="2.6" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>').join('')+
  '<path d="M'+t*4+' 0v160" stroke="var(--dim)" stroke-dasharray="4 4" vector-effect="non-scaling-stroke"/></svg><div class="demoTicks">'+labels+'</div></div>'
}
function display(t){
 frame=t
 const pair=experiment.frames[t], [fixed,smart]=pair
 for(const [i,r] of pair.entries()){
  const light=$('#demoLight'+i),s=r.signal
  light.className=s.phase==='Green'?'green':s.phase==='Yellow'?'amber':'red'
  light.textContent=(s.phase==='All red'?'':s.axis?'E–W ':'N–S ')+s.phase
  $('#demoStats'+i).innerHTML=[['Mean wait',fmt(r.wait)+' s'],['Stopped',r.stopped],['Completed',r.done]].map(([k,v])=>'<div><small>'+k+'</small><strong>'+v+'</strong></div>').join('')
 }
 $('#demoTime').textContent=time(t)
 $('#demoScrub').value=t
 const diff=smart.wait-fixed.wait,change=smart.done-fixed.done
 const headline=Math.abs(diff)<.05?'Mean waits are level':fmt(Math.abs(diff))+' s '+(diff>0?'more':'less')+' wait per vehicle'
 const outcome=change===0?'as many trips as':Math.abs(change)+(change>0?' more':' fewer')+' trips than'
 const explanation=scenario==='surge'?(t<150?'Office rush · East–west demand is high.':'Office rush ended at 2:30.'):scenarios[scenario]+'.'
 $('#demoStory').innerHTML='<div class="demoCaption">'+(t===duration?'Final result':'At '+time(t))+' · '+fixed.vehicles+' vehicles</div>'+
  '<h2>'+headline+'</h2><p>Coordinated signals completed '+outcome+' the fixed timer.</p>'+
  '<p>'+explanation+' Planned green time is '+smart.share+' s north–south and '+(32-smart.share)+' s east–west.</p>'
 graph(t)
}
function draw(){
 const first=$('#demoRoad0')
 if(!first)return
 if(Math.floor(position)!==frame)display(Math.floor(position))
 if(!first.clientWidth||!first.clientHeight)return
 const w=first.clientWidth,h=first.clientHeight,scale=Math.min(1.6,globalThis.devicePixelRatio||1,1400/w)
 const key=[w,h,scale,experiment.city,area,experiment.weather].join('/')
 const t=Math.floor(position),f=position-t
 if(key===signature&&position===lastDrawn)return
 const layer=()=>{
  const canvas=document.createElement('canvas')
  canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale)
  canvas.getContext('2d').setTransform(scale,0,0,scale,0,0)
  return canvas
 }
 if(key!==signature){
  background=layer();foreground=layer()
  scene=sceneFor(experiment.city,area,experiment.focus)
  cityBackdrop(background.getContext('2d'),w,h,1,experiment.weather!=='Clear',null,foreground.getContext('2d'),scene)
  signature=key
 }
 lastDrawn=position
 for(const i of [0,1]){
  const el=$('#demoRoad'+i)
  if(el.width!==background.width||el.height!==background.height){el.width=background.width;el.height=background.height}
  const c=el.getContext('2d')
  c.setTransform(1,0,0,1,0,0);c.drawImage(background,0,0);c.setTransform(scale,0,0,scale,0,0)
  const current=experiment.frames[t][i],next=experiment.frames[t+1]?.[i]
  const follow=new Map(next?.cars.map(car=>[car.v.id,car.front]))
  const cars=current.cars.map(car=>({...car,front:car.front+f*((follow.get(car.v.id)??car.front)-car.front)}))
  const model={cfg:{weather:experiment.weather},time:position,signals:[current.signal]}
  cityVehicles(c,w,h,1,model,0,false,0,position*1000,null,foreground,scene,cars)
 }
}
export function mountShowcase(){
 refreshPlay();draw()
}
export function playFrame(now){
 if(!experiment||document.hidden){last=0;return}
 if(playing&&last)position=Math.min(duration,position+speed*Math.min(200,now-last)/1000)
 last=now
 if(position===duration&&playing){playing=false;refreshPlay()}
 draw()
}
export function leaveShowcase(){
 playing=false;last=0;lastDrawn=-1
 background=foreground=scene=null;signature=''
 document.body.classList.remove('presenting')
}
export function demoAction(action,value,render){
 if(action==='demoPlay'){
  if(position===duration)position=0
  playing=!playing;last=0
 }else if(action==='demoEnd'||action==='demoScrub'){
  playing=false;position=action==='demoEnd'?duration:clamp(+value,0,duration)
 }else if(action==='demoPresent'){
  const on=document.body.classList.toggle('presenting')
  const button=$('[data-action="demoPresent"]')
  if(button)button.innerHTML=ic(on?'Minimize':'Maximize')+(on?'Exit':'Present')
  window.scrollTo(0,0)
 }else if(action==='demoSpeed')speed=+value
 else if(action==='demoCSV'){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([comparisonCSV(experiment)],{type:'text/csv'}))
  a.download='TrafficSense-'+experiment.city+'-'+scenario+'-'+seed+'.csv'
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
  return
 }else{
  if(action==='demoScenario')scenario=value
  if(action==='demoArea')area=+value
  if(action==='demoSeed')seed++
  render();return
 }
 refreshPlay();draw()
}
