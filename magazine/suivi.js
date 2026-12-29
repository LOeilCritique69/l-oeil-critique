(function(host){
'use strict';
if(host.Suivi)return;
const C=host.OC,labels={renouvelee:'Renouvelée',annulee:'Annulée',terminee:'Terminée',finale:'Dernière saison',attente:'En attente'};
const labelsPL={renouvelee:'Renouvelées',annulee:'Annulées',terminee:'Terminées',finale:'Dernière saison',attente:'En attente'};
const states=Object.keys(labels);
const normalize=s=>C.norm(s).replace(/ /g,'');
const id=x=>normalize(x.titre)+'-'+normalize(x.plateforme);
const address=x=>'/series/?serie='+encodeURIComponent(id(x));
const line=(x,n)=>typeof x==='string'&&x.trim()&&x.length<=n;
function ok(x){
 return x&&line(x.titre,170)&&line(x.plateforme,80)&&normalize(x.titre)&&normalize(x.plateforme)&&states.includes(x.statut)&&C.iso(x.date)&&x.date<=C.today()&&line(x.source,120)&&line(x.texte,1600)&&C.safe(x.url).startsWith('https:')&&(!x.publication||x.publication==='Publié');
}
function assemble(data){
 const all=new Map();
 for(const x of data.filter(ok)){
  const k=id(x);
  if(!all.has(k))all.set(k,[]);
  const a=all.get(k);
  const prev=a.findIndex(y=>y.url===x.url&&y.date===x.date&&y.statut===x.statut);
  if(prev<0)a.push(x);else if(!x.article&&(x.officiel||!a[prev].officiel))a[prev]=x;
 }
 const rows=[];
 for(const a of all.values()){
  a.sort((x,y)=>y.date.localeCompare(x.date)||Number(!!y.officiel)-Number(!!x.officiel));
  const top=a[0];
  const conflict=a.some(x=>x.date===top.date&&x.statut!==top.statut&&!!x.officiel===!!top.officiel);
  rows.push({...top,statut:conflict?'attente':top.statut,conflict,history:a});
 }
 return rows.sort((a,b)=>b.date.localeCompare(a.date)||a.titre.localeCompare(b.titre,'fr'));
}
// Seuls les titres déclaratifs et non ambigus sont repris automatiquement.
function fromBrief(x){
 if(!C.validNews(x)||x.info==='Rumeur'||!C.iso(x.datePub)||x.datePub>C.today()||/[?？]/.test(x.titre))return null;
 const m=x.titre.trim().match(/^«\s*([^«»]+?)\s*»\s*(?::|est)\s*(renouvelée|annulée|terminée|en attente|dernière saison)(?: pour (?:une |la )?saison (\d{1,2}))? sur (Netflix|Apple TV\+?|HBO Max|Disney\+|Prime Video|Canal\+|Paramount\+|Arte|France TV)\.?$/i);
 if(!m||/\b(?:rumeur|pourrait|peut-être|serait|hypothèse|démenti|dément|incertain)\b/i.test(x.resume))return null;
 const statut=states.find(k=>C.norm(labels[k])===C.norm(m[2]));
 const row={titre:m[1],plateforme:m[4].replace(/Apple TV\+/i,'Apple TV'),statut,date:x.datePub,source:x.source,url:x.url,texte:x.resume,officiel:false,article:C.briefURL(x)};
 return ok(row)?row:null;
}
async function request(path,timeout=9000){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeout);
 try{const r=await fetch(path,{credentials:'omit',signal:controller.signal,referrerPolicy:'no-referrer'});if(!r.ok)throw Error('HTTP '+r.status);return await r.json()}finally{clearTimeout(timer)}
}
let basePromise,livePromise;
function base(){return basePromise||(basePromise=request('/magazine/series.json').then(x=>x.filter(ok)).catch(()=>[]))}
async function update(){
 const latest=[];
 for(let page=1;page<=10;page++){
  const d=await request(C.api+'?type=actus&obs=1&page='+page);
  if(d.observatoireIndisponible)throw Error("Suivi indisponible");
  if(!Array.isArray(d.items)||d.type!=='actus'||!Number.isInteger(d.total)||d.page!==page)throw Error('Format');
  if(page===1&&Array.isArray(d.observatoire))latest.push(...d.observatoire.filter(ok));
  latest.push(...d.items.map(fromBrief).filter(Boolean));
  if(!d.items.length||page*12>=d.total)break;
 }
 return latest;
}
function live(){
 if(livePromise)return livePromise;
 const cacheKey='oc-series-public-1';
 let cache;
 try{cache=JSON.parse(localStorage.getItem(cacheKey))}catch{}
 const cached=Array.isArray(cache?.data)?cache.data.filter(ok):[];
 if(Array.isArray(cache?.data)&&Date.now()>=cache.ts&&Date.now()-cache.ts<300000)return Promise.resolve({data:cached});
 livePromise=update().then(data=>{
   try{localStorage.setItem(cacheKey,JSON.stringify({ts:Date.now(),data}))}catch{}
   return {data};
 }).catch(()=>({data:cached,offline:true})).finally(()=>{livePromise=null});
 return livePromise;
}
host.Suivi={labels,labelsPL,states,id,address,ok,assemble,fromBrief,request,base,live,normalize};
})(globalThis);
