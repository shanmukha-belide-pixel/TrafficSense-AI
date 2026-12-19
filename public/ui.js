import {icons} from './icons.js'
import {junction,key,ids} from './ai.js'
export const $=s=>document.querySelector(s),$$=s=>Array.from(document.querySelectorAll(s))
export const esc=x=>String(x).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;')
export const ic=(name,cl='')=>name?'<svg class="'+cl+'" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+icons[name]+'</svg>':''
export const btn=(a,t='',i='',cl='',tip='')=>'<button type="button" data-action="'+a+'" class="'+cl+(t?'':' icon')+'" '+(tip?'title="'+esc(tip)+'" aria-label="'+esc(tip)+'"':'')+'>'+ic(i)+t+'</button>'
export const badge=(s,c='green',dot=false)=>'<span class="badge '+c+'">'+(dot?'<i class="dot"></i>':'')+s+'</span>'
export const chip=(i,c='cyan')=>'<span class="chip '+c+'">'+ic(i)+'</span>'
export const row=(s,cl='')=>'<div class="row '+cl+'">'+s+'</div>'
export const actions=s=>'<div class="actions">'+s+'</div>'
export const stack=s=>'<div class="stack">'+s+'</div>'
export const info=s=>'<div class="info">'+s+'</div>'
export const box=(s,c='')=>'<section class="card pad '+c+'">'+s+'</section>'
export const bar=(s,right='',icon='')=>'<div class="bar">'+row(ic(icon)+'<h2>'+s+'</h2>')+right+'</div>'
export const panel=(s,body,right='',icon='',cl='')=>'<section class="card '+cl+'">'+bar(s,right,icon)+body+'</section>'
export const pad=s=>'<div class="pad stack">'+s+'</div>'
export const layout=(cl,...items)=>'<div class="'+cl+'">'+items.join('')+'</div>'
export const sel=(id,arr,v,label='')=>'<select id="'+id+'" aria-label="'+esc(label||id)+'">'+arr.map(x=>{let [k,s]=Array.isArray(x)?x:[x,x];return '<option value="'+esc(k)+'" '+(String(k)===String(v)?'selected':'')+'>'+esc(s)+'</option>'}).join('')+'</select>'
export const field=(s,v)=>'<label class="field">'+s+v+'</label>'
export const fields=(...list)=>layout('fields',...list)
export const input=(id,n,min=0,max=100,step=1)=>'<input id="'+id+'" type="number" min="'+min+'" max="'+max+'" step="'+step+'" value="'+n+'">'
export const range=(id,s,v,min=0,max=100,step=1)=>field('<span class="field-line">'+s+'<b class="cyan" id="'+id+'Out">'+v+'</b></span>','<input type="range" id="'+id+'" value="'+v+'" min="'+min+'" max="'+max+'" step="'+step+'">')
export const check=(id,s,v)=>'<label class="check"><input type="checkbox" id="'+id+'" '+(v?'checked':'')+'>'+s+'</label>'
export const nodes=ids.map(i=>[i,junction(i)])
export const roadList=g=>Object.values(g).map(e=>[key(e.i,e.j),junction(e.i)+' – '+junction(e.j)])
export const table=(heads,rows)=>'<div class="scroll"><table><thead><tr>'+heads.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table>'+(rows.length?'':pad(info('No observations yet.')) )+'</div>'
export const record=(a,b)=>'<div class="record"><span>'+a+'</span><span>'+b+'</span></div>'
export const stats=list=>'<div class="stats">'+list.map(([k,v])=>'<div class="stat"><small>'+k+'</small><b>'+v+'</b></div>').join('')+'</div>'
export const pct=(n,c='cyan')=>'<div class="progress"><div class="'+c+'" style="width:'+Math.min(100,Math.max(0,n))+'%"></div></div>'
export const live=(k,s)=>'<div data-live="'+k+'">'+s+'</div>'
export const legend=items=>'<div class="legend">'+items.map(([n,c])=>'<span><i class="'+c+'"></i>'+n+'</span>').join('')+'</div>'
export const node=(s,on=false)=>'<span class="node '+(on?'on':'')+'">'+s+'</span>'
export const steps=a=>layout('steps',...a.map((v,i)=>node(v,i===a.length-1)))
export const format=n=>n.toLocaleString('en-US',{maximumFractionDigits:1})
export const duration=s=>[Math.floor(s/3600),Math.floor(s/60)%60,Math.floor(s%60)].map(x=>String(x).padStart(2,'0')).join(':')
export const chart=id=>'<div class="chart"><canvas id="'+id+'"></canvas><div class="tip" hidden></div></div>'
export function spark(rows,color,id){
 let min=Math.min(...rows),max=Math.max(...rows),p=rows.map((n,i)=>[i*110/Math.max(1,rows.length-1),max===min?24:42-(n-min)/(max-min)*36])
 let d=p.map(([x,y],i)=>i?'L'+x.toFixed(1)+' '+y.toFixed(1):'M'+x+' '+y).join(' ')
 return '<svg class="spark '+color+'" viewBox="0 0 110 50" preserveAspectRatio="none"><defs><linearGradient id="'+id+'" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stop-color="currentColor" stop-opacity=".32"/><stop offset="100%" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs><path d="'+d+' L110 50 H0Z" fill="url(#'+id+')"/><path d="'+d+'" stroke="currentColor" fill="none" stroke-width="2.1" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>'
}
export function plot(id,rows,series,x=r=>duration(r.time).slice(3)){
 let el=$('#'+id);if(!el)return
 let tip=el.nextElementSibling,ctx=el.getContext('2d'),styles=getComputedStyle(document.body),col=k=>styles.getPropertyValue('--'+k).trim(),w=el.clientWidth,h=el.clientHeight,dpr=devicePixelRatio||1
 el.width=w*dpr;el.height=h*dpr;ctx.scale(dpr,dpr)
 ctx.font='12px Inter, sans-serif';ctx.fillStyle=col('muted')
 if(!rows.length){ctx.fillText('Waiting for measurements…',22,40);return}
 let vals=series.flatMap(([k])=>rows.map(r=>r[k])),lo=Math.min(0,Math.floor(Math.min(...vals))),hi=Math.max(1,Math.ceil(Math.max(...vals))),step=Math.max(1,Math.ceil((hi-lo)/4))
 hi=lo+4*step
 let X=i=>38+i*(w-62)/Math.max(1,rows.length-1),Y=v=>12+(hi-v)/(hi-lo)*(h-42)
 ctx.textAlign='right';ctx.textBaseline='middle'
 for(let i=0;i<5;i++){let v=lo+i*step,y=Y(v);ctx.fillText(v,30,y);ctx.beginPath();ctx.moveTo(38,y);ctx.lineTo(w-10,y);ctx.setLineDash([4,4]);ctx.strokeStyle=col('border');ctx.stroke()}
 ctx.setLineDash([]);ctx.textAlign='center'
 let count=Math.min(w<450?4:7,rows.length)
 for(let i=0;i<count;i++){let k=Math.round((rows.length-1)*i/Math.max(1,count-1));ctx.fillText(x(rows[k]),X(k),h-10)}
 for(let [k,color] of series){
 let p=new Path2D();rows.forEach((r,i)=>{let px=X(i),y=Y(r[k]);if(i){let mid=(px+X(i-1))/2;p.bezierCurveTo(mid,Y(rows[i-1][k]),mid,y,px,y)}else p.moveTo(px,y)})
 ctx.strokeStyle=col(color);ctx.lineWidth=2.3;ctx.stroke(p)
 p.lineTo(X(rows.length-1),h-30);p.lineTo(38,h-30);p.closePath()
 let g=ctx.createLinearGradient(0,0,0,h);g.addColorStop(0,col(color)+'40');g.addColorStop(1,col(color)+'00');ctx.fillStyle=g;ctx.fill(p)
 }
 el.onpointermove=e=>{let i=Math.max(0,Math.min(rows.length-1,Math.round((e.offsetX-38)/(w-62)*(rows.length-1)))),r=rows[i];tip.hidden=false;tip.innerHTML=x(r)+series.map(([k,c,s])=>'<div class="'+c+'">'+s+' '+format(r[k])+'</div>').join('');tip.style.left=Math.max(0,Math.min(w-tip.offsetWidth,X(i)+5))+'px'}
 el.onpointerleave=()=>tip.hidden=true
}
