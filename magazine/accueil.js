(function(){
'use strict';
const C=window.OC,S=window.Suivi,{esc:e,safe,iso,stamp,articleTitle,base:B}=C;
const $=sel=>document.querySelector(sel);
const header=(name,url,label)=>'<div class="edition-head"><h2>'+e(name)+'</h2><a href="'+e(url)+'">'+e(label)+' →</a></div>';
function focusSeries(records){
 const rows=S.assemble(records),selection=[];
 for(const x of rows){
  if(selection.length===4)break;
  if(!selection.some(y=>y.statut===x.statut))selection.push(x);
 }
 for(const x of rows)if(selection.length<4&&!selection.includes(x))selection.push(x);
 if(!selection.length)return;
 selection.sort((a,b)=>b.date.localeCompare(a.date));
 $('#obsTeaser').innerHTML=header('Quelles séries auront une suite ?','/series/','Voir l’observatoire')+
 '<div class="decisions">'+selection.map(x=>'<a class="decision" href="'+S.address(x)+'"><span class="badge '+x.statut+'">'+S.labels[x.statut]+'</span><strong>'+e(x.titre)+'</strong><span class="byline">'+e(x.plateforme)+' · '+(x.officiel?'Officiel':'Presse')+'</span><span class="byline">'+e(stamp(x.date))+'</span></a>').join('')+'</div>';
}
S.base().then(a=>{focusSeries(a);S.live().then(b=>focusSeries(a.concat(b.data)))});
async function compose(){
 window.ocArticles=S.request(B+'assets/data/articles_index.json').catch(err=>{window.ocArticles=null;throw err});
 const [raw,cfg]=await Promise.all([window.ocArticles,S.request('/magazine/redaction.json').catch(()=>({}))]);

 document.dispatchEvent(new CustomEvent('oc:attendus',{detail:cfg.attendus}));
 const articles=raw.filter(a=>a.url?.startsWith(B+'articles/')&&iso(a.date)&&a.date<=C.today()).sort((a,b)=>b.date.localeCompare(a.date));
 if(!articles.length)return;
 const path=s=>{try{return decodeURI(new URL(s,location.href).pathname).replace(/\.html$/,'')}catch{return ''}};
 const byUrl=url=>url&&articles.find(a=>path(a.url)===path(url));
 const reviews=articles.filter(a=>a.type==='Review');
 const img=a=>safe(typeof a.image==='string'?a.image:a.image?.src);
 let mask=false;
 try{mask=localStorage.getItem('oc-critiques-notes')==='non'}catch{}
 const pic=a=>'<span class="story-pic"><i aria-hidden="true">Œ</i>'+(img(a)?'<img alt="" loading="lazy" decoding="async" src="'+e(img(a))+'">':'')+(a.rating&&!mask?'<b>'+e(a.rating)+'</b>':'')+'</span>';
 function render(links){
  const first=byUrl(links[0])||articles.find(a=>img(a));
  if(!first)return;
  const h=$('.hp-hero'),bg=h.querySelector('img');
  const choices=[...new Set([first,...links.slice(1).map(byUrl),articles.find(x=>x.type==='Théories'&&img(x)&&x!==first),...reviews])].filter(x=>x&&img(x)).slice(0,3);
  const pager=h.querySelector('.oc-pages');
  let current=0,ticket=0;
  function lead(first){
   bg.removeAttribute('srcset');bg.src=img(first);
   h.querySelector('.hp-eyebrow').textContent=(first.type==='Review'?'Le verdict':first.type)+' · '+stamp(first.date);
   $('#hp-hero-title').textContent=articleTitle(first.title);
   const p=h.querySelector('p');p.textContent=first.rating&&!mask?'La note de la rédaction · '+first.rating:articleTitle(first.description)!==articleTitle(first.title)?articleTitle(first.description):'';
   const c=h.querySelector('a');c.href=first.url;c.textContent=first.type==='Review'?'Lire la critique →':'Lire l’article →';
  }
  function show(n){
   const next=choices[n],cover=new Image(),token=++ticket;
   if(!next)return;
   cover.onload=()=>{
    if(ticket!==token)return;
    lead(next);current=n;
    pager.querySelector('span').textContent='0'+(n+1)+' / 0'+choices.length;
    pager.hidden=choices.length<2;
   };
   cover.onerror=()=>{if(token===ticket)pager.querySelector('span').textContent='Image indisponible'};
   cover.src=img(next);
  }
  pager.querySelectorAll('button').forEach((el,i)=>el.onclick=()=>show((current+(i?1:-1)+choices.length)%choices.length));
  show(0);
  const picks=[...new Set(links.slice(1).map(byUrl).filter(Boolean))].slice(0,3);
  const dossiers=picks.length?picks:articles.filter(a=>a!==first&&a.type==='Théories'&&img(a)).slice(0,3);
  const grid=items=>'<div class="edition-grid">'+items.map(a=>'<a class="story" href="'+e(a.url)+'">'+pic(a)+'<span><strong>'+e(articleTitle(a.title))+'</strong><span class="byline">'+e(stamp(a.date))+'</span></span></a>').join('')+'</div>';
  $('#critiques').innerHTML=header('Dernières critiques',B+'reviews.html','Toutes les critiques')+grid(reviews.filter(a=>a!==first).slice(0,3));
  $('#dossiers').innerHTML=header(picks.length?'La sélection':'Dossiers et théories',B+'pages/theories.html','Toutes les théories')+grid(dossiers);
  const format=x=>/\/series\//i.test(x.url)?'Série':'Film';
  const pool=reviews.filter(x=>x!==first&&img(x)&&parseFloat((x.rating||'').replace(',','.'))>=4);
  if(!pool.length)return;
  let options=pool,filter='';
  const labels=[...new Set(pool.map(format))].sort();
  const controls=labels.length<2?'':'<div class="pick-types" role="group" aria-label="Format de la suggestion">'+['',...labels].map(k=>'<button type="button" data-choice="'+k+'">'+(k||'Tout')+'</button>').join('')+'</div>';
  let index=Math.floor(Date.parse(C.today())/86400000)%options.length;
  function pick(){
   const a=options[index],t=articleTitle(a.title).split(/ [–—] /);
   const box=$('#ceSoir');box.hidden=false;
   box.innerHTML='<a href="'+e(a.url)+'" aria-label="'+e(t[0])+'">'+pic(a)+'</a><div><span class="oc-kicker">Que regarder ce soir ?</span>'+controls+'<h2>'+e(t[0])+'</h2><p>'+e(t.slice(1).join(' – ')||'Une critique à découvrir dans les archives.')+'</p><a class="more" href="'+e(a.url)+'">Lire la critique →</a>'+(options.length>1?'<button class="pick-again" type="button">Une autre idée</button>':'')+'</div>';
   box.querySelectorAll('[data-choice]').forEach(ctrl=>{
    const f=ctrl.dataset.choice;
    ctrl.setAttribute('aria-pressed',String(f===filter));
    ctrl.onclick=()=>{
     if(f===filter)return;
     filter=f;options=pool.filter(x=>!filter||format(x)===filter);
     index=0;pick();box.querySelector('[data-choice="'+f+'"]').focus({preventScroll:true});
    };
   });
   const b=box.querySelector('.pick-again');if(b)b.onclick=()=>{index=(index+1)%options.length;pick();box.querySelector('.pick-again').focus({preventScroll:true})};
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
