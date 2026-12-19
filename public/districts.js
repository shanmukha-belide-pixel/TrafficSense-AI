// Art direction for the model, not a survey of individual parcels.
// Each four-letter plan follows profiles.places order, with one lot each
// at the rear, left, right and front of the camera, respectively.
// G glass, T teal, A arcade, R brick, B balconies, M market, S sandstone,
// P garden, W water, D pastel terraces, C white colonnade.
const plans={
 hyderabad: ['GTGP','PGTB','BMBM','MTMG','DPBC','SRCP','ASMA','MBSD','BTGP','PGDB','CWPB','RMAS'],
 bengaluru:['BPGT','DTBP','PMDP','TGBM','GGTP','BWPT','RDMG','GTWB','MRMB','PBDP','CPPR','TGPG'],
 mumbai:   ['DWDB','TGGT','BGTM','RMBP','ADRM','TWGB','PDWD','BGWP','GRTP','ARCA','BPDM','MBDP'],
 chennai:  ['MDMP','CPWD','DBPD','RPGT','SAMD','PDTC','BTBM','MWDP','PGGB','RCAP','BDMB','AMRA'],
 kolkata:  ['RRCP','PTBD','CARM','GTBT','DMBR','MRAD','RPPM','BDRP','BMTC','PCDP','RAMR','RMBD'],
 'new-delhi':['CCCP','DMMS','PGCT','BBPD','GTSB','ASRM','SPPC','PWSD','MBMD','BTPD','PDBM','CPSP']
}
const finishes={
 G:['glass','#4683ac','#143c62'],T:['glass','#57afad','#155969'],
 A:['arches','#e7c490','#973d29'],R:['arches','#ba5641','#284d41'],
 B:['balcony','#e4d9c5','#2e5769'],D:['balcony','#f1b77d','#197b83'],
 M:['market','#ffcb66','#c33036'],S:['arches','#d68a59','#8e3630'],
 C:['arches','#fff6df','#285746'],P:['park'],W:['water']
}
// Keep J06 as the starting neighbourhood in both camera modes.
export const focusFor=area=>(Number(area)+5)%12
export const areaFor=focus=>(Number(focus)+7)%12
export function sceneFor(city,area,focus,place=0){
 const plan=plans[city][area]
 let seed=2166136261
 for(const ch of [city,area,focus,place].join(':'))seed=Math.imul(seed^ch.charCodeAt(0),16777619)>>>0
 let state=seed
 const rand=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296)
 const angle=rand()*106-53
 const blocks=[[-1,-1],[-1,1],[1,-1],[1,1]].map(([a,b],i)=>{
  const style=plan[i],[kind,wall,accent]=finishes[style]
  const front=(i===3?17:13.65)+rand()*3.6
  const w=19+rand()*13,h=20+rand()*12
  const floors=i===3?1:kind==='glass'?5+Math.floor(rand()*3):kind==='market'?1+Math.floor(rand()*2):2+Math.floor(rand()*4)
  return {a,b,x:a>0?front:-front-w,y:b>0?front:-front-h,w,h,front,floors,H:3.7+floors*3.18,
   style,kind,wall,accent,palms:kind==='water'||(city==='chennai'||city==='mumbai')&&rand()<.78,
   spacing:kind==='park'?4.8:5.6+rand()*5,density:kind==='market'?.87:.36+rand()*.32}
 })
 return {seed,blocks,bearings:[0,90,180,270].map(d=>d+angle),
  curb:city==='kolkata'?['#297fc3','#f8fbff']:city==='bengaluru'||city==='new-delhi'?['#252b32','#faf7ec']:['#272c2e','#f6bb35'],
  paving:city==='new-delhi'?'#e1bc9c':city==='chennai'?'#e3cead':city==='mumbai'?'#c4c0bc':'#d0cec6'}
}
