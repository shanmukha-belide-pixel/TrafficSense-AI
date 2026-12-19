export const sum=a=>a.reduce((s,x)=>s+x,0), avg=a=>sum(a)/(a.length||1),clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
export function random(seed){let x=seed>>>0;const next=()=>((x=Math.imul(1664525,x)+1013904223>>>0)/4294967296);next.state=()=>x;return next}
export const points=[[71,108],[253,62],[458,89],[680,49],[107,250],[290,201],[486,231],[701,184],[153,395],[335,341],[513,377],[744,319]]
export const ids=points.map((_,i)=>i),junction=i=>'J'+(i+1).toString().padStart(2,'0'),key=(i,j)=>[Math.min(i,j),Math.max(i,j)].join('-')
export const neighbor=(i,d)=>[i>=4?i-4:-1,i%4<3?i+1:-1,i<8?i+4:-1,i%4?i-1:-1][d]
export const direction=(i,j)=>[0,1,2,3].find(d=>neighbor(i,d)===j)
export function graph(){const g={};for(let i of ids)for(let d of [1,2]){
 let j=neighbor(i,d);if(j<0)continue
 let length=Math.round(Math.hypot(...points[i].map((v,k)=>v-points[j][k]))*1.2)
 g[key(i,j)]={i,j,length,load:0,extra:0,blocked:false,accident:false}
}return g}
export const blocked=e=>!!(e?.blocked||e?.accident)
export const load=e=>clamp(e.load+e.extra,0,100)
export const cost=(e,weather='Clear')=>e.length/12*(1+load(e)/52)*(weather==='Clear'?1:1.45)
export const algorithms=['Breadth-first','Depth-first','Uniform cost','Depth-limited','Iterative deepening','Greedy best-first','A*','Hill climbing','Beam search']
export function search(g,start,end,alg=6,limit=5,width=2,weather='Clear'){
 const t=performance.now(),trace=[],edges=Object.values(g),min=Math.min(...edges.map(e=>cost(e,weather)))
 const h=n=>(Math.abs(n%4-end%4)+Math.abs((n>>2)-(end>>2)))*min
 const score=x=>alg===2?x.c:alg===6?x.c+h(x.i):h(x.i)
 function visit(depth){
 let open=[{i:start,p:[start],c:0,l:0}],seen=new Map(),next=[]
 while(open.length){
 if([2,5,6,7].includes(alg))open.sort((a,b)=>score(a)-score(b))
 let cur=open.shift(),{i,p,c,l}=cur
 if(seen.get(i)<=([3,4].includes(alg)?p.length:c)&&alg!==1)continue
 if(alg===1&&seen.has(i))continue
 seen.set(i,[3,4].includes(alg)?p.length:c)
 let children=[]
 if(i!==end&&p.length<=depth)for(let e of edges){
 if(blocked(e)||!(e.i===i||e.j===i))continue
 let n=e.i===i?e.j:e.i
 if(p.includes(n))continue
 let nc=c+cost(e,weather)
 if(seen.has(n)&&(![3,4].includes(alg)?seen.get(n)<=nc:seen.get(n)<=p.length+1))continue
 children.push({i:n,p:[...p,n],c:nc,l:l+e.length})
 }
 if([1,3,4].includes(alg))open.unshift(...children)
 else if(alg===7)open=children.filter(x=>h(x.i)<h(i)).sort((a,b)=>score(a)-score(b)).slice(0,1)
 else if(alg===8){next.push(...children);if(!open.length){open=next.sort((a,b)=>score(a)-score(b)).filter((v,k,s)=>s.findIndex(x=>x.i===v.i)===k).slice(0,width);next=[]}}
 else open.push(...children)
 trace.push({i,p,c,depth,frontier:[...new Set([...open,...next].map(x=>x.i))]})
 if(i===end)return cur
 }
 }
 let r;if(alg===4){for(let d=0;d<=limit&&!r;d++)r=visit(d)}else r=visit(alg===3?limit:Infinity)
 return {alg,...(r||{p:[],l:0,c:0}),trace,ms:performance.now()-t}
}
export function plan(g,start,end,weather){
 const r=search(g,start,end,6,12,2,weather)
 r.actions=r.p.flatMap((i,k)=>[
 {i,pre:'Approach detected',action:'Request priority at '+junction(i),effect:'Reserve phase after clearance'},
 {i,pre:'Green granted and exit free',action:k===r.p.length-1?'Arrive at '+junction(i):'Proceed to '+junction(r.p[k+1]),effect:'Release '+junction(i)+' to normal control'}])
 return r
}
// Binary phase domains. Propagate non-overlap, then optimize the remaining assignments.
export function schedule(q,w,priority=-1,min=6,max=28){
 let best,trace=[],scores=q.map((n,i)=>n*2+Math.min(90,w[i])*.45+(priority===i?100:0))
 const domain=[min,Math.round((max+min)/2),max],budget=min+max
 function backtrack(values){
 if(values.length===2){
 let u=sum(values.map((s,i)=>Math.min(q[i],s/1.25)*3+scores[i]*Math.sqrt(s)-.25*s))
 trace.push({values,u,msg:'Utility '+u.toFixed(1)})
 if(!best||u>best.u)best={values,u}
 return
 }
 for(let v of domain){
 let candidate=[...values,v],remaining=budget-sum(candidate)
 if(remaining<(1-values.length)*min){trace.push({values:candidate,msg:'Pruned by cycle budget'});continue}
 trace.push({values:candidate,msg:'Assign '+v+' s • '+remaining+' s left'})
 backtrack(candidate)
 }}
 backtrack([]);return {...best,trace,scores}
}
export const rules=[['Dense','Priority'],['Overdue','Priority'],['Emergency','Preempt'],['Preempt','Priority'],['Blocked','Exclude'],['Conflict','Hold']]
export function infer(input,goal='Priority',ruleSet=rules){
 let facts=new Set(input),steps=[],proof=[]
 let changed=true
 while(changed){changed=false;for(let [p,c] of ruleSet)if(facts.has(p)&&!facts.has(c)){steps.push(p+' ⇒ '+c);facts.add(c);changed=true}}
 // Only the current proof path is active. A cycle cannot rule out other proofs.
 const visited=new Set()
 function prove(g){
  proof.push('Check '+g)
  if(input.includes(g)){proof.push(g+' observed');return true}
  if(visited.has(g)){proof.push('Skip cycle at '+g);return false}
  visited.add(g)
  const proved=ruleSet.some(([premise,conclusion])=>conclusion===g&&prove(premise))
  visited.delete(g)
  return proved
 }
 const ok=prove(goal);proof.push(goal+(ok?' proved':' unproved'));return {facts:[...facts],steps,proof,ok}
}
export const inputs=['Density','Weather','Period','Collision','Closure','Previous congestion'],classes=['Low','Moderate','High']
export const level=n=>n<23?0:n<50?1:2
// Naive Bayes network with a congestion class parent and discrete evidence nodes.
export function fitBayes(samples){
 const sizes=[3,2,2,2,2,3]
 return classes.map((_,c)=>{
 let rows=samples.filter(s=>s.y===c)
 return {prior:(rows.length+1)/(samples.length+3),table:sizes.map((n,j)=>Array.from({length:n},(_,k)=>(1+rows.filter(r=>r.x[j]===k).length)/(rows.length+n)))}
 })
}
export function predict(model,x){
 let scores=model.map(m=>m.prior),trace=[scores.slice()]
 x.forEach((v,j)=>{scores=scores.map((s,c)=>s*model[c].table[j][v]);trace.push(scores.map(v=>v/sum(scores)))})
 let p=trace.at(-1);return {p,trace,choice:p.indexOf(Math.max(...p))}
}
export function synthetic(seed=71,n=1500){
 const rng=random(seed),bit=p=>+(rng()<p)
 return Array.from({length:n},()=>{let x=[Math.floor(rng()*3),bit(.24),bit(.38),bit(.13),bit(.16),Math.floor(rng()*3)]
 return {x,y:level(-8+11*x[0]+7*x[1]+9*x[2]+16*x[3]+12*x[4]+12*x[5]+24*(rng()-.5))}})
}
export const model=fitBayes(synthetic())
export function tree(rows,max=3){
 const trace=[]
 function grow(set,depth){
 let count=sum(set.map(s=>s.y)),label=+(count>set.length/2),loss=a=>{let c=sum(a.map(s=>s.y));return a.length?2*c*(1-c/a.length):0}
 let node={n:set.length,label},best=loss(set)
 if(depth<max&&best)for(let j=0;j<set[0].x.length;j++)for(let v of new Set(set.map(s=>s.x[j]))){
 let a=set.filter(s=>s.x[j]<=v),b=set.filter(s=>s.x[j]>v),score=loss(a)+loss(b)
 if(a.length&&b.length&&score<best-1e-6){best=score;Object.assign(node,{j,v,a,b})}
 }
 trace.push({depth,n:node.n,label,j:node.j,v:node.v,loss:best})
 if(node.a){node.a=grow(node.a,depth+1);node.b=grow(node.b,depth+1)}
 return node
 }
 return {root:grow(rows,0),trace}
}
export function classify(node,x){while(node.a)node=x[node.j]<=node.v?node.a:node.b;return node.label}
export const state=(q,w,axis)=>[...q.map(v=>v<2?0:v<6?1:2),axis,...w.map(v=>+(v>15))].join('·')
export function update(Q,s,a,r,ns,alpha,gamma){
 let row=Q[s]??=[0,0],before=row[a],target=r+gamma*Math.max(...(Q[ns]||[0,0]))
 row[a]+=alpha*(target-before);return {before,target,after:row[a]}
}
export function game(leaves,prune){
 let trace=[],visited=0
 function play(i,d,a,b){
 if(d===3){visited++;trace.push({i,value:leaves[i-7],msg:'Evaluate leaf'});return leaves[i-7]}
 let max=d%2===0,v=max?-Infinity:Infinity
 for(let k of [1,2]){
 let r=play(i*2+k,d+1,a,b)
 v=max?Math.max(r,v):Math.min(r,v);if(max)a=Math.max(a,v);else b=Math.min(b,v)
 let cut=prune&&a>=b&&k===1
 trace.push({i,value:v,msg:(max?'MAX':'MIN')+' • α '+a+' • β '+b+(cut?' • Prune remaining branch':'')})
 if(cut)break
 }return v
 }let result=play(0,0,-Infinity,Infinity);return {result,visited,trace}
}
export function monte(leaves,n,seed){
 let rng=random(seed),counts=Array(15).fill(0),pay=counts.slice(),trace=[]
 for(let t=1;t<=n;t++){
 let i=0,path=[0]
 while(i<7){let a=i*2+1,b=a+1,sign=i===1||i===2?-1:1
 const u=j=>counts[j]?sign*pay[j]/counts[j]+Math.sqrt(2*Math.log(1+counts[i])/counts[j]):Infinity
 i=u(a)===u(b)?(rng()<.5?a:b):u(a)>u(b)?a:b;path.push(i)
 if(!counts[i]){while(i<7){i=i*2+1+ +(rng()<.5);path.push(i)}break}
 }
 for(let j of path){counts[j]++;pay[j]+=leaves[i-7]/10}
 trace.push({path,counts:counts.slice(),values:pay.map((p,k)=>counts[k]?10*p/counts[k]:null),msg:'Rollout '+t+' • return '+leaves[i-7]})
 }return trace
}
