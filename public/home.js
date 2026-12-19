import {profiles} from './profiles.js'
import {btn,ic,actions} from './ui.js'

const minutes=s=>Math.floor(s/60)+'m '+String(s%60).padStart(2,'0')+'s'
export function homePage(city){
 const p=profiles[city],district=p.places[0][0]
 const places=Object.entries(profiles).map(([id,item])=>
  '<button type="button" data-action="pickCity:'+id+'" aria-pressed="'+(id===city)+'">'+(id===city?ic('MapPin'):'')+item.name+'</button>'
 ).join('')
 const intro='<section class="card welcome"><div class="welcomeCopy">'+
  '<div class="homeKicker">'+ic('Waypoints')+' About TrafficSense AI</div>'+
  '<h1>Traffic in <span class="cyan">'+p.name+'</span></h1>'+
  '<p>Check road conditions, compare driving routes and explore satellite imagery across six Indian cities. Run the same traffic through two signal plans and see which one cuts waiting time.</p>'+
  actions(btn('go:14','Compare signals','ArrowRightLeft','primary')+btn('overviewTraffic','View traffic','Radio')+btn('overviewRoutes','Directions','Route'))+
  '</div><div class="homePreview">'+
  '<img src="preview-'+city+'.webp" alt="" width="1200" height="760" fetchpriority="high">'+
  '<canvas id="home3d" aria-label="Live 3D traffic simulation at '+district+'"></canvas>'+
  '<button type="button" class="previewHit" data-action="homeJunction" aria-label="Open the simulated junction at '+district+'">'+
  '<span class="previewLabel"><span><small><i class="liveDot"></i>3D simulation</small><strong>'+district+'</strong></span>'+ic('ChevronRight')+'</span></button>'+
  '<button id="homeMotion" type="button" data-action="homeMotion" aria-label="Pause 3D simulation"></button></div></section>'
 const figures=[['Average 10 km trip',minutes(p.seconds)],['Morning rush',minutes(p.amTime)],['Evening rush',minutes(p.pmTime)],['Average congestion',p.delay.toFixed(1)+'%']]
 const snapshot='<section class="card homeSnapshot"><div class="homeLocations" role="group" aria-label="Select a city">'+places+'</div>'+
  '<div class="homeSectionTitle"><h2>'+p.name+' · 2025 traffic</h2>'+btn('go:11','View charts','ChartColumn','link')+'</div>'+
  '<dl>'+figures.map(([label,value])=>'<div><dt>'+label+'</dt><dd>'+value+'</dd></div>').join('')+'</dl>'+
  '<small>TomTom Traffic Index · Travel times cover 10 km. Congestion is the extra time compared with free flow.</small></section>'
 const guide=(icon,title,body,links)=>'<article>'+ic(icon)+'<h3>'+title+'</h3><p>'+body+'</p>'+actions(links)+'</article>'
 const tools='<section class="card homeGuide"><h2>How TrafficSense works</h2><div>'+
  guide('MapPinned','City maps','Explore streets and satellite images. Waze reports depend on local coverage. Connect TomTom for road speeds and traffic-aware detours.',btn('overviewSatellite','Satellite imagery','Layers','link')+btn('sources','Data sources','Info','link'))+
  guide('Network','Traffic simulation','Change the weather or signal timing at 12 connected junctions. The vehicles, buildings and signals are simulated.',btn('labOverview','Simulation dashboard','LayoutDashboard','link'))+
  guide('Bot','AI agents','See how nine software agents detect queues, plan routes and decide when a signal should change.',btn('go:3','Explore agents','Bot','link')+btn('go:13','Learn more','BookOpen','link'))+
  '</div></section>'
 return intro+snapshot+tools
}
