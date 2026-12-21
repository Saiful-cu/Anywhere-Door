/* The Wander Door: where the sun is, and what time of day that makes it */
// Where the sun really is, from latitude, longitude and the current time (accurate to well under a degree)
const RAD=Math.PI/180;
function sun(lat,lon,t=Date.now()){
  const d=t/864e5-10957.5,g=(357.529+.98560028*d)*RAD,L=(280.459+.98564736*d+1.915*Math.sin(g)+.02*Math.sin(2*g))*RAD,e=(23.439-3.6e-7*d)*RAD;
  const ra=Math.atan2(Math.cos(e)*Math.sin(L),Math.cos(L))/RAD,dec=Math.asin(Math.sin(e)*Math.sin(L))/RAD;
  const ha=(((280.46061837+360.98564736629*d+lon-ra)%360)+540)%360-180;
  const el=Math.asin(Math.sin(lat*RAD)*Math.sin(dec*RAD)+Math.cos(lat*RAD)*Math.cos(dec*RAD)*Math.cos(ha*RAD))/RAD;
  return{el,rising:ha<0,noon:90-Math.abs(lat-dec),low:Math.abs(lat+dec)-90};
}
function phase(i){
  const p=PL[i],s=sun(p.lat,p.lon),h=hourAt(p.tz);
  let key=s.el<-6?'night':s.el<0?'twilight':s.el<8?'golden':'day';
  let text=key==='night'?'night':key==='twilight'?(s.rising?'dawn':'dusk'):key==='golden'?(s.rising?'sunrise':'sunset'):(s.rising?'morning':'afternoon');
  if(s.noon<0)text=key==='night'?'polar night':'polar-night twilight';
  else if(s.low>0)text=(h>=21||h<5)?'midnight sun':'24-hour daylight';
  const sky=key==='night'?['#070b24','#1f2b5c']:key==='twilight'?['#2b3470','#c07a7a']:key==='golden'?(s.rising?['#6d8fd6','#f6a66d']:['#3b3f80','#f07a4a']):['#3f9be6','#c3e6f8'];
  return{key,text,dark:key==='night',sky};
}
