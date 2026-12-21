/* The Wander Door: the objects on the wall open the journey book (Today, Passport, Badges, Atlas) over the room */
// "This place" is the postcard beside the door; it is always on the page, so tabGo('place') just closes the book.
const tabBtns=[...document.querySelectorAll('.booktabs [role=tab]')],bookbody=$('bookbody'),sheet=$('sheet'),room=$('room');
let tab='place',sheetFrom=null;
const isWide=()=>matchMedia('(min-width:1100px)').matches;
function sheetOpen(){return !sheet.hidden}
function sheetClose(){
  if(sheet.hidden)return;
  sheet.hidden=true;room.inert=false;document.body.classList.remove('sheet-on');tab='place';
  if(sheetFrom&&document.contains(sheetFrom))sheetFrom.focus();sheetFrom=null;
}
function tabGo(name,focus){
  if(name==='place'){sheetClose();return}
  if(sheet.hidden){
    sheetFrom=document.activeElement;sheet.hidden=false;room.inert=true;document.body.classList.add('sheet-on');
    focus=true;
  }
  tab=name;
  tabBtns.forEach(b=>{const on=b.dataset.tab===name;b.setAttribute('aria-selected',on);b.tabIndex=on?0:-1;if(on){b.classList.remove('ping');if(focus)b.focus()}});
  document.querySelectorAll('.bookbody .tpanel').forEach(p=>{p.hidden=p.id!=='tp-'+name});
  $('pass').dataset.tab=name;
  document.querySelectorAll(`.obj[data-open="${name}"]`).forEach(o=>o.classList.remove('ping'));
  if(name==='badges'&&typeof freshBadges!=='undefined'){freshBadges.clear();setTimeout(()=>document.querySelectorAll('.badge em').forEach(b=>b.remove()),4000)}
  bookbody.scrollTop=0;
}
// a red wax dot on the wall object (and its tab) that has news, unless that page is open now
function tabPing(name){
  if(name==='place'||(sheetOpen()&&tab===name))return;
  tabBtns.find(x=>x.dataset.tab===name)?.classList.add('ping');
  document.querySelectorAll(`.obj[data-open="${name}"]`).forEach(o=>o.classList.add('ping'));
}
// after a door opens, the book closes so the door and the postcard are in view
function tabShowPlace(){sheetClose()}
document.querySelectorAll('.obj[data-open]').forEach(o=>o.addEventListener('click',()=>tabGo(o.dataset.open)));
tabBtns.forEach(b=>b.addEventListener('click',()=>tabGo(b.dataset.tab)));
$('sheetClose').addEventListener('click',sheetClose);
sheet.addEventListener('click',e=>{if(e.target===sheet)sheetClose()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&sheetOpen()&&!document.querySelector('dialog[open]')){e.preventDefault();sheetClose()}});
document.querySelector('.booktabs').addEventListener('keydown',e=>{
  const k=tabBtns.findIndex(b=>b.dataset.tab===tab);
  const to={ArrowRight:k+1,ArrowLeft:k-1,Home:0,End:tabBtns.length-1}[e.key];
  if(to===undefined)return;e.preventDefault();tabGo(tabBtns[(to+tabBtns.length)%tabBtns.length].dataset.tab,true);
});
// keep keyboard focus inside the open book
sheet.addEventListener('keydown',e=>{
  if(e.key!=='Tab')return;
  const f=[...$('pass').querySelectorAll('button,a[href],input,[tabindex="0"]')].filter(x=>!x.closest('[hidden]')&&x.offsetParent!==null);
  if(!f.length)return;const first=f[0],last=f[f.length-1];
  if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}
  else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}
});
