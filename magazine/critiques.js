(function(){
'use strict';
const C=window.OC,S=window.Suivi,{safe,esc:e,stamp,base:B}=C;
const $=id=>document.getElementById('rev'+id);
const q=$('Q'),genre=$('Genre'),length=$('Length'),order=$('Order'),hide=$('Hide'),grid=$('Grid');
const controls={q,genre,duree:length,tri:order};
const tabs=Array.from(document.querySelectorAll('#revTools button[data-type]'));
let all=[],type='',limit=8,loaded=false;
const params=new URLSearchParams(location.search);
const time=n=>!n?'':Math.floor(n/60)+' h'+(n%60?' '+String(n%60).padStart(2,'0'):'');
const score=x=>parseFloat(String(x.rating||'').replace(',','.'))||0;
function build(data,meta){
 const seen=new Set(),today=C.today(),out=[];
 for(const a of data){
  if(a?.type!=='Review'||!C.iso(a.date)||a.date>today||typeof a.title!=='string'||!safe(a.url).startsWith(B+'articles/reviews/')||seen.has(a.url))continue;
  seen.add(a.url);
  const key=a.url.split('/').pop().replace(/\.html$/,'');
  const film=meta[key]||{},title=C.articleTitle(a.title);
  const pieces=title.split(/ [–—] /),name=pieces.shift(),subtitle=pieces.join(' – ');
  const kind=/\/series\//i.test(a.url)?'serie':'film';
  const record=C.searchable({title,aliases:[film.alias,film.name,film.director,film.actors,film.year,...(film.genres||[])]});
  out.push({...a,...film,title,name,subtitle,kind,record,score:score(a),pic:safe(a.image?.src||a.image)});
 }
 return out.sort((a,b)=>b.date.localeCompare(a.date));
}
function changeType(next){
 type=next;
 for(const b of tabs)b.setAttribute('aria-pressed',String(b.dataset.type===type));
 const tv=type==='serie';
 if(tv){genre.value='';length.value='';if(order.value==='court')order.value=''}
 genre.hidden=length.hidden=tv||!loaded;
 order.querySelector('[value=court]').disabled=tv||!loaded;
}
function state(){
 const search=new URLSearchParams();
 if(type)search.set('type',type);
 for(const [k,el] of Object.entries(controls))if(el.value.trim())search.set(k,el.value.trim());
 if(hide.checked)search.set('notes','non');
 return search.toString();
}
function videoButton(x){
 return x.video?'<button class="rev-video" type="button" data-film="'+x.id+'" aria-label="Bande-annonce de '+e(x.name)+'">▶ &nbsp; Bande-annonce</button>':'';
}
function card(x,i){
 const data=[x.kind==='serie'?'Série':'Film',x.year,time(x.minutes)].filter(Boolean);
 const text=[x.director,(x.genres||[]).slice(0,2).join(' · ')].filter(Boolean).join('  ·  ');
 const image=x.pic?'<img alt="" decoding="async" '+(i<2?'loading="eager"':'loading="lazy"')+' src="'+e(x.pic)+'">':'';
 const rating=x.rating&&!hide.checked?'<b class="rev-rating">'+e(String(x.rating).replace('.',','))+'</b>':'';
 return '<article class="rev-card"><a class="rev-article" href="'+e(x.url)+'"><div class="rev-photo"><i aria-hidden="true">Œ</i>'+image+rating+'</div>'+
 '<div class="rev-copy"><span class="rev-label">'+e(data.join(' · '))+'</span><h2>'+e(x.name)+'</h2>'+
 (x.subtitle?'<p>'+e(x.subtitle)+'</p>':'')+(text?'<small>'+e(text)+'</small>':'')+
 '<time datetime="'+x.date+'">'+e(stamp(x.date))+'</time></div></a>'+
 videoButton(x)+'</article>';
}
function draw(append=false){
 const term=q.value.trim();
 const rows=all.filter(x=>(!type||type===x.kind)&&(!genre.value||x.genres?.includes(genre.value))&&
  (order.value!=='court'||x.minutes>0)&&(!length.value||(x.minutes>0&&(length.value==='long'?x.minutes>120:x.minutes<=+length.value)))&&
  (!term||C.score(term,x.record)>0));
 if(order.value==='note')rows.sort((a,b)=>b.score-a.score);
 if(order.value==='court')rows.sort((a,b)=>a.minutes-b.minutes);
 if(order.value==='titre')rows.sort((a,b)=>a.name.localeCompare(b.name,'fr'));
 if(!order.value&&term)rows.sort((a,b)=>C.score(term,b.record)-C.score(term,a.record));
 const n=rows.length;
 $('Count').textContent=n+' critique'+(n>1?'s':'')+((length.value||genre.value||order.value==='court')?' de films':'');
 $('Clear').hidden=!(type||term||genre.value||order.value||length.value);
 $('More').hidden=n<=limit;
 $('More').textContent='Voir '+Math.min(9,Math.max(0,n-limit))+' de plus';
 $('Feedback').textContent='';
 if(append){
  const first=grid.children.length;
  grid.insertAdjacentHTML('beforeend',rows.slice(first,limit).map((x,i)=>card(x,first+i)).join(''));
  grid.children[first]?.querySelector('a').focus();
 }else{
  grid.innerHTML=rows.slice(0,limit).map(card).join('')||'<div class="rev-empty"><h2>Aucun résultat</h2><p>Essayez un autre titre ou retirez un filtre.</p><button type="button" id="revAgain">Voir toutes les critiques</button></div>';
  if(!n)$('Again').onclick=()=>{reset();q.focus()};
 }
 const search=state();
 try{history.replaceState(null,'',location.pathname+(search?'?'+search:''))}catch{}
}
function update(){limit=8;draw()}
function reset(){for(const el of Object.values(controls))el.value='';changeType('');update()}
function bind(){
 for(const b of tabs)b.onclick=()=>{changeType(b.dataset.type);update()};
 q.oninput=update;
 for(const el of [genre,length,order])el.onchange=update;
 hide.onchange=()=>{try{localStorage.setItem('oc-critiques-notes',hide.checked?'non':'oui')}catch{}draw()};
 $('Clear').onclick=reset;
 $('More').onclick=()=>{limit+=9;draw(true)};
 $('Share').onclick=async()=>{
  const search=state(),link=location.origin+location.pathname+(search?'?'+search:'');
  try{await navigator.clipboard.writeText(link);$('Feedback').textContent='Lien copié avec les filtres actifs.'}
  catch{const el=document.createElement('input');el.readOnly=true;el.value=link;el.setAttribute('aria-label','Lien à copier');$('Feedback').replaceChildren(el);el.select()}
 };
 const dialog=$('Dialog'),frame=dialog.querySelector('iframe');
 grid.addEventListener('click',ev=>{
  const trigger=ev.target.closest('button[data-film]');if(!trigger)return;
  const x=all.find(a=>a.id===+trigger.dataset.film);
  if(!x?.video)return;
  if(!dialog.showModal){window.open(x.external,'_blank','noopener,noreferrer');return}
  $('Film').textContent=x.name;dialog.querySelector('a').href=x.external;
  frame.title='Bande-annonce de '+x.name;frame.src=x.video;dialog.showModal();
 });
 dialog.querySelector('button').onclick=()=>dialog.close();
 dialog.onclick=ev=>{if(ev.target===dialog)dialog.close()};
 dialog.onclose=()=>frame.removeAttribute('src');
 grid.addEventListener('error',ev=>{if(ev.target.tagName==='IMG')ev.target.remove()},true);
}
async function start(){
 const [articles,meta]=await Promise.all([S.request(B+'assets/data/articles_index.json'),S.request('/magazine/films-critiques.json').catch(()=>({}))]);
 all=build(articles,meta);
 if(!all.length)throw Error('Index vide');
 const genres=[...new Set(all.flatMap(x=>x.genres||[]))].sort((a,b)=>a.localeCompare(b,'fr'));
 loaded=genres.length>0;
 for(const name of genres)genre.add(new Option(name,name));
 for(const [k,el] of Object.entries(controls)){
  el.value=(params.get(k)||'').slice(0,90);
  if(el.selectedIndex===-1)el.selectedIndex=0;
  if(el===order&&el.value==='court'&&!loaded)el.value='';
 }
 changeType(['film','serie'].includes(params.get('type'))?params.get('type'):'');
 let pref;try{pref=localStorage.getItem('oc-critiques-notes')}catch{}
 hide.checked=(params.get('notes')||pref)==='non';
 bind();$('Fallback').hidden=true;$('Tools').hidden=false;grid.setAttribute('aria-busy','false');draw();
 S.request(B+'bande_annonces.json').then(data=>{
  for(const x of all){
   if(!x.id||x.kind!=='film')continue;
   const hit=data.items.find(t=>t.kind==='film'&&Number(t.tmdb_id)===x.id&&safe(t.video).startsWith('https:'));
   if(!hit)continue;
   const yt=hit.video.match(/^https:\/\/(?:www\.)?youtube(?:-nocookie)?\.com\/embed\/([\w-]{11})/);
   if(!yt&&!/^https:\/\/player\.allocine\.fr\/\d+\.html/.test(hit.video))continue;
   x.video=yt?'https://www.youtube-nocookie.com/embed/'+yt[1]+'?autoplay=1':hit.video;
   x.external=yt?'https://www.youtube.com/watch?v='+yt[1]:x.video;
  }
  for(const el of grid.querySelectorAll('.rev-card')){
   const x=all.find(a=>a.url===el.querySelector('a').getAttribute('href'));
   if(x?.video)el.insertAdjacentHTML('beforeend',videoButton(x))
  }
 }).catch(()=>{});
}
start().catch(()=>{
 grid.setAttribute('aria-busy','false');
 grid.innerHTML='<div class="rev-empty">Les critiques sont temporairement indisponibles. <button type="button">Réessayer</button></div>';
 grid.querySelector('button').onclick=()=>location.reload();
});
})();
