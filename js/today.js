/* The Wander Door: today's daily door and quests, keys, the themed doors, and the day streak */
const DOOR_NAMES={main:'Main door',volcano:'Volcano',night:'Night City',temple:'Lost Temple'};
const KEY_SVG='<svg viewBox="0 0 32 16" aria-hidden="true"><circle cx="7" cy="8" r="5"/><path d="M12 8h18M24 8v5M28 8v4"/></svg>';
const DAY_LETTERS=['M','T','W','T','F','S','S'];

// today's three quests, chosen fresh each day
function ensureDay(){
  const t=dayKey();
  if(!G.day||G.day.date!==t){G.day={date:t,quests:questsFor(t),prog:{},done:[]};saveG()}
  return G.day;
}
// something happened that a quest may count: one key when a quest is done
function questEvent(id,n=1){
  const d=ensureDay();if(!d.quests.includes(id)||d.done.includes(id))return;
  const q=QUESTS.find(x=>x[0]===id);d.prog[id]=Math.min(q[2],(d.prog[id]||0)+n);
  if(d.prog[id]>=q[2]){
    d.done.push(id);G.keys++;G.bonus+=10;
    const left=DOORS.filter(x=>!G.doors.includes(x.id)).length;
    toast(`Quest done: ${q[1]}`,`+1 key, +10 XP. ${left?(G.keys>=3?'You have the keys for a new door.':`${G.keys} of 3 keys for a new door.`):''}`,'key');
    tabPing('today');jingle();
  }
  saveG();
}
// a door was opened today: the day streak goes on
function markPlayed(){
  const t=dayKey(),was=G.days&&G.days.last===t;
  G.days=nextStreak(G.days,t);
  if(!G.played.includes(t))G.played=[...G.played,t].slice(-21);
  saveG();
  if(!was&&G.days.count>1)toast(`${G.days.count}-day streak`,'You opened a door today.','note');
}
function unlockDoor(id){
  if(G.keys<3||G.doors.includes(id))return;
  G.keys-=3;G.doors.push(id);G.door=id;saveG();
  toast(`The ${DOOR_NAMES[id]} door is open`,'Knock to go through it. Change doors under the door.','key');
  jingle(true);confetti(80);checkBadges();hudDraw();stampsDraw();
}
function pickDoor(id){
  if(id!=='main'&&!G.doors.includes(id)){
    if(G.keys>=3)unlockDoor(id);
    else toast(`The ${DOOR_NAMES[id]} door needs 3 keys`,`You have ${G.keys}. Finish today's quests to earn more.`,'note');
    return;
  }
  G.door=id;saveG();doorDraw();doorPickDraw();
}
// the row of doors under the big one
function doorPickDraw(){
  $('doorPick').innerHTML=['main',...DOORS.map(d=>d.id)].map(id=>{
    const open=id==='main'||G.doors.includes(id),on=G.door===id;
    return `<button class="dp${open?'':' locked'}" data-door="${id}" aria-pressed="${on}"${open?'':` aria-label="${DOOR_NAMES[id]}, needs 3 keys"`}><svg class="minidoor m-${id}" viewBox="0 0 22 32" aria-hidden="true"><path class="d" d="M2 31V11a9 9 0 0 1 18 0v20z"/><circle class="k" cx="15.5" cy="20" r="1.4"/>${open?'':'<g class="lock"><rect x="6.5" y="16" width="9" height="8" rx="1.2"/><path d="M8.3 16v-2.6a2.7 2.7 0 0 1 5.4 0V16"/></g>'}</svg><span>${DOOR_NAMES[id]}</span>${open?'':'<small>3 keys</small>'}</button>`;
  }).join('');
}
$('doorPick').addEventListener('click',e=>{const b=e.target.closest('[data-door]');if(b)pickDoor(b.dataset.door)});

function openDaily(){
  const t=dayKey(),i=dailyIndex(PL,t);if(i<0)return;
  if(guess){guess=false;guessBtn.setAttribute('aria-pressed',false)}
  if(G.daily&&G.daily.date===t)go(i);else go(i,true,{daily:true});
}
$('dailyGo').addEventListener('click',openDaily);
$('dailyShare').addEventListener('click',()=>share('daily'));

function todayDraw(){
  const t=dayKey(),d=ensureDay(),done=G.daily&&G.daily.date===t?G.daily:null;
  // the daily door
  $('dailyNo').textContent=`no. ${dayNum(t)+1}`;
  $('dailyText').textContent=done?(done.ok?`You found it${done.hints?` with ${done.hints} hint${done.hints>1?'s':''}`:' without a hint'}. A new daily door opens tomorrow.`:'Not this time. A new daily door opens tomorrow.')
    :'One place, the same for everyone today. Four choices and up to two hints.';
  $('dailyGo').textContent=done?'Open it again':"Open today's door";
  $('dailyShare').hidden=!done;
  // quests
  $('dq').innerHTML=d.quests.map(id=>{const q=QUESTS.find(x=>x[0]===id),n=d.prog[id]||0,ok=d.done.includes(id);
    return `<li class="${ok?'done':''}"><span class="tick" aria-hidden="true"></span><span>${esc(q[1])}</span><b>${ok?'Key earned':`${n} of ${q[2]}`}</b></li>`}).join('');
  $('tcToday').textContent=`${d.done.length}/3`;
  wallDraw();
  // keys and the doors they open
  const locked=DOORS.filter(x=>!G.doors.includes(x.id));
  $('keyCount').textContent=G.keys;
  $('keyring').innerHTML=Array.from({length:Math.max(3,Math.min(G.keys,9))},(_,k)=>`<span class="key${k<G.keys?' got':''}">${KEY_SVG}</span>`).join('')
    +`<p>${!locked.length?'Every door is open. Keys you earn now are kept.':G.keys>=3?'Choose a door to open:':`${3-G.keys} more key${3-G.keys>1?'s':''} for the next door.`}</p>`;
  $('unlock').innerHTML=G.keys>=3?locked.map(x=>`<button class="ghost sm" data-door="${x.id}"><i class="mini m-${x.id}" aria-hidden="true"></i>Open the ${DOOR_NAMES[x.id]} door</button>`).join(''):'';
  // the day streak and this week
  const s=streakNow(G.days,t),n=dayNum(t),mon=n-((n%7)+7)%7;
  $('streakText').textContent=!s.count?'Open a door today to start a streak.'
    :s.risk?`${s.count} days. You missed yesterday: open a door today and it is forgiven.`
    :`${s.count} day${s.count>1?'s':''}. ${s.passLeft?'One missed day a week is forgiven.':"This week's missed day is used."}`;
  $('week').innerHTML=DAY_LETTERS.map((l,k)=>{const day=mon+k,key=dayKey(new Date(2026,11,21+day)),
    cls=G.played.includes(key)?'on':day===n?'now':day>n?'later':'off';
    return `<li class="${cls}" title="${cls==='on'?'Played':cls==='now'?'Today':cls==='later'?'':'Not played'}"><span>${l}</span></li>`}).join('');
}
$('unlock').addEventListener('click',e=>{const b=e.target.closest('[data-door]');if(b)unlockDoor(b.dataset.door)});
