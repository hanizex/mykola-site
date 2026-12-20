'use strict';
const $ = selector => document.querySelector(selector);
const dialog = $('dialog');
const key = 'mykola.christmas.2026.v1';
const readSet = items => new Set(Array.isArray(items) ? items.filter(n=>Number.isInteger(n) && gifts[n]) : []);
let state = {};
function storageNotice() {
  $('#memory').textContent = 'Браузер заблокував збереження. Прогрес діє до оновлення сторінки.';
}
try { state = JSON.parse(localStorage.getItem(key)) || {}; } catch { storageNotice(); }
const opened = readSet(state.opened);
const saved = readSet(state.saved);
let snow = state.snow !== false;
let mode = 'all', current = -1, returnTo;
const topics = [...new Set(gifts.map(x=>x.cat))].sort((a,b)=>a.localeCompare(b,'uk'));
topics.forEach(t=>$('#topic').add(new Option(t,t)));
function persist() {
  try { localStorage.setItem(key,JSON.stringify({opened:[...opened],saved:[...saved],snow})); } catch { storageNotice(); }
}
function snowfall() {
  $('#weather').setAttribute('aria-pressed',snow);
  $('#snow').replaceChildren();
  if (!snow || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for(let n=0;n<65;n++) {
    const flake=document.createElement('i');
    const size=1+Math.random()*2.5;
    flake.style.cssText='left:'+Math.random()*98+'%;width:'+size+'px;height:'+size+'px;opacity:'+(0.22+Math.random()*.6)+';animation-delay:-'+Math.random()*24+'s;animation-duration:'+(12+Math.random()*13)+'s';
    $('#snow').append(flake);
  }
}
$('#weather').onclick=()=>{snow=!snow; snowfall(); persist();};
const pattern=[0,1,2,3,4,5,3,4,5,1,0,2,1,2,0,5,3,4,5,0,3,4,2,1];
function wrap(element,n) {
  const pos=pattern[n%pattern.length];
  element.style.setProperty('--pos', (pos%3)*50+'% '+(pos<3?0:100)+'%');
}
function number(n) { return String(n+1).padStart(2,'0'); }
function inTopic(gift) { return !$('#topic').value || $('#topic').value===gift.cat; }
function surprises() { return gifts.map((g,n)=>n).filter(n=>inTopic(gifts[n])&&!opened.has(n)); }
function count() {
  $('#amount').textContent=opened.size;
  $('#bar').style.width=opened.size+'%';
  $('#favorites b').textContent=saved.size;
  $('#favorites').setAttribute('aria-label','Обране, '+saved.size);
  $('#complete').hidden=opened.size!==100;
  const more=surprises().length>0;
  $('#luck span').textContent=more?'Відкрити навмання':'Переглянути навмання';
  $('#next').hidden=!more;
}
function render() {
  count();
  $('#favorites').setAttribute('aria-pressed',mode==='saved');
  document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===mode));
  const grid=$('#grid');
  const fragment=document.createDocumentFragment();
  gifts.forEach((g,n)=>{
    const seen=opened.has(n), liked=saved.has(n);
    if (!inTopic(g) || (mode==='open'&&!seen) || (mode==='closed'&&seen) || (mode==='saved'&&!liked)) return;
    const tile=document.createElement('button');
    tile.className='tile'+(seen?' opened':'');
    tile.dataset.id=n;
    tile.setAttribute('aria-haspopup','dialog');
    tile.setAttribute('aria-label',seen?('Подарунок '+(n+1)+'. '+g.title+(liked?'. В обраному':'')):'Відкрити подарунок '+(n+1));
    tile.innerHTML='<b>'+number(n)+'</b>'+(seen?'<strong></strong><svg aria-hidden="true" class="'+(liked?'liked':'')+'"><use href="#'+(liked?'heart':'tick')+'"/></svg>':'<span class="art" aria-hidden="true"></span>');
    if(seen) tile.querySelector('strong').textContent=g.title;
    wrap(tile,n);
    tile.onclick=()=>reveal(n);
    fragment.append(tile);
  });
  grid.replaceChildren(fragment);
  const topic=$('#topic').value;
  $('#topicText').textContent=topic||'Усі теми';
  $('#status').hidden=mode==='all'&&!topic;
  $('#status span').textContent=[mode==='saved'?'Обране':'',topic,grid.childElementCount+' із 100'].filter(Boolean).join(' · ');
  $('#empty').hidden=grid.childElementCount>0;
  $('#empty p').textContent=mode==='saved'?'Тут з’являться подарунки, які ти позначиш сердечком.':mode==='closed'?'Ти відкрив усі коробочки цієї добірки.':'Відкрий першу коробочку, щоб побачити її тут.';
}
function savedState() {
  const yes=saved.has(current);
  $('#save').setAttribute('aria-pressed',yes);
  $('#save span').textContent=yes?'В обраному':'В обране';
}
function reveal(n) {
  if(!dialog.open) returnTo=document.activeElement;
  current=n;
  const g=gifts[n], fresh=!opened.has(n);
  opened.add(n);
  persist(); count(); savedState();
  $('#num').textContent='№ '+number(n)+'  ·  '+g.cat;
  $('#giftName').textContent=g.title;
  $('#source').textContent=g.source+(g.uk?' · українською':'');
  $('#story').textContent=g.body;
  $('#terms').textContent=g.terms;
  const proof=$('#proof');
  const cert=g.url.startsWith('https://cs50.harvard.edu/') ? g.url+'certificate/' :
      g.url.includes('/agents-course/') ? 'https://huggingface.co/learn/agents-course/unit1/get-your-certificate' :
      g.url.includes('osvita.diia.gov.ua') ? 'https://osvita.diia.gov.ua/faq' : '';
  proof.hidden=!cert;
  if(cert) proof.href=cert; else proof.removeAttribute('href');
  $('#visit').href=g.url;
  wrap($('dialog .art'),n);
  dialog.classList.remove('pop');
  if(!dialog.open) dialog.showModal();
  dialog.scrollTop=0;
  void dialog.offsetWidth;
  if(fresh) dialog.classList.add('pop');
  $('#close').focus({preventScroll:true});
}
function randomGift() {
  let pool=surprises();
  if(!pool.length) pool=gifts.map((_,i)=>i).filter(i=>inTopic(gifts[i]) && i!==current);
  if(pool.length) reveal(pool[Math.floor(Math.random()*pool.length)]);
}
$('#save').onclick=()=>{
  if(saved.has(current)) saved.delete(current); else saved.add(current);
  savedState(); count(); persist();
};
$('#close').onclick=()=>dialog.close();
dialog.onclick=e=>{
  const r=dialog.getBoundingClientRect();
  if(e.target===dialog && (e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))dialog.close();
};
dialog.onclose=()=>{
  const id=returnTo?.dataset.id, oldIndex=[...$('#grid').children].indexOf(returnTo);
  render();
  const focus=id===undefined?$('#luck'):$('#grid [data-id="'+id+'"]')||$('#grid').children[oldIndex]||$('#grid').lastElementChild||$('#empty button');
  focus.focus({preventScroll:true});
};
$('#next').onclick=$('#luck').onclick=randomGift;
$('#topic').onchange=render;
document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{mode=b.dataset.mode;render();});
function reset(){mode='all';$('#topic').value='';render();}
$('#status button').onclick=$('#empty button').onclick=reset;
$('#favorites').onclick=()=>{
  if(mode==='saved')reset();
  else {mode='saved';$('#topic').value='';render();}
  $('#main').scrollIntoView();
};
snowfall();
render();
