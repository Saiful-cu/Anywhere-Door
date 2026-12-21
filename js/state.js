/* The Wander Door: page elements, the place list and saved progress */

const stage=$('stage'),scene=$('scene'),info=$('info'),photo=$('photo'),tint=$('tint'),plate=$('plate');
// the full list (data/places.js), or the 38 Classics when it is missing, as in the offline file
const PL=(window.WANDER_PLACES&&WANDER_PLACES.length?WANDER_PLACES:window.WANDER_CLASSICS)||[];
const PIDX=new Map(PL.map((p,i)=>[p.id,i]));
let cur=-1,busy=false,queued=null,guess=false,quiz=null,score={right:0,total:0},muted=false,lastCountry=null;
let G={badges:[],streak:0,best:0,golden:false},challenged=false,gestured=false;
const failed=new Set();   // photos that would not load this visit
Object.assign(G,readJSON('wander-game')||{});
// added with keys and themed doors: keys to spend, doors unlocked and chosen, XP from hints, quests and rare finds,
// the day streak and the days played, today's quests, today's daily door, and the date each continent page filled
const NEW_G=()=>({keys:0,doors:[],door:'main',bonus:0,days:null,played:[],day:null,daily:null,full:{}});
G=Object.assign(NEW_G(),G);
// the date each stamp was collected (stamps from before this have none)
let dates=readJSON('wander-dates')||{};
const saveDates=()=>store('wander-dates',dates);
const saveG=()=>store('wander-game',G);
['pointerdown','keydown'].forEach(t=>addEventListener(t,()=>{gestured=true},{capture:true,once:true}));
// stamps are place ids; the 38-place version saved list positions, which migrateStamps turns into ids
let stamps;{const raw=readJSON('wander-stamps'),ids=migrateStamps(raw);stamps=new Set(ids);if(raw!==null&&JSON.stringify(raw)!==JSON.stringify(ids))store('wander-stamps',ids)}
const saveStamps=()=>store('wander-stamps',[...stamps]);
let hidden=new Set((readJSON('wander-hidden')||[]).filter(x=>typeof x==='string'));
const saveHidden=()=>store('wander-hidden',[...hidden]);
score=Object.assign(score,readJSON('wander-score')||{});
try{muted=localStorage.getItem('wander-muted')==='1'}catch(e){}
// Ranks never go down: a player from the 38-place version keeps the rank they had there
if(G.rankFloor===undefined){
  const old=stamps.size*10+(score.right||0)*5+(G.badges||[]).length*20;
  G.rankFloor=[0,60,160,300,480,700].filter(t=>old>=t).length-1;saveG();
}
