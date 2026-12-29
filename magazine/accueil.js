(function(){
'use strict';
const C=window.OC,S=window.Suivi,{esc:e,safe,iso,stamp,articleTitle,base:B}=C;
const $=sel=>document.querySelector(sel);
const header=(name,url,label)=>'<div class="edition-head"><h2>'+e(name)+'</h2><a href="'+e(url)+'">'+e(label)+' →</a></div>';
const cal=B+'pages/calendrier.html';
let config={};
function agenda(){
 if(!window.ocProgramme)return;
 const all=C.attachCalendar([],window.ocProgramme),day=C.today();
 const byDay=all.flatMap(w=>(w.dates||[]).filter(d=>d.date>=day&&!d.status).map(d=>({w,d}))).sort((a,b)=>a.d.date.localeCompare(b.d.date));
 const fresh=byDay.filter(x=>x.d.date===day);
 function grid(title,arr,link){
  return header(title,link,'Calendrier')+'<div class="sorties-grid">'+arr.map(({w,d})=>'<a class="sortie" href="'+cal+'?view=agenda&period=TOUS&q='+encodeURIComponent(d.title)+'"><span class="byline">'+e(stamp(d.date))+'</span><strong>'+e(d.title)+'</strong><span class="byline">'+e([C.typeName[w.kind],d.platform].filter(Boolean).join(' · '))+'</span></a>').join('')+'</div>';
 }
 $('#jour').innerHTML=fresh.length?grid('Aujourd’hui',fresh.slice(0,6),cal+'?when=today&view=agenda'):'';
 $('#jour').hidden=!fresh.length;
 const chosen=byDay.filter(({w,d})=>d.date!==day&&((config.attendus||[]).includes(w.title)||d.featured));
 const shown=new Set(Array.from(document.querySelectorAll('#hp-upcoming-box h3'),n=>C.norm(n.textContent)));
 const items=chosen.length?chosen:byDay.filter(x=>x.d.date!==day&&x.w.kind==='film'&&!shown.has(C.norm(x.d.title))).slice(0,3);
 $('#attente').innerHTML=items.length?grid(chosen.length?'Les sorties à surveiller':'Les prochains films',items.slice(0,6),cal):'';
 $('#attente').hidden=!items.length;
}
document.addEventListener('oc:programme',()=>Promise.resolve().then(agenda));agenda();
function focusSeries(records){
 const rows=S.assemble(records),selection=[];
 for(const k of ['annulee','renouvelee','terminee','attente','finale']){
  const w=rows.find(a=>a.statut===k&&a.titre==="Dark Matter")||rows.find(a=>a.statut===k);if(w&&selection.length<4)selection.push(w);
 }
 for(const x of rows)if(selection.length<4&&!selection.includes(x))selection.push(x);
 $('#obsTeaser').innerHTML=header('Quelles séries auront une suite ?','/series/','Voir l’observatoire')+
 '<div class="decisions">'+selection.map(x=>'<a class="decision" href="'+S.address(x)+'"><span class="badge '+x.statut+'">'+S.labels[x.statut]+'</span><strong>'+e(x.titre)+'</strong><span class="byline">'+e(x.plateforme)+' · '+(x.officiel?'Officiel':'Presse')+'</span><span class="byline">'+e(stamp(x.date))+'</span></a>').join('')+'</div>';
}
S.base().then(a=>{focusSeries(a);S.live().then(b=>focusSeries(a.concat(b.data)))});
async function compose(){
 const [raw,cfg]=await Promise.all([S.request(B+'assets/data/articles_index.json'),S.request('/magazine/redaction.json').catch(()=>({}))]);
 config=cfg;agenda();
 const articles=raw.filter(a=>a.url?.startsWith(B+'articles/')&&iso(a.date)&&a.date<=C.today()).sort((a,b)=>b.date.localeCompare(a.date));
 if(!articles.length)return;
 const path=s=>{try{return decodeURI(new URL(s,location.href).pathname).replace(/\.html$/,'')}catch{return ''}};
 const byUrl=url=>url&&articles.find(a=>path(a.url)===path(url));
 const reviews=articles.filter(a=>a.type==='Review');
 const img=a=>safe(typeof a.image==='string'?a.image:a.image?.src);
 const pic=a=>'<span class="story-pic"><i aria-hidden="true">Œ</i>'+(img(a)?'<img alt="" loading="lazy" decoding="async" src="'+e(img(a))+'">':'')+(a.rating?'<b>'+e(a.rating)+'</b>':'')+'</span>';
 function render(links){
  const first=byUrl(links[0])||articles.find(a=>img(a));
  if(!first)return;
  const h=$('.hp-hero'),bg=h.querySelector('img');
  function lead(){
   bg.removeAttribute('srcset');bg.src=img(first);
   h.querySelector('.hp-eyebrow').textContent=(first.type==='Review'?'Le verdict':first.type)+' · '+stamp(first.date);
   $('#hp-hero-title').textContent=articleTitle(first.title);
   const p=h.querySelector('p');p.textContent=first.rating?'La note de la rédaction · '+first.rating:articleTitle(first.description)!==articleTitle(first.title)?articleTitle(first.description):'';
   const c=h.querySelector('a');c.href=first.url;c.textContent=first.type==='Review'?'Lire la critique →':'Lire l’article →';
  }
  const cover=new Image();cover.onload=lead;if(img(first))cover.src=img(first);
  const picks=[...new Set(links.slice(1).map(byUrl).filter(Boolean))].slice(0,3);
  const dossiers=picks.length?picks:articles.filter(a=>a!==first&&a.type==='Théories'&&img(a)).slice(0,3);
  const grid=items=>'<div class="edition-grid">'+items.map(a=>'<a class="story" href="'+e(a.url)+'">'+pic(a)+'<span><strong>'+e(articleTitle(a.title))+'</strong><span class="byline">'+e(stamp(a.date))+'</span></span></a>').join('')+'</div>';
  $('#critiques').innerHTML=header('Dernières critiques',B+'reviews.html','Toutes les critiques')+grid(reviews.filter(a=>a!==first).slice(0,3));
  $('#dossiers').innerHTML=header(picks.length?'La sélection':'Dossiers et théories',B+'pages/theories.html','Toutes les théories')+grid(dossiers);
  const options=reviews.filter(x=>x!==first&&img(x)&&parseFloat((x.rating||'').replace(',','.'))>=4);
  if(!options.length)return;
  let index=Math.floor(Date.parse(C.today())/86400000)%options.length;
  function pick(){
   const a=options[index],t=articleTitle(a.title).split(/ [–—] /);
   const box=$('#ceSoir');box.hidden=false;
   box.innerHTML='<a href="'+e(a.url)+'" aria-label="'+e(t[0])+'">'+pic(a)+'</a><div><span class="oc-kicker">Que regarder ce soir ?</span><h2>'+e(t[0])+'</h2><p>'+e(t.slice(1).join(' – ')||'Une critique à découvrir dans les archives.')+'</p><a class="more" href="'+e(a.url)+'">Lire la critique →</a>'+(options.length>1?'<button class="pick-again" type="button">Une autre idée</button>':'')+'</div>';
   const b=box.querySelector('button');if(b)b.onclick=()=>{index=(index+1)%options.length;pick();box.querySelector('button').focus({preventScroll:true})};
  }
  pick();
 }
 let links=[cfg.une,...(cfg.choix||[])];
 render(links);
 if(/^https:\/\/docs\.google\.com\/spreadsheets\/d\/e\/[\w-]+\/pub\?.*output=csv/.test(cfg.feuille||'')){
  const r=await fetch(cfg.feuille,{credentials:'omit',referrerPolicy:'no-referrer'});if(!r.ok)return;
  const lines=(await r.text()).replace(/^\uFEFF/,'').split(/\r?\n/).map(x=>x.trim().replace(/^"|"$/g,'')).filter(Boolean);
  if(byUrl(lines[0]))render(lines.slice(0,4));
 }
}
$('.oc-front').addEventListener('error',ev=>{if(ev.target.tagName==='IMG'&&ev.target.closest('.story-pic'))ev.target.remove()},true);
compose().catch(()=>{});
})();
