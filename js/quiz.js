/* The Wander Door: guess the place */
/* ---------- guess the place: famous places ask "where", little-known ones ask "which country". Up to two hints. ---------- */
const makeQuiz=(i,daily=false)=>Object.assign({i,done:false,hints:0,struck:[],daily},quizFor(PL,i,Math.random));
const dailyNo=()=>dayNum(dayKey())+1;
function showQuiz(){
  const q=quiz,p=PL[q.i],tz=p.tz,clue=maskFact(p);
  const hints=[q.hints>=1?(clue||`It is in ${CN[p.continent]}.`):'',q.hints>=2?'Two wrong answers are crossed out.':''].filter(Boolean);
  info.innerHTML=`<p class="where">${q.daily?`Daily door no. ${dailyNo()}`:challenged?'A friend challenged you':'Guess the place'}</p><h2 class="ask">${q.kind==='country'?'Which country is this?':'Where did the door open?'}</h2>
  <p class="clock" id="clock">${fmtT(tz)}</p><p class="part" id="part">Local time there, ${phase(q.i).text}. Use it as a clue.</p>
  <ol class="choices">${q.options.map((o,k)=>`<li><button data-g="${esc(o)}"${q.struck.includes(o)?' class="struck" disabled':''}><span aria-hidden="true">${'ABCD'[k]}</span>${esc(o)}</button></li>`).join('')}</ol>
  <div class="hints"><button class="ghost sm" data-hint${q.hints>=2?' disabled':''}>${q.hints>=2?'No hints left':q.hints?'Use the last hint':'Use a hint'}</button><span>A right answer is worth <b>${GUESS_XP[q.hints]} XP</b>${q.hints<2?`, ${GUESS_XP[q.hints+1]} after a hint`:''}.</span></div>
  ${hints.length?`<ol class="hintlist">${hints.map(h=>`<li>${esc(h)}</li>`).join('')}</ol>`:''}
  <p class="score">${scoreText()}</p>`;
}
function useHint(){
  const q=quiz;if(!q||q.done||q.hints>=2)return;
  q.hints++;
  if(q.hints===2)q.struck=shuffled(q.options.filter(o=>o!==q.answer),Math.random).slice(0,2);
  showQuiz();announce(q.hints===1?`Hint: ${maskFact(PL[q.i])||'It is in '+CN[PL[q.i].continent]}`:'Two wrong answers are crossed out.');
  const b=info.querySelector('[data-hint]:not(:disabled)')||info.querySelector('[data-g]:not(:disabled)');if(b)b.focus();
}
function answer(choice){
  const q=quiz;if(!q||q.done)return;q.done=true;challenged=false;const ok=choice===q.answer,gain=GUESS_XP[q.hints];score.total++;
  if(ok){score.right++;G.bonus+=gain-5;G.streak++;G.best=Math.max(G.best,G.streak)}else G.streak=0;   // score.right already counts 5 XP
  store('wander-score',score);saveG();
  info.querySelectorAll('[data-g]').forEach(b=>{const v=b.dataset.g;b.disabled=true;if(v===q.answer)b.classList.add('right');else if(v===choice)b.classList.add('wrong')});
  const msg=ok?`Right. It's ${label(q.i)}. +${gain} XP${G.streak>1?`, ${G.streak} in a row`:''}.`:`Not this time. It's ${label(q.i)}.`;
  if(ok){questEvent('guess2');if(!q.hints){questEvent('clean');earn('clean')}}
  if(q.daily){G.daily={date:dayKey(),ok,hints:q.hints,id:PL[q.i].id};saveG();questEvent('daily');if(ok)earn('daily')}
  announce(`${msg} ${scoreText()}.`);plateDraw();hudDraw();todayDraw();if(ok)pop();
  setTimeout(()=>{if(quiz===q)reveal(q.i,{ok,msg,daily:q.daily})},1200);
}
function reveal(i,res){arrive(i);show(i,res);plateDraw();$('hint').textContent=guess?'Click the door for the next place':'Click the doorway to go somewhere new'}
const guessBtn=$('guessBtn');
guessBtn.addEventListener('click',()=>{
  guess=!guess;guessBtn.setAttribute('aria-pressed',guess);
  if(guess)surprise();
  else{if(quiz&&!quiz.done){quiz=null;reveal(cur)}$('hint').textContent='Click the doorway to go somewhere new'}
});
