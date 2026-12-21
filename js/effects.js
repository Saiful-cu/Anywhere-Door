/* The Wander Door: pop-up messages and confetti */
const toasts=$('toasts');
// act = {label, act}: a button on the toast (like Undo), which keeps the toast up longer
function toast(t,sub='',kind='',act=null){
  // at most 3 at once: stamp and badge pop-ups give way before notes and Undo offers
  while(toasts.children.length>=3)(toasts.querySelector('.toast:not(.keep)')||toasts.firstElementChild).remove();
  const keep=act||kind==='note',d=document.createElement('div'),life=act?8000:keep?6000:3800;d.className='toast'+(kind?' t-'+kind:'')+(keep?' keep':'');d.innerHTML=`<b>${esc(t)}</b>${sub?`<span>${esc(sub)}</span>`:''}`;
  if(act){const b=document.createElement('button');b.className='ghost sm';b.textContent=act.label;b.addEventListener('click',()=>{d.remove();act.act()},{once:true});d.append(b)}
  toasts.append(d);setTimeout(()=>d.classList.add('out'),life);setTimeout(()=>d.remove(),life+500);
}
function confetti(n=120){
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const c=document.createElement('canvas');c.className='confetti';document.body.append(c);
  const x=c.getContext('2d'),W=c.width=innerWidth,H=c.height=innerHeight,cols=['#B8913A','#B23A32','#3F7D6E','#1F2A44','#E9E4D4'];
  const ps=Array.from({length:n},()=>({x:W/2+(Math.random()-.5)*W*.4,y:H*.4,vx:(Math.random()-.5)*16,vy:-Math.random()*15-4,r:Math.random()*6.3,s:6+Math.random()*7,c:cols[Math.random()*cols.length|0]}));
  let f=0;(function tick(){x.clearRect(0,0,W,H);ps.forEach(p=>{p.vy+=.35;p.vx*=.99;p.x+=p.vx;p.y+=p.vy;p.r+=.2;x.save();x.translate(p.x,p.y);x.rotate(p.r);x.fillStyle=p.c;x.fillRect(-p.s/2,-p.s/4,p.s,p.s/2);x.restore()});if(++f<160)requestAnimationFrame(tick);else c.remove()})();
}
