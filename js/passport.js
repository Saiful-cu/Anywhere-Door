/* The Wander Door: the passport. A holder page like a real data page, then visa pages:
   every place is an immigration stamp pressed in real ink, and each continent has its own spread. */
// stamp inks, as at real border posts; rare places are stamped in old gold
const INKS=['#4A3A8E','#2A4D8F','#B23A32','#2F6A4F','#33343B','#8A2D63'],RARE_INK='#9A7626';
const MONTHS=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const fmtDay=k=>{if(!k)return '';const[y,m,d]=k.split('-');return `${+d} ${MONTHS[m-1]} ${y}`};
// the date as a date stamper prints it: 21 DEC 2026
const inkDate=k=>{if(!k)return '';const[y,m,d]=k.split('-');return `${d} ${MONTHS[m-1].toUpperCase()} ${y}`};
const up=s=>String(s).toUpperCase();
const cut=(s,n)=>s.length>n?s.slice(0,n-1).trimEnd()+'.':s;
const portCode=p=>(fold(p.name).replace(/[^A-Za-z]/g,'').slice(0,3)||'WDR').toUpperCase();
const KINDS=['ARRIVAL','ENTRY','ADMITTED','ARRIVED','IMMIGRATION'];
const PLANE='<path class="fill" d="M0-5c.5 0 .8.6.8 1.3V-1.5l3.7 2.2v1L.8-.4v2.3l1.2.9v.8L0 3.1l-2 .5v-.8l1.2-.9V-.4l-3.7 1.2v-1L-.8-1.5v-2.2C-.8-4.4-.5-5 0-5z"/>';
const plane=(x,y,s=1,r=90)=>`<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})">${PLANE}</g>`;
let passPage='latest',freshStamp={id:null,t:0};

// a name in at most two lines of about n letters
function twoLines(s,n){
  const w=String(s).split(/\s+/),out=[''];
  for(const x of w){const l=out[out.length-1];if(!l||(l+' '+x).length<=n)out[out.length-1]=l?l+' '+x:x;else if(out.length<2)out.push(x);else{out[1]+=' '+x}}
  return out.map(l=>l.length>n+2?l.slice(0,n+1).trimEnd()+'…':l);
}
const poly=(n,r,rot,cx,cy)=>Array.from({length:n},(_,k)=>{const a=(rot+k*360/n)*Math.PI/180;return `${(cx+r*Math.cos(a)).toFixed(1)},${(cy+r*Math.sin(a)).toFixed(1)}`}).join(' ');
const ticks=(n,r1,r2)=>Array.from({length:n},(_,k)=>{const a=k*2*Math.PI/n,c=Math.cos(a),s=Math.sin(a);return `M${(50+r1*c).toFixed(1)} ${(50+r1*s).toFixed(1)}L${(50+r2*c).toFixed(1)} ${(50+r2*s).toFixed(1)}`}).join('');
const arc=(id,t)=>`<text class="c"><textPath href="#${id}" startOffset="50%">${esc(t)}</textPath></text>`;

// each shape is a different kind of border stamp; f = the stamp's facts
const DESIGNS={
  circle:f=>[100,100,`<circle class="b2" cx="50" cy="50" r="47"/><circle class="b1" cx="50" cy="50" r="34"/>`
    +arc('arcT',cut(f.country,20))+arc('arcB',f.kind)+`<circle class="fill" cx="8" cy="50" r="1.6"/><circle class="fill" cx="92" cy="50" r="1.6"/>`
    +plane(50,25,1,f.rot)+`<text class="n" x="50" y="40">${esc(cut(f.name,13))}</text>`
    +`<path class="b1" d="M17 44.5H83M17 58.5H83"/><text class="d" x="50" y="54.5">${f.date}</text><text class="t" x="50" y="70">${f.code} · ${f.no}</text>`],
  double:f=>[100,100,`<path class="tick" d="${ticks(56,44.5,48.5)}"/><circle class="b2" cx="50" cy="50" r="44"/><circle class="b1" cx="50" cy="50" r="31"/>`
    +arc('arcT2',f.kind)+arc('arcB2',cut(f.country,18))
    +`<text class="big" x="50" y="54">${f.code}</text><text class="d sm" x="50" y="65">${f.date}</text><text class="t" x="50" y="34">${esc(cut(f.name,14))}</text>`],
  rect:f=>[124,84,`<rect class="b2" x="3" y="3" width="118" height="78" rx="3"/><rect class="b1" x="7.5" y="7.5" width="109" height="69" rx="1.5"/>`
    +`<text class="c l" x="13" y="19">${esc(cut(f.country,18))}</text>${plane(106,16,1.1,f.rot)}<path class="b1" d="M7.5 24H116.5M7.5 61H116.5"/>`
    +`<text class="k" x="62" y="39">${f.kind==='IMMIGRATION'?'ADMITTED':f.kind}</text><text class="d" x="62" y="54">${f.date}</text>`
    +`<text class="t l" x="13" y="71.5">${esc(cut(f.name,20))}</text><text class="t r" x="111" y="71.5">No. ${f.no}</text>`],
  ticket:f=>[124,84,`<path class="b2" d="M16 4h92a12 12 0 0 0 12 12v52a12 12 0 0 0-12 12H16A12 12 0 0 0 4 68V16A12 12 0 0 0 16 4z"/>`
    +`<rect class="fill" x="17" y="10" width="90" height="15" rx="2"/><text class="k rev" x="62" y="21.5">${f.kind==='IMMIGRATION'?'ARRIVAL':f.kind}</text>`
    +`<text class="n" x="62" y="41">${esc(cut(f.name,17))}</text><text class="d" x="62" y="55">${f.date}</text><path class="b1 dash" d="M12 61H112"/>`
    +`<text class="t" x="62" y="72">${esc(cut(f.country,18))} · ${f.code}</text>`],
  oval:f=>[124,84,`<ellipse class="b2" cx="62" cy="42" rx="58" ry="38"/><ellipse class="b1" cx="62" cy="42" rx="51" ry="31"/>`
    +`<text class="c" x="62" y="22">${esc(cut(f.country,16))}</text>`
    +f.lines.map((l,k)=>`<text class="n" x="62" y="${(f.lines.length>1?38:43)+k*11}">${esc(l)}</text>`).join('')
    +`<text class="d sm" x="62" y="${f.lines.length>1?60:56}">${f.date}</text><text class="t" x="62" y="69">${f.kind} · ${f.code}</text>`
    +`<path class="fill" d="${[17,107].map(x=>`M${x} 38.5l1.2 2.4 2.6.4-1.9 1.8.5 2.6-2.4-1.2-2.4 1.2.5-2.6-1.9-1.8 2.6-.4z`).join('')}"/>`],
  octagon:f=>[100,100,`<polygon class="b2" points="${poly(8,47,22.5,50,50)}"/><polygon class="b1" points="${poly(8,41,22.5,50,50)}"/>`
    +`<text class="t" x="50" y="24">${f.kind}</text>${plane(50,32,.9,f.rot)}<rect class="b1" x="17" y="41" width="66" height="17" rx="1"/>`
    +`<text class="d" x="50" y="53">${f.date}</text><text class="n" x="50" y="70">${esc(cut(f.name,12))}</text><text class="t" x="50" y="80">${esc(cut(f.country,16))}</text>`],
  hexagon:f=>[100,100,`<polygon class="b2" points="${poly(6,48,0,50,50)}"/><polygon class="b1" points="${poly(6,42,0,50,50)}"/>`
    +`<text class="c" x="50" y="30">${esc(cut(f.country,14))}</text><text class="big" x="50" y="56">${f.code}</text>`
    +`<path class="b1" d="M24 62H76"/><text class="d sm" x="50" y="72">${f.date}</text><text class="t" x="50" y="80.5">No. ${f.no}</text>`],
};
// everything a stamp says about one visit
function stampFacts(id){
  const i=PIDX.get(id),p=PL[i],h=hash('ink:'+id),rare=isRare(p),short=p.name.replace(/,.*$/,'');
  return {i,p,rare,h,name:up(short),lines:twoLines(up(short),15),country:up(p.area&&p.area.length<17?p.area:p.country),
    code:portCode(p),no:String(h%9000+1000),kind:rare?'RARE PLACE':KINDS[h%KINDS.length],date:inkDate(dates[id])||'-- --- ----',
    rot:[90,45,0,-45][(h>>>3)%4],ink:rare?RARE_INK:INKS[(h>>>5)%INKS.length],filt:'ink'+'ABC'[(h>>>7)%3],
    press:(h>>>9)%5,ghost:(h>>>12)%5===0};
}
// one stamp: its own kind, ink, tilt and pressure, and the day it was stamped
// tag 'span' for a stamp that is only shown, not a button back to the place
function stampSVG(id,tag='button'){
  const f=stampFacts(id),L=stampLook(id),[W,H,body]=DESIGNS[L.shape](f),date=fmtDay(dates[id]);
  const fresh=freshStamp.id===id&&Date.now()-freshStamp.t<5000;
  const said=`${esc(label(f.i))}${f.rare?', a rare place':''}${date?', stamped '+date:''}`;
  const inked=`<g filter="url(#${f.filt})"${f.press<4?` mask="url(#press${f.press})"`:''}>${body}</g>`;
  return `<${tag} class="stampb${fresh?' press':''}${f.rare?' rare':''} s-${L.shape}"${tag==='button'?` data-i="${f.i}" aria-label="${said}. Open it again"`:` role="img" aria-label="Your stamp: ${said}"`} style="--t:${L.tilt}deg;--dx:${L.dx}px;--dy:${L.dy}px;--ic:${f.ink};color:var(--ic)">`
    +`<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true">${f.ghost?`<g class="ghost" transform="translate(1.8 -1.3)">${body}</g>`:''}${inked}</svg></${tag}>`;
}
// the big seal pressed across a page once every Classic on it is stamped
function sealSVG(c,date,cls='seal'){
  return `<div class="${cls}" aria-hidden="true"><svg viewBox="0 0 100 100"><g filter="url(#inkB)" mask="url(#press2)"><path class="tick" d="${ticks(72,45,48.5)}"/><circle class="b2" cx="50" cy="50" r="44"/><circle class="b1" cx="50" cy="50" r="31"/>`
    +arc('arcT2','PAGE COMPLETE')+arc('arcB2','THE WANDER DOOR')
    +`<text class="k" x="50" y="50"${CN[c].length>8?' textLength="54" lengthAdjust="spacingAndGlyphs"':''}>${esc(up(CN[c]))}</text><text class="d sm" x="50" y="62">${inkDate(date)||''}</text></g></svg></div>`;
}
const classicsOf=c=>CLASSIC_IDS.filter(id=>PL[PIDX.get(id)].continent===c);

/* ---------- the holder page: the passport's data page ---------- */
// ICAO 9303 check digit, so the two coded lines are made the way real ones are
function mrzCheck(s){const w=[7,3,1];let t=0;[...s].forEach((ch,k)=>{const v=ch==='<'?0:/\d/.test(ch)?+ch:ch.charCodeAt(0)-55;t+=v*w[k%3]});return t%10}
const mrzPad=(s,n)=>(s+'<'.repeat(n)).slice(0,n);
function holderPage(){
  const have=[...stamps].filter(id=>PIDX.has(id)),first=have.map(id=>dates[id]).filter(Boolean).sort()[0]||dayKey();
  const x=xp(),r=RANKS[rankIndex(x,G.rankFloor)],no='WD'+String(hash('holder:'+first)%9000000+1000000);
  const ymd=k=>k.slice(2,4)+k.slice(5,7)+k.slice(8,10),issue=ymd(first),exp=String(+first.slice(2,4)+10).padStart(2,'0')+first.slice(5,7)+first.slice(8,10);
  const l1=mrzPad('P<WDRWANDERER<<THE',44);
  const body=no+mrzCheck(no)+'WDR'+issue+mrzCheck(issue)+'X'+exp+mrzCheck(exp)+mrzPad(up(r[1]).replace(/[^A-Z]/g,'<'),14);
  const l2=mrzPad(body+mrzCheck(body),43)+mrzCheck(body.slice(0,10)+body.slice(13,20)+body.slice(21,43));
  const row=(k,v)=>`<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`;
  const left=`<div class="idhead"><b>Passport</b><span>Type P · Code WDR · No. ${no}</span></div>
    <div class="idbody"><div class="photo" aria-hidden="true"><svg viewBox="0 0 70 90"><rect class="bg" width="70" height="90"/><path class="arch" d="M14 90V40a21 21 0 0 1 42 0v50"/><circle class="head" cx="35" cy="44" r="10"/><path class="head" d="M15 90c1-17 9-25 20-25s19 8 20 25z"/></svg></div>
    <dl>${row('Surname','Wanderer')}${row('Given names','The')}${row('Nationality','The Wander Door')}${row('Rank',`${r[1]}, level ${RANKS.indexOf(r)+1}`)}${row('Date of issue',fmtDay(first))}${row('Stamps',`${prog.got.toLocaleString()} in ${prog.countriesVisited} countr${prog.countriesVisited===1?'y':'ies'}`)}</dl></div>
    <div class="sig"><svg viewBox="0 0 160 34" aria-hidden="true"><path d="M6 24c8-14 14-18 16-12s-6 14-2 13 10-15 14-13-2 12 2 12 8-10 12-9 1 8 5 8 7-9 11-8-1 7 3 7c6 0 9-12 15-11 4 1-3 9 1 9 7 0 14-6 22-7 9-1 16 2 26-1"/></svg><span>Holder's signature</span></div>
    <div class="mrz" aria-label="Machine readable lines">${l1.replace(/</g,'&lt;')}<br>${l2.replace(/</g,'&lt;')}</div>`;
  const full=Object.keys(CN).filter(c=>classicsOf(c).length&&classicsOf(c).every(id=>stamps.has(id)));
  const right=`<div class="endo">${full.length?full.map(c=>sealSVG(c,G.full[c],'eseal')).join(''):'<p class="blank">No endorsements yet. Stamp every Classic on a continent and its page is endorsed here.</p>'}</div>`;
  return [left,right];
}

/* ---------- the spread: two facing pages ---------- */
const leaf=(head,n,html)=>`<div class="leaf"><span class="lh">${head}</span>${html}<span class="pn">${n}</span></div>`;
function halves(items){const k=Math.ceil(items.length/2);return [items.slice(0,k).join(''),items.slice(k).join('')]}
function passportDraw(){
  const conts=Object.keys(CN).filter(c=>PL.some(p=>p.continent===c));
  if(!['latest','holder'].includes(passPage)&&!conts.includes(passPage))passPage='latest';
  $('pageNav').innerHTML=[['holder','Holder',''],['latest','Latest',''],...conts.map(c=>{const ids=classicsOf(c),got=ids.filter(id=>stamps.has(id)).length;return[c,CN[c],ids.length&&got===ids.length?'full':`${got}/${ids.length}`]})]
    .map(([k,name,n])=>`<button class="${n==='full'?'full':''}" data-page="${k}" aria-pressed="${k===passPage}">${esc(name)}${n&&n!=='full'?` <small>${n}</small>`:''}</button>`).join('');
  const have=[...stamps].filter(id=>PIDX.has(id)),pageNo=k=>k==='holder'?2:k==='latest'?4:6+conts.indexOf(k)*2;
  let note='',pages;
  if(passPage==='holder'){const [l,r]=holderPage();pages=[leaf('Holder',2,l),leaf('Endorsements',3,r)]}
  else if(passPage==='latest'){
    const recent=have.slice(-24).reverse();
    note=`Your latest stamps, newest first. ${have.length.toLocaleString()} in all.`;
    const [a,b]=recent.length?halves(recent.map(id=>stampSVG(id))):['<p class="blank">No stamps yet. Knock on the door.</p>',''];
    pages=[leaf('Visas',4,`<div class="stamps">${a}</div>`),leaf('Visas',5,`<div class="stamps">${b}</div>`)];
  }else{
    const c=passPage,ids=classicsOf(c),mine=have.filter(id=>PL[PIDX.get(id)].continent===c),missing=ids.filter(id=>!stamps.has(id)),full=ids.length&&!missing.length;
    note=`${CN[c]}: ${ids.length-missing.length} of ${ids.length} Classics, ${mine.length.toLocaleString()} stamp${mine.length===1?'':'s'}.${missing.length?` ${missing.length} Classic${missing.length>1?'s':''} left to fill this page.`:''}`;
    const items=[...mine.map(id=>stampSVG(id)),...missing.map(()=>'<span class="slot" title="A Classic you have not visited yet"></span>')];
    const [a,b]=halves(items),n=pageNo(c);
    pages=[leaf(`Visas · ${esc(CN[c])}`,n,`<div class="stamps">${a}</div>`),leaf(`Visas · ${esc(CN[c])}`,n+1,`<div class="stamps">${b}</div>${full?sealSVG(c,G.full[c]):''}`)];
  }
  const paper=$('paper');
  paper.innerHTML=`${note?`<p class="pnote">${esc(note)}</p>`:''}<div class="spread${passPage==='holder'?' holder':''}">${pages.join('')}</div>`;
  paper.classList.toggle('full',paper.querySelector('.spread .seal')!==null);
}
$('pageNav').addEventListener('click',e=>{const b=e.target.closest('[data-page]');if(b){passPage=b.dataset.page;passportDraw()}});
