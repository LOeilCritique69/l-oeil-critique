/* Outils communs aux rubriques du magazine. */
(function(host){
'use strict';
const base='/l_oeil_critique/',api='https://script.google.com/macros/s/AKfycbwQe6wGGkeOKyNqnrSPbn4ybjaP9ktf-LkMqTTQYNDPGfGAUx6j0wAH4ELj5eH8AHVoyA/exec';
const plain=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const norm=s=>plain(s).replace(/œ/g,'oe').replace(/[^a-z0-9]+/g,' ').trim();
const safe=s=>{if(typeof s!=='string'||/[\x00-\x1f\\]/.test(s))return '';
 if(/^\/(?!\/)/.test(s))return s;
 try{const u=new URL(s);return u.protocol==='https:'&&!u.username&&!u.password?u.href:''}catch{return ''}};
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function hash(s){let h=2166136261;for(const c of String(s))h=Math.imul(h^c.codePointAt(0),16777619);return (h>>>0).toString(36)}
const slug=s=>(norm(s).replace(/ /g,'-').slice(0,55)||'titre')+'-'+hash(s);
const season=s=>+(norm(s).match(/\b(?:saison|season|s) *(\d{1,3})\b/)||[])[1]||0;
const clean=s=>String(s||'').replace(/\[[^\]]+\]/g,(tag,i)=>i===0?tag:' ').replace(/\s+/g,' ').trim();
const titleOnly=s=>clean(s).replace(/(?:\s*[-:–—]\s*|\s+)(?:[eé]pisodes?|[eé]p)\.?\s*\d+.*$/i,'').trim();
const key=s=>norm(clean(s)).replace(/\b(?:saison|season|s) *(\d+)\b/g,'s$1');
const iso=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const typeName={film:'Film',serie:'Série',jeu:'Jeu vidéo',anime:'Animation',autre:'Sortie'};
const kind=s=>/jeu|game/.test(norm(s))?'jeu':/serie|television/.test(norm(s))?'serie':/anime|animation/.test(norm(s))?'anime':/film|cinema/.test(norm(s))?'film':'autre';
const filmId=(type,id,n=0)=>type+'-'+id+(n?'-s'+n:'');
const articleTitle=t=>String(t||'').replace(/^L['’]Œil Critique\s*\|\s*/i,'');
const stamp=d=>iso(d)?new Intl.DateTimeFormat('fr-FR',{dateStyle:'long',timeZone:'Europe/Paris'}).format(new Date(d+'T12:00Z')):'';
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris'}).format(new Date());
const briefId=x=>'breve-'+hash(x.id||x.url||norm(x.titre));
const briefURL=x=>base+'news/Accueil.html?semaine='+encodeURIComponent(x.semaine)+'#'+briefId(x);
function validNews(x){return !!(x&&iso(x.semaine)&&typeof x.titre==='string'&&x.titre.trim()&&typeof x.resume==='string'&&x.resume.trim()&&(!x.statut||x.statut==='Publié')&&[x,...(Array.isArray(x.sources)?x.sources:[])].some(a=>safe(a?.url).startsWith('https:')))}
function dateInfo(x){
 const status=norm([x.statutDate,x.dateStatus,x.statutSortie,x.releaseStatus,x.status,x.statut,x.statutTemps,x.titre?.match?.(/\[[^\]]+\]/g)].join(' '));
 const state=x.cancelled===true||x.annule===true||/annul|cancel/.test(status)?'Annulée':x.postponed===true||/report|postpon|delay/.test(status)?'Reportée':'';
 const date=String(x.isoDate||[x.annee,String(x.mois).padStart(2,'0'),String(x.jour).padStart(2,'0')].join('-')).slice(0,10);
 return {status:state,date:iso(date)&&(!x.precisionDate||['jour','day','exacte','exact'].includes(norm(x.precisionDate)))?date:''};
}
function dateValide(x){
 if(!x||!(x.titrePropre||x.titre))return false;
 const d=dateInfo(x);return !!d.date&&!d.status;
}
function attachCalendar(works,items){
 const added=new Map();
 for(const x of items||[]){
  const raw=x?.titrePropre||x?.titre;
  if(typeof raw!=='string'||!raw.trim())continue;
  const k=kind(x.categorie),title=(k==='film'||k==='jeu'?clean(raw):titleOnly(raw));
  if(!title)continue;
  const id=[k,x.tmdb_id||x.tmdbId||'',key(title),x.seriesSeason||x.seasonNumber||''].join('|');
  if(!added.has(id))added.set(id,{title,kind:k,image:safe(x.affiche),dates:[]});
  added.get(id).dates.push({title:raw,...dateInfo(x),platform:x.plateforme||'',featured:x.featured===true||x.editorialFeatured===true});
 }
 works.push(...added.values());return works;
}
function similarity(a,b){
 if(a===b)return true;if(Math.abs(a.length-b.length)>1)return false;
 if(b.length>a.length)return similarity(b,a);
 let i=0;while(i<b.length&&a[i]===b[i])i++;
 if(a.length!==b.length)return a.slice(i+1)===b.slice(i);
 return a.slice(i+1)===b.slice(i+1)||(a[i]===b[i+1]&&a[i+1]===b[i]&&a.slice(i+2)===b.slice(i+2));
}
function score(query,record){
 const q=norm(query).slice(0,120),name=record._name??norm(record.title),terms=record._terms||name;
 if(!q)return 1;
 if(q===name)return 110;
 if(name.startsWith(q))return 98;
 if(name.includes(q))return 86;
 if(terms.includes(q)||terms.replace(/ /g,'').includes(q.replace(/ /g,'')))return 73;
 const words=terms.split(' '),parts=q.split(' ');
 const has=k=>/^\d+$/.test(k)?words.includes(k):terms.includes(k);
 if(parts.every(has))return 62;
 return parts.every(k=>has(k)||(k.length>=5&&words.some(w=>similarity(k,w))))?40:0;
}
function searchable(x){x._name=norm(x.title);x._terms=norm([x.title,x.description,x.type,...(x.aliases||[])].join(' '));return x}
const core={base,api,plain,norm,safe,esc,hash,key,iso,stamp,today,typeName,kind,articleTitle,briefId,briefURL,validNews,dateValide,attachCalendar,score,searchable};
if(typeof module!=='undefined'&&module.exports)module.exports=core;else host.OC=core;
})(globalThis);
