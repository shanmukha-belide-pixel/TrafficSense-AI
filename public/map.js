import {vehicle,remaining} from './motors.js'
export {remaining}
import {random,points,neighbor,key,load,blocked,junction,ids,avg} from './ai.js'
import {sizes} from './engine.js'
const colors=['#1ee6a4','#ffb845','#ff5362'],W=820,H=454
const band=n=>n<35?0:n<60?1:2
const along=(a,b,f,s=0)=>{let dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy);return [a[0]+f*dx-s*dy/l,a[1]+f*dy+s*dx/l]}
function ends(l){
 let a=points[l.i],b=points[l.j]
 if(!a)a=along(b,points[neighbor(l.j,l.d)],-.72)
 if(!b)b=along(a,points[neighbor(l.i,(l.d+2)%4)],-.72)
 return [a,b]
}
function line(c,a,b,col,w,dash=[]){
 c.beginPath();c.setLineDash(dash);c.moveTo(...a);c.lineTo(...b);c.strokeStyle=col;c.lineWidth=w;c.stroke();c.setLineDash([])
}
function circle(c,p,r,fill,stroke,w=1){c.beginPath();c.arc(...p,r,0,Math.PI*2);c.fillStyle=fill;c.fill();if(stroke){c.lineWidth=w;c.strokeStyle=stroke;c.stroke()}}
function label(c,p,t,size=12,col='#deedff',bg='#0b1424ee'){
 c.font='600 '+size+'px Inter, sans-serif';c.textAlign='center';c.textBaseline='middle'
 if(bg){let w=c.measureText(t).width+10;c.fillStyle=bg;c.beginPath();if(c.roundRect)c.roundRect(p[0]-w/2,p[1]-size*.78,w,size*1.55,4);else c.rect(p[0]-w/2,p[1]-size*.78,w,size*1.55);c.fill()}
 c.fillStyle=col;c.fillText(t,p[0],p[1]+.8)
}
function basemap(){
 let canvas=document.createElement('canvas');canvas.width=2460;canvas.height=1362
 let c=canvas.getContext('2d'),r=random(330)
 c.scale(3,3);c.fillStyle='#101b2b';c.fillRect(0,0,W,H)
 function area(poly,ox,oy,angle,dx,dy){
 c.save();c.beginPath();for(let p of poly)c.lineTo(...p);c.closePath();c.clip()
 c.translate(ox,oy);c.rotate(angle)
 for(let i=-14;i<17;i++)for(let j=-20;j<21;j++){
 let x=dx*i,y=dy*j;if(x>900||y>680)continue
 let wide=i%4===0?5:2,tall=j%5===0?4:1.8
 c.fillStyle=i%4===0?'#344358':'#28384c';c.fillRect(x-wide/2,y-2,wide,dy+4)
 c.fillStyle=j%5===0?'#354358':'#28384c';c.fillRect(x-2,y-tall/2,dx+4,tall)
 if(i%4===0){c.fillStyle='#1b2a3d';c.fillRect(x-1.75,y-1,3.5,dy+2)}
 let park=r()<.087
 if(park){
 c.fillStyle='#143936';c.fillRect(x+3,y+3,dx-6,dy-6)
 for(let t=0;t<20;t++)circle(c,[x+5+r()*(dx-10),y+5+r()*(dy-10)],1+r()*3,'#1e494030')
 continue}
 let m=Math.floor(2+r()*4),bw=(dx-8)/m
 for(let k=0;k<m;k++)for(let f=0;f<2;f++){
 let h=(dy-7)*(.27+r()*.22),xx=x+4+k*bw,yy=f?y+dy-4-h:y+4
 c.fillStyle=['#1b2a3d','#1a2739','#202e40','#223247','#182738'][Math.floor(r()*5)]
 c.fillRect(xx,yy,bw-1.5,h);c.fillStyle='#35465b88';c.fillRect(xx,yy,bw-2,.6)
 if(r()<.3){c.fillStyle='#142132';c.fillRect(xx+2,yy+2,bw*.29,h*.43)}
 }}
 c.restore()
 }
 area([[0,0],[350,0],[502,H],[0,H]],160,200,-.267,48,29)
 area([[350,0],[W,0],[W,H],[502,H]],560,220,.159,42,31)
 area([[620,0],[W,0],[W,H],[641,H],[598,230]],700,200,-.24,49,25)
 function curve(d,styles){
 let p=new Path2D(d);for(let [w,col] of styles){c.lineWidth=w;c.strokeStyle=col;c.stroke(p)}
 }
 let highway=[[9,'#0b1421'],[7,'#415066'],[5,'#233449'],[.8,'#44536b']]
 curve('M-20 346 C75 354 135 282 217 283 S336 315 403 242 S494 108 515 -30',highway)
 curve('M-10 46 C154 -4 215 20 352 134 S602 340 842 274',[[6,'#111a2a'],[4,'#344358'],[2.5,'#1d293b']])
 curve('M364 -10 L407 150 Q410 169 428 220 L507 468',highway)
 curve('M-10 191 Q90 122 210 146 T450 126',[[5,'#162132'],[3,'#39495a'],[1.6,'#283449']])
 let river='M619 -35 C588 62 543 72 564 148 S654 225 622 310 S538 412 597 494'
 curve(river,[[65,'#111f30'],[60,'#324656'],[55,'#142437'],[47,'#215073'],[44,'#0d3454'],[39,'#0b304f']])
 for(let i=0;i<330;i++){let y=r()*H,x=r()*120+535;if(c.isPointInStroke(new Path2D(river),x*3,y*3))line(c,[x,y],[x+1+r()*4,y],'#24648b44',.7)}
 for(let pair of [[[500,134],[654,107]],[[553,281],[702,247]],[[524,428],[684,393]]]){for(let [w,col] of highway)line(c,...pair,col,w)}
 for(let [x,y,name,deg] of [[142,177,'WEST END',-.26],[380,131,'MIDTOWN',.15],[416,288,'CENTRAL',.14],[241,392,'SOUTH PARK',-.25],[725,108,'EAST SIDE',-.22],[715,389,'RIVERSIDE',-.22],[164,40,'NORTH PARK',-.23]]){
 c.save();c.translate(x,y);c.rotate(deg);c.letterSpacing='2px';label(c,[0,0],name,11,'#92a6bd',null);c.restore()
 }
 return canvas
}
let base,previous=new Map(),stamp=0,span=0
export function track(sim,ms){
 previous.clear();stamp=performance.now();span=ms
 for(let l of sim.all){
 let [a,b]=ends(l)
 for(let v of l.cars)if(v.speed||v.stopped<2)previous.set(v.id,along(a,b,v.p/l.len))
 }
}
export const view={zoom:1,x:0,y:0,layer:'Traffic',selected:null}
export function resetView(){Object.assign(view,{zoom:1,x:0,y:0})}
export function zoom(d){view.zoom=Math.max(1,Math.min(5,view.zoom*d));if(view.zoom===1)resetView()}
export function attach(canvas,click){
 let start,drag=false
 canvas.onpointerdown=e=>{start=[e.clientX,e.clientY,view.x,view.y];drag=false;canvas.setPointerCapture(e.pointerId)}
 canvas.onpointermove=e=>{if(!start)return;let dx=e.clientX-start[0],dy=e.clientY-start[1]
 if(Math.hypot(dx,dy)>4)drag=true
 if(drag){view.x=start[2]+dx;view.y=start[3]+dy}}
 canvas.onpointerup=e=>{
 start=null;if(drag)return
 let rect=canvas.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top
 let i=canvas.targets?.findIndex(p=>Math.hypot(p[0]-x,p[1]-y)<21)
 if(i>=0)click(i)
 };canvas.onpointercancel=()=>start=null
 canvas.onwheel=e=>{if(e.ctrlKey||view.zoom>1){e.preventDefault();zoom(e.deltaY>0?.85:1.18)}}
}
export function draw(canvas,sim,opt={}){
 if(!canvas)return
 let fraction=span?Math.min(1,(performance.now()-stamp)/span):1;let c=canvas.getContext('2d'),w=canvas.clientWidth,h=canvas.clientHeight,ratio=Math.min(2,devicePixelRatio||1)
 if(!w||!h)return
 if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)){canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio)}
 c.setTransform(ratio,0,0,ratio,0,0);c.fillStyle='#101b2b';c.fillRect(0,0,w,h)
 let z=view.zoom,sx=w/W*z,sy=h/H*z,tx=(w-w*z)/2+view.x,ty=(h-h*z)/2+view.y
 tx=Math.max(w-w*z,Math.min(tx,0));ty=Math.max(h-h*z,Math.min(ty,0))
 let P=([x,y])=>[x*sx+tx,y*sy+ty],detail=opt.detail||view.layer==='Signals',route=opt.route,scale=Math.min(sx,sy)
 base??=basemap();c.drawImage(base,tx,ty,w*z,h*z)
 c.lineCap='round'
 if(route){c.fillStyle='#08101b73';c.fillRect(0,0,w,h)}
 let paths=route?[opt.path||[]]:sim.missions.filter(m=>!m.done).map(m=>m.route.p.slice(Math.max(0,m.k-1)))
 let has=(i,j)=>paths.some(p=>p.some((n,k)=>k&&key(p[k-1],n)===key(i,j)))
 if(view.layer==='Heatmap')for(let i of ids){
 let [x,y]=P(points[i]),g=c.createRadialGradient(x,y,1,x,y,95*z),n=sim.signals[i].q.reduce((a,b)=>a+b)
 g.addColorStop(0,colors[band(n*6)]+'a8');g.addColorStop(1,'transparent');c.fillStyle=g;c.fillRect(x-95*z,y-95*z,190*z,190*z)
 }
 for(let l of sim.all){
 if(l.j>=0&&l.i>l.j)continue
 let [a,b]=ends(l).map(P),e=l.road,closed=blocked(e),highlight=e&&has(l.i,l.j),n=e?load(e):l.cars.length*5
 let detour=route&&e&&opt.alternate?.some((p,k)=>k&&key(opt.alternate[k-1],p)===key(l.i,l.j))
 let col=closed?'#ff5362':detour&&!highlight?'#30e5a5':highlight?route?'#28d3ff':'#51ffab':route?'#627793':colors[band(n)]
 let width=detail?27*scale:Math.max(6,10*scale)
 line(c,a,b,'#060f1e',width+3);line(c,a,b,detail?'#354256':'#263751',width)
 if(detail&&!route){
 line(c,a,b,'#d0d6d9',.9,[5*scale,5*scale])
 for(let end of [0,1]){let p=end?b:a,q=end?a:b
 for(let j=-4;j<=4;j++)line(c,along(p,q,.075,j*2.8*scale),along(p,q,.103,j*2.8*scale),'#c5ccd4',1.5*scale)
 for(let side of [-1,1])line(c,along(p,q,.13,side*12*scale),along(p,q,.32,side*12*scale),'#48d7ff80',1,[3,3])
 }
 }
 c.shadowColor=col;c.shadowBlur=highlight?13:6
 if(!detail||closed||highlight)line(c,a,b,col,highlight||detour?5:route?2.6:Math.max(2.6,3.5*scale),closed?[6,6]:[])
 else line(c,along(a,b,.07,13*scale),along(a,b,.93,13*scale),col,2)
 c.shadowBlur=0
 if(closed)label(c,along(a,b,.5),e.accident?'Accident':'Closed',11,'#ff8c95','#381626')
 }
 if(!route)for(let l of sim.all){
 let [a,b]=ends(l).map(P),angle=Math.atan2(b[1]-a[1],b[0]-a[0])
 for(let v of l.cars){
 let t=v.p/l.len,p=along(a,b,t,(detail?6:3.3)*scale)
 if(!detail&&!v.mission&&(v.id%3!==0||t<.06||t>.94))continue
 if(fraction<1&&previous.has(v.id)){
 let prior=P(previous.get(v.id)),offset=along(a,b,0,(detail?6:3.3)*scale)
 p=along([prior[0]+offset[0]-a[0],prior[1]+offset[1]-a[1]],p,fraction)
 }
 c.save();c.translate(...p);c.rotate(angle)
 if(detail||v.mission||scale>=1.35){
 let len=v.mission?Math.max(12,6*scale):sizes[v.type]*scale*1.12
 vehicle(c,-len/2,0,0,len,v.id,v.type,v.stopped,performance.now())
 }else{c.fillStyle=v.stopped?'#ffdee0':'#eefbff';c.fillRect(-1.5*scale,-.9*scale,3.6*scale,1.8*scale)}
 c.restore()
 }}
 canvas.targets=points.map(P)
 for(let i of ids){
 let p=canvas.targets[i],s=sim.signals[i],col=colors[band(avg(sim.inbound[i].map(l=>l.road?load(l.road):l.cars.length*6)))]
 if(route){
 let visited=opt.explored?.includes(i),active=opt.path?.includes(i),front=opt.frontier?.includes(i)
 col=active?'#27d3fa':visited?'#a889ff':front?'#ffb748':'#879bb4'
 if(opt.start===i)col='#2ae6a8';if(opt.end===i)col='#ff7888'
 circle(c,p,14,'#0b1627',col,2);label(c,p,String(i+1),12,col,null)
 }else if(detail){
 let r=14*scale
 c.fillStyle='#354256';c.fillRect(p[0]-r,p[1]-r,r*2,r*2)
 for(let a of [0,1])for(let d of [-1,1]){
 let pt=[p[0]+(a?d*16:d*10)*scale,p[1]+(a?-d*10:d*16)*scale]
 circle(c,pt,Math.max(3.2,3.6*scale),s.axis!==a||s.phase==='All red'?colors[2]:s.phase==='Yellow'?colors[1]:colors[0],'#0a111e',1.5)
 }
 label(c,[p[0],p[1]-18*scale],junction(i)+' · '+remaining(s,sim.cfg)+'s',11)
 }else{
 let r=Math.max(6,Math.min(9,7*scale))
 if(view.selected===i)circle(c,p,r+10,'#31caff33','#42caff',1.5)
 c.shadowColor=col;c.shadowBlur=13;circle(c,p,r+4,col+'46');c.shadowBlur=0
 circle(c,p,r,'#0a1a2a',col,2.4);circle(c,p,r*.5,col)
 if(w>450||z>1.2)label(c,[p[0]+(i%4===3?-22:22),p[1]-16],junction(i),11,'#e0edff','#07101fcc')
 }
 }
}
