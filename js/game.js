/* The Wander Door: stamps, XP, ranks, badges, the door's paint and the big reward */
/* ---------- the game: stamps, XP, ranks, badges (the rules are in rules.js) ---------- */
const CLASSIC_IDS=OLD_ORDER.filter(id=>PIDX.has(id));
const THEME_PLURAL={city:'Cities',beach:'Beaches',volcano:'Volcanoes',ruins:'Ruins','old town':'Old towns'};
const themeName=t=>THEME_PLURAL[t]||t[0].toUpperCase()+t.slice(1)+'s';
let prog=progress(PL,stamps),showAllCountries=false;
const freshBadges=new Set();   // unlocked this visit: marked "new" until the Badges tab is opened
const ctx=()=>({stampCount:prog.got,progress:prog,score,G,stamps});
// XP: 10 a stamp, 5 a right guess, 20 a badge, plus extra for guessing without hints, quests and rare finds
const xp=()=>stamps.size*10+score.right*5+G.badges.length*20+(G.bonus||0);
function earn(id,silent){
  if(G.badges.includes(id))return;G.badges.push(id);saveG();if(silent)return;
  const b=BADGES.find(q=>q[0]===id);freshBadges.add(id);tabPing('badges');toast(`Badge: ${b[1]}`,`${b[2]}. +20 XP`,'badge');
  if(id==='all')setTimeout(win,700);else{jingle();if(id.startsWith('set-')||id==='con7'||id==='doors')confetti(70)}
}
function checkBadges(silent){prog=progress(PL,stamps);const x=ctx();BADGES.forEach(b=>{if(b[3]&&b[3](x))earn(b[0],silent)})}
// every time a place is revealed: stamp it, then see what that unlocked
function arrive(i){
  const p=PL[i],t=dayKey(),km=dist(HOME[0],HOME[1],p.lat,p.lon);lastCountry=p.country;
  ensureDay();questEvent('open3');questEvent('in-'+p.continent);
  if(!stamps.has(p.id)){
    stamps.add(p.id);saveStamps();dates[p.id]=t;saveDates();
    freshStamp={id:p.id,t:Date.now()};passPage=p.continent;prog=progress(PL,stamps);pop();
    const c=prog.continents.find(r=>r.code===p.continent);
    toast(`New stamp: ${p.name}  +10 XP`,`${CN[p.continent]} ${c?c.got:0} of ${c?c.total:0}${p.classic?' · a Classic':''}`,'stamp');
    tabPing('passport');questEvent('new2');
    if(isRare(p)){G.bonus+=15;saveG();earn('rare');toast('A rare place, +15 XP','Rare stamps are printed in brass.','rare')}
    const ids=CLASSIC_IDS.filter(id=>PL[PIDX.get(id)].continent===p.continent);   // the last Classic on a page fills it
    if(p.classic&&ids.every(id=>stamps.has(id))&&!G.full[p.continent]){G.full[p.continent]=t;saveG();toast(`${CN[p.continent]} page complete`,'Every Classic on the page is stamped.','badge')}
  }
  const k=phase(i).key;
  if(k==='night'){earn('night');questEvent('night')}
  if(k==='twilight'||k==='golden')earn('glow');
  if(km>15000)earn('far');if(km>10000)questEvent('far');
  markPlayed();checkBadges();stampsDraw();hudDraw();
}
// the nearest goals, each with how far along it is: {text, got, total}
function goals(){
  const g=[],add=(got,total,text)=>{if(got<total)g.push({got,total,text})};
  if(!prog.got)add(0,1,'Knock on the door for your first stamp');
  const m=[10,50,100,250,500,1000].find(n=>n>prog.got&&n<=PL.length);
  if(m)add(prog.got,m,`Collect ${m} stamps`);
  Object.keys(CN).forEach(c=>{const ids=CLASSIC_IDS.filter(id=>PL[PIDX.get(id)].continent===c),got=ids.filter(id=>stamps.has(id)).length;
    if(got)add(got,ids.length,`Fill the ${CN[c]} page`)});
  add(prog.continentsVisited,7,'Visit all seven continents');
  const cm=[10,25,50,100].find(n=>n>prog.countriesVisited);
  if(cm&&prog.got)add(prog.countriesVisited,cm,`Visit ${cm} countries`);
  if(score.total&&!G.badges.includes('roll'))add(Math.min(G.streak,5),5,'Guess 5 places in a row');
  return g.sort((a,b)=>(a.total-a.got)/a.total-(b.total-b.got)/b.total||(a.total-a.got)-(b.total-b.got));
}
function questsDraw(){
  const g=goals().slice(0,3);
  $('quests').innerHTML=g.length?g.map(q=>`<li><span>${esc(q.text)}</span><b>${q.got.toLocaleString()} of ${q.total.toLocaleString()}</b><div class="bar"><i style="width:${q.got/q.total*100}%"></i></div></li>`).join('')
    :'<li><span>Every goal reached.</span></li>';
}
function setStat(id,v){$(id).textContent=v}
let lastRank=-1;
function hudDraw(){
  const x=xp(),ri=rankIndex(x,G.rankFloor),r=RANKS[ri],nx=RANKS[ri+1];
  if(ri>G.rankFloor){G.rankFloor=ri;saveG()}
  $('rankName').textContent=r[1];$('lv').textContent=ri+1;
  $('xpFill').style.width=(nx?Math.max(0,Math.min(1,(x-r[0])/(nx[0]-r[0])))*100:100)+'%';
  $('xpText').textContent=nx?`${x.toLocaleString()} XP · ${Math.max(0,nx[0]-x).toLocaleString()} to ${nx[1]}`:`${x.toLocaleString()} XP · top rank`;
  setStat('hStamps',prog.got.toLocaleString());
  setStat('hKeys',G.keys);
  const s=streakNow(G.days,dayKey());
  setStat('hStreak',s.count);$('hStreakT').textContent=s.risk?'days, play today':s.count===1?'day streak':'day streak';
  $('hStreakBox').classList.toggle('risk',s.risk);
  setStat('hBadges',`${G.badges.length}/${BADGES.length}`);
  questsDraw();
  if(lastRank>=0&&ri>lastRank){levelUp(ri+1,r[1],x);announce(`Level ${ri+1}: ${r[1]}`);jingle(true);confetti(80)}
  lastRank=ri;doorDraw();wallDraw();
  $('hKeysBox').classList.toggle('ready',G.keys>=3&&DOORS.some(d=>!G.doors.includes(d.id)));
}
const pbar=(name,got,total,cls='')=>`<div class="row prow${cls}"><span>${esc(name)}</span><div class="bar"><i style="width:${total?got/total*100:0}%"></i></div><b>${got.toLocaleString()} of ${total.toLocaleString()}</b></div>`;
function stampsDraw(){
  prog=progress(PL,stamps);
  $('passSummary').textContent=`${prog.got.toLocaleString()} stamp${prog.got===1?'':'s'} · ${prog.countriesVisited} countr${prog.countriesVisited===1?'y':'ies'} · ${prog.continentsVisited} of 7 continents`;
  $('tcPass').textContent=prog.got.toLocaleString();$('tcAtlas').textContent=prog.countriesVisited;
  $('contBars').innerHTML=prog.continents.map(c=>pbar(CN[c.code],c.got,c.total,` c-${c.code}`)).join('');
  const cs=prog.countries,shown=showAllCountries?cs:cs.slice(0,12);
  $('countries').innerHTML=(cs.length?'':'<p>Countries with 5 or more places show up here.</p>')+shown.map(c=>pbar(c.name,c.got,c.total)).join('')+(cs.length>12?`<button class="ghost sm" id="countryMore" aria-expanded="${showAllCountries}">${showAllCountries?'Show fewer':`Show all ${cs.length} countries`}</button>`:'');
  $('themes').innerHTML=prog.themes.map(t=>pbar(themeName(t.name),t.got,t.total)).join('');
  {const u=$('unhide');u.hidden=!hidden.size;u.textContent=`Show ${hidden.size} hidden place${hidden.size>1?'s':''} again`}
  $('bcount').textContent=`${G.badges.length}/${BADGES.length}`;
  $('bText').textContent=`${G.badges.length} of ${BADGES.length} badges · 20 XP each`;
  const got=b=>G.badges.includes(b[0]);   // earned ones first, the newest at the top
  $('badges').innerHTML=[...BADGES.filter(got).sort((a,b)=>G.badges.indexOf(b[0])-G.badges.indexOf(a[0])),...BADGES.filter(b=>!got(b))]
    .map(b=>`<li class="badge${got(b)?' got':''}" data-b="${b[0]}"><b>${esc(b[1])}${freshBadges.has(b[0])?' <em>new</em>':''}</b><small>${esc(b[2])}</small></li>`).join('');
  passportDraw();todayDraw();
}
$('unhide').addEventListener('click',()=>{const n=hidden.size;hidden=new Set();saveHidden();stampsDraw();toast(`${n} place${n>1?'s are':' is'} back behind the door`)});
$('countries').addEventListener('click',e=>{if(e.target.closest('#countryMore')){showAllCountries=!showAllCountries;stampsDraw()}});

/* ---------- the door's paint: the chosen door, golden once earned, or a rare place's own colour ---------- */
const paint=look=>{stage.dataset.door=look};
function doorLook(i){
  if(i>=0&&isRare(PL[i]))return 'rare';
  if(G.door!=='main'&&G.doors.includes(G.door))return G.door;
  return G.golden&&G.badges.includes('all')?'gold':'main';
}
const doorBtn=$('doorBtn'),winD=$('win');
function doorDraw(){
  const u=G.badges.includes('all');doorBtn.hidden=!u;doorBtn.setAttribute('aria-pressed',G.golden);
  if(!busy&&!stage.classList.contains('open'))paint(doorLook(-1));
  doorPickDraw();
}
doorBtn.addEventListener('click',()=>{G.golden=!G.golden;saveG();doorDraw()});
function win(){jingle(true);confetti(160);if(winD.showModal)winD.showModal()}
$('winGold').addEventListener('click',()=>{G.golden=true;G.door='main';saveG();doorDraw();winD.close()});
$('winShare').addEventListener('click',()=>share('progress'));
$('winClose').addEventListener('click',()=>winD.close());

/* ---------- reset ---------- */
const resetD=$('resetD');
$('reset').addEventListener('click',()=>openDialog(resetD));
$('resetNo').addEventListener('click',()=>resetD.close());
$('resetYes').addEventListener('click',()=>{
  resetD.close();
  stamps=new Set();score={right:0,total:0};dates={};G=Object.assign({badges:[],streak:0,best:0,golden:false,rankFloor:0},NEW_G());
  saveStamps();saveDates();store('wander-score',score);saveG();
  lastRank=-1;freshBadges.clear();passPage='latest';stampsDraw();hudDraw();toast('Passport reset','Every door is new again.');
});
