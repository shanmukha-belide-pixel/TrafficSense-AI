// Bounding boxes include the metropolitan fringe. They are for fitting the screen,
// not for identifying administrative jurisdiction or attributing traffic measurements.
export const extent={
 "hyderabad":{"metro":[17.1,78.13,17.7,78.81],"state":[15.75,77.1,20.05,81.5],
 "places":[["Hyderabad",17.385,78.487],["Warangal",17.969,79.594],["Nizamabad",18.673,78.094],["Karimnagar",18.438,79.128],["Khammam",17.248,80.151],["Adilabad",19.667,78.53],["Mahbubnagar",16.749,78.003],["Nalgonda",17.057,79.269],["Mancherial",18.87,79.44],["Bhadrachalam",17.67,80.89]]},
 "bengaluru":{"metro":[12.7,77.33,13.26,77.92],"state":[11.4,73.9,18.65,78.75],
 "places":[["Bengaluru",12.972,77.595],["Mysuru",12.296,76.64],["Mangaluru",12.91,74.856],["Hubballi",15.365,75.125],["Belagavi",15.849,74.497],["Kalaburagi",17.33,76.834],["Ballari",15.139,76.921],["Vijayapura",16.83,75.71],["Shivamogga",13.93,75.57],["Raichur",16.21,77.35],["Hassan",13.01,76.1]]},
 "mumbai":{"metro":[18.86,72.73,19.35,73.16],"state":[15.55,72.5,22.1,81.1],
 "places":[["Mumbai",19.076,72.8777],["Pune",18.5204,73.8567],["Nagpur",21.1458,79.0882],["Thane",19.2183,72.9781],["Nashik",19.9975,73.7898],["Kolhapur",16.705,74.2433],["Solapur",17.6599,75.9064],["Amravati",20.932,77.7523],["Navi Mumbai",19.033,73.03],["Ratnagiri",16.994,73.3]]},
 "chennai":{"metro":[12.78,79.98,13.26,80.36],"state":[7.93,76.15,13.6,80.4],
 "places":[["Chennai",13.0827,80.2707],["Coimbatore",11.0168,76.9558],["Madurai",9.9252,78.1198],["Vellore",12.9165,79.1325],["Salem",11.6643,78.146],["Tiruchirappalli",10.7905,78.7047],["Thanjavur",10.787,79.1378],["Tirunelveli",8.7139,77.7567],["Erode",11.341,77.7172],["Kanyakumari",8.09,77.54]]},
 "kolkata":{"metro":[22.35,88.13,22.86,88.59],"state":[21.4,85.7,27.3,90],
 "places":[["Kolkata",22.5726,88.3639],["Howrah",22.5958,88.2636],["Siliguri",26.7271,88.3953],["Durgapur",23.52,87.312],["Asansol",23.6889,86.9661],["Kharagpur",22.346,87.232],["Darjeeling",27.04,88.263],["Bardhaman",23.233,87.863],["Malda",25.01,88.14],["Haldia",22.066,88.069]]},
 "new-delhi":{"metro":[28.46,77.01,28.74,77.34],"state":[28.395,76.83,28.9,77.37],
 "places":[["New Delhi",28.6139,77.209],["Narela",28.853,77.092],["Najafgarh",28.61,76.98],["Shahdara",28.673,77.29],["Mehrauli",28.52,77.18],["Bawana",28.798,77.035],["Pitampura",28.698,77.139],["Badarpur",28.495,77.303],["Vasant Kunj",28.52,77.16],["Mayur Vihar",28.61,77.295]]}
}
export function project(lat,lon,z){
 let size=256*2**z
 return [size*(lon+180)/360,size*(1-Math.asinh(Math.tan(Math.max(-85,Math.min(85,lat))*Math.PI/180))/Math.PI)/2]
}
export function inverse(x,y,z){
 let size=256*2**z
 return [Math.atan(Math.sinh(Math.PI*(1-2*y/size)))*180/Math.PI,x*360/size-180]
}
export function regionView(id,region,w,h,max=17){
 const [south,west,north,east]=extent[id][region]
 let [x,y]=project(north,west,0),[u,v]=project(south,east,0)
 let pad=Math.min(w,h)*.055
 let z=Math.max(3,Math.min(max,Math.floor(Math.log2(Math.min((w-pad*2)/(u-x),(h-pad*2)/(v-y))))))
 const [lat,lng]=inverse((x+u)/2,(y+v)/2,0)
 return {lat,lng,z}
}
export function feedURL({lat,lng,z}){
 return 'https://embed.waze.com/iframe?zoom='+z+'&lat='+lat.toFixed(5)+'&lon='+lng.toFixed(5)
}
export function googleURL({lat,lng,z},sat=false){
 return 'https://www.google.com/maps/@?api=1&map_action=map&center='+lat.toFixed(5)+'%2C'+lng.toFixed(5)+'&zoom='+z+(sat?'&basemap=satellite':'&layer=traffic')
}
export function imageDay(age=1){return new Date(Date.now()-age*86400000).toISOString().slice(0,10)}
export function validImageDate(day){
 return /^\d{4}-\d\d-\d\d$/.test(day)&&day>='2015-01-01'&&day<=imageDay(0)&&
  Number.isFinite(Date.parse(day))&&new Date(day).toISOString().slice(0,10)===day
}
// WMS uses west, south, east, north in EPSG:3857 metres. EOX WMTS uses row before column.
export function imageryURL(source,day,z,x,y){
 if(!Number.isInteger(z)||z<3||z>14||![x,y].every(n=>Number.isInteger(n)&&n>=0&&n<2**z))return null
 if(source==='S2')return 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2025_3857/default/g/'+z+'/'+y+'/'+x+'.jpg'
 if(!['VIIRS_SNPP','MODIS_Terra'].includes(source)||z>9||!validImageDate(day))return null
 const m=20037508.342789244,size=2*m/2**z
 const bbox=[x*size-m,m-(y+1)*size,(x+1)*size-m,m-y*size].map(n=>n.toFixed(3)).join(',')
 return 'https://gibs.earthdata.nasa.gov/wms/epsg3857/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&LAYERS='+source+'_CorrectedReflectance_TrueColor&STYLES=&CRS=EPSG:3857&BBOX='+bbox+'&WIDTH=256&HEIGHT=256&FORMAT=image/jpeg&TIME='+day
}
