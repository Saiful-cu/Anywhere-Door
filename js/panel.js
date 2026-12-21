/* The Wander Door: the place panel beside the door */
/* ---------- the place panel ---------- */
function plateDraw(){
  if(cur<0){plate.hidden=true;return}
  const hide=quiz&&!quiz.done;plate.hidden=false;
  $('pname').textContent=hide?'Where is this?':label(cur);
  $('ptime').textContent=`${fmtS(PL[cur].tz)} · ${phase(cur).text}`;
}
const scoreText=()=>`Right: ${score.right} of ${score.total}${G.streak>1?` · ${G.streak} in a row`:''}`;
function show(i,res){
  const p=PL[i],{name,lat,lon,tz}=p,km=Math.round(dist(HOME[0],HOME[1],lat,lon)),hrs=km<80?0:Math.max(1,Math.round(km/800+1));
  const plane=hrs?`about ${hrs} h`:'no flight needed',w=Math.min(100,Math.max(8,hrs/30*100));
  const rare=isRare(p),mine=stamps.has(p.id);
  info.innerHTML=(res?`<div class="result ${res.ok?'good':'bad'}"><p>${esc(res.msg)} <span>${scoreText()}</span></p><div class="btnrow">${res.daily?'<button class="ghost sm" data-share="daily">Share my result</button>':''}<button class="go" data-next>Next door</button></div></div>`:'')
  +`<div class="placehead"><div><p class="where">${esc(p.area||p.country)}${rare?' · <span class="rarelabel">Rare place</span>':''}</p><h2>${esc(name)}</h2>
  <p class="clock" id="clock">${fmtT(tz)}</p><p class="part" id="part">${fmtD(tz)} · ${phase(i).text} there</p></div>${mine?`<div class="mystamp">${stampSVG(p.id,'span')}</div>`:''}</div>
  <div class="race"><div class="row"><span>This door</span><div class="bar d"><i></i></div><b>0 seconds</b></div>
  <div class="row"><span>By plane</span><div class="bar"><i style="width:0" id="pb"></i></div><b>${plane}</b></div></div>
  ${CFG.embeds?'<div class="tabs" role="tablist" aria-label="View"><button role="tab" data-v="photo" aria-selected="true">Photo</button><button role="tab" data-v="street" aria-selected="false">Street View (live)</button><button role="tab" data-v="sat" aria-selected="false">Satellite</button></div>':''}
  <div class="view photo" id="view"></div><p class="vnote" id="vnote" hidden></p>
  <p class="fact">${esc(p.fact)}</p>
  <p class="credit">Photo by <a href="https://commons.wikimedia.org/wiki/File:${encodeURIComponent(p.photo.file)}" target="_blank" rel="noopener">${esc(p.photo.artist)}</a>, ${esc(p.photo.license)}, via Wikimedia Commons</p>
  <p class="part">${km.toLocaleString()} km from Dhaka. Plane time is a rough estimate.</p>
  <div class="links"><a class="main" href="https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat},${lon}" target="_blank" rel="noopener">Step through: real Street View</a><a href="https://www.google.com/maps/search/?api=1&query=${lat},${lon}" target="_blank" rel="noopener">Open map</a><a href="${readMoreUrl(p)}" target="_blank" rel="noopener">Read more</a></div>
  <div class="links share"><button class="ghost" data-share="place">Share this place</button><button class="ghost" data-share="challenge">Challenge a friend to guess it</button></div>
  <p class="hidep"><button class="link" data-hide>Don't show me this again</button></p>`;
  setView('photo');
  requestAnimationFrame(()=>requestAnimationFrame(()=>{const b=$('pb');if(b)b.style.width=w+'%'}));
}
function setView(v){
  const {name,lat,lon}=PL[cur],box=$('view'),note=$('vnote');if(!box)return;
  info.querySelectorAll('.tabs button').forEach(b=>b.setAttribute('aria-selected',b.dataset.v===v));
  box.classList.toggle('photo',v==='photo');note.hidden=v!=='street';
  if(v==='photo')box.innerHTML=`<img src="${esc(src(cur))}" alt="${esc(label(cur))}">`;
  else if(v==='street'){box.innerHTML=`<iframe title="Street View of ${esc(name)}" allowfullscreen src="https://maps.google.com/maps?layer=c&cbll=${lat},${lon}&cbp=11,0,0,0,0&output=svembed"></iframe>`;note.textContent='Live from Google, needs internet. If it stays grey, there is no Street View at this exact spot: use "Step through" below to jump to the nearest one.'}
  else box.innerHTML=`<iframe title="Satellite view of ${esc(name)}" src="https://maps.google.com/maps?q=${lat},${lon}&t=k&z=16&output=embed"></iframe>`;
}
// "Don't show me this again": hide it for this player, take the stamp back, and knock on the next door
function hidePlace(i){
  const id=PL[i].id,had=stamps.has(id);
  hidden.add(id);saveHidden();if(had){stamps.delete(id);saveStamps()}
  toast("Hidden. You won't see it again.",'','note',{label:'Undo',act:()=>{hidden.delete(id);saveHidden();if(had){stamps.add(id);saveStamps()}stampsDraw();hudDraw();toast('Back behind the door',PL[i].name)}});
  stampsDraw();hudDraw();surprise();
}
