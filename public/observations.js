// METARs are point observations. A report is never promoted to a citywide measurement.
export const stations={hyderabad:['VOHS','VOHY'],bengaluru:['VOBL','VOBG'],mumbai:['VABB'],chennai:['VOMM'],kolkata:['VECC'],'new-delhi':['VIDP']}
export function stationURL(id){
 return 'https://aviationweather.gov/api/data/metar?ids='+stations[id].join('%2C')+'&format=json&hours=3'
}
export function normaliseReports(rows,id,now){
 if(!Array.isArray(rows))return []
 const result=[]
 for(let code of stations[id]){
  const r=rows.filter(r=>r.icaoId===code&&typeof r.rawOb==='string'&&r.rawOb.includes(code)&&Number.isInteger(r.obsTime)&&now-r.obsTime<5400&&now-r.obsTime>=-300).sort((a,b)=>b.obsTime-a.obsTime)[0]
  if(!r)continue
  result.push({code,measured:r.obsTime,temperature:Number.isFinite(r.temp)?r.temp:null,wind:Number.isFinite(r.wspd)?r.wspd:null,visibility:r.visib??null,raw:r.rawOb.slice(0,550),weather:typeof r.wxString==='string'?r.wxString:null})
 }
 return result
}

// NOAA's individual text files provide a second path if the JSON service is down.
// Keep the original observation and decode only unambiguous METAR fields.
export function stationTextURL(code){
 return 'https://tgftp.nws.noaa.gov/data/observations/metar/stations/'+code+'.TXT'
}
export function readStationText(text,code,now){
 const [header,line]=text.trim().split(/\r?\n/)
 const date=header?.match(/^(\d{4})\/(\d{2})\/(\d{2}) (\d{2}):(\d{2})$/)
 const obs=line?.match(/^(?:(?:METAR|SPECI) )?([A-Z]{4}) (\d{2})(\d{2})(\d{2})Z\s/)
 if(!date||!obs||obs[1]!==code||line.length>550||/\bNIL\b/.test(line))return null
 if(date.slice(3).join('')!==obs.slice(2).join(''))return null
 const stamp=date[1]+'-'+date[2]+'-'+date[3]+'T'+date[4]+':'+date[5]+':00Z'
 const measured=Date.parse(stamp)/1000
 if(!Number.isFinite(measured)||new Date(measured*1000).toISOString().slice(0,16)!==stamp.slice(0,16)||now-measured>=5400||now-measured< -300)return null
 const body=line.split(/\s(?:TEMPO|BECMG|RMK|NOSIG)\b/)[0]
 const temp=body.match(/\s(M?\d{2})\/(?:M?\d{2}|\/\/)(?=\s|$)/)
 const wind=body.match(/\s(?:\d{3}|VRB)(\d{2,3})(?:G\d{2,3})?KT(?=\s|$)/)
 return {code,measured,temperature:temp?Number(temp[1].replace('M','-')):null,wind:wind?Number(wind[1]):null,visibility:null,weather:null,raw:line}
}
