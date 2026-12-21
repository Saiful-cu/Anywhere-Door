/* The Wander Door: small helpers */

const CFG=Object.assign({shareUrl:'',embeds:true,webShare:true,onlineCount:1000},window.WANDER);
const $=id=>document.getElementById(id);
const store=(k,v)=>{try{localStorage.setItem(k,typeof v==='string'?v:JSON.stringify(v))}catch(e){}};
const label=i=>placeLabel(PL[i]);
function rng(s){return()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function hourAt(tz){const d=new Intl.DateTimeFormat('en-GB',{hour:'numeric',minute:'numeric',hourCycle:'h23',timeZone:safeZone(tz)}).formatToParts(new Date());const g=k=>+d.find(x=>x.type===k).value;return g('hour')+g('minute')/60}
function dist(a,b,c,d){const r=Math.PI/180,x=Math.sin((c-a)*r/2)**2+Math.cos(a*r)*Math.cos(c*r)*Math.sin((d-b)*r/2)**2;return 12742*Math.asin(Math.sqrt(x))}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const fmtT=tz=>new Intl.DateTimeFormat('en-US',{hour:'numeric',minute:'2-digit',second:'2-digit',timeZone:safeZone(tz)}).format(new Date());
const fmtS=tz=>new Intl.DateTimeFormat('en-US',{hour:'numeric',minute:'2-digit',timeZone:safeZone(tz)}).format(new Date());
const fmtD=tz=>new Intl.DateTimeFormat('en-US',{weekday:'long',day:'numeric',month:'long',timeZone:safeZone(tz)}).format(new Date());
const esc=s=>String(s).replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`);
function announce(t){const say=$('say');say.textContent='';setTimeout(()=>{say.textContent=t},60)}
const readJSON=k=>{try{return JSON.parse(localStorage.getItem(k))}catch(e){return null}};
function openDialog(d){try{d.showModal()}catch(e){d.setAttribute('open','')}}
