import {vehiclePositions,vehiclePaint} from './motors.js'
import {sizes} from './engine.js'
// World units are metres. The camera faces the intersection from the south east.
// All geometry, including the moving vehicles, uses the same perspective transform.
const root=Math.SQRT1_2
const mix=(color,f)=>'#'+[1,3,5].map(i=>Math.min(255,Math.round(parseInt(color.slice(i,i+2),16)*f)).toString(16).padStart(2,'0')).join('')
const axis=[[0,-1],[1,0],[0,1],[-1,0]]
const local=(d,u,v,z=0)=>{let [x,y]=axis[d];return [x*u+y*v,y*u-x*v,z]}
// Bearings are clockwise from north. Centre the camera between the approaches
// and limit skew so the illustrative buildings stay outside the intersection.
export function camera(w,h,zoom=1,bearings=null){
 let directions=null
 if(bearings?.length===4&&bearings.every(Number.isFinite)){
  const offset=bearings.map((a,i)=>((a-90*i+540)%360)-180)
  const mean=offset.reduce((a,b)=>a+b,0)/4
  directions=offset.map(angle=>{
   const a=Math.max(-14,Math.min(14,angle-mean*.84))*Math.PI/180
   return [Math.cos(a),Math.sin(a)]
  })
 }
 const k=Math.min(w/(w<520?62:65),h/30.6)*zoom
 return ([x,y,z=0])=>{
  if(directions){
   const [c1,s1]=directions[x>=0?1:3],[c2,s2]=directions[y>=0?2:0]
   const rotated=x*c1-y*s2
   y=x*s1+y*c2;x=rotated
  }
  const depth=(x+y)*root,scale=k*95/(95-depth*.78-z*.626)
  return [w/2+(x-y)*root*scale,h*.445+(.626*depth-.78*z)*scale,scale]
 }
}
function tools(c,P){
 function path(arr){
  c.beginPath()
  for(let i=0;i<arr.length;i++){
   let [x,y]=P(arr[i])
   if(i)c.lineTo(x,y);else c.moveTo(x,y)
  }
 }
 function poly(arr,col,edge=0){
  path(arr);c.closePath();c.fillStyle=col;c.fill()
  if(edge){c.lineWidth=edge;c.strokeStyle=col;c.stroke()}
 }
 function line(arr,width,color){
  path(arr);c.strokeStyle=color;c.lineWidth=width*P(arr[0])[2];c.stroke()
 }
 function slab(x,y,w,h,z,col){poly([[x,y,z],[x+w,y,z],[x+w,y+h,z],[x,y+h,z]],col,.34)}
 function cube(x,y,z,w,h,t,color){
  poly([[x+w,y,z],[x+w,y+h,z],[x+w,y+h,z+t],[x+w,y,z+t]],mix(color,.64),.38)
  poly([[x,y+h,z],[x+w,y+h,z],[x+w,y+h,z+t],[x,y+h,z+t]],mix(color,.82),.38)
  slab(x,y,w,h,z+t,color)
 }
 function oval(p,rx,ry,col,rot=0){
  const [x,y,k]=P(p)
  c.beginPath();c.ellipse(x,y,rx*k,ry*k,rot,0,Math.PI*2);c.fillStyle=col;c.fill()
 }
 function grad(a,b,colors){
  let [x,y]=P(a),[u,v]=P(b),g=c.createLinearGradient(x,y,u,v)
  colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));return g
 }
 return {P,c,line,poly,cube,slab,oval,grad}
}
// The ground mesh extends past the longest vehicle visible in the camera.
const roadEnd=88
const laneWidth=3
const lanesPerSide=3
export function laneCentre(vehicle){
 const stripe=vehicle.stripe
 const fallback=Number.isSafeInteger(vehicle.id)?Math.abs(vehicle.id%lanesPerSide):0
 const index=Number.isInteger(stripe)&&stripe>=0&&stripe<lanesPerSide?stripe:fallback
 return (index+.5)*laneWidth
}
function road(t,d){
 const {line,poly}=t,r=(u,v,z=0)=>local(d,u,v,z)
 const strip=(a,b,c,e,col,z=0)=>poly([r(a,b,z),r(c,b,z),r(c,e,z),r(a,e,z)],col)
 for(const l of [-1,1]){
  strip(12.6,.067*l,roadEnd,.17*l,'#f2c768')
  strip(12.6,8.84*l,roadEnd,8.96*l,'#e6e1d8')
  for(let i=1;i<lanesPerSide;i++){
   for(let u=13.9;u<roadEnd-2;u+=4.8)strip(u,i*laneWidth*l,u+2.2,(i*laneWidth+.12)*l,'#e6e6dc')
  }
  for(const v of [1.5,4.5,7.5]){
   for(let i of [-1,1])strip(13,(v+i*.7)*l,56,(v+i*.7+.32)*l,'#1118240c')
  }
 }
 for(let v=-8.82;v<9;v+=.88)strip(9.15,v,11.98,v+.49,'#faf9f2')
 strip(12.44,-9,12.78,-.05,'#f5f3ee')
 for(let i=0;i<3;i++){
  let v=-1.5-3*i,u=16.65
  const mark=(a,b)=>r(u+a,v+b)
  poly([[-1.74,0],[-.46,.64],[-.76,.16],[1.75,.16],[1.75,-.16],[-.76,-.16],[-.46,-.64]].map(p=>mark(...p)),'#f7f6ec')
  if(i!==1){
   let s=i?-1:1
   line([mark(1,0),mark(.2,.35*s),mark(.2,.83*s)],.25,'#f7f6ec')
   poly([mark(.2,1.2*s),mark(-.26,.55*s),mark(.66,.55*s)],'#f7f6ec')
  }
 }
 for(let v of [3,6])for(let a=0;a<9;a+=1.8)strip(a,v,a+.7,v+.08,'#eff1e1a0')
 for(let v of [-9.6,9.6]){
  for(let i=14;i<47;i+=4){
   strip(i,v-.10,i+.7,v+.1,'#505355')
   for(let a=i;a<i+.75;a+=.17)strip(a,v-.10,a+.04,v+.10,'#171f25')
  }
 }
}
// The facade renderer and the visibility mask use the same solids.
// The camera looks down from +X,+Y, so the roof and two near walls form
// the six-edge silhouette. Road traffic passes behind these silhouettes.
const defaultBlocks=[-1,1].flatMap(a=>[-1,1].map(b=>{
 const near=a===1&&b===1,front=near?17.5:14.65,floors=near?1:5,w=26,h=26
 const x=a===1?front:-front-w,y=b===1?front:-front-h
 return {a,b,x,y,w,h,front,floors,H:3.7+floors*3.18}
}))
export function buildingMasks(project,blocks=defaultBlocks){
 return blocks.filter(b=>b.kind!=='park'&&b.kind!=='water').map(({x,y,w,h,H})=>{
  const X=x+w,Y=y+h,z=.21,Z=z+H
  return [[x,y,Z],[X,y,Z],[X,y,z],[X,Y,z],[x,Y,z],[x,Y,Z]].map(project)
 })
}
function maskBuildings(c,masks,w,h){
 // Subtract each building separately so overlapping roofs never reopen a hole.
 for(const outline of masks){
  c.beginPath();c.rect(0,0,w,h)
  c.moveTo(outline[0][0],outline[0][1])
  for(const [x,y] of outline.slice(1))c.lineTo(x,y)
  c.closePath();c.clip('evenodd')
 }
}
// Hide a whole vehicle ID if its box would be cut by a wall.
function overlapsWall(masks,x,y,rx,ry){
 return masks.some(points=>points.every(([u,v],i)=>{
  const [a,b]=points[(i+1)%points.length],dx=a-u,dy=b-v
  return dx*(y-v)-dy*(x-u)>=-Math.abs(dx)*ry-Math.abs(dy)*rx
 }))
}
function facade(t,lot,span,p,rect,side,rand){
 const {line,poly,grad}=t,{kind,H,floors,wall,accent,style}=lot
 const tone=side?1:.76
 const base=mix(wall,tone*(.94+.12*rand()))
 const n=Math.round(span/(kind==='glass'?1.52:kind==='market'?3.9:3.1)),step=span/n
 const rail=(z,w,col)=>line([p(0,0,z),p(span,0,z)],w,col)
 rect(0,.23,span,H,base)
 if(kind==='glass'){
  for(let i=0;i<n;i++){
   const x=i*step,l=x+.055,r=x+step-.055
   const tint=.82+.4*rand()
   rect(l,.35,r,H,grad(p(l,0,.4),p(r,0,H),[accent,mix(wall,tint*.7),mix(wall,tint),'#cee4eb',wall].map(c=>mix(c,tone))))
   rect(x,.24,x+.085,H,'#d9e0de')
   if(i%5===0)rect(x,.25,x+.22,H,'#edf0df')
  }
  for(let j=0;j<=floors;j++){
   const z=3.65+j*3.18
   rail(z-.21,.3,accent);rail(z,.1,'#deedf0')
  }
  poly([p(0,0,3.34),p(span,0,3.34),p(span,1.15,3.34),p(0,1.15,3.34)],'#d6dfdb')
  rect(0,3.09,span,3.35,accent,1.15)
  return
 }
 const awnings=['#b43739','#297c72','#d1771b','#285785','#99375d']
 for(let i=0;i<n;i++){
  let l=i*step+.34,r=(i+1)*step-.34,mid=(r+l)/2
  const shade=kind==='market'?awnings[Math.floor(rand()*awnings.length)]:accent
  if(kind==='market')rect(l-.33,.3,r+.33,H,mix(['#f39c61','#eac398','#edcabf','#77b9b8','#e3bf58'][i%5],tone))
  for(let j=0;j<=floors;j++){
   const z=j?4.15+(j-1)*3.18:.27,top=z+(j?2.22:2.98)
   let window=grad(p(l,0,z),p(r,0,top),[j?'#305064':'#132936',rand()<.23?'#dbab6c':'#63818c','#132532'])
   if(kind==='arches'){
    const arch=(width,raise)=>Array.from({length:15},(_,k)=>{
     const a=k*Math.PI/14
     return p(mid-Math.cos(a)*width,0,top-.81+raise*Math.sin(a))
    })
    const radius=(r-l)*.47
    const trim=mix('#fff5db',tone)
    poly([p(mid-radius,0,z),...arch(radius,.82),p(mid+radius,0,z)],window)
    line([p(mid-radius,0,z),...arch(radius,.82),p(mid+radius,0,z)],.16,trim)
    rect(mid-.04,z,mid+.04,top-.16,accent)
    rect(l,z+1.22,r,z+1.3,accent)
    rect(l-.24,z-.04,l-.07,top+.15,trim)
    rect(l-.33,top-.81,l+.05,top-.65,trim)
    if(j&&style==='R')for(const x of [l-.16,r-.13])rect(x,z,x+.28,top-.74,accent)
   }else{
    rect(l-.09,z-.07,r+.09,top+.08,mix(base,.69))
    rect(l,z,r,top,window)
    for(let m=1;m<3;m++)rect(l+(r-l)*m/3,z,l+(r-l)*m/3+.065,top,'#c9d1c9')
   }
   if(j&&kind==='balcony'){
    poly([p(l-.28,0,z),p(r+.28,0,z),p(r+.28,.72,z),p(l-.28,.72,z)],'#827566')
    rect(l-.28,z-.22,r+.28,z,mix('#fff1db',tone),.72)
    rect(l-.28,z,r+.28,z+.78,accent+'bd',.72)
    for(let u=l-.28;u<=r+.28;u+=.42)rect(u,z,u+.055,z+.84,'#ebe7d7',.73)
    rect(l-.28,z+.79,r+.28,z+.87,'#f5ece3',.73)
    if(rand()<.45)for(let k=0;k<8;k++)t.oval(p(l+rand()*.56,.65,z+.85+rand()*.31),.16,.18,k%2?'#467536':'#729d49')
   }
  }
  if(kind==='market'||style==='A'||style==='R'){
   const count=kind==='market'?11:1
   for(let k=0;k<count;k++){
    const x=l-.29+k*(step-.1)/count,b=x+(step-.1)/count,col=k%2?'#fce4b5':shade
    poly([p(x,0,3.44),p(b,0,3.44),p(b,1.3,2.62),p(x,1.3,2.62)],col,.25)
    rect(x,2.38,b,2.62,mix(col,.8),1.3)
   }
   if(kind==='market')for(let k=0;k<6;k++)rect(l+k*.47,.33,l+k*.47+.4,1+rand(),awnings[k%5],.42)
  }
 }
 for(let j=0;j<=floors;j++){
  const z=3.7+j*3.18
  rail(z-.15,.28,mix(base,.69));rail(z,.19,mix('#fff4d9',tone))
 }
}
function palm(t,x,y,rand){
 const {line,poly}=t
 const z=4.7+rand()*1.7
 line([[x,y,.24],[x-.21,y,2.7],[x,y,z]],.24,'#705239')
 for(let i=0;i<16;i++){
  const a=i*2.4,c=Math.cos(a),s=Math.sin(a),len=1.8+rand()*1.23,lift=.5+rand()*.93
  const pt=(r,u=0,d=0)=>[x+c*len*r-s*u,y+s*len*r+c*u,z+lift*Math.sin(Math.PI*r*.93)-r*r*1.2-d]
  let col=mix('#407536',.65+rand()*.84)
  line(Array.from({length:9},(_,k)=>pt(k/8)),.061,col)
  for(let k=1;k<14;k++)for(const side of [-1,1]){
   const r=k/15
   poly([pt(r),pt(r+.19,side*.34*Math.sin(Math.PI*r),.24),pt(r+.115)],col,.3)
  }
 }
}
function randomStream(seed){
 return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
}
function outdoor(t,block,p,rand,add,visible){
 const {poly,line,oval,grad}=t
 const water=block.kind==='water'
 const square=(l,r,col)=>poly([p(l,l),p(r,l),p(r,r),p(l,r)],col)
 square(13.35,62,water?'#d8b77e':'#4e763e')
 square(14.1,62,water?grad(p(14,14),p(43,41),['#68caca','#207f9c','#134b79']):'#85a954')
 for(let i=0;i<750;i++){
  const x=14.5+rand()*37,y=14.5+rand()*37
  if(water)line([p(x,y),p(x+.24+rand()*.74,y-.23)],.03+rand()*.07,i%2?'#ebffff99':'#105a774a')
  else oval(p(x,y),.3,.21,i%2?'#6f8f463e':'#d0db6f34')
 }
 for(const swap of [true,false]){
  const q=(u,v,z)=>swap?p(v,u,z):p(u,v,z)
  for(let u=13.55;u<48;u+=1.7)line([q(u,13.55,.24),q(u,13.55,1.14)],.1,'#253f46')
  for(const z of [.56,1.12])line([q(13.55,13.55,z),q(48,13.55,z)],.097,'#3d5455')
 }
 if(water){
  for(let [u,v] of [[19,23],[28,17],[16,35],[34,26]]){
   const [x,y]=p(u,v)
   add(x,y,()=>{
    poly([p(u-2,v,.28),p(u+1.9,v,.28),p(u+1.52,v,.78),p(u-2.5,v,.78)],'#fff6dc')
    line([p(u,v,.72),p(u,v,5.6)],.073,'#483d31')
    poly([p(u+.13,v,5.51),p(u+1.7,v,1.08),p(u+.13,v,1.22)],'#fffbea')
    poly([p(u-.13,v,4.51),p(u-1.98,v,1.28),p(u-.13,v,1.02)],'#ee8151')
   })
  }
 }else{
  for(let n of [16.6,25,35])for(const path of [[p(14,n),p(46,n)],[p(n,14),p(n,46)]])line(path,1.5,'#ddc699')
  for(let x=15;x<39;x+=3.5)for(let y=15;y<39;y+=3.5){
   const [u,v]=p(x+rand(),y+rand())
   if(rand()<.52){
    const foliage=randomStream(rand()*4294967296)
    if(!visible(u,v))continue
    oval([u+1,v+.5,.3],2.35,1.26,'#15301a52')
    add(u,v,()=>tree(t,u,v,foliage))
   }else for(let i=0;i<30;i++)oval([u+rand()*1.5,v+rand(),.42],.16,.15,['#d64b50','#fdbb4b','#f9dbcc'][i%3])
  }
 }
}
function building(t,lot,rand){
 const {x,y,w,h,floors,H}=lot
 const {poly,cube,slab,line,grad}=t
 const roof='#c0bdb5'
 cube(x,y,.21,w,h,H,roof)
 for(let side=0;side<2;side++){
  const span=side?w:h
  const p=(u,v,z)=>side?[x+u,y+h+v,z]:[x+w+v,y+u,z]
  const rect=(l,b,r,top,color,v=0)=>poly([p(l,v,b),p(r,v,b),p(r,v,top),p(l,v,top)],color,.32)
  facade(t,lot.kind?lot:{...lot,kind:'balcony',wall:'#afa99c',accent:'#2a495a'},span,p,rect,side,rand)
 }
 slab(x+.55,y+.55,w-1.1,h-1.1,H+.235,'#878989')
 for(let a=2;a<w-2;a+=6){
  cube(x+a,y+1.6,H+.3,2.3,1.9,1,'#d9d8d3')
  t.oval([x+a+1,y+2.5,H+1.36],.6,.35,'#545c5d')
 }
}
function tree(t,x,y,rand){
 let {oval,line}=t
 line([[x,y,.3],[x,y,4.2]],.27,'#4d4034')
 for(let i=0;i<145;i++){
  const a=rand()*Math.PI*2,r=Math.sqrt(rand()),rx=r*Math.cos(a),ry=r*Math.sin(a)
  const v=1.6*Math.sqrt(1-r*r),size=.19+rand()*.41
  let light=.46+v*.24-rx*.24-ry*.14+rand()*.49
  oval([x+rx*1.32,y+ry*1.32,3.5+v+i*.003],size,size*.95,mix('#597c38',light))
  for(let n=0;n<5;n++){
   let a=n*1.255
   oval([x+rx*1.32+.19*Math.cos(a),y+ry*1.32+.22*Math.sin(a),3.62+v+i*.003],size*.39,size*.36,mix('#607d39',light*(.97+.21*Math.sin(i+n))))
  }
 }
}
function person(t,x,y,rand){
 const {line,oval}=t,h=1.55+rand()*.23,x2=x+rand()*.18-.09
 const skin=rand()>.55?'#965939':'#6e4430'
 let top=['#24496a','#616b75','#21314a','#dfb97b','#c7d5d8','#884641','#266c73','#263440'][Math.floor(rand()*8)]
 for(let s of [-1,1]){
  line([[x2,y,.98],[x+s*.10,y+s*.075,.23]],.12,'#242b36')
  line([[x2+s*.12,y,1.45],[x+s*.22,y,.96]],.085,skin)
 }
 line([[x2,y,.88],[x2,y,h-.04]],.35,top)
 oval([x2,y,h+.1],.15,.18,skin)
 oval([x2-.01,y,h+.18],.16,.14,'#292626')
}
let grainTile=null
function asphaltGrain(c){
 if(typeof document==='undefined'||typeof c.createPattern!=='function')return null
 if(!grainTile){
  const tile=document.createElement('canvas')
  tile.width=tile.height=160
  const g=tile.getContext?.('2d')
  if(!g)return null
  const r=randomStream(141)
  for(let i=0;i<900;i++){
   g.fillStyle=i%2?'#fff3da10':'#13233117'
   g.fillRect(r()*160,r()*160,r()*1.6+.4,.9)
  }
  grainTile=tile
 }
 return c.createPattern(grainTile,'repeat')
}
export function cityBackdrop(c,w,h,zoom=1,wet=false,bearings=null,foreground=null,scene=null){
 const P=camera(w,h,zoom,bearings??scene?.bearings),t=tools(c,P),{line,poly,slab,oval}=t
 // Near-side trees and lamp posts stand between the road and the camera.
 // Cache their detail at the same resolution as the ground and rear scenery.
 const frontTools=foreground?tools(foreground,P):t
 if(foreground){foreground.save();maskBuildings(foreground,buildingMasks(P,scene?.blocks),w,h)}
 const rand=randomStream(scene?.seed??141)
 const asphalt=c.createLinearGradient(0,0,0,h)
 asphalt.addColorStop(0,wet?'#3f4e5a':'#515456');asphalt.addColorStop(.59,wet?'#526675':'#68686a');asphalt.addColorStop(1,wet?'#354856':'#53575c')
 c.fillStyle=asphalt;c.fillRect(0,0,w,h)
 const grain=asphaltGrain(c)
 if(grain){c.fillStyle=grain;c.fillRect(0,0,w,h)}
 for(let d=0;d<4;d++)road(t,d)
 let things=[]
 // Avoid building detailed foliage for garden lots outside the viewport.
 const visible=(x,y)=>{
  const [u,v,k]=P([x,y,3])
  return u>=-5*k&&u<=w+5*k&&v>=-6*k&&v<=h+6*k
 }
 const add=(x,y,draw)=>things.push({depth:x+y,draw})
 for(const block of scene?.blocks??defaultBlocks){
  const {a,b,front}=block
  const p=(x,y,z=.22)=>[a*x,b*y,z]
  const shape=z=>[[9.3,roadEnd],[9.3,10.3],[9.48,9.69],[9.92,9.37],[10.32,9.3],[roadEnd,9.3],[56,56]].map(v=>p(...v,z))
  poly(shape(0),'#3b3c3b')
  poly(shape(.22),scene?.paving??'#cdcac2')
  for(let j=10.7;j<47;j+=1.45){
   line([p(9.34,j),p(35,j)],.024,'#95938e')
   line([p(j,9.34),p(j,35)],.024,'#95938e')
  }
  line([p(9.4,roadEnd),p(9.4,10.3),p(9.6,9.78),p(10.39,9.4),p(roadEnd,9.4)],.15,'#f4f1e8')
  const open=block.kind==='park'||block.kind==='water'
  if(open)outdoor(t,block,p,rand,add,visible)
  for(let i=0;i<2;i++){
   const q=(u,v,z)=>i?p(u,v,z):p(v,u,z)
   const curb=(i?b:a)>0?frontTools:t
   const ob=(u,v,fn)=>{let [x,y]=q(u,v);add(x,y,()=>fn(x,y,curb))}
   if(scene)for(let j=10.4,n=0;j<52;j+=1.25,n++)
    line([q(j,9.41),q(j+1.25,9.41)],.22,scene.curb[n%2])
   const start=14.8+rand()*4.6,spacing=block.spacing??9
   for(let j=start;j<43;j+=spacing){
    let [x,y]=q(j,10.9);slab(x-.72,y-.72,1.44,1.44,.235,'#54594c')
    oval([x+1.25,y+.55,.25],2.52,1.2,'#1f2b3855',.23)
    const foliage=randomStream(rand()*4294967296)
    if(visible(x,y))ob(j,10.9,(x,y,layer)=>(block.palms?palm:tree)(layer,x,y,foliage))
   }
   for(let j=11;j<38;j+=1.13){
    if(rand()>(block.density??.61)||Math.abs(j-start-Math.round((j-start)/spacing)*spacing)<.77)continue
    let v=10.25+rand()*2.7,[x,y]=q(j,v)
    if(j<14)v=10.7+rand()*1.5
    line([[x,y,.23],[x+1.1,y+.47,.23]],.23,'#28334455')
    ob(j,v,(x,y,layer)=>person(layer,x,y,rand))
   }
   for(let j of [14,23,31]){
    ob(j,9.86,(x,y,{line,oval})=>{
     line([[x,y,.25],[x,y,5.85]],.1,'#303940')
     line([[x,y,.25],[x,y,1.2]],.21,'#232b2f')
     let e=q(j,8.45,6.14)
     line([[x,y,5.83],q(j,9.5,6.11),e],.095,'#404a54')
     oval(e,.29,.115,'#1e2934')
    })
   }
   for(let j of [10.9,12,13,15.7,16.9,18.1]){
    ob(j,9.66,(x,y,{line,oval})=>{line([[x,y,.24],[x,y,.94]],.10,'#38434b');oval([x,y,.94],.07,.047,'#b0b3ac')})
   }
   ob(16.4,10.44,(x,y,{cube})=>cube(x-.26,y-.25,.25,.53,.55,.93,'#41657a'))
  }
  if(open)continue
  poly([p(front,front),p(front,41),[a*front+6,b*41+2,.25],[a*front+6,b*front+2,.25],[a*41+6,b*front+2,.25],p(41,front)],'#1323384e')
  add(a*front,b*front,()=>building(t,block,rand))
 }
 things.sort((a,b)=>a.depth-b.depth).forEach(o=>o.draw())
 if(foreground)foreground.restore()
 const shadeLayer=foreground||c
 const shade=shadeLayer.createRadialGradient(w*.48,h*.47,0,w*.48,h*.47,w*.58)
 shade.addColorStop(.35,'#00172800');shade.addColorStop(1,'#00172849')
 shadeLayer.fillStyle=shade;shadeLayer.fillRect(0,0,w,h)
}

function car(t,d,along,lane,v,time){
 const {P,poly,line,oval,grad}=t
 const pt=(x,y,z=0)=>local(d,along+x,lane+y,z)
 const length=sizes[v.type],L=length/2,W=v.type===1?.37:v.type===0?.91:1.12
 const bus=v.type===2,truck=v.type===3,em=v.type>=4,tall=bus||truck||em
 const color=vehiclePaint(v.id,v.type)
 const [fx,fy]=axis[d],front=fx+fy>0?1:-1,side=fy-fx>0?1:-1
 const ring=(a,b,w,z,r)=>[[a+r,-w],[b-r,-w],[b,-w+r],[b,w-r],[b-r,w],[a+r,w],[a,w-r],[a,-w+r]].map(([x,y])=>pt(x,y,z))
 function hull(base,top,col){
  const faces=side===1?[4,3,5]:[0,1,7]
  faces.push(front===1?2:6)
  for(let i of new Set(faces)){
   const j=(i+1)%8
   poly([base[i],base[j],top[j],top[i]],typeof col==='string'?mix(col,[.59,.74,.81,.6,.78,.46,.6,.89][i]):col,.28)
  }
 }
 const shadow=ring(-L-.15,L+.15,W+.15,0,.35)
 poly(shadow.map(([x,y])=>[x+.68,y+.33,0]),'#10162261')
 poly(shadow,'#090d17b8')
 const wheel=(x,y,r)=>{
  const a=pt(x,y,r)
  oval(a,r*.83,r,'#0e141a',side*.39)
  oval(a,r*.47,r*.58,'#77838a',side*.39)
  oval(a,r*.32,r*.38,'#2e3940',side*.39)
 }
 if(v.type===1){
  for(let x of [-.74,.72])wheel(x,0,.33)
  line([pt(-.79,0,.61),pt(.77,0,.68)],.46,'#162431')
  line([pt(-.49,0,.7),pt(.2,0,1.25)],.49,color)
  oval(pt(.26,0,1.44),.26,.26,'#121f2c')
  oval(pt(.26,0,1.56),.19,.16,'#445363')
  line([pt(.58,-.36,.96),pt(.58,.36,.96)],.07,'#1d2833')
  return
 }
 const belt=tall?1.22:.81
 const bottom=ring(-L,L,W,.27,.28),middle=ring(-L-.04,L+.03,W+.02,belt*.68,.24),top=ring(-L+.12,L-.13,W-.045,belt,.27)
 hull(bottom,middle,color);hull(middle,top,mix(color,1.08))
 poly(top,grad(pt(0,-W,belt),pt(0,W,belt),[mix(color,.71),mix(color,1.19),color]))
 for(let x of [-L+.79,L-.76])wheel(x,side*W,tall?.47:.34)
 const glass=grad(pt(-L,0,1),pt(L,0,1),['#152430','#405469','#152632','#467088'])
 const base=ring(-L+.27,L-(tall?.23:.89),W-.115,belt+.01,.19)
 const roofZ=bus?2.96:truck?2.7:em?2.05:1.47
 const roof=ring(-L+(tall?.32:.74),L-(tall?.38:1.52),W-(tall?.13:.22),roofZ,.17)
 hull(base,roof,truck?'#aeb1ae':glass)
 if(!truck){
  for(let s of [-1,1]){
   for(let i=0,n=bus?8:2;i<=n;i++){
    let a=-L+.49+(length-(tall?1:1.52))*i/n,b=-L+(tall?.39:.82)+(length-(tall?.91:2.43))*i/n
    line([pt(a,s*(W-.102),belt),pt(b,s*(W-(tall?.12:.21)),roofZ)],bus?.095:.078,mix(color,.79))
   }
  }
 }
 if(tall){
  const a=side*(W-.06)
  line([pt(-L+.22,a,1.49),pt(L-.22,a,1.49)],.4,bus?'#e8ddd1':truck?'#60717a':'#f04c42')
  if(truck)poly([pt(L-1.6,a,1.7),pt(L-.33,a,1.7),pt(L-.4,a,2.43),pt(L-1.6,a,2.43)],'#132731')
 }
 poly(roof,grad(roof[0],roof[4],[mix(color,1.23),bus||truck?'#edece4':mix(color,1.12),bus?'#cdd4d6':color]),.24)
 line([roof[0],roof[1]],.045,'#ffffff9e')
 if(!tall&&v.id%3!==2){
  poly([pt(-.87,-.55,roofZ+.01),pt(.15,-.55,roofZ+.01),pt(.15,.55,roofZ+.01),pt(-.87,.55,roofZ+.01)],'#273a49')
  line([pt(-.76,-.49,roofZ+.02),pt(.08,-.49,roofZ+.02)],.05,'#9db4bf')
 }
 if(!tall)oval(pt(.79,side*(W+.06),.88),.128,.075,color)
 if(bus||truck){
  for(let ix=0;ix<2;ix++){
   let x=ix*2.7-L+1
   poly([pt(x,-.62,roofZ+.06),pt(x+1.23,-.62,roofZ+.06),pt(x+1.23,.62,roofZ+.06),pt(x,.62,roofZ+.06)],'#98a5a9')
   for(let j=0;j<6;j++)line([pt(x+.15+j*.15,-.45,roofZ+.09),pt(x+.15+j*.15,.45,roofZ+.09)],.055,'#5b676f')
  }
 }
 if(em)for(let s of [-1,1])line([pt(.63,0,roofZ+.09),pt(.63,s*.79,roofZ+.09)],.25,(time%500>250)===(s>0)?'#ff262b':'#238dfb')
 for(let sign of [-1,1]){
  line([pt(front*L,.39*sign*W,.61),pt(front*(L-.03),.81*sign*W,.61)],.165,front>0?'#fffee0':v.stopped?'#ff3227':'#9e101a')
 }
 line([pt(front*(L+.01),-.35,.44),pt(front*(L+.01),.35,.44)],.12,'#202733')
 line([pt(front*(L+.018),-.165,.46),pt(front*(L+.018),.165,.46)],.09,'#ecebdd')
}
function route(t,d,color,secondary){
 const {line,poly,P,c}=t
 const at=(a,b)=>local(d,a,b,.045)
 const pts=[]
 let a=at(-12.85,secondary?4.5:1.55),b=at(secondary?-7.6:-3.2,secondary?4.5:1.55),e=at(secondary?-5.6:1.55,secondary?10.2:-9.25),m=at(secondary?-5.6:1.55,secondary?6.1:1.4)
 for(let i=0;i<=24;i++){
  let q=i/24,p=1-q
  pts.push(a.map((v,k)=>v*p**3+3*b[k]*p*p*q+3*m[k]*p*q*q+e[k]*q**3))
 }
 const arrow=(x,y,dx,dy,w)=>{
  poly([at(x,y),at(x-dx*w+dy*w*.5,y-dy*w-dx*w*.5),at(x-dx*w-dy*w*.5,y-dy*w+dx*w*.5)],color)
 }
 c.save()
 c.globalAlpha=secondary?.76:.89
 line(pts,.65,'#0e202f29');line(pts,.34,color)
 arrow(secondary?-5.6:1.55,secondary?11:-10,0,secondary?1:-1,1.48)
 if(secondary){c.restore();return}
 let start=at(-54,4.5)
 line([start,at(-14.4,4.5)],.28,color)
 arrow(-13.19,4.5,1,0,1.52)
 c.restore()
}
function light(t,d,color){
 const {line,oval}=t
 const p=(u,v,z)=>local(d,u,v,z)
 line([p(10.1,-9.78,.22),p(10.1,-9.78,4.7)],.119,'#253039')
 line([p(10.1,-9.78,4.69),p(10.1,-9.4,4.99),p(10.1,-5.8,4.99)],.095,'#243138')
 for(let v of [-8.7,-5.94]){
  line([p(10.1,v,5.08),p(10.1,v,3.67)],.53,'#14202a')
  for(let j=0;j<3;j++){
   let point=p(10.1,v,4.82-j*.43)
   if(j===color)oval(point,.31,.31,['#ff382555','#ffca1855','#24ff6755'][j])
   oval(point,.155,.153,j===color?['#ff3831','#ffca2a','#36fc7e'][j]:'#394047')
  }
 }
}
function tag(c,x,y,title,size){
 c.font='500 '+size+'px Inter, sans-serif';c.textAlign='center';c.textBaseline='middle'
 const w=c.measureText(title).width+10,h=size+6
 c.fillStyle='#081119db'
 c.beginPath()
 if(c.roundRect)c.roundRect(x-w/2,y-h/2,w,h,2.3);else c.rect(x-w/2,y-h/2,w,h)
 c.fill();c.strokeStyle='#ffffff48';c.lineWidth=.8;c.stroke()
 c.fillStyle='#f6f9fb';c.fillText(title,x,y+.5)
}
export function cityVehicles(c,w,h,zoom,sim,focus,labels,now,clock=sim.time*1000,bearings=null,foreground=null,scene=null,replayCars=null){
 const P=camera(w,h,zoom,bearings??scene?.bearings),t=tools(c,P),s=sim.signals[focus],objects=[],annotations=[]
 const color=d=>s.axis!==d%2||s.phase==='All red'?0:s.phase==='Yellow'?1:2
 const font=Math.max(10,Math.min(14,w/85))
 const masks=buildingMasks(P,scene?.blocks)
 c.save()
 maskBuildings(c,masks,w,h)
 for(let d=0;d<4;d++){
  if(labels){
   const green=['#ff594c','#ffc449','#56e578'][color(d)]
   route(t,d,green,false)
   if(w>530)route(t,d,green,true)
   let [a,b]=P(local(d,w<520?-13.4:-9.2,3.85,1.6))
   const volume=(s.passes||[]).filter(([sec,dir])=>dir===d&&sec>sim.time-60).length
   annotations.push([a,b,(s.passes||sim.time<60?volume:'–')+(w<520?'/min':' veh/min'),font])
  }
  const [x,y]=local(d,10,-9.7)
  objects.push({depth:x+y,paint:()=>light(t,d,color(d))})
 }
 for(const {v,front,d} of replayCars??vehiclePositions(sim,focus,now)){
  const pos=Math.sign(front)*(Math.min(10,Math.abs(front))*1.31+Math.max(0,Math.abs(front)-10)*.74)-sizes[v.type]/2
  const lane=laneCentre(v),[x,y]=local(d,pos,lane),[a,b,k]=P([x,y,0])
  if(a< -115||a>w+115||b< -90||b>h+120)continue
  objects.push({depth:x+y,paint:()=>car(t,d,pos,lane,v,clock)})
  if(labels&&w>600&&Math.abs(pos)>16&&a>26&&a<w-26&&b>55&&b<h-5){
   const y=b-k*(v.type===2||v.type===3?2.95:1.73)-6
   const label='ID '+v.id
   c.font='500 '+(font-1)+'px Inter, sans-serif'
   const half=c.measureText(label).width/2+7
   if(a>half&&a<w-half&&!overlapsWall(masks,a,y,half,font*.5+4)&&!annotations.some(([u,v])=>Math.abs(u-a)<half+42&&Math.abs(v-y)<22))annotations.push([a,y,label,font-1])
  }
 }
 objects.sort((a,b)=>a.depth-b.depth).forEach(o=>o.paint())
 c.restore()
 if(foreground)c.drawImage(foreground,0,0,w,h)
 for(let data of annotations)tag(c,...data)
 if(sim.cfg.weather!=='Clear'){
  c.fillStyle='#213e5e37';c.fillRect(0,0,w,h);c.beginPath()
  for(let i=0;i<(sim.cfg.weather==='Rain'?145:400);i++){
   const x=(i*173.437+clock*.105)%w,y=(i*61.83+clock*(.41+i%4*.05))%h
   c.moveTo(x,y);c.lineTo(x+2,y+9)
  }
  c.strokeStyle='#e4f3ff70';c.lineWidth=1;c.stroke()
 }
}
