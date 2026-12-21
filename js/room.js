/* The Wander Door: the things on the wall (calendar, key rack, map, medal case, passport),
   and the game's answers to what the player does: +XP rising from the bar, a key landing on its hook, level up */
const RACK_X=[34.5,79.5,124.5];
const MEDAL_AT=[[33,38],[66,38],[99,38],[33,73],[66,73],[99,73]];
let seen=null;   // the numbers last drawn, so only what changed is animated
const still=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;

// a small number that rises from where it was earned and fades
function floatUp(text,el,kind=''){
  if(!el||still())return;
  const r=el.getBoundingClientRect();if(!r.width||r.bottom<0||r.top>innerHeight)return;
  const f=document.createElement('span');f.className='floater'+(kind?' f-'+kind:'');f.textContent=text;f.setAttribute('aria-hidden','true');
  f.style.left=(r.left+r.width/2)+'px';f.style.top=(r.top+r.height/2)+'px';
  document.body.append(f);setTimeout(()=>f.remove(),1600);
}
// a wall object gives a little jolt when something lands on it
function bump(el){if(!el||still())return;el.classList.remove('bump');void el.offsetWidth;el.classList.add('bump')}

function wallDraw(){
  if(typeof xp!=='function')return;
  const t=dayKey(),d=ensureDay(),done=G.daily&&G.daily.date===t?G.daily:null,x=xp();
  // the tear-off calendar: today's daily door
  $('calNo').textContent=dayNum(t)+1;
  $('calDone').hidden=!done;$('calSub').textContent=done?'':'today';
  $('calL').textContent=done?(done.ok?'Found it today':'Missed it today'):'Not played yet';
  $('oCal').setAttribute('aria-label',`Daily door no. ${dayNum(t)+1}: ${$('calL').textContent}`);
  // the key rack: one key on each hook, and a tag for any more
  const n=Math.min(3,G.keys),grew=seen&&G.keys>seen.keys;
  $('rack').innerHTML=RACK_X.slice(0,n).map((kx,k)=>`<g class="hkey${grew&&k===n-1?' swing':''}" style="transform-origin:${kx}px 55px"><circle cx="${kx}" cy="62" r="7"/><path d="M${kx} 69v34M${kx} 95h7M${kx} 101h5"/></g>`).join('')
    +(G.keys>3?`<text class="more" x="146" y="74">+${G.keys-3}</text>`:'');
  $('rackN').textContent=G.keys;
  $('rackL').textContent=`${d.done.length} of 3 quests today`;
  $('oKeys').setAttribute('aria-label',`Keys: ${G.keys}. ${d.done.length} of 3 quests done today`);
  // the medal case: filled as far as the badges go
  const b=G.badges.length,filled=b?Math.max(1,Math.round(MEDAL_AT.length*b/BADGES.length)):0;
  $('medals').innerHTML=MEDAL_AT.map(([cx,cy],k)=>`<g class="${k<filled?'got':''}"><path class="rib" d="M${cx-6} ${cy-21}l6 11 6-11"/><circle cx="${cx}" cy="${cy}" r="10"/></g>`).join('');
  $('medalL').textContent=`${b} of ${BADGES.length}`;
  // the framed map and the passport on its shelf
  $('mapL').textContent=`${prog.countriesVisited} countr${prog.countriesVisited===1?'y':'ies'}`;
  $('passN').textContent=prog.got>999?'999+':prog.got;
  $('passL').textContent=`${prog.got.toLocaleString()} stamp${prog.got===1?'':'s'}`;
  // what changed since last time
  if(seen){
    if(x>seen.x)floatUp(`+${x-seen.x} XP`,$('xpFill').parentNode,'xp');
    if(G.keys>seen.keys){floatUp(`+${G.keys-seen.keys} key`,$('oKeys'),'key');bump($('oKeys'))}
    if(prog.got>seen.got)bump($('oPass'));
    if(b>seen.b)bump(document.querySelector('.o-medals'));
  }
  seen={x,keys:G.keys,got:prog.got,b};
}

// a new rank: the big moment, over the room for a few seconds
let luTimer=0;
function levelUp(n,name,x){
  const L=$('levelup'),medal=document.querySelector('.rank .lv svg').outerHTML;
  L.innerHTML=`<div class="lu"><span class="lv">${medal}<b>${n}</b></span><p>Level ${n}</p><h2>${esc(name)}</h2><small>${x.toLocaleString()} XP</small></div>`;
  L.hidden=false;L.classList.remove('go');void L.offsetWidth;L.classList.add('go');
  clearTimeout(luTimer);luTimer=setTimeout(()=>{L.hidden=true},3400);
}
$('levelup').addEventListener('click',()=>{$('levelup').hidden=true});
