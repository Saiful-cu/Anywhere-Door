/* The Wander Door: opening the door, finding a place, and starting up */
// opts.daily: today's daily door, asked as a guess
function go(i,asQuiz=false,opts={}){
  if(i<0)return;
  if(busy){queued=[i,asQuiz,opts];return}   // picked while the door is moving: go there next
  busy=true;
  const wasOpen=stage.classList.contains('open'),rare=isRare(PL[i]);
  knock(wasOpen?1:3);stopAmb();
  paint(doorLook(-1));stage.classList.remove('open');
  Promise.all([wait(wasOpen?1000:50),preload(i)]).then(([,ok])=>{
    if(!rare)return ok;
    // a rare place: the shut door takes on its own colour for a moment before it opens
    paint('rare');$('hint').textContent='This door looks different.';announce('This door looks different.');
    return wait(900).then(()=>ok);
  }).then(ok=>{
    if(!ok)failed.add(PL[i].id);   // the photo would not load: the drawn scene shows instead, and it is skipped from now on
    cur=i;quiz=asQuiz?makeQuiz(i,!!opts.daily):null;draw(i);setPhoto(i);
    if(quiz)showQuiz();else{arrive(i);show(i)}
    tabShowPlace();
    plateDraw();
    void stage.offsetWidth;stage.classList.add('open');
    {const r=stage.getBoundingClientRect();if(r.bottom>innerHeight||r.top<0)stage.scrollIntoView({block:'end',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})}   // keep the name plate on screen
    if(rare)chime();else creak();
    setTimeout(()=>{if(cur===i)ambience(i)},600);
    stage.setAttribute('aria-label','Close the door and open it somewhere new');
    $('hint').textContent=quiz?(matchMedia('(min-width:820px)').matches?'Pick an answer on the right':'Pick an answer below'):'Click the doorway to go somewhere new';
    const tz=PL[i].tz;
    announce(quiz?`The door opened somewhere. It is ${fmtS(tz)} there, ${phase(i).text}. ${quiz.kind==='country'?'Which country is it?':'Where are you?'} Four choices follow.`:`You are in ${label(i)}. It is ${fmtS(tz)} there, ${phase(i).text}.`);
  }).finally(()=>setTimeout(()=>{busy=false;if(queued){const q=queued;queued=null;go(...q)}},900));   // even after an error, the door works again
}
function surprise(){
  const base={stamps,hidden,failed:new Set([...failed,...(cur>=0?[PL[cur].id]:[])]),lastCountry,rankIndex:rankIndex(xp(),G.rankFloor),quiz:guess,rand:Math.random};
  const d=DOORS.find(x=>x.id===G.door&&G.doors.includes(x.id));
  let i=-1;
  if(d){   // a themed door opens only onto its own places; Night City onto cities where it is dark right now, when there are any
    if(d.id==='night')i=pickNext(PL,{...base,allow:k=>d.test(PL[k])&&['night','twilight'].includes(phase(k).key)});
    if(i<0)i=pickNext(PL,{...base,allow:k=>d.test(PL[k])});
  }else i=pickNext(PL,base);
  if(i<0){toast('Every place is hidden',"Use 'Show hidden places again' in the passport.",'note');return}
  go(i,guess);
}

/* ---------- finding a place by name ---------- */
const find=$('find'),findList=$('findList');let hits=[],sel=-1;
function findDraw(){
  findList.innerHTML=hits.map((i,k)=>`<li role="option" id="fo${k}" data-i="${i}" aria-selected="${k===sel}">${esc(PL[i].name)} <small>${esc(PL[i].area||PL[i].country)}</small></li>`).join('');
  findList.hidden=!hits.length;find.setAttribute('aria-expanded',!!hits.length);
  if(sel>=0)find.setAttribute('aria-activedescendant','fo'+sel);else find.removeAttribute('aria-activedescendant');
}
function findClear(){find.value='';hits=[];sel=-1;findDraw()}
function findGo(i){findClear();find.blur();if(guess){guess=false;guessBtn.setAttribute('aria-pressed',false)}go(i)}
find.addEventListener('input',()=>{hits=searchPlaces(PL,find.value).filter(i=>!hidden.has(PL[i].id));sel=hits.length?0:-1;findDraw()});
find.addEventListener('keydown',e=>{
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){if(!hits.length)return;e.preventDefault();sel=(sel+(e.key==='ArrowDown'?1:-1)+hits.length)%hits.length;findDraw()}
  else if(e.key==='Enter'){if(sel>=0){e.preventDefault();findGo(hits[sel])}}
  else if(e.key==='Escape')findClear();
});
findList.addEventListener('mousedown',e=>e.preventDefault());   // keep focus in the box while clicking
findList.addEventListener('click',e=>{const li=e.target.closest('li');if(li)findGo(+li.dataset.i)});
find.addEventListener('blur',()=>setTimeout(()=>{hits=[];sel=-1;findDraw()},150));

stage.addEventListener('click',surprise);
stage.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();surprise()}});
$('surprise').addEventListener('click',surprise);
$('pass').addEventListener('click',e=>{const b=e.target.closest('.stampb');if(b)go(+b.dataset.i)});
info.addEventListener('click',e=>{
  const t=e.target.closest('.tabs button');if(t&&cur>=0)return setView(t.dataset.v);
  const g=e.target.closest('[data-g]');if(g)return answer(g.dataset.g);
  if(e.target.closest('[data-hint]'))return useHint();
  const sh=e.target.closest('[data-share]');if(sh&&cur>=0)return share(sh.dataset.share);
  if(e.target.closest('[data-hide]')&&cur>=0)return hidePlace(cur);
  if(e.target.closest('[data-next]'))surprise();
});
setInterval(()=>{if(cur<0)return;const c=$('clock');if(c)c.textContent=fmtT(PL[cur].tz);plateDraw()},1000);
setInterval(()=>{if(cur>=0){draw(cur);tint.className='tint '+phase(cur).key}},60000);
{ // the intro says how many places there are; the offline file has only the Classics
  const n=PL.length.toLocaleString(),few=!(window.WANDER_PLACES&&WANDER_PLACES.length);
  $('placeCount').textContent=n;find.placeholder=`Search ${n} places…`;
  if(few)$('onlineNote').textContent=` The online version has ${Number(CFG.onlineCount).toLocaleString()} places.`;
}
checkBadges(true);   // quietly catch up anyone who already had stamps
{const start=PIDX.get('coxs-bazar')??0;draw(start);setPhoto(start)}
paint(doorLook(-1));stampsDraw();hudDraw();muteDraw();plateDraw();fromHash();
