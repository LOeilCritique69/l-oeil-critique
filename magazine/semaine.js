/* Les sept prochains jours. Dates civiles ISO, sans décalage d'heure d'été. */
(function(host){
'use strict';
const C=host.OC, e=C.esc, cal=C.base+'pages/calendrier.html';
const add=(date,days)=>new Date(Date.parse(date)+days*86400000).toISOString().slice(0,10);
const short=d=>new Date(d).toLocaleDateString('fr-FR',{day:'numeric',month:'short',timeZone:'UTC'});
const day=d=>['dim','lun','mar','mer','jeu','ven','sam'][new Date(d).getUTCDay()];
const kinds={film:'Films',serie:'Séries',anime:'Animation',jeu:'Jeux vidéo',autre:'Autres'};
const pageSize=4;
let picks=new Set(),videos=[],play;
function matchVideo(x,source){
 if(x.kind!=='film')return;
 const matching=source.filter(t=>t.kind==='film'&&C.safe(t.video).startsWith('https:')&&
  (x.tmdb&&Number(t.tmdb_id)>0?x.tmdb===Number(t.tmdb_id):
  C.norm(x.title)&&C.norm(t.title)===C.norm(x.title)&&!t.date_conflict&&t.release_iso===x.date&&+t.verified_fr>=3));
 if(!x.tmdb&&new Set(matching.map(t=>t.tmdb_id||t.video)).size>1)return;
 return matching[0];
}
function entries(raw){
 const index=new Map();
 for(const x of raw){
  if(!C.dateValide(x)||x.date_conflict||['brouillon','ignore','a valider','refuse'].includes(C.norm(x.publication)))continue;
  const title=String(x.titrePropre||x.titre).replace(/\[(?:hebdo|quotidien|unique)\]/gi,'').trim();
  if(!title)continue;
  const date=x.isoDate?String(x.isoDate).slice(0,10):[x.annee,String(x.mois).padStart(2,'0'),String(x.jour).padStart(2,'0')].join('-');
  const kind=C.kind(x.categorie), label=kind==='autre'?(String(x.categorie||'').replace(/^[^\p{L}]+/u,'')||'Sortie'):C.typeName[kind];
  const platform=String(x.plateforme||'').trim();
  const id=[date,kind,C.plain(label),C.plain(title),C.plain(platform)].join('|');
  const image=C.safe(x.affiche);
  const previous=index.get(id);
  index.set(id,{date,title,kind,label,platform,tmdb:Number(x.tmdb_id||x.tmdbId)||0,image:image||previous?.image,id,
   featured:!!(previous?.featured||x.featured===true||x.editorialFeatured===true)});
 }
 return Array.from(index.values()).sort((a,b)=>a.date.localeCompare(b.date)||a.title.localeCompare(b.title,'fr',{numeric:true}));
}
const url=x=>cal+'?view=agenda&period=TOUS&q='+encodeURIComponent(x.title);
function calendar(x){
 const text=s=>s.replace(/\\/g,'\\\\').replace(/\r\n?|\n/g,'\\n').replace(/([,;])/g,'\\$1');
 const digits=s=>s.replace(/-/g,'');
 const enc=new TextEncoder();
 function fold(s){
  let out='',length=0;
  for(const char of s){
   const n=enc.encode(char).length;
   if(length+n>75){out+='\r\n ';length=1}
   out+=char;length+=n;
  }
  return out;
 }
 return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//L Oeil Critique//Sorties//FR','BEGIN:VEVENT',
  'UID:'+C.hash(x.id)+'-'+digits(x.date)+'@l-oeil-critique.com',
  'DTSTAMP:'+new Date().toISOString().replace(/[-:]/g,'').split('.')[0]+'Z',
  'DTSTART;VALUE=DATE:'+digits(x.date),'DTEND;VALUE=DATE:'+digits(add(x.date,1)),
  'SUMMARY:'+text(x.title),'DESCRIPTION:'+text([x.label,x.platform].filter(Boolean).join(' · ')),
  'URL:https://l-oeil-critique.netlify.app'+url(x),'TRANSP:TRANSPARENT','END:VEVENT','END:VCALENDAR',''].map(fold).join('\r\n');
}
if(typeof module!=='undefined'&&module.exports){module.exports={calendar,entries,add,matchVideo};return}
function download(x){
 const a=document.createElement('a');
 a.href=URL.createObjectURL(new Blob([calendar(x)],{type:'text/calendar;charset=utf-8'}));
 a.download='sortie-'+x.date+'-'+(C.norm(x.title).replace(/ /g,'-').slice(0,60)||'agenda')+'.ics';
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
C.downloadRelease=download;
const box=document.getElementById('hp-upcoming-box');
if(!box)return;
let base=C.today(), start=base, chosen='', kind='', page=0, items=[], visible=[], note='', pending=false;
const button=(key,label,name,props='')=>'<button type="button" data-action="'+key+'" aria-label="'+e(name)+'" '+props+'>'+label+'</button>';
function draw(){
 const focus=box.contains(document.activeElement)?document.activeElement.dataset.action:null;
 const last=add(start,6);
 const range=items.filter(x=>x.date>=start&&x.date<=last&&(!kind||x.kind===kind));
 const list=range.filter(x=>!chosen||chosen===x.date);
 page=Math.max(0,Math.min(page,Math.ceil(list.length/pageSize)-1));
 visible=list.slice(page*pageSize,(page+1)*pageSize);
 const period=short(start)+' – '+short(last)+(start.slice(0,4)!==last.slice(0,4)||last.slice(0,4)!==base.slice(0,4)?' '+last.slice(0,4):'');
 const dates=Array.from({length:7},(_,i)=>{
  const d=add(start,i), n=range.filter(x=>x.date===d).length;
  return button('d'+i,day(d)+'<b>'+Number(d.slice(8))+'</b>',C.stamp(d)+', '+n+' sortie'+(n>1?'s':''),
   'aria-pressed="'+(chosen===d)+'"'+(d===base?' aria-current="date"':'')+(n?' class="has-date"':''));
 }).join('');
 const rows=visible.map((x,i)=>{
  const pick=x.featured||picks.has(C.norm(x.title));
  const label=[x.label,x.platform].filter(Boolean).join(' · ');
  return '<div class="wk-item"><a href="'+e(url(x))+'"><time datetime="'+x.date+'" aria-label="'+C.stamp(x.date)+'">'+day(x.date)+'<b>'+x.date.slice(8)+'</b></time>'+
   (x.image?'<img loading="lazy" decoding="async" referrerpolicy="no-referrer" alt="" src="'+e(x.image)+'">':'')+
   '<span><strong>'+e(x.title)+'</strong><small>'+e(label)+(pick?' <em>· À surveiller</em>':'')+'</small></span></a>'+
   (matchVideo(x,videos)?button('v'+i,'<span aria-hidden="true">▶</span>','Voir la bande-annonce de '+x.title,'title="Voir la bande-annonce"'):'')+
   button('i'+i,'<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 2v6m10-6v6M3 10h18m-9 2v7m-3.5-3.5h7"/></svg>','Ajouter '+x.title+' à mon agenda (.ics)','title="Ajouter à mon agenda (.ics)"')+'</div>';
 }).join('');
 const count=list.length+' sortie'+(list.length>1?'s':'')+(chosen?' le '+short(chosen):'');
 box.innerHTML='<div class="wk-toolbar">'+button('prev','‹','Sept jours précédents')+
  '<strong>'+e(period)+'</strong>'+button('next','›','Sept jours suivants')+
  '<select data-action="kind" aria-label="Filtrer par catégorie"><option value="">Tout</option>'+
  Object.keys(kinds).filter(k=>items.some(x=>x.kind===k)).map(k=>'<option value="'+k+'" '+(kind===k?'selected':'')+'>'+kinds[k]+'</option>').join('')+'</select></div>'+
  '<div class="wk-days" role="group" aria-label="Choisir un jour, puis recliquer pour voir toute la semaine">'+dates+'</div>'+
  '<div class="wk-list">'+(rows||'<p>Aucune sortie datée pour cette sélection.</p>')+'</div>'+
  '<div class="wk-foot"><span role="status">'+count+'</span>'+
  (chosen||start!==base||kind?button('reset','Réinitialiser','Revenir aux sept prochains jours'):'')+
  (list.length>pageSize?'<div>'+button('back','‹','Résultats précédents',!page?'disabled':'')+'<span>'+ (page+1)+' / '+Math.ceil(list.length/pageSize)+'</span>'+button('more','›','Résultats suivants',(page+1)*pageSize>=list.length?'disabled':'')+'</div>':'')+'</div>'+
  (note?'<small role="status">'+e(note)+'</small>':'');
 box.setAttribute('aria-busy','false');
 if(focus){
  const target=Array.from(box.querySelectorAll('[data-action]')).find(el=>el.dataset.action===focus&&!el.disabled);
  (target||box.querySelector('button')).focus({preventScroll:true});
 }
}
document.addEventListener('oc:videos',ev=>{
 videos=ev.detail.items;play=ev.detail.play;
 if(items.length)draw();
});
document.addEventListener('oc:attendus',ev=>{
 if(!Array.isArray(ev.detail))return;
 picks=new Set(ev.detail.map(C.norm).filter(Boolean));
 if(items.length&&picks.size)draw();
});
box.addEventListener('error',ev=>{if(ev.target.tagName==='IMG')ev.target.remove()},true);
box.addEventListener('change',ev=>{if(ev.target.dataset.action==='kind'){kind=ev.target.value;page=0;draw()}});
box.addEventListener('click',ev=>{
 const key=ev.target.closest('button')?.dataset.action;if(!key)return;
 if(key==='retry')return refresh();
 if(key[0]==='v'){
  const t=matchVideo(visible[+key.slice(1)],videos);
  if(t&&play)play(t,ev.target.closest('button'));
  return;
 }
 if(key[0]==='i')return download(visible[+key.slice(1)]);
 if(key==='more'||key==='back')page+=key==='more'?1:-1;
 else{
  page=0;
  if(key[0]==='d'){const d=add(start,+key[1]);chosen=d===chosen?'':d}
  else{chosen='';if(key==='reset'){start=base;kind=''}else start=add(start,key==='prev'?-7:7)}
 }
 draw();
});
function render(data,status,partial=false){
 items=entries(data);note=status;
 if(!partial){
  host.ocProgramme=data;
  document.dispatchEvent(new CustomEvent('oc:programme'));
 }
 if(!items.some(x=>x.kind===kind))kind='';
 draw();
}
function read(key){try{return JSON.parse(localStorage.getItem(key))}catch{return null}}
        function fetchJSONP() {
          return new Promise((resolve, reject) => {
            const cb = "homeGAS_" + Math.round(Math.random() * 1e9);
            const script = document.createElement("script");
            const timer = setTimeout(() => { delete window[cb]; script.remove(); reject(new Error("Timeout")); }, 12000);
            window[cb] = data => { clearTimeout(timer); delete window[cb]; script.remove(); resolve(data); };
            script.src = `${C.api}?format=json&callback=${cb}&_t=${Date.now()}`;
            script.onerror = () => { clearTimeout(timer); delete window[cb]; script.remove(); reject(new Error("JSONP error")); };
            document.head.appendChild(script);
          });
        }
const key='calendrier_sorties_cache_v7';
async function refresh(){
 if(pending)return;
 pending=true;
 try{
  const today=C.today();
  if(base!==today){if(start===base&&!chosen){start=today;page=0}base=today}
  const cache=[read(key),read('calendrier_sorties_cache_v10')].filter(c=>Array.isArray(c?.data?.items)&&Number.isFinite(c.ts)&&c.ts<=Date.now()&&Date.now()-c.ts<86400000).sort((a,b)=>b.ts-a.ts)[0];
  if(cache){
   const fresh=Date.now()-cache.ts<300000;
   render(cache.data.items,fresh?'':'Actualisation en cours…');
   if(fresh)return;
  }
  try{
   const data=await host.Suivi.request(C.api+'?format=json&_t='+Date.now(),8000).catch(fetchJSONP);
   if(!Array.isArray(data?.items))throw Error('Programme invalide');
   render(data.items,'');
   try{localStorage.setItem(key,JSON.stringify({data,ts:Date.now()}))}catch{}
  }catch{
   if(cache){note='Flux indisponible · copie du '+new Date(cache.ts).toLocaleString('fr-FR',{timeZone:'Europe/Paris',dateStyle:'short',timeStyle:'short'});draw();return}
   const ba=await host.Suivi.request(C.base+'bande_annonces.json');
   const films=ba.items.filter(x=>x.kind==='film'&&C.iso(x.release_iso)&&x.verified_fr>=3&&!x.date_conflict&&C.safe(x.evidence).startsWith('https:'));
   if(!films.length)throw Error('Aucun film');
   render(films.map(x=>({titre:x.title,isoDate:x.release_iso,categorie:'Films'})),'Flux indisponible · dates cinéma issues des bandes-annonces uniquement.',true);
  }
 }catch{
  box.innerHTML='<p class="hp-empty">Programme indisponible. '+button('retry','Réessayer','Réessayer le chargement')+'</p>';
  box.setAttribute('aria-busy','false');
 }finally{pending=false}
}
refresh();
setInterval(()=>{if(!document.hidden)refresh()},300000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
})(globalThis);
