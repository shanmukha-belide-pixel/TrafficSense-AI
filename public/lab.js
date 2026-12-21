import {algorithms,search,schedule,infer,plan,model,predict,inputs,classes,tree,game,monte,graph,junction,key,ids,rules} from './ai.js'
import {pythonState,callPythonAI} from './ai-client.js'
import {trainEpisode,defaults} from './engine.js'
import {draw} from './map.js'
import {$,esc,ic,btn,badge,row,actions,stack,info,box,bar,panel,pad,layout,sel,field,fields,input,range,check,nodes,roadList,table,record,stats,pct,legend,node,steps,format} from './ui.js'
const topics=[
 ['Uninformed search','Explore a graph without estimating the distance to the goal.','push(start)\nwhile frontier is not empty:\n  expand next vertex by search policy\n  return path if goal, else enqueue neighbors','BFS minimizes hops. Uniform cost minimizes positive travel cost.','DFS can take long detours. Depth limits can hide a path.'],
 ['Informed search','Estimate remaining cost with Manhattan grid distance times the smallest edge cost.','score = remaining estimate\nA*: add accumulated cost\nexpand the lowest score\nupdate the frontier','A* retains optimality with this lower bound.','Greedy, beam and hill climbing may miss optimal paths or fail.'],
 ['Constraint satisfaction','Backtrack over a pair of non-conflicting phase lengths. Propagate the remaining cycle budget.','for each candidate duration:\n  subtract duration from budget\n  prune if insufficient time remains\n  score complete schedules, keep best','Pruning skips infeasible assignments.','A small duration domain limits precision.'],
 ['Minimax','A signal controller maximizes utility while an opposing demand model minimizes it.','value(leaf) = utility\nMAX = max(child values)\nMIN = min(child values)','Finds the best action against an optimal opponent.','Full evaluation grows exponentially.'],
 ['Alpha-beta pruning','Use lower and upper bounds to skip branches that cannot change minimax.','update alpha at MAX\nupdate beta at MIN\nwhen alpha ≥ beta, stop exploring siblings','Returns the minimax value with fewer evaluations when ordering helps.','Poor ordering can still visit every leaf.'],
 ['Monte Carlo tree search','Select a promising branch, expand it and simulate a path to a terminal utility.','select by UCT\nexpand unvisited child\nsample a terminal state\npropagate its utility to ancestors','Balances exploration with existing values.','A small rollout budget may select a weaker action.'],
 ['Logical inference','Apply traffic rules to grounded observations, then prove a target by tracing its premises.','repeat until fixed point:\n  if premise is true, add conclusion\nprove(goal) by proving a matching premise','Every conclusion has an explicit explanation.','Only stated predicates and rules are considered.'],
 ['Knowledge graph','Traverse typed road connections from a selected intersection.','queue origin\nvisit each unseen junction\nfollow open roads until depth limit','Reveals relationships and reachable neighbors.','Reachability alone ignores travel times.'],
 ['State-space planning','Find an open route and decompose it into priority requests and guarded crossings.','find a least-time path\nfor each junction:\n  request phase after clearance\n  cross when green and release priority','Connects a destination goal to executable actions.','A closure during travel requires replanning.'],
 ['Bayesian network','Update the congestion distribution one observation at a time. Synthetic training set.','posterior = priors\nfor evidence in observations:\n  multiply by likelihood\n  normalize to sum to one','Combines uncertain observations.','The evidence variables are assumed independent given the class.'],
 ['Decision tree','Learn hold or switch labels from current simulation samples using binary Gini splits.','choose split minimizing weighted impurity\nrecurse left and right\nstop at pure leaves or maximum depth','Readable threshold rules.','An overly deep tree can overfit. Training agreement does not measure generalization.'],
 ['Reinforcement learning','Trace Q-learning at J01 in a separate 12-junction training episode.','choose by epsilon-greedy policy\napply phase safety checks\ntarget = reward + γ max Q(next)\nQ ← Q + α (target − Q)','Learns action values from feedback.','One episode is insufficient to establish a reliable policy.']
]
let mode=0,k=0,timer=null,result=null,done=false,pyTicket=0
function pythonSpec(sim){
 const p=params,g=graph()
 if(p.obstacle)g[p.obstacle].blocked=true
 const map={
  0:['search',{g,start:p.a,end:p.b,alg:p.method,limit:p.limit,width:p.width}],
  1:['search',{g,start:p.a,end:p.b,alg:p.method,limit:p.limit,width:p.width}],
  2:['schedule',{q:[p.ns,p.ew],w:[8,p.wait]}],
  3:['minimax',{leaves:p.leaves,prune:false}],
  4:['minimax',{leaves:p.leaves,prune:true}],
  5:['mcts',{leaves:p.leaves,n:p.n,seed:p.seed}],
  6:['infer',{facts:p.facts,goal:p.goal}],
  7:['knowledge',{g,origin:p.a,depth:p.depth}],
  8:['plan',{g,start:p.a,end:p.b,weather:'Clear'}],
  9:['predict',{x:p.x}],
  10:['tree',{samples:sim.samples,depth:p.depth}],
  11:['qlearn',{cfg:{...defaults,...p},seed:p.seed}]
 }
 return map[mode]
}
function syncPythonLab(sim,onUpdate){
 if(!pythonState.available||!onUpdate||!result||result.py)return
 const ticket=++pyTicket,spec=pythonSpec(sim)
 if(!spec)return
 callPythonAI(spec[0],spec[1]).then(res=>{
  if(!res||ticket!==pyTicket||!result)return
  const {ok:pyOk,backend,ms,empty,...rest}=res
  Object.assign(result,rest)
  if(mode===8&&res.actions)result.trace=res.actions
  result.py={op:spec[0],ms}
  if(result.trace?.length)k=Math.min(k,result.trace.length-1)
  onUpdate()
 })
}
let params={a:0,b:11,method:0,limit:5,width:2,obstacle:'',ns:8,ew:4,wait:24,leaves:[3,5,6,9,1,2,0,4],n:25,seed:42,facts:['Dense','Emergency'],goal:'Priority',depth:3,x:[1,1,0,0,0,1],alpha:.2,gamma:.92,epsilon:.15}
export function stopLab(){clearInterval(timer);timer=null}
function controls(){
 let p=params
 if([0,1,7,8].includes(mode))return fields(field('Origin',sel('lab-a',nodes,p.a)),mode===7?field('Hops',input('lab-depth',p.depth,1,6)):field('Destination',sel('lab-b',nodes,p.b)))+field('Obstacle',sel('lab-obstacle',[['','None'],...roadList(graph())],p.obstacle))+(mode<2?field('Algorithm',sel('lab-method',algorithms.map((a,i)=>[i,a]).filter(([i])=>mode?i>=5:i<5),p.method))+fields(field('Depth limit',input('lab-limit',p.limit,1,12)),field('Beam width',input('lab-width',p.width,1,8))):'')
 if(mode===2)return range('lab-ns','North–South queue',p.ns,0,25)+range('lab-ew','East–West queue',p.ew,0,25)+range('lab-wait','East–West wait (s)',p.wait,0,80)
 if([3,4,5].includes(mode))return fields(...p.leaves.map((n,i)=>field('Leaf '+(i+1),input('lab-leaf'+i,n,-10,10))))+(mode===5?fields(field('Rollouts',input('lab-n',p.n,1,150)),field('Seed',input('lab-seed',p.seed,1,99999))):'')
 if(mode===6)return ['Dense','Overdue','Emergency','Blocked','Conflict'].map(s=>check('lab-fact'+s,s,p.facts.includes(s))).join('')+field('Goal',sel('lab-goal',['Priority','Exclude','Hold','Preempt'],p.goal))
 if(mode===9)return fields(...inputs.map((n,i)=>field(n,sel('lab-x'+i,['Low / Medium / High','Clear / Rain','Off-peak / Peak','No / Yes','No / Yes','Low / Moderate / High'][i].split(' / ').map((s,j)=>[j,s]),p.x[i]))))
 if(mode===10)return range('lab-depth','Maximum depth',p.depth,1,6)
 return fields(...[['alpha','Learning rate'],['gamma','Discount'],['epsilon','Exploration'],['seed','Seed']].map(([s,n])=>field(n,input('lab-'+s,p[s],s==='seed'?1:0,s==='seed'?99999:1,s==='seed'?1:.01))))
}
function compute(sim){
 let p=params,g=graph(),t=performance.now(),r
 if(p.obstacle)g[p.obstacle].blocked=true
 if(mode<2)r=search(g,p.a,p.b,p.method,p.limit,p.width)
 if(mode===2)r=schedule([p.ns,p.ew],[8,p.wait])
 if(mode===3||mode===4)r=game(p.leaves,mode===4)
 if(mode===5)r={trace:monte(p.leaves,p.n,p.seed)}
 if(mode===6){
 let f=infer(p.facts,p.goal);r={trace:[...p.facts.map(x=>'Observed '+x),...f.steps,...f.proof],...f}
 }
 if(mode===7){
 let queue=[[p.a,0]],seen=new Set([p.a]),trace=[]
 while(queue.length){let [i,d]=queue.shift(),links=[]
 for(let e of Object.values(g))if(e.i===i||e.j===i){
 let n=e.i===i?e.j:e.i;links.push(junction(i)+(e.blocked?' closed to ':' connects to ')+junction(n))
 if(!e.blocked&&!seen.has(n)&&d<p.depth){queue.push([n,d+1]);seen.add(n)}
 }
 trace.push({i,links,d,frontier:queue.map(v=>v[0])})
 }r={trace}
 }
 if(mode===8){r=plan(g,p.a,p.b,'Clear');r.trace=r.actions}
 if(mode===9)r=predict(model,p.x)
 if(mode===10)r=tree(sim.samples,p.depth)
 if(mode===11)r=trainEpisode({...defaults,...p}, {},p.seed)
 r.g=g;r.ms=performance.now()-t;r.py=null;return r
}
function output(){
 let r=result,p=params,t=r.trace[k],trace=r.trace.slice(0,k+1),end=k===r.trace.length-1
 if(!t)return info('No route available. Try removing the obstacle.')
 if(mode<2)return stack(steps(trace.map(v=>junction(v.i)))+record('Frontier',t.frontier.map(junction).join(', ')||'Empty')+record('Path cost',format(t.c)+' s')+info(end?(r.p.length?'Found '+r.p.map(junction).join(' → '):'Search exhausted without a path.'):'Expanding '+junction(t.i)))
 if(mode===2)return stack(record('N–S green',(t.values[0]||'—')+' s')+pct(t.values[0]*100/34)+record('E–W green',(t.values[1]||'—')+' s')+pct((t.values[1]||0)*100/34,'purple')+info(t.msg)+table(['N–S','E–W','Decision'],trace.map(a=>[a.values[0],a.values[1]??'—',a.msg]))+(end?badge('Best schedule '+r.values.join(' / ')+' s'):'' ))
 if(mode>=3&&mode<=5){
 let vals=mode===5?t.values:Array(15).fill(null);if(mode!==5)for(let v of trace)vals[v.i]=v.value
 return stack(layout('diagram',...[0,1,2,3].map(d=>'<small>'+['MAX','MIN','MAX','Terminal utilities'][d]+'</small>'+row(Array.from({length:2**d},(_,j)=>{let i=2**d-1+j;return node(vals[i]!=null?format(vals[i]):d===3?'('+p.leaves[j]+')':'?',t.path?t.path.includes(i):t.i===i)}).join(''))))+info(t.msg)+(mode===5?record('Left / right visits',t.counts[1]+' / '+t.counts[2]):record('Evaluated leaves',trace.filter(x=>x.i>=7).length+' of 8'))+(end?info(mode===5?'Most visited action • '+(t.counts[1]>=t.counts[2]?'Left':'Right'):'Root utility '+r.result):''))
 }
 if(mode===6)return stack(steps(trace)+info('Rules • '+rules.map(a=>a.join(' ⇒ ')).join(', '))+(end?badge(p.goal+(r.ok?' proved':' unproved'),r.ok?'green':'amber'):''))
 if(mode===7)return stack(steps(trace.map(v=>junction(v.i)))+record('Hop depth',t.d)+t.links.map(info).join(''))
 if(mode===8)return stack(steps(r.p.map(junction))+record('Precondition',t.pre)+record('Action',t.action)+record('Effect',t.effect)+info('Goal • Arrive at '+junction(p.b)+' and restore normal phases.'))
 if(mode===9)return stack('<h3>'+(k?'Condition on '+inputs[k-1]:'Prior distribution')+'</h3>'+t.map((v,i)=>record(classes[i],(100*v).toFixed(2)+'%')+pct(v*100,['green','amber','red'][i])).join(''))
 if(mode===10)return stack(info('Depth-first traversal • '+r.root.n+' simulation examples')+table(['Depth','Decision','Samples','Impurity loss'],trace.map(v=>[v.depth,'　'.repeat(v.depth)+(v.j==null?v.label?'Switch':'Hold':['Current queue','Other queue','Wait','Phase age'][v.j]+' ≤ '+v.v),v.n,format(v.loss)])))
 return stack(steps([t.k,t.a?'Switch':'Hold',t.ns])+record('Policy',t.explore?'Explore':'Exploit')+record('Safety',t.invalid?'Denied by controller':'Eligible for arbitration')+record('Reward',t.r.toFixed(3))+record('Q before',t.before.toFixed(3))+record('Target',t.target.toFixed(3))+record('Q after',t.after.toFixed(3))+table(['Step','Action','Reward','New value'],trace.map((v,i)=>[i+1,v.a?'Switch':'Hold',v.r.toFixed(2),v.after.toFixed(2)])))
}
export function lab(sim,onUpdate){
 result??=compute(sim)
 syncPythonLab(sim,onUpdate)
 let [name,desc,code,pro,con]=topics[mode],r=result
 const runtimeBadge=r.py?badge('Python '+esc(pythonState.version)+' · '+r.py.ms.toFixed(2)+' ms','green',true):pythonState.available?badge('Python backend','cyan'):''
 return '<div class="title">'+(runtimeBadge?row('<h1>AI Algorithm Lab</h1>'+runtimeBadge):'<h1>AI Algorithm Lab</h1>')+sel('lab-topic',topics.map((a,i)=>[i,a[0]]),mode)+'</div>'+layout('split',panel(name,pad(info(desc)+actions(btn('labPlay',timer?'Pause':'Run',timer?'Pause':'Play','primary')+btn('labNext','Step','StepForward')+btn('labReset','Reset','RotateCcw')+btn('labReplay','Replay','RefreshCw'))+record('Step '+Math.min(k+1,r.trace.length)+' of '+r.trace.length,(r.py?r.py.ms:r.ms).toFixed(3)+' ms')+pct((k+1)*100/(r.trace.length||1))+([0,1,7,8].includes(mode)?'<div class="mapbox"><canvas id="labMap" aria-label="Search graph"></canvas></div>'+legend([['Explored','purple'],['Frontier','amber'],['Path','cyan']]):'')+output())),stack(panel('Experiment inputs',pad(controls()))+panel('Pseudocode',pad('<pre class="code">'+code+'</pre><h3>Advantages</h3>'+info(pro)+'<h3>Limitations</h3>'+info(con)))))
}
export function labDraw(){
 if(!$('#labMap')||!result)return
 let t=result.trace[k]
 draw($('#labMap'),{g:result.g,all:Object.values(result.g).map(e=>({...e,road:e})),signals:ids.map(()=>({})),inbound:ids.map(()=>[])},{route:true,start:params.a,end:mode===7?-1:params.b,path:mode===8?result.p.slice(0,Math.floor(k/2)+1):t?.p||[],frontier:t?.frontier||[],explored:result.trace.slice(0,k+1).map(v=>v.i)})
}
export function labAction(a,sim,render){
 let running=timer;stopLab()
 if(a==='labReset'){k=0;result=compute(sim)}
 if(a==='labNext')k=(k+1)%(result.trace.length||1)
 if(a==='labReplay'||a==='labPlay'&&!running){
 if(a==='labReplay'||k>=result.trace.length-1)k=0
 if(result.trace.length>1)timer=setInterval(()=>{k++;if(k>=result.trace.length-1)stopLab();render()},650)
 }
 render()
}
export function labChange(el,sim,render){
 stopLab();let name=el.id.slice(4),v=el.value,n=+v;k=0
 if(el.type==='number'&&!el.validity.valid||el.type==='number'&&!v){render();return}
 if(name==='topic'){mode=n;params.method=mode===1?6:0}
 else if(name.startsWith('fact'))params.facts=el.checked?[...params.facts,name.slice(4)]:params.facts.filter(v=>v!==name.slice(4))
 else if(name.startsWith('leaf'))params.leaves[+name.slice(4)]=n
 else if(name.startsWith('x'))params.x[+name.slice(1)]=n
 else params[name]=['goal','obstacle'].includes(name)?v:n
 result=compute(sim);render()
}
