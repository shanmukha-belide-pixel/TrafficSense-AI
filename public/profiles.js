// TomTom Traffic Index 2025, city area. Evening series is the weekday mean for 10 km at 18:00.
export const profiles={
 "hyderabad":{"name":"Hyderabad","state":"Telangana","lat":17.435,"lng":78.415,"delay":55.5,"seconds":1957,"speed":16.1,"am":66.4,"pm":85.7,"amTime":2093,"pmTime":2368,"evening":[40,39,39,40,40,42,35],
 "places":[["HITEC City",17.4435,78.3772],["Gachibowli",17.4401,78.3489],["Kukatpally",17.4849,78.4138],["Ameerpet",17.4375,78.4483],["Banjara Hills",17.4156,78.4347],["Secunderabad",17.4344,78.5013],["Charminar",17.3616,78.4747],["Mehdipatnam",17.3958,78.4284],["Kondapur",17.4698,78.3574],["Jubilee Hills",17.4326,78.4071],["Tank Bund",17.4234,78.4861],["Abids",17.3896,78.4769]],"code":"HYD"},
 "bengaluru":{"name":"Bengaluru","state":"Karnataka","lat":12.962,"lng":77.634,"delay":74.4,"seconds":2169,"speed":13.9,"am":94.2,"pm":115.2,"amTime":2466,"pmTime":2727,"evening":[45,44,46,46,47,45,37],
 "places":[["Silk Board",12.9176,77.6228],["Koramangala",12.9352,77.6245],["Indiranagar",12.9784,77.6408],["Marathahalli",12.9569,77.7011],["Whitefield",12.9698,77.75],["Hebbal",13.0354,77.5988],["MG Road",12.9756,77.6068],["Bellandur",12.9255,77.6763],["Majestic",12.9767,77.5713],["Jayanagar",12.925,77.5938],["Cubbon Park",12.9762,77.5929],["Electronic City",12.8452,77.6602]],"code":"BLR"},
 "mumbai":{"code":"BOM","name":"Mumbai","state":"Maharashtra","lat":19.076,"lng":72.8777,"delay":63.2,"seconds":1731,"speed":17.6,"am":82.7,"pm":102.7,"amTime":1946,"pmTime":2130,
 "places":[["Marine Drive",18.9441,72.8236],["Bandra Kurla Complex",19.066,72.869],["Andheri East",19.1155,72.8727],["Dadar",19.0178,72.8478],["Colaba",18.915,72.8258],["Worli",19.0175,72.8173],["Juhu",19.107,72.826],["Powai",19.1176,72.906],["Lower Parel",18.9945,72.8305],["Fort",18.9322,72.8357],["Borivali",19.2307,72.8567],["Chembur",19.0522,72.9005]]},
 "chennai":{"code":"MAA","name":"Chennai","state":"Tamil Nadu","lat":13.0827,"lng":80.2707,"delay":58.6,"seconds":1875,"speed":16,"am":69.4,"pm":100.9,"amTime":2034,"pmTime":2466,
 "places":[["T. Nagar",13.0418,80.2341],["Marina Beach",13.05,80.2789],["Anna Nagar",13.085,80.21],["Guindy",13.0067,80.2206],["Mylapore",13.0337,80.2687],["Adyar",13.0063,80.2574],["Velachery",12.9815,80.218],["Besant Nagar",13.0003,80.2667],["Sholinganallur",12.901,80.2279],["Egmore",13.0732,80.2609],["Porur",13.0356,80.1582],["George Town",13.0928,80.2851]]},
 "kolkata":{"code":"CCU","name":"Kolkata","state":"West Bengal","lat":22.5726,"lng":88.3639,"delay":58.9,"seconds":2118,"speed":14.3,"am":77.8,"pm":96.5,"amTime":2368,"pmTime":2667,
 "places":[["Park Street",22.5532,88.3529],["Salt Lake",22.5867,88.4171],["Esplanade",22.5645,88.3506],["New Town",22.5752,88.4795],["Gariahat",22.5197,88.365],["Shyambazar",22.6014,88.3739],["Maidan",22.5484,88.3421],["Ballygunge",22.528,88.365],["Dum Dum",22.62,88.411],["Alipore",22.5339,88.3323],["College Street",22.5756,88.3629],["Sealdah",22.5664,88.37]]},
 "new-delhi":{"code":"DEL","name":"New Delhi","state":"Delhi NCT","lat":28.6139,"lng":77.209,"delay":60.2,"seconds":1440,"speed":20.8,"am":71.7,"pm":107.4,"amTime":1558,"pmTime":1905,
 "places":[["Connaught Place",28.6315,77.2167],["Karol Bagh",28.6514,77.19],["Saket",28.5245,77.2066],["Dwarka",28.5921,77.046],["Nehru Place",28.5492,77.2509],["Chandni Chowk",28.6562,77.2302],["Lodhi Road",28.59,77.226],["Hauz Khas",28.5494,77.2001],["Lajpat Nagar",28.57,77.243],["Rohini",28.7042,77.1025],["Janakpuri",28.6219,77.0878],["India Gate",28.6129,77.2295]]}
}
export const weatherURL=p=>'https://api.open-meteo.com/v1/forecast?latitude='+p.lat+'&longitude='+p.lng+'&current=temperature_2m,precipitation&timeformat=unixtime&timezone=Asia%2FKolkata'
export function reading(data,now){
 const c=data?.current
 if(!c||!Number.isFinite(c.precipitation)||c.precipitation<0||!Number.isFinite(c.temperature_2m)||!Number.isInteger(c.time)||Math.abs(now-c.time)>5400||c.interval!==900)return null
 return {measured:c.time,rainfall:c.precipitation,temperature:c.temperature_2m}
}
export function cityConfig(city,mode,base){
 const p=profiles[city],rain=mode==='rain',wet=mode==='wet',peak=mode==='peak'
 // Illustrative demand, scaled by historical delay. These are not sensor counts.
 let factor=(1+(peak?p.pm:p.delay)/100)*(rain?1.28:wet?1.12:1)
 return {...base,preset:p.name+' · '+(rain?'Heavy rain':wet?'Light rain':peak?'Evening rush':'Daily traffic'),weather:rain?'Heavy rain':wet?'Rain':'Clear',peak,rates:[10,13,10,12].map(n=>Math.round(n*factor)),city,cityMode:mode}
}
