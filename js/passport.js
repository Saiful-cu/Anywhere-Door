/* The Wander Door: the passport. Every place is an ink stamp; each continent has a page. */
// ink by continent; rare places are stamped in brass
const INK={AS:'#B23A32',EU:'#1F2A44',AF:'#7A5A1C',NA:'#3F7D6E',SA:'#6B3F6E',OC:'#2E5E7E',AN:'#4F5B66'},RARE_INK='#9A7626';
const MONTHS=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const fmtDay=k=>{if(!k)return '';const[y,m,d]=k.split('-');return `${+d} ${MONTHS[m-1]} ${y}`};
let passPage='latest',freshStamp={id:null,t:0};

// a name in at most two lines of about n letters
function twoLines(s,n){
  const w=String(s).split(/\s+/),out=[''];
  for(const x of w){const l=out[out.length-1];if(!l||(l+' '+x).length<=n)out[out.length-1]=l?l+' '+x:x;else if(out.length<2)out.push(x);else{out[1]+=' '+x}}
  return out.map(l=>l.length>n+2?l.slice(0,n+1).trimEnd()+'…':l);
}
const poly=(n,r,rot,cx,cy)=>Array.from({length:n},(_,k)=>{const a=(rot+k*360/n)*Math.PI/180;return `${(cx+r*Math.cos(a)).toFixed(1)},${(cy+r*Math.sin(a)).toFixed(1)}`}).join(' ');
const FRAMES={
  circle:'<circle cx="50" cy="50" r="46"/><circle class="thin" cx="50" cy="50" r="40"/>',
  double:'<circle class="thick" cx="50" cy="50" r="46"/><circle class="dash" cx="50" cy="50" r="39"/>',
  octagon:`<polygon points="${poly(8,47,22.5,50,50)}"/><polygon class="thin" points="${poly(8,41,22.5,50,50)}"/>`,
  hexagon:`<polygon points="${poly(6,48,0,50,50)}"/><polygon class="thin" points="${poly(6,42,0,50,50)}"/>`,
  oval:'<ellipse cx="62" cy="42" rx="58" ry="38"/><ellipse class="thin" cx="62" cy="42" rx="52" ry="32"/>',
  rect:'<rect x="4" y="4" width="116" height="76" rx="2"/><rect class="thin" x="10" y="10" width="104" height="64"/>',
  ticket:'<path d="M16 4h92a12 12 0 0 0 12 12v52a12 12 0 0 0-12 12H16A12 12 0 0 0 4 68V16A12 12 0 0 0 16 4z"/><path class="dash" d="M10 42h104"/>',
};
// one stamp: its own shape and tilt, the place, and the day it was stamped
// tag 'span' for a stamp that is only shown, not a button back to the place
function stampSVG(id,tag='button'){
  const i=PIDX.get(id),p=PL[i],L=stampLook(id),rare=isRare(p),date=fmtDay(dates[id]);
  const wide=['oval','rect','ticket'].includes(L.shape),W=wide?124:100,H=wide?84:100,cx=W/2;
  const name=twoLines(p.name.replace(/,.*$/,''),wide?15:12),top=wide?(L.shape==='ticket'?24:26):32,mid=wide?(L.shape==='ticket'?36:46):54;
  const ny=name.length>1?[mid-7,mid+7]:[mid+(L.shape==='ticket'?-1:0)];
  const by=L.shape==='ticket'?60:wide?64:74;
  const country=(p.area&&p.area.length<16?p.area:p.country);
  const text=`<text x="${cx}" y="${top}" class="s">${esc(country.length>16?country.slice(0,15)+'…':country)}</text>`
    +name.map((l,k)=>`<text x="${cx}" y="${ny[k]+4}" class="n">${esc(l)}</text>`).join('')
    +`<text x="${cx}" y="${by}" class="s">${rare?'Rare':''}${rare&&date?' · ':''}${esc(date)}</text>`;
  const fresh=freshStamp.id===id&&Date.now()-freshStamp.t<5000;
  const said=`${esc(label(i))}${rare?', a rare place':''}${date?', stamped '+date:''}`;
  return `<${tag} class="stampb${fresh?' press':''}${rare?' rare':''}"${tag==='button'?` data-i="${i}" aria-label="${said}. Open it again"`:` role="img" aria-label="Your stamp: ${said}"`} style="--t:${L.tilt}deg;--dx:${L.dx}px;--dy:${L.dy}px;--ic:${rare?RARE_INK:INK[p.continent]||INK.EU};color:var(--ic)">`
    +`<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true"><g filter="url(#ink)"><g class="frame">${FRAMES[L.shape]}</g>${text}</g></svg></${tag}>`;
}
// the big seal pressed across a page once every Classic on it is stamped
function sealSVG(c,date){
  return `<div class="seal" aria-hidden="true"><svg viewBox="0 0 240 240"><g filter="url(#ink)"><circle cx="120" cy="120" r="112"/><circle class="thin" cx="120" cy="120" r="100"/><circle class="dash" cx="120" cy="120" r="64"/>`
    +`<text x="120" y="112" class="n">${esc(CN[c])}</text><text x="120" y="140" class="s">Page complete</text>${date?`<text x="120" y="160" class="s">${esc(fmtDay(date))}</text>`:''}</g></svg></div>`;
}
const classicsOf=c=>CLASSIC_IDS.filter(id=>PL[PIDX.get(id)].continent===c);
function passportDraw(){
  const conts=Object.keys(CN).filter(c=>PL.some(p=>p.continent===c));
  if(passPage!=='latest'&&!conts.includes(passPage))passPage='latest';
  $('pageNav').innerHTML=[['latest','Latest',''],...conts.map(c=>{const ids=classicsOf(c),got=ids.filter(id=>stamps.has(id)).length;return[c,CN[c],ids.length&&got===ids.length?'full':`${got}/${ids.length}`]})]
    .map(([k,name,n])=>`<button class="${n==='full'?'full':''}" data-page="${k}" aria-pressed="${k===passPage}">${esc(name)}${n&&n!=='full'?` <small>${n}</small>`:''}</button>`).join('');
  const have=[...stamps].filter(id=>PIDX.has(id));
  let html;
  if(passPage==='latest'){
    const recent=have.slice(-24).reverse();
    html=`<div class="pagehead"><h4>Latest stamps</h4><span>${have.length.toLocaleString()} in all</span></div>`
      +(recent.length?`<div class="stamps">${recent.map(id=>stampSVG(id)).join('')}</div>`:'<p class="blank">No stamps yet. Knock on the door.</p>');
  }else{
    const c=passPage,ids=classicsOf(c),mine=have.filter(id=>PL[PIDX.get(id)].continent===c),missing=ids.filter(id=>!stamps.has(id)),full=ids.length&&!missing.length;
    html=`<div class="pagehead"><h4>${esc(CN[c])}</h4><span>${ids.length-missing.length} of ${ids.length} Classics · ${mine.length.toLocaleString()} stamp${mine.length===1?'':'s'}</span></div>`
      +`<div class="stamps">${mine.map(id=>stampSVG(id)).join('')}${missing.map(()=>'<span class="slot" title="A Classic you have not visited yet"></span>').join('')}</div>`
      +(full?sealSVG(c,G.full[c]):missing.length?`<p class="blank">${missing.length} Classic${missing.length>1?'s':''} left to fill this page.</p>`:'');
  }
  const paper=$('paper');paper.innerHTML=html;paper.classList.toggle('full',passPage!=='latest'&&paper.querySelector('.seal')!==null);
}
$('pageNav').addEventListener('click',e=>{const b=e.target.closest('[data-page]');if(b){passPage=b.dataset.page;passportDraw()}});
