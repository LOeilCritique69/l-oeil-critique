(function(){
'use strict';
const C=window.OC;
const pages=new Map();
async function archive(n){
 if(!pages.has(n)){
  const req=window.Suivi.request(C.api+'?type=actus&page='+n).then(d=>{
   if(d.type!=='actus'||!Array.isArray(d.items)||d.page!==n||!Number.isInteger(d.total))throw Error();
   return d;
  }).catch(err=>{pages.delete(n);throw err});
  pages.set(n,req);
 }
 return pages.get(n);
}
function subject(x,extra){
 const id=String(x.tmdb||'').match(/^https:\/\/www\.themoviedb\.org\/(movie|tv)\/(\d+)\/?$/);
 if(id)return id[1]+'/'+id[2];
 if(typeof extra.sujet==='string'&&extra.sujet.trim())return 'sujet/'+extra.sujet.trim();
 return '';
}
window.ocHistorique=function(body,x,extra,settings){
 const key=subject(x,extra);if(!key)return;
 const detail=document.createElement('details'),head=document.createElement('summary'),div=document.createElement('div'),load=document.createElement('button');
 detail.className='oc-timeline';head.textContent='Historique du sujet';load.type='button';load.textContent='Voir les éditions plus anciennes';
 detail.append(head,div,load);body.append(detail);
 let page=1,done=false,busy=false;
 const seen=new Set([C.briefId(x)]);
 async function more(){
  if(done||busy)return;
  busy=true;load.disabled=true;load.textContent='Recherche…';
  try{
   for(let i=0;i<3;i++){
    const d=await archive(page);
    for(const a of d.items){
     if(!C.validNews(a)||seen.has(C.briefId(a))||subject(a,settings[a.url]||{})!==key)continue;
     seen.add(C.briefId(a));
     const link=document.createElement('a');link.href=C.briefURL(a);link.textContent=(C.stamp(a.datePub)||C.stamp(a.semaine))+' · '+a.titre;div.append(link);
    }
    if(!d.items.length||page*12>=d.total){done=true;break}
    page++;
   }
   load.hidden=done;load.textContent='Voir les éditions plus anciennes';
   if(done&&!div.children.length)div.textContent='Aucune autre publication liée pour le moment.';
  }catch{load.textContent='Réessayer'}finally{load.disabled=false;busy=false}
 }
 detail.ontoggle=()=>{if(detail.open&&page===1)more()};load.onclick=more;
};
})();
