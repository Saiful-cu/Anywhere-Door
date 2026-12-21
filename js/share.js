/* The Wander Door: share links */

// Links look like  page#kyoto  (open that place)  or  page#guess-0k3x9ab  (a guessing challenge).
// The challenge code hides the answer from anyone reading the link.
const local=location.protocol==='file:'&&!CFG.shareUrl;
const link=h=>(CFG.shareUrl||location.href.split('#')[0])+(h?'#'+h:'');
const shareD=$('shareD');
async function share(kind){
  const i=cur,rank=RANKS[rankIndex(xp(),G.rankFloor)][1];let title,text,url;
  if(kind==='place'){title=`Share ${label(i)}`;text=`I opened the Wander Door and stepped out in ${label(i)}. It's ${fmtS(PL[i].tz)} there right now.`;url=link(PL[i].id)}
  else if(kind==='challenge'){title='Challenge a friend';text=`My Wander Door opened somewhere on Earth. Can you guess where?`;url=link('guess-'+challengeCode(PL[i].id))}
  else if(kind==='daily'){   // says how it went, never where it was
    const d=G.daily||{},s=streakNow(G.days,dayKey()).count;title='Share my daily door';url=link('daily');
    text=`The Wander Door, daily door no. ${dayNum(d.date||dayKey())+1}: ${d.ok?`found it ${d.hints?`with ${d.hints} hint${d.hints>1?'s':''}`:'without a hint'}`:'missed it'}.${s>1?` ${s}-day streak.`:''} Can you find it?`}
  else{title='Share my progress';text=`I'm a ${rank} on The Wander Door: ${prog.got.toLocaleString()} stamps in ${prog.countriesVisited} countries and ${G.badges.length} badges. Can you beat me?`;url=link('')}
  if(CFG.webShare&&navigator.share&&!local){try{await navigator.share({title:'The Wander Door',text,url});return}catch(e){if(e.name==='AbortError')return}}
  $('shareT').textContent=title;$('shareMsg').textContent=text;$('shareUrl').value=url;$('shareCopy').textContent='Copy link';
  $('shareNote').textContent=local?'This page is a file on this computer, so the link only opens for people who have the same file. Use the online version to share with anyone.':'Anyone with the link can open it.';
  openDialog(shareD);
}
$('shareCopy').addEventListener('click',async()=>{
  const f=$('shareUrl'),b=$('shareCopy');
  try{await navigator.clipboard.writeText(`${$('shareMsg').textContent} ${f.value}`);b.textContent='Copied!';toast('Link copied','Paste it anywhere.','stamp')}
  catch(e){f.focus();f.select();b.textContent='Press Ctrl+C to copy'}
});
$('shareClose').addEventListener('click',()=>shareD.close());
$('shareProg').addEventListener('click',()=>share('progress'));

function fromHash(){
  const h=decodeURIComponent(location.hash.slice(1));if(!h)return false;
  if(h==='daily'){try{history.replaceState(null,'',location.href.split('#')[0])}catch(e){}openDaily();return true}
  let s=null,c=null;
  if(h.startsWith('guess-'))c=h.slice(6);
  else if(h.includes('=')){const q=new URLSearchParams(h);s=q.get('place');c=q.get('guess')}   // links made by older versions
  else s=h;
  try{history.replaceState(null,'',location.href.split('#')[0])}catch(e){}
  const i=s?(PIDX.has(s)?PIDX.get(s):-1):c?decodeChallenge(c,PL):-1;
  if(i<0){toast("That place isn't behind the door any more. Here's another.",'','note');surprise();return true}
  if(s)go(i);
  else{guess=true;guessBtn.setAttribute('aria-pressed',true);challenged=true;go(i,true)}
  return true;
}
addEventListener('hashchange',fromHash);
