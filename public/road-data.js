// Only predefined city-area coordinates are sent to the open street services.
export function roadRequest(profile,kind,a,b,via=-1){
 if(!profile||!Number.isInteger(a)||!profile.places[a])throw Error('Invalid origin')
 const point=i=>profile.places[i].slice(1)
 if(kind==='junction'){
  const q='[out:json][timeout:6];way(around:520,'+point(a).join(',')+')[highway~"^(primary|secondary|tertiary|residential|unclassified|living_street)$"];out geom;'
  return 'https://overpass-api.de/api/interpreter?data='+encodeURIComponent(q)
 }
 if(kind!=='trip'||!Number.isInteger(b)||!profile.places[b]||a===b||!Number.isInteger(via)||via!==-1&&!profile.places[via])throw Error('Invalid itinerary')
 const pairs=(via===-1?[a,b]:[a,via,b]).map(i=>point(i).reverse().join(',')).join(';')
 return 'https://router.project-osrm.org/route/v1/driving/'+pairs+'?alternatives='+(via<0?'true':'false')+'&geometries=geojson&overview=full&steps=true'
}
