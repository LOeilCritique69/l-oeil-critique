
"use strict";
/* ═══ Config ═══ */
const GAS_URL="https://script.google.com/macros/s/AKfycbwQe6wGGkeOKyNqnrSPbn4ybjaP9ktf-LkMqTTQYNDPGfGAUx6j0wAH4ELj5eH8AHVoyA/exec";
const TOKEN="";
const IMG="https://image.tmdb.org/t/p/w500";
const IGDB_PROXY="/.netlify/functions/igdb";
const CACHE_KEY="calendrier_sorties_cache_v10",PREF="loeil_calendrier_prefs_v4",FAVK="loeil_calendrier_favs_v1",REV_CACHE_KEY="loeil_sitemap_reviews_v1",POLL=18e4,PAGE=60;
const MOIS=["Janvier","Février","Mars","Avril","Mai","Juin","Juillet","Août","Septembre","Octobre","Novembre","Décembre"];
const MCOURT=["janv","févr","mars","avr","mai","juin","juil","août","sept","oct","nov","déc"];
const JOURS=["dim","lun","mar","mer","jeu","ven","sam"];
const CAT_ORDER=["🎬 Films","📺 Séries","🎮 Jeux","🍿 Animés","🎪 Événements","🎵 Music","📦 Autre"];
const KC={"🎬 Films":"k-films","📺 Séries":"k-series","🎮 Jeux":"k-jeux","🍿 Animés":"k-animes","🎪 Événements":"k-evenements","🎵 Music":"k-music","📦 Autre":"k-autre","🎬 Films/Séries":"k-films"};
const SAISONS={hiver:["Hiver",0],printemps:["Printemps",3],ete:["Été",6],automne:["Automne",9]};
const POSTERS=new Set(["🎬 Films","📺 Séries","🎬 Films/Séries","🍿 Animés","🎮 Jeux"]);
const RYT={hebdo:"Hebdo",quotidien:"Quotidien"};

/* ═══ Utilitaires ═══ */
function $(id){return document.getElementById(id)}
const norm=s=>(s||"").toString().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim(),MN=MOIS.map(norm),pad=n=>String(n).padStart(2,"0");
const esc=s=>(s??"").toString().replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const safeUrl=u=>{const t=(u||"").trim();if(!/^https?:\/\/[^\s"'<>]+$/i.test(t))return"";try{return encodeURI(t)}catch(e){return""}};
const cssUrl=u=>`url("${safeUrl(u).replace(/"/g,"%22")}")`;
const kc=c=>KC[c]||"k-autre",emoji=c=>[...(c||"📦")][0],catName=c=>(c||"").replace(/^\S+\s*/,"")||c;
const debounce=(f,ms)=>{let t;return(...a)=>{clearTimeout(t);t=setTimeout(()=>f(...a),ms)}};
const clean=r=>(r||"").replace(/\s*\[[^\]]*\]\s*/g," ").replace(/\s+/g," ").trim();
const search_t=r=>clean(r).replace(/\s*[-–—:]\s*(ep|ép|episode|épisode|jour|partie|part|pt)\.?\s*\d+.*$/i,"").replace(/\s+(ep|ép|episode|épisode)\.?\s*\d+.*$/i,"").replace(/\s*\((finale|final)\)\s*$/i,"").replace(/\s+(S|saison\s*)\d+$/i,"").trim();
$("propose").href=GAS_URL+"?vue=ajouter";

/* ═══ Pont automatique vers les critiques publiées sur L'Œil Critique (sitemap.xml) ═══ */
let SITE_ARTICLES=[];
const slugNorm=s=>norm(s).replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"");
async function loadSiteReviews(){
  try{
    const cached=JSON.parse(localStorage.getItem(REV_CACHE_KEY)||"null");
    if(cached&&Date.now()-cached.t<432e5&&Array.isArray(cached.list)){
      SITE_ARTICLES=cached.list;
      if(ITEMS.length)render();
      return;
    }
  }catch(e){}
  try{
    const r=await fetch("/sitemap.xml");
    if(!r.ok)return;
    const xml=await r.text();
    const locs=[...xml.matchAll(/<loc>([^<]+)<\/loc>/gi)].map(m=>m[1].trim());
    const parsed=[];
    for(const loc of locs){
      const m=loc.match(/\/articles\/(reviews\/(?:films|SERIES)|theories)\/([^/?#]+)\.html/i);
      if(!m)continue;
      const typePath=m[1];
      const type=typePath.toLowerCase();
      const rawSlug=decodeURIComponent(m[2]);
      const cleanSlug=slugNorm(rawSlug.replace(/^(critique|avis|analyse|nos-predictions)-/i,""));
      if(cleanSlug.length>=3){
        parsed.push({
          type,
          slug:cleanSlug,
          relUrl:`../articles/${typePath}/${encodeURIComponent(rawSlug)}.html`
        });
      }
    }
    SITE_ARTICLES=parsed;
    try{localStorage.setItem(REV_CACHE_KEY,JSON.stringify({t:Date.now(),list:parsed}))}catch(e){}
    if(ITEMS.length)render();
  }catch(e){}
}
function findSiteArticle(it){
  if(!SITE_ARTICLES.length)return null;
  const s1=slugNorm(search_t(it.propre));
  const s2=slugNorm(it.propre);
  if(s1.length<3)return null;
  return SITE_ARTICLES.find(a=>a.slug===s1||a.slug===s2||(s1.length>=6&&(a.slug.includes(s1)||s1.includes(a.slug))))||null;
}

/* ═══ Dates ═══ */
const today=(()=>{const p=Object.fromEntries(new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Paris",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date()).map(x=>[x.type,x.value]));return new Date(+p.year,+p.month-1,+p.day,12)})();
const mk=(y,m,d)=>new Date(y,m,d,12).getTime(),valid=(y,m,d)=>{const t=new Date(y,m-1,d,12);return t.getFullYear()===y&&t.getMonth()===m-1&&t.getDate()===d};
function parseDate(str){
  const U={kind:"inconnue",sortKey:Infinity};if(!str)return U;
  let s=str.toString().trim().replace(/(\b\d{4}\b)\s+\1/g,"$1");if(s[0]==="/")s=s.slice(1).trim();
  let m=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:T.*)?$/);
  if(m){const a=+m[1],mo=+m[2]-1,j=+m[3];return mo>=0&&mo<12&&valid(a,mo+1,j)?{kind:"jour",jour:j,mois:mo,annee:a,sortKey:mk(a,mo,j)}:U}
  m=s.match(/^(\?|\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})$/);
  if(m){let a=+m[3];if(a<100)a+=2000;const mo=+m[2];if(mo>=1&&mo<=12){if(m[1]==="?")return{kind:"mois",mois:mo-1,annee:a,sortKey:mk(a,mo-1,28)};if(valid(a,mo,+m[1]))return{kind:"jour",jour:+m[1],mois:mo-1,annee:a,sortKey:mk(a,mo-1,+m[1])}}return U}
  m=s.match(/^(\d{1,2})[\/.\-](\d{2,4})$/);if(m){const mo=+m[1]-1;let a=+m[2];if(a<100)a+=2000;if(mo>=0&&mo<12)return{kind:"mois",mois:mo,annee:a,sortKey:mk(a,mo,28)}}
  m=s.match(/^([A-Za-zÀ-ÿ]+)\s+(\d{4})$/);
  if(m){const w=norm(m[1]),a=+m[2],i=MN.indexOf(w);if(i>-1)return{kind:"mois",mois:i,annee:a,sortKey:mk(a,i,28)};if(SAISONS[w])return{kind:"saison",saison:SAISONS[w][0],moisDebut:SAISONS[w][1],annee:a,sortKey:mk(a,SAISONS[w][1],15)}}
  m=s.match(/^(\d{4})$/);if(m)return{kind:"annee",annee:+m[1],sortKey:mk(+m[1],11,31)};
  return U}
function parseApi(s){
  if(s.isoDate){const p=parseDate(s.isoDate);if(p.kind==="jour")return p}
  if(s.annee&&s.mois&&s.jour&&valid(+s.annee,+s.mois,+s.jour))return{kind:"jour",jour:+s.jour,mois:+s.mois-1,annee:+s.annee,sortKey:mk(+s.annee,+s.mois-1,+s.jour)};
  if(s.saison&&s.annee){const k=norm(s.saison);if(SAISONS[k])return{kind:"saison",saison:SAISONS[k][0],moisDebut:SAISONS[k][1],annee:+s.annee,sortKey:mk(+s.annee,SAISONS[k][1],15)}}
  if(s.periode){const p=parseDate(s.periode);if(p.kind!=="inconnue")return p}
  if(s.annee&&s.mois>=1&&s.mois<=12)return{kind:"mois",mois:+s.mois-1,annee:+s.annee,sortKey:mk(+s.annee,+s.mois-1,28)};
  if(s.annee)return{kind:"annee",annee:+s.annee,sortKey:mk(+s.annee,11,31)};
  return{kind:"inconnue",sortKey:Infinity}}
const daysUntil=ts=>{const t=new Date(ts);t.setHours(12,0,0,0);return Math.round((t-today)/864e5)};
function endOf(p){if(p.kind==="mois")return new Date(p.annee,p.mois+1,0,12).getTime();if(p.kind==="saison")return new Date(p.annee,p.moisDebut+3,0,12).getTime();if(p.kind==="annee")return new Date(p.annee,11,31,12).getTime();return p.sortKey}

/* ═══ État & préférences (Cookies permanents pour les favoris) ═══ */
const DEF={categories:[],platform:"TOUS",period:"TOUS",view:"mois",frenchDates:false,rythme:"TOUS",vu:"TOUS"};
function getCookie(name){
  const p=document.cookie.split(";").map(s=>s.trim()).find(s=>s.startsWith(name+"="));
  return p?decodeURIComponent(p.slice(name.length+1)):null;
}
function setCookie(name,value,maxAge=34560000){
  document.cookie=`${name}=${encodeURIComponent(value)}; Max-Age=${maxAge}; Expires=Fri, 31 Dec 9999 23:59:59 GMT; Path=/; SameSite=Lax${location.protocol==="https:"?"; Secure":""}`;
}
function readPrefs(){try{const raw=getCookie(PREF);if(!raw)return{...DEF};const o=JSON.parse(raw);
  return{categories:Array.isArray(o.categories)?o.categories.filter(x=>typeof x==="string"):[],platform:typeof o.platform==="string"?o.platform:"TOUS",period:["TOUS","avenir","passees"].includes(o.period)?o.period:"avenir",view:["agenda","affiches","mois","semaine"].includes(o.view)?o.view:"agenda",frenchDates:o.frenchDates!==false,rythme:["unique","hebdo","quotidien"].includes(o.rythme)?o.rythme:"TOUS",vu:["oui","non"].includes(o.vu)?o.vu:"TOUS"}}catch(e){return{...DEF}}}
function readFavs(){
  try{const copy=JSON.parse(localStorage.getItem(FAVK));if(Array.isArray(copy))return new Set(copy.filter(x=>typeof x==="string"))}catch{}
  try{
    const c=getCookie(FAVK);
    if(c){const arr=JSON.parse(c);if(Array.isArray(arr))return new Set(arr.filter(x=>typeof x==="string"))}
    const ls=JSON.parse(localStorage.getItem(FAVK)||"[]");
    if(Array.isArray(ls)&&ls.length){const s=new Set(ls.filter(x=>typeof x==="string"));setCookie(FAVK,JSON.stringify([...s]));return s}
  }catch(e){}
  return new Set();
}
const sp=readPrefs();let onlyFav=false,favs=readFavs();
const favKey=it=>norm(search_t(it.propre)),isFav=it=>favs.has(favKey(it));
const WATCH_KEY="loeil_watchlist_v1",KNOWN_KEY="loeil_calendar_known_v1",RECENT_KEY="loeil_calendar_recent_v1",DATE_SNAPSHOT_KEY="loeil_calendar_date_snapshot_v1",DATE_HISTORY_KEY="loeil_calendar_date_history_v1";
const readLocalObject=key=>{try{const v=JSON.parse(localStorage.getItem(key)||"{}");return v&&typeof v==="object"&&!Array.isArray(v)?v:{}}catch(e){return{}}};
let watchlist=readLocalObject(WATCH_KEY),recentItems=readLocalObject(RECENT_KEY),dateSnapshots=readLocalObject(DATE_SNAPSHOT_KEY),dateHistory=Array.isArray(readLocalObject(DATE_HISTORY_KEY).items)?readLocalObject(DATE_HISTORY_KEY).items:[];
const WATCH_STATUS={decouvrir:"À découvrir",attente:"En attente",vu:"Vu",abandonne:"Abandonné"};
const getWatch=it=>watchlist[favKey(it)]||null;
function saveWatchlist(){try{localStorage.setItem(WATCH_KEY,JSON.stringify(watchlist))}catch(e){console.warn("Watchlist non enregistrée : stockage indisponible",e)}}
function setWatch(it,patch){const key=favKey(it),old=watchlist[key]||{status:it.vu?"vu":"decouvrir",note:"",remind:false,remindedFor:""};watchlist[key]={...old,...patch,updatedAt:Date.now()};saveWatchlist()}
function removeWatch(it){delete watchlist[favKey(it)];saveWatchlist()}
function watchPanelHTML(it){const w=getWatch(it);return`<section class="watch-panel" data-watch-panel="${it._id}"><div class="watch-panel__head"><strong>Ma watchlist</strong>${w?`<button class="watch-empty-action" type="button" data-watch-toggle="${it._id}">Retirer de ma sélection</button>`:`<button class="watch-empty-action" type="button" data-watch-toggle="${it._id}">+ Ajouter à ma sélection</button>`}</div>${w?`<div class="watch-panel__grid"><label class="watch-field">Mon suivi<select data-watch-status="${it._id}">${Object.entries(WATCH_STATUS).map(([v,l])=>`<option value="${v}" ${w.status===v?"selected":""}>${l}</option>`).join("")}</select></label><label class="watch-field watch-field--wide">Ma note personnelle<textarea data-watch-note="${it._id}" maxlength="500" placeholder="Pourquoi cette œuvre m'intéresse…">${esc(w.note||"")}</textarea></label></div><label class="watch-check"><input type="checkbox" data-watch-reminder="${it._id}" ${w.remind?"checked":""} ${eff(it).kind!=="jour"?"disabled":""}> Me rappeler la veille de la sortie</label><p class="watch-help">Données privées à ce navigateur. Les rappels fonctionnent uniquement lorsque le calendrier est ouvert et que les notifications sont autorisées.</p>`:`<p class="watch-help">Ajoute cette œuvre pour suivre son statut, prendre une note et activer un rappel navigateur.</p>`}</section>`}
function datePrecision(it){const p=eff(it);return p.kind==="jour"?"Jour précis indiqué":p.kind==="mois"?"Mois indiqué":p.kind==="saison"?"Saison indiquée":p.kind==="annee"?"Année indiquée":"Date non communiquée"}
function rawDateLabel(s){return(s.dateFormatee||s.isoDate||s.periode||(s.annee&&s.mois&&s.jour?`${s.jour}/${s.mois}/${s.annee}`:s.annee?String(s.annee):"Date non précisée")).toString()}
function dateHistoryFor(it){return dateHistory.filter(x=>x.identity===releaseIdentity(it)||(!x.identity&&x.key===favKey(it)&&ITEMS.filter(y=>favKey(y)===favKey(it)).length===1)).slice(-5).reverse()}
function renderDateHistory(it){const shared=nationalChangesFor(it);if(shared.length)return`<section class="date-history"><h4>Historique partagé · L’Œil Critique</h4>${shared.slice(0,8).map(x=>changeHTML(x,false)).join("")}</section>`;const entries=dateHistoryFor(it);if(!entries.length)return"";return`<section class="date-history"><h4>Historique des dates · détecté sur cet appareil</h4>${entries.map(x=>`<p><b>${new Date(x.at).toLocaleDateString("fr-FR")}</b> · ${esc(DATE_KINDS[x.kind]||"Date modifiée")} : ${esc(x.from)} → ${esc(x.to||"Date non précisée")}</p>`).join("")}</section>`}
function platformSearchUrl(it){return"https://www.google.com/search?"+new URLSearchParams({q:`${it.propre} ${it.plateforme} disponibilité officielle`}).toString()}
function relatedItems(it){return ITEMS.filter(x=>x._id!==it._id&&(it.plateforme&&norm(x.plateforme)===norm(it.plateforme)||x.categorie===it.categorie)).sort((a,b)=>{const sa=(it.plateforme&&norm(a.plateforme)===norm(it.plateforme)?2:0)+(a.categorie===it.categorie?1:0),sb=(it.plateforme&&norm(b.plateforme)===norm(it.plateforme)?2:0)+(b.categorie===it.categorie?1:0);return sb-sa||Math.abs(eff(a).sortKey-eff(it).sortKey)-Math.abs(eff(b).sortKey-eff(it).sortKey)}).slice(0,3)}
function renderRelated(it){const related=relatedItems(it);return related.length?`<section class="related-block"><h4>À découvrir également</h4><div class="related-list">${related.map(x=>`<button type="button" data-related-id="${x._id}">${esc(x.propre)}</button>`).join("")}</div></section>`:""}
function saveFavs(){
  const serialized=JSON.stringify([...favs]);
  setCookie(FAVK,serialized);
  try{localStorage.setItem(FAVK,serialized)}catch(e){}
}

function toggleFav(it){const k=favKey(it);favs.has(k)?favs.delete(k):favs.add(k);saveFavs();buildFilters();render()}
let ITEMS=[],STATS=null,FACETS=null,NEXT_API=null,UPDATED=null,cats=new Set(sp.categories),platform=sp.platform,period=sp.period,view=sp.view,useFR=sp.frenchDates,rythme=sp.rythme,vuF=sp.vu,term="",limit=PAGE,vy=today.getFullYear(),vm=today.getMonth(),lastFocus=null,lastOK=0,loading=null;
let quick="all",dayContext=null;
/* --- Fonctions discrètes : identités, dates, semaines, partage --- */
const AUDIT_KEY="loeil_calendar_date_snapshot_v2";
let audits=readLocalObject(AUDIT_KEY);
const DATE_KINDS={annonce:"Nouvelle date",report:"Date reportée",avance:"Date avancée",modifie:"Date modifiée",annule:"Annulation indiquée",retabli:"Date rétablie"};
const normalizedTitle=it=>norm(it.propre||it.titre).replace(/\s*\[(?:annul[eé]e?|cancelled|report[eé]e?|postponed)\]\s*/gi," ").replace(/\s+/g," ").trim();
const releaseIdentity=it=>{
  const ep=episodeInfo(it), season=ep?.season||it.seriesSeason||+(String(it.titre).match(/(?:\bsaison\s*|\bseason\s*|\bS\s*)(\d{1,3})\b/i)?.[1]||0);
  return JSON.stringify([ep?norm(ep.name):normalizedTitle(it),norm(it.categorie),norm(it.plateforme),ep?.ep||it.episodeNumber||null,ep?.end||null,season||null]);
};
const explicitStatus=s=>{
  const status=norm([s.dateStatus,s.statutDate,s.releaseStatus,s.statutSortie,s.status,s.statut,s.statutTemps].filter(Boolean).join(" "));
  const tags=norm((s.titre||"").match(/\[(?:annul[eé]e?|cancelled|report[eé]e?|postponed)\]/gi)?.join(" ")||"");
  if(s.cancelled===true||s.annule===true||/\b(annulee?|cancelled|canceled|annulation)\b/.test(status+" "+tags))return"annule";
  if(s.postponed===true||/\b(reportee?|postponed|delayed)\b/.test(status+" "+tags))return"report";
  return"";
};
const isCancelled=it=>it.dateStatus==="annule";
const parseStamp=v=>{if(typeof v!=="string"&&typeof v!=="number")return null;const t=typeof v==="number"?v:Date.parse(v);return Number.isFinite(t)&&t>0&&t<=Date.now()+864e5?t:null};
const stampLabel=t=>new Intl.DateTimeFormat("fr-FR",{timeZone:"Europe/Paris",dateStyle:"medium"}).format(new Date(t));
const dateSig=p=>[p.kind,p.annee??"",p.mois??"",p.jour??"",p.moisDebut??"",p.saison??""].join("|");
function snapshotFor(it){
  const p=it.parsed;
  return {sig:dateSig(p),kind:p.kind,atDate:Number.isFinite(p.sortKey)?p.sortKey:null,label:it.label||dateLabel(it),state:it.dateStatus||""};
}
function trackDateChanges(items,now){
  // L'ID de l'API contient la date. La comparaison porte donc sur une
  // identité titre/catégorie/plateforme, uniquement si elle est non ambiguë.
  const groups=new Map();
  items.forEach(it=>{const key=releaseIdentity(it);(groups.get(key)||groups.set(key,[]).get(key)).push(it)});
  const current={};
  const baseline=Object.keys(audits).length>0;
  for(const [key,list] of groups){
    if(list.length!==1){current[key]={ambiguous:true};continue}
    const it=list[0],next=snapshotFor(it),prev=audits[key];
    current[key]=next;
    if(!baseline||!prev||prev.ambiguous)continue;
    let kind="";
    if(next.state==="annule"&&prev.state!=="annule")kind="annule";
    else if(prev.state==="annule"&&next.state!=="annule")kind="retabli";
    else if(next.state==="report"&&prev.state!=="report")kind="report";
    else if(prev.sig!==next.sig){
      if(prev.kind!=="jour"&&next.kind==="jour")kind="annonce";
      else if(prev.kind==="jour"&&next.kind==="jour")kind=next.atDate>prev.atDate?"report":next.atDate<prev.atDate?"avance":"modifie";
      else kind="modifie";
    }
    if(kind)dateHistory.push({identity:key,title:it.propre,kind,from:prev.label,to:next.label,at:now,explicit:next.state===kind});
  }
  // Une disparition du calendrier n'est jamais assimilée à une annulation.
  audits=current;
  try{localStorage.setItem(AUDIT_KEY,JSON.stringify(current))}catch(e){}
}
function lastDateChange(it){const shared=nationalChangesFor(it)[0];if(shared)return shared;return [...dateHistory].reverse().find(x=>x.identity===releaseIdentity(it)&&Date.now()-x.at<=180*864e5)||null}
function currentDateType(it){const last=lastDateChange(it);return it.dateStatus||last?.kind||""}
function dateBadge(it){
  const kind=currentDateType(it);
  if(!kind)return"";
  return `<span class="date-chip ${kind==="annule"?"cancelled":""}" title="${esc(kind===it.dateStatus?"Statut indiqué dans les données":nationalChangesFor(it).length?"Historique partagé du calendrier":"Changement observé sur cet appareil")}">${esc(DATE_KINDS[kind]||"Date modifiée")}</span>`;
}
function sourceInfo(it){
  const current=useFR&&it.fr,explicit=/^(?:verified|verifiee?|confirmee?|checked|official|officielle?|source verifiee?|lien verifiee?)$/.test(norm(it.sourceStatus).replace(/[_-]/g," "));
  const checked=current?it.frCheckedAt:it.verifiedAt;
  const level=isCancelled(it)?"Annulation indiquée":current?"Date France référencée par TMDB":explicit&&it.sourceUrl?"Source déclarée vérifiée":it.sourceUrl?"Lien associé · non vérifié":"Source externe non renseignée";
  return `<details class="fiche-extra"><summary>Fiabilité et sources <small>${esc(datePrecision(it))}</small></summary><div class="fiche-inner"><div class="date-audit">
  <div><b>Niveau de précision</b>${esc(datePrecision(it))} · ${esc(level)}</div>
  <div><b>Source</b>${current&&it.frSourceUrl?`<a href="${esc(it.frSourceUrl)}" target="_blank" rel="noopener noreferrer">TMDB · dates France ↗</a>`:it.sourceUrl?`<a href="${esc(it.sourceUrl)}" target="_blank" rel="noopener noreferrer">${esc(it.sourceLabel||"Consulter la source associée")} ↗</a>`:"Aucune source externe renseignée."}</div>
  <div><b>Dernière vérification de cette date</b>${checked?esc(stampLabel(checked)):"Non renseignée par les données."}${UPDATED? `<br><small>Dernière mise à jour des données : ${esc(stampLabel(UPDATED))} (différente d’une vérification individuelle).</small>`:""}</div></div>
  <p>Une date précise n’est pas automatiquement une date officiellement confirmée. Les changements partagés sont issus du calendrier central. Sans historique partagé pour cette fiche, les observations restent locales à cet appareil.</p>
  ${renderDateHistory(it)}</div></details>`;
}
function episodeInfo(it){
  if(!/s[eé]ries|anim[eé]s/i.test(it.categorie))return null;
  const original=String(it.titre||it.propre);
  const number=original.match(/(?:^|[\s\[\-(])(?:ep(?:isode)?|[ée]p(?:isode)?|e)\.?\s*0*(\d{1,4})(?:\s*[-–à]\s*0*(\d{1,4}))?(?=$|\D)/i);
  const compact=original.match(/\bS(\d{1,3})\s*E(\d{1,4})\b/i);
  const declared=it.episodeNumber;
  const ep=compact?+compact[2]:number?+number[1]:Number.isInteger(declared)&&declared>0?declared:null;
  if(ep===null)return null;
  const season=compact?+compact[1]:+(original.match(/(?:\bsaison\s*|\bseason\s*|\bS\s*)(\d{1,3})(?=\b|\s|E)/i)?.[1]||it.seriesSeason||0);
  let name=original.replace(/\bS\d{1,3}\s*E\d{1,4}\b.*$/i,"").replace(/(?:\s*[-–—:/]\s*|\s+|\[)(?:ep(?:isode)?|[ée]p(?:isode)?|e)\.?\s*\d{1,4}.*$/i,"").replace(/\s*\[(?:hebdo|quotidien|event|special)[^\]]*\]/gi,"").replace(/\s*\(?\[?(?:saison|season|S)\s*\d{1,3}\]?\)?\s*$/i,"").trim().replace(/[\s\-–—:]+$/,"");
  if(!name||name.length<2)return null;
  const key=JSON.stringify([norm(name),season,norm(it.categorie),norm(it.plateforme)]);
  return {key,name,season,ep,end:number?.[2]?+number[2]:null};
}
function episodePanel(it){
  const info=episodeInfo(it);if(!info)return"";
  const list=ITEMS.map(x=>({it:x,ep:episodeInfo(x)})).filter(x=>x.ep?.key===info.key).sort((a,b)=>a.ep.ep-b.ep.ep||eff(a.it).sortKey-eff(b.it).sortKey);
  if(list.length<2)return"";
  const upcoming=list.filter(x=>!isCancelled(x.it)&&isFuture(x.it)).length;
  return `<details class="fiche-extra" data-episodes><summary>Planning des épisodes <small>${list.length} entrées · ${upcoming} à venir</small></summary><div class="fiche-inner"><p><b>${esc(info.name)}${info.season?" · Saison "+info.season:""}</b> · Dates présentes dans le calendrier uniquement.</p><div class="episode-list">${list.map(({it:x,ep})=>`<button type="button" class="episode-line" data-episode-id="${x._id}" aria-current="${x._id===it._id}"><span><b>Épisode ${ep.ep}${ep.end&&ep.end!==ep.ep?"–"+ep.end:""}</b><small>${esc(x.plateforme||catName(x.categorie))}${isCancelled(x)?" · Annulé":""}</small></span><time>${esc(dateLabel(x))}</time></button>`).join("")}</div></div></details>`;
}
function mondayOf(d){return new Date(d.getFullYear(),d.getMonth(),d.getDate()-((d.getDay()+6)%7),12)}
const dateInputKey=d=>d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());
function weekItems(){const start=weekStart.getTime(),end=new Date(weekStart.getFullYear(),weekStart.getMonth(),weekStart.getDate()+7,12).getTime();return ITEMS.filter(it=>{const p=eff(it);return matches(it)&&p.kind==="jour"&&p.sortKey>=start&&p.sortKey<end}).sort((a,b)=>eff(a).sortKey-eff(b).sortKey)}
function renderWeek(){
  renderWeekEditorial();
  const end=new Date(weekStart.getFullYear(),weekStart.getMonth(),weekStart.getDate()+6,12),rows=weekItems(),catsIn=[...new Set(rows.map(it=>it.categorie))];
  const fmt=d=>new Intl.DateTimeFormat("fr-FR",{day:"numeric",month:"long",year:"numeric"}).format(d);
  $("weekLabel").textContent=fmt(weekStart)+" – "+fmt(end);$("weekCount").textContent=rows.length+" sortie"+(rows.length!==1?"s":"")+" datée"+(rows.length!==1?"s":"")+" · hors dates indéterminées";
  if(!rows.length){$("weekGrid").innerHTML='<div class="state"><b>Aucune sortie datée cette semaine.</b>Change de semaine ou élargis les filtres.</div>';return}
  const ordered=[...CAT_ORDER.filter(c=>catsIn.includes(c)),...catsIn.filter(c=>!CAT_ORDER.includes(c))];
  const short=it=>{const p=eff(it);return `${JOURS[new Date(p.annee,p.mois,p.jour,12).getDay()]}. ${pad(p.jour)}`};
  const line=it=>`<button type="button" class="week-entry" data-week-id="${it._id}"><span class="th lz" data-id="${it._id}"><span>${emoji(it.categorie)}</span></span><span><b>${esc(it.propre)}</b><small>${esc(it.plateforme||catName(it.categorie))} ${isPinned(it)?"· Épinglée":""}${isCancelled(it)?" · Annulée":""}</small></span><time>${esc(short(it))}</time></button>`;
  $("weekGrid").innerHTML=Array.from({length:7},(_,i)=>{const d=new Date(weekStart.getFullYear(),weekStart.getMonth(),weekStart.getDate()+i,12), list=rows.filter(it=>{const p=eff(it);return p.annee===d.getFullYear()&&p.mois===d.getMonth()&&p.jour===d.getDate()});return `<section class="week-cat oc-week-day"><div class="week-cat-head"><h4>${esc(new Intl.DateTimeFormat("fr-FR",{weekday:"long",day:"numeric",month:"long"}).format(d))}</h4><small>${list.length} sortie(s)</small></div>${list.length?list.map(line).join(""):'<p class="public-empty">Aucune sortie datée</p>'}</section>`}).join("");
  lazy($("weekGrid"));
}
let toastTimer;
function toast(message){const el=$("calendarToast");el.textContent=message;el.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>{el.hidden=true},3500)}
function shareWork(it){
  const url=new URL(location.href);url.search="";url.hash="fiche="+encodeURIComponent(JSON.stringify([String(it.id),releaseIdentity(it)]));
  const copy=async()=>{try{await navigator.clipboard.writeText(url.href);toast("Lien de la fiche copié.")}catch{prompt("Copie le lien de cette fiche :",url.href)}};copy();
}
let lastDeepLink="";
function openDeepLink(final=false){
  if(!location.hash.startsWith("#fiche=")||lastDeepLink===location.hash)return;
  try{
    const [id,key]=JSON.parse(decodeURIComponent(location.hash.slice(7)));
    const direct=ITEMS.find(x=>String(x.id)===id&&releaseIdentity(x)===key),candidates=ITEMS.filter(x=>releaseIdentity(x)===key);
    const it=direct||(candidates.length===1?candidates[0]:null);
    if(it){lastDeepLink=location.hash;openDrawer([it],it.propre);return}
    if(final){lastDeepLink=location.hash;toast("Cette fiche n’est plus disponible ou son identification a changé.")}
  }catch{if(final){lastDeepLink=location.hash;toast("Lien de fiche non reconnu.")}}
}

let weekStart=mondayOf(today),personalOnly=false,dateFilter="all";
/* CALENDRIER V3 : historique partagé, sélection éditoriale, groupes suivis et signalements. */
let publicEditorial=null,groupFilter="",groupOptions=new Map(),nationalMatches=new Map(),publicByItem=new Map();
const GROUPS_STORAGE="loeil_calendar_followed_groups_v1";
const followedGroups=new Map(Object.entries(readLocalObject(GROUPS_STORAGE)).filter(([k,v])=>typeof v==="string"&&k.length<160&&v.length<100).slice(0,100));
const PRESET_GROUPS=[
  ["Marvel",/\b(marvel|avengers|spider[ -]?man|spider[ -]?verse|daredevil|deadpool|wolverine|x[ -]?men|fantastic four|4 fantastiques|black panther|doctor strange|captain america|iron man|thor|hulk|visionquest|wonder man|punisher|ghost rider|guardians of the galaxy|gardiens de la galaxie)\b/i],
  ["DC",/\b(dc comics|dc universe|batman|superman|supergirl|wonder woman|green lantern|lanterns|aquaman|justice league|peacemaker|suicide squad|clayface|teen titans|titans)\b/i],
  ["Star Wars",/\b(star wars|mandalorian|ahsoka|andor|obi[ -]?wan kenobi|skeleton crew|the acolyte)\b/i],
  ["Harry Potter",/\b(harry potter|fantastic beasts|animaux fantastiques|wizarding world)\b/i],
  ["Pokémon",/\b(pokemon)\b/i],
  ["Resident Evil",/\b(resident evil|biohazard)\b/i],
  ["Le Seigneur des anneaux",/\b(seigneur des anneaux|lord of the rings|hobbit|rings of power|anneaux de pouvoir)\b/i],
  ["Avatar (Pandora)",/\b(avatar\s*[:\-–]\s*(fire and ash|de feu et de cendres|the way of water|la voie de l'eau)|avatar\s+[2-5])\b/i],
  ["Dragon Ball",/\bdragon ball\b/i],["One Piece",/\bone piece\b/i],
  ["Jurassic Park / World",/\bjurassic (park|world)\b/i],
  ["Assassin’s Creed",/\bassassin[’']?s creed\b/i],["Final Fantasy",/\bfinal fantasy\b/i]
];
function groupValues(...values){
  const out=[];
  values.flat(Infinity).forEach(v=>{if(typeof v!=="string")return;v.split(/[;|,]/).forEach(x=>{x=x.trim();if(x&&x.length<=80)out.push(x)})});
  return [...new Set(out)].slice(0,30);
}
function explicitGroupTags(raw){return groupValues(raw.franchise,raw.franchises,raw.saga,raw.sagas,raw.universe,raw.univers,raw.studio,raw.studios,raw.editeur,raw.publisher);}
const groupKey=label=>"tag:"+norm(label);
function groupTags(it){
  const tags=it.groupTags||[], signature=tags.join("\u001f");if(it.groupMemo?.signature===signature)return it.groupMemo.tags;const map=new Map(tags.map(v=>[groupKey(v),{label:v,declared:true}]));
  // Suggestions prudentes uniquement lorsque la fiche ne fournit pas déjà ce groupe.
  const title=norm(it.titre+" "+it.propre);
  PRESET_GROUPS.forEach(([label,re])=>{if(re.test(title)&&!map.has(groupKey(label)))map.set(groupKey(label),{label,declared:false})});
  it.groupMemo={signature,tags:map};return map;
}
function buildGroupOptions(){
  groupOptions=new Map();
  for(const it of ITEMS)for(const [key,tag] of groupTags(it)){
    const old=groupOptions.get(key);
    groupOptions.set(key,{label:old?.label||tag.label,count:(old?.count||0)+1,declared:!!(old?.declared||tag.declared)});
  }
  for(const [key,label] of followedGroups)if(!groupOptions.has(key))groupOptions.set(key,{label,count:ITEMS.filter(it=>groupMatches(it,key)).length,declared:false});
}
function groupMatches(it,key){
  if(!key)return true;
  if(key.startsWith("kw:"))return norm(it.titre+" "+it.propre+" "+(it.groupTags||[]).join(" ")).includes(key.slice(3));
  return groupTags(it).has(key);
}
function isFollowedGroup(it){for(const key of followedGroups.keys())if(groupMatches(it,key))return true;return false}
function groupLabel(key){return groupOptions.get(key)?.label||followedGroups.get(key)||key.replace(/^(tag|kw):/,"")}
function toggleFollowGroup(key,label){
  if(!/^(tag|kw):.{2,150}$/.test(key)||typeof label!=="string"||!label.trim()||label.length>80)return;
  if(followedGroups.has(key))followedGroups.delete(key);else{if(followedGroups.size>=100){toast("Limite de 100 groupes suivis.");return}followedGroups.set(key,label)}
  try{localStorage.setItem(GROUPS_STORAGE,JSON.stringify(Object.fromEntries(followedGroups)))}catch{}
  buildGroupOptions();buildFilters();render();
}
function renderGroupControls(){
  const sel=$("groupSelect");if(!sel)return;const value=groupFilter||sel.value;
  const rows=[...groupOptions].sort((a,b)=>a[1].label.localeCompare(b[1].label,"fr"));
  const declared=rows.filter(x=>x[1].declared),suggested=rows.filter(x=>!x[1].declared);
  const option=([key,x])=>`<option value="${esc(key)}">${esc(x.label)} (${x.count})</option>`;
  sel.innerHTML='<option value="">Choisir un groupe</option>'+ (declared.length?`<optgroup label="Groupes renseignés">${declared.map(option).join("")}</optgroup>`:"")+(suggested.length?`<optgroup label="Suggestions par titres / mots-clés">${suggested.map(option).join("")}</optgroup>`:"");
  if(rows.some(x=>x[0]===value))sel.value=value;
  const k=sel.value||"";$("followGroupButton").disabled=!k;$("browseGroupButton").disabled=!k;$("followGroupButton").textContent=followedGroups.has(k)?"Ne plus suivre":"Suivre";
  $("followedGroupList").innerHTML=followedGroups.size?[...followedGroups].map(([key,label])=>`<span class="group-pill"><button type="button" data-browse-group="${esc(key)}">${esc(label)}</button><button type="button" data-unfollow-group="${esc(key)}" aria-label="Ne plus suivre ${esc(label)}">×</button></span>`).join(""):'<small>Aucun groupe suivi.</small>';
  $("followGroupCount").textContent=followedGroups.size?String(followedGroups.size)+" suivi(s)":"";
}
function browseGroup(key){
  if(!key)return;groupFilter=key;cats.clear();onlyFav=false;personalOnly=false;view="agenda";quick="all";period="avenir";platform="TOUS";dateFilter="all";vuF="TOUS";rythme="TOUS";term="";$("q").value="";$("qx").classList.remove("on");apply();$("main").scrollIntoView?.({block:"start",behavior:"smooth"});
}
function groupFiche(it){
  const tags=groupTags(it);if(!tags.size)return"";
  return `<details class="fiche-extra" data-group-fiche><summary>Franchises et studios <small>${tags.size}</small></summary><div class="fiche-inner"><div class="group-tags">${[...tags].map(([k,t])=>`<button type="button" data-follow-key="${esc(k)}" data-follow-label="${esc(t.label)}" aria-pressed="${followedGroups.has(k)}">${followedGroups.has(k)?"✓ ":"＋ "}${esc(t.label)}${t.declared?"":" (suggestion)"}</button>`).join("")}</div><p>Les groupes suggérés reposent sur les titres. Les groupes suivis rejoignent ton agenda personnel sur cet appareil.</p></div></details>`;
}
const publicKey=it=>JSON.stringify([norm(it.propre||it.titre).replace(/\s+/g," "),norm(it.categorie).replace(/\s+/g," "),norm(it.plateforme).replace(/\s+/g," ")]);
function resolvePublicRow(row){
  const id=String(row.id??"");
  if(id){const matches=ITEMS.filter(it=>String(it.id)===id);if(matches.length===1)return matches[0]}
  const key=String(row.key||"");let found=key?ITEMS.filter(it=>publicKey(it)===key||releaseIdentity(it)===key||JSON.stringify([norm(it.propre),norm(it.categorie),norm(it.plateforme)])===key):[];
  if(found.length===1)return found[0];
  const title=norm(row.title),category=norm(row.category),platform=norm(row.platform);
  if(!title||!category)return null;
  found=ITEMS.filter(it=>(norm(it.titre)===title||norm(it.propre)===title)&&norm(it.categorie)===category&&norm(it.plateforme)===platform);
  return found.length===1?found[0]:null;
}
function parsePublic(raw){
  if(!raw||typeof raw!=="object"||!Array.isArray(raw.history)||!Array.isArray(raw.picks))return null;
  const str=v=>typeof v==="string"?v.slice(0,600):v==null?"":String(v).slice(0,600);
  const identity=x=>({id:str(x.id),key:str(x.key),title:str(x.title),category:str(x.category),platform:str(x.platform)});
  const history=raw.history.filter(x=>x&&typeof x==="object"&&Object.hasOwn(DATE_KINDS,x.kind)).map(x=>({...identity(x),kind:x.kind,from:str(x.from),to:str(x.to),at:parseStamp(x.at),source:safeUrl(str(x.sourceUrl||x.source))})).filter(x=>x.title&&x.at).sort((a,b)=>b.at-a.at).slice(0,150);
  const picks=raw.picks.filter(x=>x&&typeof x==="object"&&/^\d{4}-\d{2}-\d{2}$/.test(x.week||"")).map(x=>({...identity(x),week:x.week,rank:Number(x.rank)||100,note:str(x.note).slice(0,240)})).filter(x=>x.title).sort((a,b)=>a.rank-b.rank).slice(0,300);
  return {history,picks,asOf:parseStamp(raw.asOf),groups:Array.isArray(raw.groups)?raw.groups.slice(0,3000):[]};
}
function indexEditorial(){
  nationalMatches=new Map();publicByItem=new Map();
  ITEMS.forEach(it=>{if(!it.baseGroupTags)it.baseGroupTags=[...(it.groupTags||[])];it.groupTags=[...it.baseGroupTags];it.groupMemo=null});
  if(!publicEditorial)return;
  for(const row of [...publicEditorial.history,...publicEditorial.picks,...publicEditorial.groups]){
    if(!row||typeof row!=="object")continue;const it=resolvePublicRow(row);if(!it)continue;
    nationalMatches.set(row,it._id);
    if(publicEditorial.history.includes(row)){if(!publicByItem.has(it._id))publicByItem.set(it._id,[]);publicByItem.get(it._id).push(row)}
    if(publicEditorial.groups.includes(row)){it.groupTags=groupValues(it.groupTags,row.franchises,row.franchise,row.studios,row.studio,row.saga,row.groups)}
  }
}
function setEditorial(data){publicEditorial=parsePublic(data);indexEditorial();buildGroupOptions()}
function nationalChangesFor(it){return publicByItem.get(it._id)||[]}
function editorialForWeek(day){const key=dateInputKey(mondayOf(day));return (publicEditorial?.picks||[]).filter(x=>x.week===key).map(x=>({row:x,it:byId(nationalMatches.get(x))})).filter(x=>x.it&&!isCancelled(x.it))}
function pickHTML({row,it}){
  return `<button type="button" class="public-pick ${kc(it.categorie)}" data-public-id="${it._id}"><span class="insight-thumb lz" data-id="${it._id}"><span>${emoji(it.categorie)}</span></span><span><b>${esc(it.propre)}</b><small>${esc(dateLabel(it))}</small>${row.note?`<small class="editor-note">${esc(row.note)}</small>`:""}</span><span aria-hidden="true">›</span></button>`;
}
function changeHTML(row,withTitle){
  const it=byId(nationalMatches.get(row));
  return `<div class="public-change"><span class="date-chip ${row.kind==="annule"?"cancelled":""}">${esc(DATE_KINDS[row.kind])}</span><div>${withTitle?(it?`<button class="public-title" type="button" data-public-id="${it._id}">${esc(row.title)}</button>`:`<b>${esc(row.title)}</b>`):""}<small>${esc(row.from||"Date non précisée")} → ${esc(row.to||"Date non précisée")}</small></div><div><time>${esc(stampLabel(row.at))}</time>${row.source?`<a href="${esc(row.source)}" target="_blank" rel="noopener noreferrer">Source ↗</a>`:""}</div></div>`;
}
function renderNational(){
  const el=$("publicChanges"),picks=$("publicPicks"),panel=$("nationalPanel");if(!el||!panel)return;
  const featured=editorialForWeek(today).slice(0,5),changes=publicEditorial?.history||[];
  $("nationalMeta").textContent=publicEditorial?(featured.length+" choix · "+changes.length+" changement(s)"):"Sélection, mises à jour et signalement";
  picks.innerHTML=featured.length?featured.map(pickHTML).join(""):'<p class="public-empty">Pas de sélection éditoriale publiée pour cette semaine.</p>';
  el.innerHTML=publicEditorial?(changes.length?changes.slice(0,8).map(x=>changeHTML(x,true)).join("")+(changes.length>8?`<details class="public-more"><summary>Afficher les ${changes.length-8} autres changements</summary>${changes.slice(8).map(x=>changeHTML(x,true)).join("")}</details>`:""):'<p class="public-empty">Aucun changement publié pour le moment.</p>'):'<p class="public-empty">Historique partagé non disponible. La fiche de chaque œuvre conserve l’historique détecté sur cet appareil.</p>';
  $("nationalAsOf").textContent=publicEditorial?.asOf?"Historique partagé · données du "+stampLabel(publicEditorial.asOf):"Les changements sont publiés à partir du calendrier central.";
  lazy(picks);
}
function renderWeekEditorial(){
  const el=$("weekEditorial");const featured=editorialForWeek(weekStart).filter(x=>matches(x.it)).slice(0,5);el.hidden=!featured.length;el.innerHTML=featured.length?`<h4>Les incontournables de L’Œil Critique</h4><div class="public-picks-grid">${featured.map(pickHTML).join("")}</div>`:"";if(featured.length)lazy(el);
}
function reportForm(it=null){
  return `<form class="calendar-report" data-report-form ${it?'data-report-id="'+it._id+'"':""}><label>Type de signalement<select name="kind" required>${it?'<option value="date">Date incorrecte</option><option value="other">Autre correction</option>':'<option value="missing">Sortie manquante</option><option value="other">Autre erreur</option>'}</select></label>${it?`<p class="report-title">${esc(it.propre)}</p>`:'<label>Titre de l’œuvre<input name="title" maxlength="160" required placeholder="Titre exact"></label>'}<label>Informations à vérifier<textarea name="suggestion" maxlength="800" required rows="3" placeholder="Date française, disponibilité, précision…"></textarea></label><label>Source officielle ou lien (facultatif)<input type="url" name="sourceUrl" maxlength="500" placeholder="https://…"></label><label class="report-trap" aria-hidden="true">Ne pas remplir<input name="honeypot" tabindex="-1" autocomplete="off"></label><p class="watch-help">Les signalements sont examinés avant correction. Ne saisis aucune donnée personnelle.</p><button class="ab" type="submit">Envoyer le signalement</button><p class="report-status" role="status" aria-live="polite"></p></form>`;
}
async function submitReport(form){
  const status=form.querySelector(".report-status"),button=form.querySelector("button[type=submit]"),it=form.dataset.reportId?byId(+form.dataset.reportId):null,data=new FormData(form);
  if(button.disabled)return;
  const title=it?it.titre:String(data.get("title")||"").trim(),suggestion=String(data.get("suggestion")||"").trim(),sourceUrl=String(data.get("sourceUrl")||"").trim();
  if(!title||suggestion.length<5||suggestion.length>800||title.length>240||sourceUrl&&!safeUrl(sourceUrl)){status.textContent="Vérifie le titre, les informations et le lien.";return}
  button.disabled=true;status.textContent="Envoi…";
  const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),12000);
  try{
    const response=await fetch("/.netlify/functions/calendar-report",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"calendarReport",report:{id:it?String(it.id):"",key:it?publicKey(it):"",title,category:it?.categorie||"",platform:it?.plateforme||"",kind:String(data.get("kind")||""),suggestion,sourceUrl},honeypot:String(data.get("honeypot")||"")}),signal:ctl.signal});
    const result=await response.json().catch(()=>null);
    if(response.ok&&result?.ok===true){form.reset();status.textContent="Signalement reçu. Merci ! Il sera vérifié avant publication.";return}
    if(response.status===429)status.textContent="Trop de signalements. Réessaie plus tard.";
    else if(response.status===400)status.textContent="Signalement non envoyé. Vérifie les informations fournies.";else status.textContent="Signalement non envoyé. Le service est indisponible ou non configuré.";
  }catch{status.textContent="Signalement non envoyé. Vérifie ta connexion et réessaie."}
  finally{clearTimeout(timer);button.disabled=false}
}
function reportFiche(it){return `<details class="fiche-extra"><summary>Signaler une erreur</summary><div class="fiche-inner">${reportForm(it)}</div></details>`}

const inPersonal=it=>isFav(it)||!!(getWatch(it)&&getWatch(it).status!=="abandonne")||isFollowedGroup(it);

(function readSharedFilters(){const p=new URLSearchParams(location.search);if(["today","week","month","fuzzy"].includes(p.get("when")))quick=p.get("when");const jump=p.get("month");if(/^\d{4}-(0[1-9]|1[0-2])$/.test(jump||"")){vy=+jump.slice(0,4);vm=+jump.slice(5)-1}if(p.has("q"))term=p.get("q")||"";if(p.has("cat"))cats=new Set(p.getAll("cat").filter(Boolean));if(["avenir","passees","TOUS"].includes(p.get("period")))period=p.get("period");if(["agenda","affiches","mois","semaine"].includes(p.get("view")))view=p.get("view");if(p.has("platform"))platform=p.get("platform")||"TOUS";if(["TOUS","unique","hebdo","quotidien"].includes(p.get("rythme")))rythme=p.get("rythme");if(["TOUS","oui","non"].includes(p.get("vu")))vuF=p.get("vu");if(p.has("fr"))useFR=p.get("fr")!=="0";if(p.has("fav"))onlyFav=p.get("fav")==="1";if(p.has("mine"))personalOnly=p.get("mine")==="1";const sharedGroup=p.get("group");if(sharedGroup&&/^(tag|kw):.{2,150}$/.test(sharedGroup))groupFilter=sharedGroup;if(personalOnly)onlyFav=false;if(["changes","annonce","report","annule"].includes(p.get("dates")))dateFilter=p.get("dates");const w=parseDate(p.get("week")||"");if(w.kind==="jour")weekStart=mondayOf(new Date(w.annee,w.mois,w.jour,12))})();
const savePrefs=()=>{setCookie(PREF,JSON.stringify({categories:[...cats],platform,period,view,frenchDates:useFR,rythme,vu:vuF}),15552000)};

/* ═══ Données (API) ═══ */
function hydrate(raw){
  STATS=raw.stats||null;
  FACETS=raw.facets||null;
  NEXT_API=raw.prochaineSortie||null;
  UPDATED=raw.updated?Date.parse(raw.updated):null;
  const knownRaw=(()=>{try{return JSON.parse(localStorage.getItem(KNOWN_KEY)||"null")}catch(e){return null}})();
  const hadBaseline=Array.isArray(knownRaw),known=new Set(hadBaseline?knownRaw.map(String):[]),nextKnown=[];
  const now=Date.now();
  ITEMS=raw.items.map((s,i)=>{
    const titre=(s.titre||"").toString(),propre=(s.titrePropre||clean(titre)).toString();
    const ryt=RYT[s.rythme]?s.rythme:(/\[quotidien/i.test(titre)?"quotidien":/\[hebdo/i.test(titre)?"hebdo":"unique");
    const isSpecialEvent=/\[(event|evenement|événement|special|spécial)\]/i.test(titre);
    const item={
      _id:i,id:s.id||String(i),titre,propre,
      categorie:s.categorie||"📦 Autre",
      plateforme:(s.plateforme||"").toString(),
      rythme:ryt,isEvent:isSpecialEvent,vu:s.vu===true||s.vu==="true",

      lien:safeUrl(s.lien),sourceUrl:safeUrl(s.sourceUrl||s.lien),sourceLabel:(s.sourceLabel||"").toString(),
      groupTags:explicitGroupTags(s),sourceStatus:(s.sourceStatus||"source_absente").toString(),dateStatus:explicitStatus(s),verifiedAt:parseStamp(s.dateVerification||s.lastVerifiedAt||s.verifiedAt||s.sourceVerifiedAt||s.dateVerifieeLe),episodeNumber:Number(s.episodeNumber||s.episode||s.numeroEpisode)||null,seriesSeason:Number(s.seriesSeason||s.seasonNumber||s.numeroSaison)||null,editorialFeatured:s.featured===true||s.editorialFeatured===true,precisionDate:(s.precisionDate||"").toString(),
      affiche:safeUrl(s.affiche),note:typeof s.note==="number"?s.note:null,

      resume:(s.resume||"").toString(),trailer:safeUrl(s.trailer),label:s.dateFormatee||"",
      joursRestants:typeof s.joursRestants==="number"?s.joursRestants:null,
      statutTemps:(s.statutTemps||"").toString(),urgence:(s.urgence||"").toString(),parsed:parseApi(s),fr:null,
      dateAjout:(s.dateAjout||s.date_ajout||s.createdAt||s.created_at||s.ajouteLe||s.timestamp||"").toString()
    };
    const stableId=String(item.id);nextKnown.push(stableId);
    const explicitTime=item.dateAjout?Date.parse(item.dateAjout):NaN;
    if(Number.isFinite(explicitTime)&&now-explicitTime<=14*864e5&&explicitTime<=now+864e5)recentItems[favKey(item)]=explicitTime;
    else if(hadBaseline&&!known.has(stableId)&&!audits[releaseIdentity(item)])recentItems[favKey(item)]=now;
    return item;
  }).sort((a,b)=>a.parsed.sortKey-b.parsed.sortKey);
  trackDateChanges(ITEMS,now);setEditorial(raw.calendarEditorial);
  try{localStorage.setItem(KNOWN_KEY,JSON.stringify(nextKnown));}catch(e){}
  recentItems=Object.fromEntries(Object.entries(recentItems).filter(([,t])=>Number.isFinite(+t)&&now-(+t)<=14*864e5).slice(-80));
  dateHistory=dateHistory.filter(x=>now-(x.at||0)<=180*864e5).slice(-100);
  try{localStorage.setItem(RECENT_KEY,JSON.stringify(recentItems));localStorage.setItem(DATE_HISTORY_KEY,JSON.stringify({items:dateHistory}))}catch(e){}
}
const byId=id=>ITEMS.find(i=>i._id===id),eff=it=>useFR&&it.fr?it.fr:it.parsed;
const isFuture=it=>{
  const p=eff(it);
  if(useFR&&it.fr)return p.kind==="inconnue"||daysUntil(endOf(p))>=0;
  if(it.statutTemps==="future"||it.statutTemps==="today"||it.statutTemps==="indetermine")return true;
  if(it.statutTemps==="past")return false;
  return p.kind==="inconnue"||daysUntil(endOf(p))>=0;
};
function inQuick(it){
  const p=eff(it),d=daysUntil(p.sortKey);
  if(quick==="today")return p.kind==="jour"&&d===0;
  if(quick==="week")return p.kind==="jour"&&d>=1&&d<=7;
  if(quick==="month")return p.annee===today.getFullYear()&&((["jour","mois"].includes(p.kind)&&p.mois===today.getMonth())||(p.kind==="saison"&&today.getMonth()>=p.moisDebut&&today.getMonth()<=p.moisDebut+2));
  if(quick==="fuzzy")return p.kind!=="jour";
  return true;
}
function matches(it,skipCat){
  if(!inQuick(it))return false;
  if(personalOnly&&!inPersonal(it))return false;
  if(groupFilter&&!groupMatches(it,groupFilter))return false;
  if(dateFilter!=="all"){const k=currentDateType(it);if(dateFilter==="changes"?!k:k!==dateFilter)return false;}
  if(onlyFav&&!isFav(it))return false;
  if(!skipCat&&cats.size&&!cats.has(it.categorie))return false;
  if(platform!=="TOUS"&&norm(it.plateforme)!==norm(platform))return false;
  if(rythme!=="TOUS"&&it.rythme!==rythme)return false;
  if(vuF==="oui"&&!it.vu)return false;if(vuF==="non"&&it.vu)return false;
  if(period==="avenir"&&!isFuture(it))return false;
  if(period==="passees"&&isFuture(it))return false;
  if(term&&!norm(it.propre+" "+it.titre+" "+it.plateforme).includes(norm(term)))return false;return true}
function dateLabel(it){
  const p=eff(it);
  if(p.kind==="jour"){
    return new Intl.DateTimeFormat("fr-FR",{timeZone:"Europe/Paris",weekday:"long",day:"numeric",month:"long",year:"numeric"}).format(new Date(Date.UTC(p.annee,p.mois,p.jour,12)));
  }
  if(p.kind==="mois")return`${MOIS[p.mois]} ${p.annee}`;
  if(p.kind==="saison")return`${p.saison} ${p.annee}`;
  if(p.kind==="annee")return`${p.annee}`;
  return it.label||"Date à préciser";
}
function gcal(it){if(isCancelled(it))return "";const p=eff(it);if(p.kind!=="jour")return"";const f=d=>`${d.getFullYear()}${pad(d.getMonth()+1)}${pad(d.getDate())}`;
  return"https://calendar.google.com/calendar/render?"+new URLSearchParams({action:"TEMPLATE",text:`🍿 Sortie : ${it.propre}`,dates:`${f(new Date(p.annee,p.mois,p.jour,12))}/${f(new Date(p.annee,p.mois,p.jour+1,12))}`,details:`Catégorie : ${it.categorie}\nOù voir : ${it.plateforme||"N/C"}${it.lien?"\n"+it.lien:""}`})}
function titreHTML(it){
  const art=findSiteArticle(it);
  return esc(it.propre)
    +(it.rythme!=="unique"?`<span class="bdg">${RYT[it.rythme]}</span>`:"")
    +(it.note!==null?`<span class="bdg sc">★ ${it.note}/10</span>`:"")
    +(art?`<span class="bdg rev">✎ ${art.type==="theories"?"Théorie":"Critique"}</span>`:"")+dateBadge(it);
}

/* Compte à rebours */
function cd(it){
  if(isCancelled(it))return["Annulée","fz"];
  const p=eff(it);
  if(p.kind==="jour"){
    const d=(!(useFR&&it.fr)&&typeof it.joursRestants==="number")?it.joursRestants:daysUntil(p.sortKey);
    if(d===0)return["Aujourd’hui","now"];
    if(d===1)return["Demain","soon"];
    if(d>0)return["J-"+d,d<=7?"soon":""];
    return["J+"+(-d),"past"];
  }
  const l=it.label||(p.kind==="mois"?`${MCOURT[p.mois]}. ${p.annee}`:p.kind==="saison"?`${p.saison} ${p.annee}`:p.kind==="annee"?String(p.annee):"à préciser");
  return[l,"fz"];
}
const cdHTML=it=>{const[t,c]=cd(it);return`<span class="cd ${c}">${esc(t)}</span>`};

/* ═══ Visuels : priorité aux métadonnées API, puis TMDB / AniList / IGDB / OMDb / Wiki / YT ═══ */
let tmdbBlockedUntil=0;
const tmdbProxy=(path,params={})=>{const q=new URLSearchParams({path});Object.entries(params).forEach(([k,v])=>{if(v!==undefined&&v!==null&&v!=="")q.set(k,v)});if(Date.now()<tmdbBlockedUntil)return Promise.resolve(new Response(null,{status:403}));return fetch("/.netlify/functions/tmdb-calendar?"+q).then(r=>{if(r.status===401||r.status===403)tmdbBlockedUntil=Date.now()+300000;return r})};
const omdbProxy=(params={})=>{const q=new URLSearchParams();Object.entries(params).forEach(([k,v])=>{if(v!==undefined&&v!==null&&v!=="")q.set(k,v)});return fetch("/.netlify/functions/poster?"+q)};
const tmdb=(path,params)=>path==="omdb"?omdbProxy(params):tmdbProxy(path,params);
const dc=new Map();
function fetchDetails(id,type){const k=type+id;if(!dc.has(k))dc.set(k,(async()=>{try{const r=await tmdb(`${type}/${id}`,{language:"fr-FR",append_to_response:"videos",include_video_language:"fr,en,null"});if(!r.ok)return null;const d=await r.json(),v=((d.videos&&d.videos.results)||[]).filter(x=>x.site==="YouTube"&&x.type==="Trailer").sort((a,b)=>(b.iso_639_1==="fr")-(a.iso_639_1==="fr"))[0];return{overview:d.overview||"",trailer:v?"https://www.youtube.com/watch?v="+v.key:""}}catch(e){return null}})());return dc.get(k)}

async function fetchGame(t,annee){
  try{
    const r=await fetch("/.netlify/functions/igdb?"+new URLSearchParams({q:t,...(annee?{y:annee}:{})}));
    if(!r.ok)return null;
    const g=await r.json();
    if(!g||!g.name)return null;
    return{poster:safeUrl(g.poster||""),score:g.score||null,extra:{summary:g.summary||"",trailer:safeUrl(g.trailer||"")}};
  }catch(e){return null}
}

const VKEY="loeil_visuels_v2";let VC={};try{VC=JSON.parse(localStorage.getItem(VKEY)||"{}")}catch(e){}
const saveVC=debounce(()=>{try{localStorage.setItem(VKEY,JSON.stringify(VC))}catch(e){try{VC={};localStorage.removeItem(VKEY)}catch(_){}}},800);
function queue(gap,conc){let run=0,last=0;const q=[];
  const pump=()=>{while(run<conc&&q.length){const j=q.shift();run++;const wait=Math.max(0,last+gap-Date.now());last=Date.now()+wait;setTimeout(()=>{j.f().then(j.res,j.rej).finally(()=>{run--;pump()})},wait)}};
  return f=>new Promise((res,rej)=>{q.push({f,res,rej});pump()})}
const qTMDB=queue(30,4),qANI=queue(750,1),qOMDB=queue(120,2),qWIKI=queue(100,3);
async function jfetch(url,opt,tries=2){for(let i=0;i<=tries;i++){const r=await fetch(url,opt);if(r.status===429&&i<tries){const ra=+r.headers.get("Retry-After")||1.5;await new Promise(z=>setTimeout(z,Math.min(ra,8)*1000));continue}return r}}
const tq=(path,params)=>qTMDB(()=>tmdbProxy(path,params));
const ytId=u=>{const m=(u||"").match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/))([\w-]{11})/);return m?m[1]:""};
const hasVisual=it=>!!it.affiche||!!it.resume||!!it.trailer||it.note!==null;
const r1=n=>n?Math.round(n*10)/10:null;

async function viaTMDBId(type,id){const r=await tq(`${type}/${id}`,{language:"fr-FR"});if(r.status===404)return null;if(!r.ok)throw new Error("tmdb "+r.status);
  const d=await r.json();return d.poster_path?{poster:IMG+d.poster_path,score:r1(d.vote_average),id:d.id,type}:null}
async function viaIMDB(tt){const r=await tq(`find/${tt}`,{external_source:"imdb_id",language:"fr-FR"});if(!r.ok)throw new Error("tmdb find "+r.status);
  const d=await r.json(),m=(d.movie_results||[]).find(x=>x.poster_path),t=(d.tv_results||[]).find(x=>x.poster_path),h=m||t;
  return h?{poster:IMG+h.poster_path,score:r1(h.vote_average),id:h.id,type:m?"movie":"tv"}:null}
const AQ="query($id:Int,$mal:Int,$s:String){Media(id:$id,idMal:$mal,search:$s,type:ANIME){coverImage{extraLarge large}averageScore description(asHtml:false) trailer{id site}}}";
async function viaAniList(v){/* Désactivé pour ce calendrier commercial : réactiver uniquement après autorisation écrite compatible avec les conditions AniList. */return null}
const variants=t=>{const b=search_t(t),o=[b],sub=b.replace(/\s*[:\-–—]\s.*$/,"").trim();if(sub&&sub!==b&&sub.length>2)o.push(sub);return o};
async function viaTMDBSearch(t,annee,prefer){
  for(const q of variants(t)){const r=await tq("search/multi",{query:q,language:"fr-FR",include_adult:"false"});if(!r.ok)throw new Error("tmdb "+r.status);
    const res=((await r.json()).results||[]).filter(x=>(x.media_type==="movie"||x.media_type==="tv")&&x.poster_path),yr=x=>+((x.release_date||x.first_air_date||"").slice(0,4))||0;
    const h=(annee&&res.find(x=>x.media_type===prefer&&Math.abs(yr(x)-annee)<=1))||(annee&&res.find(x=>Math.abs(yr(x)-annee)<=1))||res.find(x=>x.media_type===prefer)||res[0];
    if(h)return{poster:IMG+h.poster_path,score:r1(h.vote_average),id:h.id,type:h.media_type}}
  return null}
async function viaOMDb(t,annee){const r=await qOMDB(()=>jfetch("/.netlify/functions/poster?"+new URLSearchParams({t,...(annee?{y:annee}:{})})));
  if(!r.ok)return null;const d=await r.json();return d.Response==="True"&&d.Poster&&d.Poster!=="N/A"?{poster:d.Poster,score:d.imdbRating&&d.imdbRating!=="N/A"?parseFloat(d.imdbRating):null}:null}
async function viaWiki(t,hint){
  const r=await qWIKI(()=>jfetch("https://en.wikipedia.org/w/api.php?"+new URLSearchParams({action:"query",format:"json",origin:"*",generator:"search",gsrsearch:`${t} ${hint}`,gsrlimit:"5",prop:"pageimages",piprop:"thumbnail",pithumbsize:"500",pilimit:"5"})));
  if(!r.ok)return null;const pages=Object.values(((await r.json()).query||{}).pages||{}).sort((a,b)=>a.index-b.index),n=x=>norm(x).replace(/[^a-z0-9]/g,""),tg=n(search_t(t));
  const h=pages.find(pg=>pg.thumbnail&&tg.length>2&&n(pg.title).includes(tg));return h?{poster:h.thumbnail.source,score:null}:null}

const tryVisual=async fn=>{try{return await fn()}catch{return null}};
async function resolveVisual(it){
  const sheetExtra=(it.resume||it.trailer)?{summary:it.resume,trailer:it.trailer}:null;
  if(it.affiche)return{poster:it.affiche,score:it.note,extra:sheetExtra};
  return sheetExtra||it.note!==null?{poster:"",score:it.note,extra:sheetExtra}:null;
}
const vp=new Map(),visKey=it=>norm(search_t(it.propre))+"|"+(eff(it).annee||"")+"|"+(it.lien||"");
function getVisual(it){
  if(!hasVisual(it))return Promise.resolve(null);
  if(it.affiche||it.resume||it.trailer||it.note!==null)return resolveVisual(it);
  const k=visKey(it),c=VC[k];if(c&&Date.now()-c.t<(c.r?2592e6:432e5))return Promise.resolve(c.r);
  if(!vp.has(k))vp.set(k,resolveVisual(it).then(r=>{VC[k]={r:r||null,t:Date.now()};saveVC();vp.delete(k);return r},err=>{vp.delete(k);console.warn("Visuel indisponible pour « "+it.propre+" » :",err&&err.message);return null}));
  return vp.get(k)}
const io=new IntersectionObserver(es=>es.forEach(e=>{if(!e.isIntersecting)return;io.unobserve(e.target);const it=byId(+e.target.dataset.id);if(!it||!hasVisual(it))return;
  getVisual(it).then(r=>{if(r&&r.poster){e.target.style.backgroundImage=cssUrl(r.poster);e.target.classList.add("ok")}})}),{rootMargin:"300px"});
const lazy=root=>root.querySelectorAll(".lz").forEach(el=>io.observe(el));

/* Dates de sortie françaises (films) */
const nt=s=>norm(search_t(s)).replace(/[^a-z0-9]/g,"").replace(/^(the|le|la|les|un|une)/,""),frCache=new Map(),frDone=new Set(),frKey=it=>nt(it.propre)+"|"+(it.parsed.annee||"");
function frLookup(it){const key=frKey(it);if(frCache.has(key))return frCache.get(key);
  const p=(async()=>{try{const title=search_t(it.propre),year=it.parsed.annee,target=nt(title);
    const s=await tmdb("search/movie",{query:title,language:"fr-FR",region:"FR",include_adult:"false"});if(!s.ok)return null;
    const hit=((await s.json()).results||[]).map(r=>{const n=[nt(r.title),nt(r.original_title)],ex=n.includes(target),sim=n.some(x=>x&&target&&(x.includes(target)||target.includes(x))&&Math.min(x.length,target.length)/Math.max(x.length,target.length)>.82),ry=+(r.release_date||"").slice(0,4)||0;return{...r,_m:ex?2:sim?1:0,_y:year&&ry?Math.abs(year-ry):9}}).filter(r=>r._m>0&&r.id).sort((a,b)=>b._m-a._m||a._y-b._y||(b.popularity||0)-(a.popularity||0))[0];
    if(!hit)return null;const rr=await tmdb(`movie/${hit.id}/release_dates`,{});if(!rr.ok)return null;
    const fr=((await rr.json()).results||[]).find(r=>r.iso_3166_1==="FR");if(!fr||!Array.isArray(fr.release_dates))return null;
    const dig=/netflix|prime video|disney|canal\+|apple tv|max|molotov|pluto tv|ocs|paramount|youtube/.test((it.plateforme||"").toLowerCase());
    for(const ty of dig?[4,6,3,2,1,5]:[3,2,1,4,6,5]){const d=fr.release_dates.filter(r=>r.release_type===ty&&r.release_date).map(r=>r.release_date.slice(0,10)).sort()[0];if(d){const pa=parseDate(d);if(pa.kind==="jour")return{parsed:pa,source:"TMDB",sourceUrl:`https://www.themoviedb.org/movie/${hit.id}/releases`}}}
    return null}catch(e){return null}})();frCache.set(key,p);return p}
const frTodo=it=>!isCancelled(it)&&it.categorie==="🎬 Films"&&["jour","mois","saison","annee"].includes(it.parsed.kind)&&!it.fr&&!frDone.has(frKey(it));
let frRun=false;
async function verifyFR(){if(!useFR||frRun||!ITEMS.length||Date.now()<tmdbBlockedUntil)return;
  const pool=(view==="mois"?ITEMS.filter(it=>it.parsed.annee===vy):ITEMS.filter(it=>matches(it)).slice(0,limit+20)).filter(frTodo).slice(0,12);if(!pool.length)return;
  frRun=true;let up=false;
  try{for(let i=0;i<pool.length;i+=3){const b=pool.slice(i,i+3),res=await Promise.all(b.map(frLookup));res.forEach((r,j)=>{frDone.add(frKey(b[j]));if(r){b[j].fr=r.parsed;b[j].frCheckedAt=Date.now();b[j].frSource=r.source||"TMDB";b[j].frSourceUrl=safeUrl(r.sourceUrl||"");up=true}})}}
  finally{frRun=false;if(up)render();setTimeout(verifyFR,250)}}

/* ═══ Rendu : bandeau favoris, bannières événements & hero ═══ */
function favCountdownData(it){
  if(isCancelled(it))return{main:"Annulée",sub:"Statut indiqué",cls:"fz"};
  const p=eff(it);
  if(p.kind==="jour"){
    const d=(!(useFR&&it.fr)&&typeof it.joursRestants==="number")?it.joursRestants:daysUntil(p.sortKey);
    if(d===0)return{main:"Aujourd’hui",sub:"Jour J",cls:"now"};
    if(d<0)return{main:`J+${-d}`,sub:"Déjà sorti",cls:"past"};
    const target=new Date(p.annee,p.mois,p.jour,0,0,0).getTime();
    const diff=Math.max(0,target-Date.now());
    const days=Math.floor(diff/864e5);
    const hrs=Math.floor((diff%864e5)/36e5);
    const mins=Math.floor((diff%36e5)/6e4);
    const secs=Math.floor((diff%6e4)/1e3);
    return{
      main:days===0?"Demain":`J-${days}`,
      sub:`${pad(hrs)}h ${pad(mins)}m ${pad(secs)}s`,
      cls:d<=7?"now":""
    };
  }
  const[lbl]=cd(it);
  return{main:lbl,sub:"Date à préciser",cls:"fz"};
}
function renderFavBar(){
  const bar=$("favBar");
  if(!bar)return;
  const favItems=ITEMS.filter(isFav).sort((a,b)=>{
    const fa=isFuture(a)?0:1,fb=isFuture(b)?0:1;
    if(fa!==fb)return fa-fb;
    return eff(a).sortKey-eff(b).sortKey;
  });
  if(!favItems.length){bar.hidden=true;bar.innerHTML="";return}
  bar.hidden=false;
  bar.innerHTML=`
    <div class="cal-favbar__head">
      <span>♥ Compte à rebours · Mes favoris</span>
      <span>${favItems.length} suivi${favItems.length>1?"s":""}</span>
    </div>
    <div class="cal-favbar__grid">
      ${favItems.map(it=>{
        const c=favCountdownData(it);
        return`<div class="fav-card ${kc(it.categorie)}" data-id="${it._id}" role="button" tabindex="0" aria-label="${esc(it.propre)}">
          <div class="fav-card__th lz" data-id="${it._id}"><span>${emoji(it.categorie)}</span></div>
          <div class="fav-card__body">
            <h3 class="fav-card__title">${esc(it.propre)}</h3>
            <div class="fav-card__meta">${esc(dateLabel(it))}${it.plateforme?" · "+esc(it.plateforme):""}</div>
          </div>
          <div class="fav-card__cd ${c.cls}" data-fav-cd="${it._id}">
            <b>${esc(c.main)}</b>
            <small>${esc(c.sub)}</small>
          </div>
          <button type="button" class="fav-card__del" data-unfav="${it._id}" aria-label="Retirer des favoris" title="Retirer des favoris">✕</button>
        </div>`;
      }).join("")}
    </div>
    <p class="cal-favbar__note">🍪 Ne supprime pas les cookies du site : tes favoris y sont enregistrés, les effacer te les fera perdre.</p>`;
  lazy(bar);
}

/* ═══ Bannières événementielles 100 % automatiques + épinglage 1-clic ═══ */
const PIN_KEY="loeil_pinned_events_v1";
let pinnedEvents=(()=>{try{const a=JSON.parse(getCookie(PIN_KEY)||"[]");return new Set(Array.isArray(a)?a:[])}catch(e){return new Set()}})();const savePins=()=>setCookie(PIN_KEY,JSON.stringify([...pinnedEvents]));
const isPinned=it=>pinnedEvents.has(favKey(it));
function togglePin(it){const k=favKey(it);pinnedEvents.has(k)?pinnedEvents.delete(k):pinnedEvents.add(k);savePins();renderEventBanners()}

const HYPE_RE=/\b(gta|avengers|spider-?man|dune|batman|star wars|frieren|jujutsu|one piece|bleach|re:?zero|resident evil|007|doomsday|secret wars|brand new day)\b/i;

function renderEventBanners(){
  const box=$("eventBanners");
  if(!box)return;
  const events=ITEMS.filter(it=>{
    if(!isFuture(it)||eff(it).kind!=="jour")return false;
    const t=norm(it.propre);
    return isPinned(it)
      ||it.categorie==="🎪 Événements"
      ||(typeof it.note==="number"&&it.note>=8)
      ||HYPE_RE.test(t);
  }).sort((a,b)=>(isPinned(b)-isPinned(a))||(eff(a).sortKey-eff(b).sortKey)).slice(0,3);

  if(!events.length){box.hidden=true;box.innerHTML="";return}
  box.hidden=false;
  box.innerHTML=events.map(it=>{
    const c=favCountdownData(it);
    return`<button type="button" class="ev-banner" data-ev-id="${it._id}">
      <div class="ev-banner__bg" data-ev-bg="${it._id}"></div>
      <div class="ev-banner__th" data-ev-th="${it._id}"><span>${emoji(it.categorie)}</span></div>
      <div class="ev-banner__body">
        <div class="ev-banner__tag">${isPinned(it)?"📌 Épinglé à la une":"À la une"} · ${esc(catName(it.categorie))}</div>
        <h3 class="ev-banner__title">${esc(it.propre)}</h3>
        <div class="ev-banner__meta">${esc(dateLabel(it))}${it.plateforme?" · "+esc(it.plateforme):""}</div>
      </div>
      <div class="ev-banner__cd" data-fav-cd="${it._id}">
        <b>${esc(c.main)}</b>
        <small>${esc(c.sub)}</small>
      </div>
    </button>`;
  }).join("");
  events.forEach(it=>{
    if(!hasVisual(it))return;
    getVisual(it).then(r=>{
      if(!r||!r.poster)return;
      const bg=box.querySelector(`[data-ev-bg="${it._id}"]`);
      const th=box.querySelector(`[data-ev-th="${it._id}"]`);
      if(bg){bg.style.backgroundImage=cssUrl(r.poster);bg.classList.add("ok")}
      if(th){th.style.backgroundImage=cssUrl(r.poster);th.classList.add("ok")}
    });
  });
}

function tickFavCountdowns(){
  document.querySelectorAll("[data-fav-cd]").forEach(el=>{
    const it=byId(+el.dataset.favCd);
    if(!it)return;
    const c=favCountdownData(it);
    if(el.classList.contains("fav-card__cd"))el.className=`fav-card__cd ${c.cls}`;
    el.innerHTML=`<b>${esc(c.main)}</b><small>${esc(c.sub)}</small>`;
  });
}

function renderHero(){
  renderFavBar();
  renderEventBanners();
  const s=STATS||{},dated=ITEMS.filter(it=>eff(it).kind==="jour"),
    av=s.aVenir??ITEMS.filter(isFuture).length,
    wk=s.cetteSemaine??dated.filter(it=>{const d=daysUntil(eff(it).sortKey);return d>=0&&d<=7}).length,
    nw=s.aujourdHui??dated.filter(it=>daysUntil(eff(it).sortKey)===0).length,
    tot=s.total??ITEMS.length,vus=s.vus??ITEMS.filter(i=>i.vu).length,
    taux=typeof s.tauxVu==="number"?s.tauxVu:(tot?Math.round(vus/tot*100):null);
  $("kA").textContent=av;$("kW").textContent=wk;$("kN").textContent=nw;
  $("kV").textContent=taux!==null?taux+" %":"–";$("kVl").textContent=`Vus · ${vus}/${tot}`;$("kpis").hidden=!ITEMS.length;

  const up=dated.filter(it=>!isCancelled(it)&&daysUntil(eff(it).sortKey)>=0).sort((a,b)=>eff(a).sortKey-eff(b).sortKey);
  let pick=up.find(i=>i.rythme==="unique")||up[0];
  if(!pick&&NEXT_API&&NEXT_API.id){
    pick=ITEMS.find(i=>i.id===NEXT_API.id&&!isCancelled(i))||null;
  }
  const sp_=$("spot");
  if(!pick){sp_.hidden=true;return}
  const p=eff(pick),d=(!(useFR&&pick.fr)&&typeof pick.joursRestants==="number")?pick.joursRestants:daysUntil(p.sortKey);
  const same=up.filter(i=>i!==pick&&eff(i).sortKey===p.sortKey).length,key=pick._id+"|"+d+"|"+same+"|"+pick.affiche;
  sp_.hidden=false;if(sp_.dataset.key===key)return;sp_.dataset.key=key;sp_.dataset.id=pick._id;
  const dateTxt=p.kind==="jour"
    ?new Intl.DateTimeFormat("fr-FR",{timeZone:"Europe/Paris",weekday:"long",day:"numeric",month:"long"}).format(new Date(Date.UTC(p.annee,p.mois,p.jour,12)))
    :(pick.label||"");
  sp_.innerHTML=`<div class="sbg" id="sbg"></div><div class="spo" id="spo"><span>${emoji(pick.categorie)}</span></div><div class="sx"><div><div class="sl">${d===0?"Sort aujourd’hui":"Prochaine sortie"}</div><h2>${esc(pick.propre)}</h2><div class="sm">${esc(catName(pick.categorie))}${pick.plateforme?" · "+esc(pick.plateforme):""}${same?` · +${same} le même jour`:""}</div></div><div class="sc"><b>${d===0?"J":d===1?"J-1":"J-"+d}</b><span>${esc(dateTxt)}</span></div></div>`;
  if(hasVisual(pick))getVisual(pick).then(r=>{if(r&&r.poster&&$("spo")&&sp_.dataset.key===key){const bg=cssUrl(r.poster);$("spo").style.backgroundImage=bg;$("spo").classList.add("ok");$("sbg").style.backgroundImage=bg;$("sbg").classList.add("ok")}})}

/* ═══ Rendu : regroupement par mois ═══ */
function group(items){
  const groups=[],idx=new Map();
  items.forEach(it=>{const p=eff(it),y=p.annee,m=p.kind==="inconnue"?-1:(p.mois??p.moisDebut??12),key=p.kind==="inconnue"?"x":y+"-"+m;
    if(!idx.has(key)){const g={label:p.kind==="inconnue"?"À préciser":m===12?String(y):MOIS[m],year:p.kind==="inconnue"?"":y,days:new Map(),fuzzy:[],n:0};idx.set(key,g);groups.push(g)}
    const g=idx.get(key);g.n++;p.kind==="jour"?(g.days.get(p.jour)||g.days.set(p.jour,[]).get(p.jour)).push(it):g.fuzzy.push(it)});
  return groups}
const sorted=()=>ITEMS.filter(it=>matches(it)).sort((a,b)=>(period==="passees"?-1:1)*(eff(a).sortKey-eff(b).sortKey));

function emptyStateHTML(){
  const hints=[];
  if(period!=="TOUS")hints.push(`<button type="button" class="cta" data-empty-action="all-period">Voir toutes les périodes</button>`);
  if(nbActive()||term)hints.push(`<button type="button" class="cta" data-empty-action="reset-all">Réinitialiser les filtres</button>`);
  return `<div class="state"><b>Aucune sortie.</b>Essayez d’élargir la recherche ou les filtres.${hints.length?`<div class="empty-act">${hints.join("")}</div>`:""}</div>`;
}

/* ═══ Rendu : agenda ═══ */
function row(it,first,dtEl){const p=eff(it);
  const daySub=dtEl.now?"auj.":(it.jourSemaine?it.jourSemaine.slice(0,3).toLowerCase():(dtEl.dt?JOURS[dtEl.dt.getDay()]:""));
  const dy=p.kind==="jour"?(first?`<div class="dy ${dtEl.now?"now":""}"><b>${pad(p.jour)}</b><span>${esc(daySub)}</span></div>`:`<div class="dy"></div>`):(first?`<div class="dy"><b class="q">?</b></div>`:`<div class="dy"></div>`);
  return`<article class="rw ${kc(it.categorie)} ${it.vu?"seen":""}" data-id="${it._id}" tabindex="0" role="button" aria-label="${esc(it.propre)}">${dy}<div class="th lz" data-id="${it._id}"><span>${emoji(it.categorie)}</span></div><div class="rb"><h3>${titreHTML(it)}${useFR&&it.fr?'<span class="bdg fr">FR</span>':""}${it.vu?'<span class="bdg vu">Vu</span>':""}</h3><p><b>${esc(catName(it.categorie))}</b>${it.plateforme?" · "+esc(it.plateforme):""}</p></div><div class="rr">${cdHTML(it)}<button type="button" class="hf ${isFav(it)?"on":""}" data-fav="${it._id}" aria-pressed="${isFav(it)}" aria-label="Favori">♥</button></div></article>`}
function renderAgenda(){
  const items=sorted();
  if(!items.length){$("list").innerHTML=emptyStateHTML();return}
  let shown=Math.min(items.length,limit);
  while(shown<items.length&&eff(items[shown-1]).kind==="jour"&&eff(items[shown]).sortKey===eff(items[shown-1]).sortKey)shown++;
  const gs=group(items.slice(0,shown));
  $("list").innerHTML=gs.map(g=>`<section class="mg"><h2 class="mh2"><span>${esc(g.label)}<small>${g.year}</small></span><em>${g.n} sortie${g.n>1?"s":""}</em></h2>${[...g.days].map(([d,l])=>{
    const p=eff(l[0]),dt=new Date(p.annee,p.mois,d,12),now=dt.getTime()===today.getTime(),weekday=new Intl.DateTimeFormat("fr-FR",{weekday:"long"}).format(dt);
    return `<div class="day-group"><div class="day-marker ${now?"now":""}"><span>${esc(weekday)}</span><b>${pad(d)}</b><small>${now?"Jour J":l.length+" sortie"+(l.length>1?"s":"")}</small></div><div class="day-rows">${l.map((it,i)=>row(it,i===0,{dt,now})).join("")}</div></div>`;
  }).join("")}${g.fuzzy.length?`<p class="fzl">Jour non précisé</p><div class="day-rows">${g.fuzzy.map((it,i)=>row(it,i===0,{})).join("")}</div>`:""}</section>`).join("")+(items.length>shown?`<button class="more" id="more" type="button">Voir la suite · ${items.length-shown} sorties</button>`:"");
  lazy($("list"))
}

/* ═══ Rendu : mur d'affiches ═══ */
function card(it){const p=eff(it),[t,c]=cd(it),dt=p.kind==="jour"?`${p.jour} ${MCOURT[p.mois]}`:"",art=findSiteArticle(it);
  return`<button type="button" class="pc lz ${kc(it.categorie)} ${it.vu?"seen":""}" data-id="${it._id}" aria-label="${esc(it.propre)}"><span class="em">${emoji(it.categorie)}</span>${dt?`<span class="dt">${esc(dt)}</span>`:""}${art?`<span class="rev-pill">✎ ${art.type==="theories"?"Théorie":"Critique"}</span>`:""}<span class="cd ${c}">${esc(t)}</span><span class="tx">${esc(it.propre)}<small>${esc(catName(it.categorie))}${it.plateforme?" · "+esc(it.plateforme):""}${it.note!==null?" · ★ "+it.note+"/10":""}</small></span><span class="bt"></span></button>`}
function renderWall(){
  const items=sorted();
  if(!items.length){$("wall").innerHTML=emptyStateHTML();return}
  const gs=group(items.slice(0,limit));
  $("wall").innerHTML=gs.map(g=>`<section class="mg"><h2 class="mh2"><span>${esc(g.label)}<small>${g.year}</small></span><em>${g.n} sortie${g.n>1?"s":""}</em></h2><div class="pw">${[...g.days.values()].flat().concat(g.fuzzy).map(card).join("")}</div></section>`).join("")+(items.length>limit?`<button class="more" id="more2" type="button">Voir la suite · ${items.length-limit} sorties</button>`:"");
  lazy($("wall"))}

/* ═══ Rendu : mois ═══ */
function renderGrid(){
  $("monthJump").value=vy+"-"+pad(vm+1);
  $("mlbl").innerHTML=`${MOIS[vm]}<small>${vy}</small>`;
  const lead=(new Date(vy,vm,1).getDay()+6)%7,dim=new Date(vy,vm+1,0).getDate(),prev=new Date(vy,vm,0).getDate(),total=Math.ceil((lead+dim)/7)*7,by=new Map(),f=ITEMS.filter(it=>matches(it));
  let n=0;f.forEach(it=>{const p=eff(it);if(p.kind==="jour"&&p.annee===vy&&p.mois===vm){(by.get(p.jour)||by.set(p.jour,[]).get(p.jour)).push(it);n++}});
  $("mstat").textContent=n?`${n} sortie${n>1?"s":""} ce mois-ci`:"Aucune sortie datée ce mois-ci";
  let h=["Lun","Mar","Mer","Jeu","Ven","Sam","Dim"].map((d,i)=>`<div class="wd ${i>4?"we":""}">${d}</div>`).join("");
  for(let i=0;i<total;i++){const day=i-lead+1;
    if(i<lead){h+=`<div class="cell out" aria-hidden="true"><div class="n">${prev-lead+i+1}</div></div>`;continue}
    if(day>dim){h+=`<div class="cell out" aria-hidden="true"><div class="n">${day-dim}</div></div>`;continue}
    const ev=by.get(day)||[],t=new Date(vy,vm,day,12).getTime(),now=t===today.getTime(),past=t<today.getTime(),sh=ev.slice(0,3),rest=ev.length-sh.length,bgIt=ev.find(it=>hasVisual(it));
    const cls=`cell ${i%7>4?"we":""} ${ev.length?"ev":""} ${now?"now":""} ${past&&!now?"past":""}`;
    const inner=`${bgIt?`<div class="bg lz" data-id="${bgIt._id}"></div>`:""}<div class="n">${day}${now?"<em>Auj.</em>":ev.length>1?`<b>${ev.length}</b>`:""}</div><div class="evs">${sh.map(it=>`<div class="ec ${kc(it.categorie)} ${it.vu?"seen":""}"><span>${isCancelled(it)?"Annulé · ":""}${esc(it.propre)}</span></div>`).join("")}${rest>0?`<div class="cmore">+${rest} autre${rest>1?"s":""}</div>`:""}</div>`;
    h+=ev.length?`<button type="button" class="${cls}" data-day="${day}" aria-label="${day} ${MOIS[vm]} : ${ev.length} sortie(s)">${inner}</button>`:`<div class="${cls}">${inner}</div>`}
  const monthItems=[...by.values()].flat(); const active=monthItems.filter(it=>!isCancelled(it)); const counts=new Map(); active.forEach(it=>counts.set(it.categorie,(counts.get(it.categorie)||0)+1)); $("monthSummary").innerHTML=`<span><b>${active.length}</b> sorties datées</span><span><b>${by.size}</b> jours avec sorties</span><span><b>${monthItems.length-active.length}</b> annulations</span>`; $("monthLegend").innerHTML=[...counts].map(([c,n])=>`<span class="${kc(c)}">${esc(c)} · ${n}</span>`).join("");
  $("grid").innerHTML=h;$("grid")._by=by;lazy($("grid"));
  const fz=f.filter(it=>{const p=eff(it);return(p.kind==="mois"&&p.annee===vy&&p.mois===vm)||(p.kind==="saison"&&p.annee===vy&&vm>=p.moisDebut&&vm<=p.moisDebut+2)});
  $("mfz").innerHTML=fz.length?`<p>Ce mois-ci · jour non précisé (${fz.length})</p><div>${fz.map(it=>`<button type="button" class="zp ${kc(it.categorie)}" data-id="${it._id}"><i></i>${esc(it.propre)}</button>`).join("")}</div>`:""}

function nbActive(){return(groupFilter?1:0)+(platform!=="TOUS")+(rythme!=="TOUS")+(vuF!=="TOUS")+(period!=="avenir")+cats.size+(onlyFav?1:0)+(personalOnly?1:0)+(dateFilter!=="all"?1:0)+(quick!=="all"?1:0)}
function syncFiltersToUrl(){
  const p=new URLSearchParams();if(quick!=="all")p.set("when",quick);if(view==="mois")p.set("month",vy+"-"+pad(vm+1));if(view==="semaine")p.set("week",dateInputKey(weekStart));if(groupFilter)p.set("group",groupFilter);if(personalOnly)p.set("mine","1");if(dateFilter!=="all")p.set("dates",dateFilter);if(term.trim())p.set("q",term.trim());cats.forEach(c=>p.append("cat",c));if(period!=="avenir")p.set("period",period);p.set("view",view);if(platform!=="TOUS")p.set("platform",platform);if(rythme!=="TOUS")p.set("rythme",rythme);if(vuF!=="TOUS")p.set("vu",vuF);if(!useFR)p.set("fr","0");if(onlyFav)p.set("fav","1");const query=p.toString(),next=location.pathname+(query?"?"+query:"")+location.hash;if(location.pathname+location.search+location.hash!==next)history.replaceState(null,"",next);
}
function insightContext(it){
  const tags=[...String(it.titre||"").matchAll(/\[([^\]]+)\]/g)]
    .map(m=>m[1].trim())
    .filter(tag=>/\b(saison|season|partie|part|cour|arc|volume|vol\.?|s\d+)\b/i.test(tag));
  return [...new Set(tags)].join(" · ");
}
function uniqueInsightItems(items){
  const seen=new Set();
  return items.filter(it=>{
    const key=favKey(it);
    if(seen.has(key))return false;
    seen.add(key);
    return true;
  });
}
function insightItemHTML(it,meta){
  const context=insightContext(it);
  const detail=[meta||dateLabel(it),context].filter(Boolean).join(" · ");
  return `<button type="button" class="insight-item" data-insight-id="${it._id}"><span class="insight-thumb lz ${kc(it.categorie)}" data-id="${it._id}"><span>${emoji(it.categorie)}</span></span><span class="insight-copy"><b>${esc(it.propre)}</b><small>${esc(detail)}</small></span></button>`;
}
function insightBoxHTML(title,count,desc,items,empty){
  return `<section class="insight-box"><div class="insight-box__head"><h3>${title}</h3><span>${count}</span></div><p class="insight-box__desc">${desc}</p><div class="insight-list">${items.length?items.map(x=>insightItemHTML(x.it,x.meta)).join(""):`<p class="insight-empty">${empty}</p>`}</div></section>`;
}
function renderInsights(){
  const panel=$("cal-insights"),grid=$("insightsGrid");
  if(!panel||!grid)return;

  const trackedAll=uniqueInsightItems(ITEMS.filter(it=>getWatch(it)))
    .sort((a,b)=>(getWatch(b).updatedAt||0)-(getWatch(a).updatedAt||0));
  const tracked=trackedAll.slice(0,4);

  const weekAll=ITEMS.filter(it=>{
    const p=eff(it),days=daysUntil(p.sortKey);
    return p.kind==="jour"&&days>=0&&days<=7;
  }).sort((a,b)=>eff(a).sortKey-eff(b).sortKey);
  const week=weekAll.slice(0,4);

  const editorialAll=uniqueInsightItems(ITEMS.filter(it=>isPinned(it)))
    .sort((a,b)=>{
      const da=eff(a).sortKey,db=eff(b).sortKey;
      return (Number.isFinite(da)?da:Infinity)-(Number.isFinite(db)?db:Infinity);
    });
  const editorial=editorialAll.slice(0,4);

  grid.innerHTML=
    insightBoxHTML(
      "Ma sélection",
      trackedAll.length,
      "Œuvres que tu as choisi de suivre.",
      tracked.map(it=>({it,meta:WATCH_STATUS[getWatch(it).status]||"Suivi"})),
      "Ta watchlist est vide. Ouvre une fiche pour ajouter une œuvre."
    )+
    insightBoxHTML(
      "Cette semaine",
      weekAll.length,
      "Sorties datées dans les sept prochains jours.",
      week.map(it=>({it,meta:dateLabel(it)})),
      "Aucune sortie datée sur les sept prochains jours."
    )+
    insightBoxHTML(
      "À la une",
      editorialAll.length,
      "Œuvres que tu as explicitement épinglées depuis leur fiche.",
      editorial.map(it=>({it,meta:dateLabel(it)})),
      "Épingle une œuvre depuis sa fiche pour la retrouver ici."
    );

  panel.hidden=false;
  lazy(grid);
}
function renderChips(){
  const chips=[];
  const add=(key,val,label)=>chips.push(`<button type="button" class="active-pill" data-clear="${key}" data-value="${esc(val)}" aria-label="Retirer le filtre ${esc(label)}">${esc(label)} ×</button>`);
  if(groupFilter)add("group","",groupLabel(groupFilter));if(onlyFav)add("fav","","Favoris");if(personalOnly)add("mine","","Mon agenda");if(dateFilter!=="all")add("dates","",dateFilter==="changes"?"Dates modifiées":DATE_KINDS[dateFilter]);$("mineAgenda").setAttribute("aria-pressed",personalOnly);$("mineAgenda").textContent=personalOnly?"Quitter mon agenda":"Mon agenda";
  cats.forEach(c=>add("cat",c,catName(c)));
  if(period!=="avenir")add("period","",period==="TOUS"?"Toutes périodes":"Passées");
  if(platform!=="TOUS")add("platform","",platform);
  if(vuF!=="TOUS")add("vu","",vuF==="oui"?"Vus":"À voir");
  if(rythme!=="TOUS")add("rythme","",RYT[rythme]||"Unique");
  if(term.trim())add("q","",term);
  if(quick!=="all")add("quick","",({today:"Aujourd’hui",week:"7 prochains jours",month:"Ce mois-ci",fuzzy:"À dater"})[quick]);
  $("activeFilters").innerHTML=chips.join("");
  document.querySelectorAll("[data-quick]").forEach(b=>b.setAttribute("aria-pressed",quick==="all"?b.dataset.quick===(period==="avenir"?"upcoming":period==="passees"?"past":"all"):b.dataset.quick===quick));
}
function render(){
  renderChips();syncFiltersToUrl();
  const f=view==="semaine"?weekItems():ITEMS.filter(it=>matches(it)),na=nbActive(),filtered=na||term;
  $("count").textContent=filtered
    ?`${f.length} sortie${f.length>1?"s":""} sur ${ITEMS.length} · filtrées`
    :`${f.length} sortie${f.length>1?"s":""}`;
  const fb=$("fbtn");
  if(fb){fb.textContent=na?`Filtres (${na})`:"Filtres";fb.classList.toggle("act",na>0)}
  renderHero();
  $("list").hidden=view!=="agenda";$("wall").hidden=view!=="affiches";$("monthView").hidden=view!=="mois";$("weekView").hidden=view!=="semaine";
  if(view==="agenda")renderAgenda();else if(view==="affiches")renderWall();else if(view==="semaine")renderWeek();else renderGrid();
  renderInsights();renderGroupControls();renderNational();
  document.querySelectorAll("[data-view]").forEach(b=>b.setAttribute("aria-pressed",b.dataset.view===view));
  document.querySelectorAll("[data-per]").forEach(b=>b.setAttribute("aria-pressed",b.dataset.per===period));
  document.querySelectorAll("[data-vu]").forEach(b=>b.setAttribute("aria-pressed",b.dataset.vu===vuF));
  document.querySelectorAll("[data-ryt]").forEach(b=>b.setAttribute("aria-pressed",b.dataset.ryt===rythme))}


/* ═══ Lecteur cinéma personnalisé ═══ */
const ocPlayer=$("oc-film-player"),ocPlayerFrame=$("oc-film-player-iframe");
let ocPlayerFocus=null;
function ocVideoUrls(raw){
  let value=String(raw||"").trim();try{value=decodeURIComponent(value)}catch(_){}
  try{
    const u=new URL(value,location.href);if(u.protocol!=="https:")return null;
    const yt=u.href.match(/(?:youtube(?:-nocookie)?\.com\/(?:embed\/|watch\?(?:.*&)?v=)|youtu\.be\/)([A-Za-z0-9_-]{11})/i);
    if(yt)return{embed:"https://www.youtube-nocookie.com/embed/"+yt[1]+"?autoplay=1&rel=0&modestbranding=1",external:"https://www.youtube.com/watch?v="+yt[1]};
    if(/player\.allocine\.fr\//i.test(u.hostname)||/dailymotion\.com$/i.test(u.hostname)||/vimeo\.com$/i.test(u.hostname))return{embed:u.href,external:u.href};
    return{embed:u.href,external:u.href};
  }catch(_){return null}
}
function openOcPlayer(link){
  const video=ocVideoUrls(link.href);if(!video)return;
  const card=link.closest(".di"),heading=card?.querySelector(".dmb h3"),kind=card?.querySelector(".dtag"),meta=[...(card?.querySelectorAll(".dm")||[])];
  const poster=card?.querySelector(".dpo");
  const title=(heading?.textContent||"Bande-annonce").trim();
  $("oc-film-player-title").textContent=title;
  $("oc-film-player-kind").textContent=kind?.textContent.trim()||"Bande-annonce";
  $("oc-film-player-date").textContent=meta.find(x=>x.textContent.includes("📅"))?.textContent.replace("📅","").trim()||"";
  const posterUrl=poster?getComputedStyle(poster).backgroundImage.match(/^url\(["']?(.*?)["']?\)$/)?.[1]:"";
  const posterEl=$("oc-film-player-poster");
  if(posterUrl&&posterUrl!=="none"){posterEl.src=posterUrl;posterEl.hidden=false}else{posterEl.removeAttribute("src");posterEl.hidden=true}
  $("oc-film-player-external").href=video.external;
  ocPlayerFocus=document.activeElement;
  ocPlayerFrame.title="Bande-annonce : "+title;
  ocPlayerFrame.src=video.embed;
  ocPlayer.classList.add("is-open");ocPlayer.setAttribute("aria-hidden","false");document.body.classList.add("oc-film-player-open");
  ocPlayer.querySelector(".oc-film-player__close").focus();
}
function closeOcPlayer(){
  if(!ocPlayer.classList.contains("is-open"))return;
  ocPlayer.classList.remove("is-open");ocPlayer.setAttribute("aria-hidden","true");ocPlayerFrame.src="";
  document.body.classList.remove("oc-film-player-open");
  if(ocPlayerFocus?.focus)ocPlayerFocus.focus();ocPlayerFocus=null;
}
document.addEventListener("click",e=>{
  const link=e.target.closest(".oc-trailer-trigger");
  if(link&&!link.hidden){e.preventDefault();openOcPlayer(link);return}
  if(e.target.closest("[data-oc-player-close]"))closeOcPlayer();
});
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&ocPlayer.classList.contains("is-open")){e.preventDefault();closeOcPlayer()}});

/* ═══ Rappels navigateur (page ouverte uniquement) ═══ */
async function requestReminderPermission(){if(!("Notification" in window))return false;if(Notification.permission==="granted")return true;if(Notification.permission==="denied")return false;return(await Notification.requestPermission())==="granted"}
function checkWatchReminders(){if(!("Notification" in window)||Notification.permission!=="granted"||!ITEMS.length)return;let changed=false;ITEMS.forEach(it=>{const w=getWatch(it),p=eff(it);if(isCancelled(it)||!w||!w.remind||p.kind!=="jour")return;const days=daysUntil(p.sortKey),dayKey=`${p.annee}-${pad(p.mois+1)}-${pad(p.jour)}`;if(days>=0&&days<=1&&w.remindedFor!==dayKey){try{new Notification(`Sortie bientôt : ${it.propre}`,{body:days===0?"Sortie prévue aujourd’hui.":"Sortie prévue demain.",tag:"loeil-"+favKey(it)}) ;w.remindedFor=dayKey;w.updatedAt=Date.now();changed=true}catch(e){}}});if(changed)saveWatchlist()}

/* ═══ Tiroir de détail ═══ */
function revealDrawer(){
  $("side").classList.remove("open");$("side").inert=true;$("fbtn").setAttribute("aria-expanded","false");
  $("dr").inert=false;$("dr").scrollTop=0;$("dr").classList.add("open");$("bd").classList.add("open");document.body.style.overflow="hidden";$("dx").focus();
}
function openDrawer(items,title,opts={}){
  if(!items.length)return;
  if(!$("dr").classList.contains("open"))lastFocus=document.activeElement;
  if(!opts.fromDay)dayContext=null;
  $("dt").textContent=title;$("db").classList.toggle("db-multiple",items.length>1);
  if(items.length>1){
    dayContext={items,title};
    $("db").innerHTML=`<p class="day-summary">${items.length} sorties · sélectionne une œuvre pour ouvrir sa fiche.</p>`+items.map(it=>`<button type="button" class="day-entry ${kc(it.categorie)}" data-day-item="${it._id}"><span class="th lz" data-id="${it._id}"><span>${emoji(it.categorie)}</span></span><span><b>${esc(it.propre)}</b><small>${esc(catName(it.categorie))}${it.plateforme?" · "+esc(it.plateforme):""}</small></span><span aria-hidden="true">›</span></button>`).join("");
    revealDrawer();lazy($("db"));return;
  }
  const rouletteHeader=opts.roulette?`<div class="dr-roulette-bar"><span>🎲 Sélection Soirée ce soir</span><button type="button" id="drReroll">Relancer ↻</button></div>`:"";
  $("db").innerHTML=(opts.fromDay&&dayContext?'<button type="button" class="day-back" data-day-back>← Toutes les sorties du jour</button>':"")+rouletteHeader+items.map((it,i)=>{
    const initNote=it.note!==null?`⭐ Ma note : ${esc(it.note)}/10`:"";
    const initSummary=it.resume?esc(it.resume):"";
    const initTrailer=it.trailer?esc(it.trailer):"";
    const art=findSiteArticle(it);

    return`<div class="di ${kc(it.categorie)}"><div class="dbg" id="dbg${i}"></div><div class="dtop"><div class="dpo" id="dp${i}"><span>${emoji(it.categorie)}</span></div><div class="dmb"><h3>${titreHTML(it)}</h3><span class="dtag">${esc(it.categorie)}</span><span class="dsc" id="ds${i}" ${initNote?"":"hidden"}>${initNote}</span><span class="dm">📅 ${esc(dateLabel(it))}</span><span class="dm">${datePrecision(it)} · ${useFR&&it.fr?"date France référencée par TMDB":"date issue du calendrier"}</span>${it.plateforme?`<span class="dm">📺 Plateforme indiquée : ${esc(it.plateforme)}</span>`:""}${it.vu?`<span class="dm">✔️ Déjà vu</span>`:""}</div></div><p class="dsy" id="dy${i}">${initSummary}</p><div class="dac">${/serie/.test(norm(it.categorie))?`<a class="ab" href="/series/?q=${encodeURIComponent(search_t(it.propre))}">Suivi de la série ↗</a>`:""}${art?`<a class="ab review-cta" href="${esc(art.relUrl)}">✎ ${art.type==="theories"?"Lire le dossier":"Lire ma critique"} ↗</a>`:""}<button type="button" class="ab" data-share-work="${it._id}">Partager la fiche ↗</button><button type="button" class="ab p" data-fav="${it._id}">${isFav(it)?"♥ Dans mes favoris":"♡ Ajouter aux favoris"}</button>${isFuture(it)?`<button type="button" class="ab" data-pin="${it._id}">${isPinned(it)?"📌 Épinglé en une":"📌 Épingler en une"}</button>`:""}<a class="ab oc-trailer-trigger" id="tr${i}" href="${initTrailer||"#"}" ${initTrailer?"":"hidden"}>▶ Lire la bande-annonce</a>${gcal(it)?`<a class="ab" target="_blank" rel="noopener noreferrer" href="${esc(gcal(it))}">📆 Google Calendar</a>`:""}${it.lien?`<a class="ab" target="_blank" rel="noopener noreferrer" href="${esc(it.lien)}">🔗 Infos</a>`:""}${it.plateforme?`<a class="ab" target="_blank" rel="noopener noreferrer" href="${esc(platformSearchUrl(it))}">Vérifier la disponibilité ↗</a>`:""}</div>${sourceInfo(it)}${episodePanel(it)}${watchPanelHTML(it)}${groupFiche(it)}${renderRelated(it)}${reportFiche(it)}</div>`;  }).join("");

  if(opts.roulette&&$("drReroll")){
    $("drReroll").onclick=()=>spinRoulette();
  }
  items.forEach((it,i)=>{if(!hasVisual(it))return;const b=$("dp"+i);getVisual(it).then(r=>{if(!b||!b.isConnected)return;if(r&&r.poster){const bg=cssUrl(r.poster);b.style.backgroundImage=bg;b.classList.add("ok");$("dbg"+i).style.backgroundImage=bg;$("dbg"+i).classList.add("ok")}if(r&&r.score!=null){const base=it.note!==null?`⭐ Ma note : ${it.note}/10 · Public ${r.score}/10`:`⭐ ${r.score}/10`;$("ds"+i).textContent=base;$("ds"+i).hidden=false}if(r&&r.extra){if(r.extra.summary)$("dy"+i).textContent=r.extra.summary;if(r.extra.trailer){const a=$("tr"+i);a.href=r.extra.trailer;a.hidden=false}}if(r&&r.id&&r.type)fetchDetails(r.id,r.type).then(d=>{if(!d||!b.isConnected)return;if(d.overview)$("dy"+i).textContent=d.overview;if(d.trailer){const a=$("tr"+i);a.href=d.trailer;a.hidden=false}})})});
  revealDrawer()}
function closeAll(){
  const was=$("dr").classList.contains("open")||$("side").classList.contains("open");
  if($("dr").classList.contains("open")&&location.hash.startsWith("#fiche=")){history.replaceState(null,"",location.pathname+location.search);lastDeepLink=""}
  $("dr").classList.remove("open");$("dr").inert=true;$("side").classList.remove("open");$("side").inert=true;$("fbtn").setAttribute("aria-expanded","false");$("bd").classList.remove("open");document.body.style.overflow="";dayContext=null;
  if(was&&lastFocus?.isConnected)lastFocus.focus();else if(was)$("fbtn").focus();
}
function trap(e){
  if(e.key!=="Tab"||$("oc-film-player").classList.contains("is-open"))return;
  const dialog=$("dr").classList.contains("open")?$("dr"):$("side").classList.contains("open")?$("side"):null;
  if(!dialog)return;
  const f=[...dialog.querySelectorAll("a[href],button,input,select,textarea,[tabindex='0']")].filter(x=>x.offsetParent&&!x.disabled&&!x.hidden);
  if(!f.length)return;
  if(e.shiftKey&&document.activeElement===f[0]){e.preventDefault();f.at(-1).focus()}else if(!e.shiftKey&&document.activeElement===f.at(-1)){e.preventDefault();f[0].focus()}
}

/* ═══ Roulette « Soirée ce soir » (déjà sorti & pas encore vu) ═══ */
let spinning=false;
function spinRoulette(){
  if(spinning)return;
  const pool=ITEMS.filter(it=>{
    if(isCancelled(it)||it.vu||personalOnly&&!inPersonal(it)||groupFilter&&!groupMatches(it,groupFilter))return false;
    if(isFuture(it))return false;
    if(onlyFav&&!isFav(it))return false;
    if(cats.size&&!cats.has(it.categorie))return false;
    if(platform!=="TOUS"&&norm(it.plateforme)!==norm(platform))return false;
    return true;
  });
  if(!pool.length){
    alert("Aucune sortie déjà disponible et non vue ne correspond à tes filtres actuels (vérifie le filtre Plateforme ou Catégorie).");
    return;
  }
  const btn=$("rouletteBtn");
  spinning=true;
  if(btn)btn.disabled=true;
  let ticks=0;
  const maxTicks=14;
  const timer=setInterval(()=>{
    const sample=pool[Math.floor(Math.random()*pool.length)];
    if(btn)btn.textContent="🎲 "+sample.propre.slice(0,18)+(sample.propre.length>18?"…":"");
    ticks++;
    if(ticks>=maxTicks){
      clearInterval(timer);
      spinning=false;
      if(btn){btn.disabled=false;btn.textContent="🎲 Ce soir ?"}
      const winner=pool[Math.floor(Math.random()*pool.length)];
      openDrawer([winner],winner.propre,{roulette:true});
    }
  },65);
}

/* ═══ Générateur PNG HD « Programme du mois » (1080×1920) ═══ */
const loadCorsImg=url=>new Promise(resolve=>{
  if(!url){resolve(null);return}
  const img=new Image();
  img.crossOrigin="anonymous";
  img.onload=()=>resolve(img);
  img.onerror=()=>resolve(null);
  img.src=url;
});

async function generateMonthPoster(triggerBtn){
  const targetY=vy,targetM=vm;
  const monthItems=ITEMS.filter(it=>{
    if(onlyFav&&!isFav(it))return false;
    if(cats.size&&!cats.has(it.categorie))return false;
    if(platform!=="TOUS"&&norm(it.plateforme)!==norm(platform))return false;
    const p=eff(it);
    if(p.annee!==targetY)return false;
    if(p.kind==="jour"||p.kind==="mois")return p.mois===targetM;
    return false;
  }).sort((a,b)=>eff(a).sortKey-eff(b).sortKey);

  if(!monthItems.length){
    alert(`Aucune sortie datée en ${MOIS[targetM]} ${targetY} avec les filtres actuels.`);
    return;
  }

  const prevLabel=triggerBtn?triggerBtn.textContent:"";
  if(triggerBtn){triggerBtn.disabled=true;triggerBtn.textContent="Création PNG…"}

  try{
    const featured=monthItems.slice(0,6);
    const visuals=await Promise.all(featured.map(it=>getVisual(it).catch(()=>null)));
    const imgs=await Promise.all(visuals.map(v=>loadCorsImg(v&&v.poster?v.poster:"")));

    const W=1080,H=1920;
    const cv=document.createElement("canvas");
    cv.width=W;cv.height=H;
    const ctx=cv.getContext("2d");

    // Fond Salle Noire
    ctx.fillStyle="#0b0c10";
    ctx.fillRect(0,0,W,H);
    const bgGlow=ctx.createRadialGradient(W*0.82,180,40,W*0.82,180,760);
    bgGlow.addColorStop(0,"rgba(212,169,73,0.18)");
    bgGlow.addColorStop(1,"rgba(11,12,16,0)");
    ctx.fillStyle=bgGlow;
    ctx.fillRect(0,0,W,H);

    // Cadre laiton
    ctx.strokeStyle="rgba(212,169,73,0.42)";
    ctx.lineWidth=2;
    ctx.strokeRect(42,42,W-84,H-84);

    // En-tête éditorial
    ctx.textAlign="left";
    ctx.fillStyle="#d4a949";
    ctx.font="600 22px 'IBM Plex Mono', monospace";
    ctx.fillText("L’ŒIL CRITIQUE  ·  LE PROGRAMME DES SORTIES",82,115);

    ctx.fillStyle="#f2ede2";
    ctx.font="600 94px Fraunces, Georgia, serif";
    ctx.fillText(`${MOIS[targetM]} ${targetY}`,80,218);

    ctx.fillStyle="rgba(242,237,226,0.68)";
    ctx.font="400 24px 'IBM Plex Mono', monospace";
    const subPlat=platform!=="TOUS"?`  ·  ${platform.toUpperCase()}`:"";
    ctx.fillText(`${monthItems.length} SORTIE${monthItems.length>1?"S":""} SUIVIE${monthItems.length>1?"S":""}${subPlat}`,82,268);

    // Grille 2×3 des 6 affiches phares
    const cols=2,gapX=36,gapY=36,startX=82,startY=320;
    const cardW=(W-startX*2-gapX)/cols;
    const cardH=455;

    featured.forEach((it,idx)=>{
      const col=idx%cols,rowIdx=Math.floor(idx/cols);
      const x=startX+col*(cardW+gapX);
      const y=startY+rowIdx*(cardH+gapY);

      ctx.save();
      ctx.beginPath();
      ctx.rect(x,y,cardW,cardH);
      ctx.clip();

      ctx.fillStyle="#151821";
      ctx.fillRect(x,y,cardW,cardH);

      const im=imgs[idx];
      if(im){
        const sc=Math.max(cardW/im.width,cardH/im.height);
        const dw=im.width*sc,dh=im.height*sc;
        ctx.drawImage(im,x+(cardW-dw)/2,y+(cardH-dh)/2,dw,dh);
      }

      const grad=ctx.createLinearGradient(0,y+cardH*0.32,0,y+cardH);
      grad.addColorStop(0,"rgba(11,12,16,0.05)");
      grad.addColorStop(0.55,"rgba(11,12,16,0.82)");
      grad.addColorStop(1,"rgba(11,12,16,0.97)");
      ctx.fillStyle=grad;
      ctx.fillRect(x,y,cardW,cardH);

      // Pastille date en haut à gauche
      const p=eff(it);
      const dtTxt=p.kind==="jour"?`${pad(p.jour)} ${MCOURT[p.mois].toUpperCase()}`:MOIS[targetM].slice(0,4).toUpperCase();
      ctx.fillStyle="rgba(11,12,16,0.88)";
      ctx.fillRect(x+16,y+16,126,38);
      ctx.strokeStyle="rgba(212,169,73,0.5)";
      ctx.strokeRect(x+16,y+16,126,38);
      ctx.fillStyle="#edd082";
      ctx.font="600 18px 'IBM Plex Mono', monospace";
      ctx.fillText(dtTxt,x+28,y+41);

      // Titre & plateforme
      ctx.fillStyle="#f2ede2";
      ctx.font="600 30px Fraunces, Georgia, serif";
      const title=it.propre.length>26?it.propre.slice(0,25)+"…":it.propre;
      ctx.fillText(title,x+20,y+cardH-46);

      ctx.fillStyle="rgba(242,237,226,0.68)";
      ctx.font="400 18px 'IBM Plex Mono', monospace";
      const meta=`${catName(it.categorie)}${it.plateforme?" · "+it.plateforme:""}`;
      ctx.fillText(meta.slice(0,34),x+20,y+cardH-18);

      ctx.restore();
      ctx.strokeStyle="rgba(242,237,226,0.16)";
      ctx.strokeRect(x,y,cardW,cardH);
    });

    // Pied de page
    ctx.textAlign="center";
    ctx.fillStyle="rgba(242,237,226,0.55)";
    ctx.font="400 20px 'IBM Plex Mono', monospace";
    ctx.fillText("L-OEIL-CRITIQUE.NETLIFY.APP  •  AGENDA CULTUREL",W/2,H-72);

    const a=document.createElement("a");
    a.download=`programme-${norm(MOIS[targetM])}-${targetY}-loeil-critique.png`;
    a.href=cv.toDataURL("image/png");
    document.body.appendChild(a);
    a.click();
    a.remove();
  }finally{
    if(triggerBtn){triggerBtn.disabled=false;triggerBtn.textContent=prevLabel}
  }
}

/* ═══ Export iCal ═══ */
function exportICS(){
  const ev=(view==="semaine"?weekItems():ITEMS.filter(it=>matches(it))).filter(it=>!isCancelled(it)&&eff(it).kind==="jour"&&isFuture(it));
  if(!ev.length){alert("Aucune sortie datée à exporter.");return}
  const f=d=>`${d.getFullYear()}${pad(d.getMonth()+1)}${pad(d.getDate())}`,e2=t=>t.replace(/[\\;,]/g,m=>"\\"+m).replace(/\n/g,"\\n"),stamp=new Date().toISOString().replace(/[-:]/g,"").slice(0,15)+"Z";
  const L=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//L'Oeil Critique//Calendrier//FR","CALSCALE:GREGORIAN","X-WR-CALNAME:L'Œil Critique – Sorties"];
  ev.forEach(it=>{const p=eff(it),a=new Date(p.annee,p.mois,p.jour,12),b=new Date(p.annee,p.mois,p.jour+1,12);
    L.push("BEGIN:VEVENT",`UID:${it.id}-${f(a)}@l-oeil-critique.com`,`DTSTAMP:${stamp}`,`DTSTART;VALUE=DATE:${f(a)}`,`DTEND;VALUE=DATE:${f(b)}`,`SUMMARY:${e2("🍿 "+it.propre)}`,`DESCRIPTION:${e2(it.categorie+(it.plateforme?" – "+it.plateforme:"")+(it.lien?"\n"+it.lien:""))}`,"END:VEVENT")});
  L.push("END:VCALENDAR");
  const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([L.join("\r\n")],{type:"text/calendar;charset=utf-8"}));a.download="sorties-loeil-critique.ics";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}

const plain=s=>norm((s||"").toString().replace(/^\S+\s*/,""));
function buildSubURL(){
  const u=new URL(GAS_URL);u.searchParams.set("format","ics");
  if(TOKEN)u.searchParams.set("token",TOKEN);
  if(cats.size)u.searchParams.set("categorie",[...cats].map(plain).join(","));
  if(platform!=="TOUS")u.searchParams.set("plateforme",plain(platform));
  if(vuF!=="TOUS")u.searchParams.set("vu",vuF==="oui"?"true":"false");
  return u.toString();
}
async function copierLienAbonnement(){
  if(personalOnly||onlyFav||groupFilter){alert("Ce suivi local ne peut pas être synchronisé par un lien d’abonnement. Utilise Exporter .ics pour ta sélection.");return}
  const url=buildSubURL(),msg="Ajoute ce lien dans ton appli de calendrier via « S’abonner à partir d’une URL » (Google Calendar, Apple Calendar…) pour un agenda qui se met à jour tout seul, selon tes filtres actuels :";
  try{await navigator.clipboard.writeText(url);alert("Lien d’abonnement copié !\n\n"+msg+"\n"+url)}
  catch(e){prompt(msg,url)}
}

/* ═══ Filtres & init ═══ */
function buildFilters(){
  const present=new Set(ITEMS.map(i=>i.categorie));cats=new Set([...cats].filter(c=>present.has(c)));
  const cnt=c=>ITEMS.filter(it=>it.categorie===c&&matches(it,true)).length,all=ITEMS.filter(it=>matches(it,true)).length;
  const list=[...CAT_ORDER.filter(c=>present.has(c)),...[...present].filter(c=>!CAT_ORDER.includes(c))];
  $("cats").innerHTML=[`<button type="button" class="ct" data-cat="__ALL__" aria-pressed="${!cats.size&&!onlyFav&&!personalOnly}"><i></i><span>Tout</span><em>${all}</em></button>`,`<button type="button" class="ct" data-cat="__FAV__" aria-pressed="${onlyFav}"><i></i><span>♥ Favoris</span><em>${favs.size}</em></button>`,...list.map(c=>`<button type="button" class="ct ${kc(c)}" data-cat="${esc(c)}" aria-pressed="${cats.has(c)}"><i></i><span>${esc(c)}</span><em>${cnt(c)}</em></button>`)].join("");
  const facetPlats=(FACETS&&Array.isArray(FACETS.plateformes))?FACETS.plateformes.map(x=>x.nom).filter(Boolean):[];
  const pl=[...new Set([...facetPlats,...ITEMS.map(i=>i.plateforme).filter(Boolean)])].sort((a,b)=>a.localeCompare(b,"fr"));
  $("plat").innerHTML=`<option value="TOUS">Toutes</option>`+pl.map(p=>`<option value="${esc(p)}">${esc(p)}</option>`).join("");
  if(platform!=="TOUS"&&pl.includes(platform))$("plat").value=platform;else{platform="TOUS";$("plat").value="TOUS"}
  $("platformQuick").innerHTML='<option value="TOUS">Toutes les plateformes</option>'+pl.map(p=>`<option value="${esc(p)}">${esc(p)}</option>`).join("");$("platformQuick").value=platform;$("dateFilter").value=dateFilter;
  $("fr").checked=useFR}
const apply=()=>{limit=PAGE;savePrefs();buildFilters();render();verifyFR()};
function resetFilters(){
  cats.clear();onlyFav=false;personalOnly=false;groupFilter="";dateFilter="all";platform="TOUS";rythme="TOUS";vuF="TOUS";period="TOUS";view="mois";useFR=false;term="";quick="all";
  $("q").value="";$("qx").classList.remove("on");apply();
}
function init(){
  const on=(id,ev,fn)=>{const el=$(id);if(el)el.addEventListener(ev,fn);return el};
  if($("q"))$("q").value=term;
  $("missingReportForm").innerHTML=reportForm();
  on("groupSelect","change",()=>{const key=$("groupSelect").value; $("followGroupButton").disabled=!key;$("browseGroupButton").disabled=!key;$("followGroupButton").textContent=followedGroups.has(key)?"Ne plus suivre":"Suivre"});
  on("followGroupButton","click",()=>{const k=$("groupSelect").value;if(k)toggleFollowGroup(k,groupLabel(k))});
  on("browseGroupButton","click",()=>browseGroup($("groupSelect").value));
  on("followKeyword","click",()=>{const label=$("customGroup").value.trim();if(label.length<2||label.length>60)return;const key="kw:"+norm(label);if(!followedGroups.has(key))toggleFollowGroup(key,label);$("customGroup").value=""});
  on("customGroup","keydown",e=>{if(e.key==="Enter"){e.preventDefault();$("followKeyword").click()}});
  on("followedGroupList","click",e=>{const b=e.target.closest("[data-browse-group]"),u=e.target.closest("[data-unfollow-group]");if(b)browseGroup(b.dataset.browseGroup);if(u){const k=u.dataset.unfollowGroup;toggleFollowGroup(k,groupLabel(k))}});
  document.addEventListener("click",e=>{const b=e.target.closest("[data-public-id]");if(b){const it=byId(+b.dataset.publicId);if(it)openDrawer([it],it.propre)}});
  document.addEventListener("submit",e=>{if(e.target.matches("[data-report-form]")){e.preventDefault();submitReport(e.target)}});
  const inp=$("q"),x=$("qx"),drop=$("qdrop");
  let qIdx=-1,qHits=[];

  const highlightMatch=(txt,raw)=>{
    const q=raw.trim();
    if(!q)return esc(txt);
    const idx=norm(txt).indexOf(norm(q));
    if(idx<0)return esc(txt);
    return esc(txt.slice(0,idx))+"<mark>"+esc(txt.slice(idx,idx+q.length))+"</mark>"+esc(txt.slice(idx+q.length));
  };

  const closeDrop=()=>{
    if(drop)drop.hidden=true;
    if(inp)inp.setAttribute("aria-expanded","false");
    qIdx=-1;
  };

  const selectProposal=it=>{
    if(!it)return;
    closeDrop();
    quick="all";if(!isFuture(it)&&period==="avenir")period="TOUS";
    if(isFuture(it)&&period==="passees")period="TOUS";
    const p=eff(it);
    if(typeof p.annee==="number"){
      const m=p.mois??p.moisDebut;
      if(typeof m==="number"){vy=p.annee;vm=m}
    }
    buildFilters();
    render();
    verifyFR();
    openDrawer([it],it.propre);
  };

  const renderDrop=()=>{
    if(!inp||!drop)return;
    const nq=norm(inp.value);
    if(!nq){closeDrop();qHits=[];return}
    const all=ITEMS.filter(it=>norm(it.propre).includes(nq)||norm(it.titre).includes(nq))
      .sort((a,b)=>{
        const sa=norm(a.propre).startsWith(nq)?0:1,sb=norm(b.propre).startsWith(nq)?0:1;
        if(sa!==sb)return sa-sb;
        const fa=isFuture(a)?0:1,fb=isFuture(b)?0:1;
        if(fa!==fb)return fa-fb;
        return fa===0?(eff(a).sortKey-eff(b).sortKey):(eff(b).sortKey-eff(a).sortKey);
      });
    qHits=all.slice(0,10);
    qIdx=-1;
    drop.hidden=false;
    inp.setAttribute("aria-expanded","true");
    if(!qHits.length){
      drop.innerHTML=`<div class="qd-empty">Aucune sortie trouvée pour « ${esc(inp.value.trim())} »</div>`;
      return;
    }
    drop.innerHTML=`<div class="qd-head"><span>${all.length} proposition${all.length>1?"s":""}</span><span>↵ ouvrir</span></div>`+
      qHits.map((it,i)=>{
        const[t,c]=cd(it);
        return`<button type="button" class="qd-item ${kc(it.categorie)}" role="option" data-qidx="${i}" data-id="${it._id}">
          <div class="qd-th" data-qd-th="${it._id}"><span>${emoji(it.categorie)}</span></div>
          <div class="qd-body">
            <div class="qd-title">${highlightMatch(it.propre,inp.value)}</div>
            <div class="qd-meta">${esc(catName(it.categorie))} · ${esc(dateLabel(it))}${it.plateforme?" · "+esc(it.plateforme):""}</div>
          </div>
          <span class="cd ${c}">${esc(t)}</span>
        </button>`;
      }).join("")+
      (view==="mois"||all.length>10?`<button type="button" class="qd-foot" id="qdAll"><span>Afficher les ${all.length} résultat${all.length>1?"s":""} en liste</span><span>Agenda →</span></button>`:"");

    qHits.forEach(it=>{
      if(!hasVisual(it))return;
      getVisual(it).then(r=>{
        const el=drop.querySelector(`[data-qd-th="${it._id}"]`);
        if(el&&r&&r.poster){el.style.backgroundImage=cssUrl(r.poster);el.classList.add("ok")}
      });
    });
  };

  if(inp){
    const s=debounce(()=>{
      term=inp.value;
      limit=PAGE;
      if(view==="mois"&&norm(term)){
        const hits=ITEMS.filter(it=>matches(it));
        const hasCurrent=hits.some(it=>{const p=eff(it);const m=p.mois??p.moisDebut;return p.annee===vy&&m===vm});
        if(!hasCurrent&&hits.length){
          const first=hits.find(it=>typeof eff(it).annee==="number"&&typeof(eff(it).mois??eff(it).moisDebut)==="number");
          if(first){const p=eff(first);vy=p.annee;vm=p.mois??p.moisDebut}
        }
      }
      buildFilters();
      render();
      verifyFR();
    },180);
    inp.addEventListener("input",()=>{if(x)x.classList.toggle("on",!!inp.value);renderDrop();s()});
    inp.addEventListener("focus",()=>{if(norm(inp.value))renderDrop()});
    inp.addEventListener("keydown",e=>{
      if(!drop||drop.hidden)return;
      const rows=[...drop.querySelectorAll(".qd-item")];
      if(e.key==="ArrowDown"&&rows.length){
        e.preventDefault();
        qIdx=(qIdx+1)%rows.length;
        rows.forEach((r,i)=>r.classList.toggle("is-active",i===qIdx));
        rows[qIdx].scrollIntoView({block:"nearest"});
      }else if(e.key==="ArrowUp"&&rows.length){
        e.preventDefault();
        qIdx=(qIdx-1+rows.length)%rows.length;
        rows.forEach((r,i)=>r.classList.toggle("is-active",i===qIdx));
        rows[qIdx].scrollIntoView({block:"nearest"});
      }else if(e.key==="Enter"&&qHits.length){
        e.preventDefault();
        selectProposal(qHits[qIdx>=0?qIdx:0]);
      }else if(e.key==="Escape"){
        e.stopPropagation();
        closeDrop();
      }
    });
  }

  on("qdrop","click",e=>{
    if(e.target.closest("#qdAll")){closeDrop();period="TOUS";view="agenda";apply();return}
    const row=e.target.closest(".qd-item");
    if(row)selectProposal(qHits[+row.dataset.qidx]);
  });
  document.addEventListener("click",e=>{if(!e.target.closest(".search"))closeDrop()});
  on("qx","click",()=>{if(inp)inp.value="";if(x)x.classList.remove("on");term="";closeDrop();buildFilters();render();inp?.focus()});

  on("cats","click",e=>{const b=e.target.closest(".ct");if(!b)return;const c=b.dataset.cat;if(c==="__FAV__"){onlyFav=!onlyFav;personalOnly=false}else if(c==="__ALL__"){cats.clear();onlyFav=false;personalOnly=false;groupFilter=""}else cats.has(c)?cats.delete(c):cats.add(c);apply()});
  document.querySelectorAll("[data-per]").forEach(b=>b.onclick=()=>{period=b.dataset.per;quick="all";apply()});
  document.querySelectorAll("[data-vu]").forEach(b=>b.onclick=()=>{vuF=b.dataset.vu;apply()});
  document.querySelectorAll("[data-ryt]").forEach(b=>b.onclick=()=>{rythme=b.dataset.ryt;apply()});
  document.querySelectorAll("[data-view]").forEach(b=>b.onclick=()=>{view=b.dataset.view;if(view==="mois"||view==="semaine")quick="all";if(view==="semaine"||view==="mois")period="TOUS";apply()});
  document.querySelectorAll("[data-quick]").forEach(b=>b.onclick=()=>{const mode=b.dataset.quick;if(["upcoming","past","all"].includes(mode)){quick="all";period=mode==="upcoming"?"avenir":mode==="past"?"passees":"TOUS"}else{quick=mode;period="TOUS";if(view==="mois"||view==="semaine")view="agenda"}apply()});
  on("activeFilters","click",e=>{const b=e.target.closest("[data-clear]");if(!b)return;switch(b.dataset.clear){case "fav":onlyFav=false;break;case "mine":personalOnly=false;break;case "group":groupFilter="";break;case "dates":dateFilter="all";break;case "cat":cats.delete(b.dataset.value);break;case "period":period="avenir";break;case "platform":platform="TOUS";break;case "vu":vuF="TOUS";break;case "rythme":rythme="TOUS";break;case "q":term="";inp.value="";x.classList.remove("on");closeDrop();break;case "quick":quick="all";period="avenir";break}apply()});
  on("monthJump","change",e=>{const v=e.target.value;if(/^\d{4}-(0[1-9]|1[0-2])$/.test(v)){vy=+v.slice(0,4);vm=+v.slice(5)-1;render();verifyFR()}});
  on("plat","change",e=>{platform=e.target.value;apply()});
  on("platformQuick","change",e=>{platform=e.target.value;apply()});on("dateFilter","change",e=>{dateFilter=e.target.value;apply()});
  on("mineAgenda","click",()=>{personalOnly=!personalOnly;onlyFav=false;if(personalOnly){cats.clear();groupFilter="";view="agenda";quick="all";period="avenir";platform="TOUS";dateFilter="all";vuF="TOUS";rythme="TOUS";term="";$("q").value="";$("qx").classList.remove("on")}apply();$("main").scrollIntoView({block:"start",behavior:"smooth"})});
  on("fr","change",e=>{useFR=e.target.checked;savePrefs();render();verifyFR()});
  on("reset","click",()=>{closeDrop();resetFilters()});
  on("refresh","click",()=>load());
  on("ics","click",exportICS);
  on("icsSub","click",copierLienAbonnement);
  const shareSelection=async()=>{syncFiltersToUrl();const u=new URL(location.href);u.searchParams.set("period",period);u.searchParams.set("view",view);u.searchParams.set("platform",platform);u.searchParams.set("rythme",rythme);u.searchParams.set("vu",vuF);u.searchParams.set("fr",useFR?"1":"0");u.searchParams.set("fav",onlyFav?"1":"0");u.searchParams.set("mine",personalOnly?"1":"0");u.searchParams.set("dates",dateFilter);if(u.hash.startsWith("#fiche="))u.hash="";if(!cats.size)u.searchParams.set("cat","");const url=u.href;try{await navigator.clipboard.writeText(url);alert("Lien de cette sélection copié :\n"+url)}catch(e){prompt("Copie ce lien pour partager cette sélection :",url)}};
  on("shareFilters","click",shareSelection);on("shareFiltersToolbar","click",shareSelection);
  on("insightsGrid","click",e=>{const card=e.target.closest("[data-insight-id]");if(!card)return;const it=byId(+card.dataset.insightId);if(it)openDrawer([it],it.propre)});
  on("rouletteBtn","click",spinRoulette);
  ["btnMonthPosterHero","btnMonthPosterSide","btnMonthPosterGrid"].forEach(id=>{
    on(id,"click",e=>generateMonthPoster(e.currentTarget));
  });
  on("fbtn","click",()=>{lastFocus=document.activeElement;$("side").inert=false;$("side").classList.add("open");$("fbtn").setAttribute("aria-expanded","true");$("bd").classList.add("open");document.body.style.overflow="hidden";$("sx").focus()});
  on("applyFilters","click",closeAll);
  on("sx","click",closeAll);
  on("dx","click",closeAll);
  on("bd","click",closeAll);
  on("db","click",e=>{
    const fg=e.target.closest("[data-follow-key]");if(fg){toggleFollowGroup(fg.dataset.followKey,fg.dataset.followLabel);fg.setAttribute("aria-pressed",followedGroups.has(fg.dataset.followKey));fg.textContent=(followedGroups.has(fg.dataset.followKey)?"✓ ":"＋ ")+fg.dataset.followLabel+(fg.textContent.includes("(suggestion)")?" (suggestion)":"");return}
    const sw=e.target.closest("[data-share-work]");if(sw){const it=byId(+sw.dataset.shareWork);if(it)shareWork(it);return}
    const ep=e.target.closest("[data-episode-id]");if(ep){const it=byId(+ep.dataset.episodeId);if(it){openDrawer([it],it.propre,{fromDay:!!dayContext});const panel=$("db").querySelector("[data-episodes]");if(panel){panel.open=true;panel.querySelector("[aria-current=true]")?.focus()}}return}
    if(e.target.closest("[data-day-back]")&&dayContext){openDrawer(dayContext.items,dayContext.title);return}
    const dayItem=e.target.closest("[data-day-item]");if(dayItem){const it=byId(+dayItem.dataset.dayItem);if(it)openDrawer([it],it.propre,{fromDay:true});return}
    const h=e.target.closest("[data-fav]");
    if(h){const it=byId(+h.dataset.fav);if(it){toggleFav(it);h.textContent=isFav(it)?"♥ Dans mes favoris":"♡ Ajouter aux favoris"}return}
    const pBtn=e.target.closest("[data-pin]");
    if(pBtn){const it=byId(+pBtn.dataset.pin);if(it){togglePin(it);pBtn.textContent=isPinned(it)?"📌 Épinglé en une":"📌 Épingler en une"}return}
    const watchBtn=e.target.closest("[data-watch-toggle]");
    if(watchBtn){const it=byId(+watchBtn.dataset.watchToggle);if(!it)return;if(getWatch(it))removeWatch(it);else setWatch(it,{status:it.vu?"vu":"decouvrir",note:"",remind:false,remindedFor:""});const panel=watchBtn.closest("[data-watch-panel]");if(panel){panel.outerHTML=watchPanelHTML(it);const fresh=$("db").querySelector(`[data-watch-panel="${it._id}"] [data-watch-toggle]`);fresh?.focus()}if(personalOnly){buildFilters();render()}else renderInsights();return}
    const related=e.target.closest("[data-related-id]");if(related){const it=byId(+related.dataset.relatedId);if(it)openDrawer([it],it.propre);return}
  });
  on("db","change",async e=>{
    const status=e.target.closest("[data-watch-status]");if(status){const it=byId(+status.dataset.watchStatus);if(it){setWatch(it,{status:status.value});if(personalOnly){buildFilters();render()}else renderInsights()}return}
    const reminder=e.target.closest("[data-watch-reminder]");if(reminder){const it=byId(+reminder.dataset.watchReminder);if(!it)return;if(reminder.checked){const ok=await requestReminderPermission();if(!ok){reminder.checked=false;alert("Les notifications sont bloquées ou non autorisées dans ce navigateur.");return}setWatch(it,{remind:true,remindedFor:""})}else setWatch(it,{remind:false});renderInsights()}
  });
  on("db","input",e=>{const note=e.target.closest("[data-watch-note]");if(note){const it=byId(+note.dataset.watchNote);if(it)setWatch(it,{note:note.value})}});
  on("favBar","click",e=>{
    const del=e.target.closest("[data-unfav]");
    if(del){e.stopPropagation();const it=byId(+del.dataset.unfav);it&&toggleFav(it);return}
    const cardEl=e.target.closest(".fav-card");
    if(cardEl){const it=byId(+cardEl.dataset.id);it&&openDrawer([it],it.propre)}
  });
  on("favBar","keydown",e=>{
    if(e.key==="Enter"&&e.target.classList.contains("fav-card")){const it=byId(+e.target.dataset.id);it&&openDrawer([it],it.propre)}
  });
  on("eventBanners","click",e=>{
    const b=e.target.closest("[data-ev-id]");
    if(b){const it=byId(+b.dataset.evId);it&&openDrawer([it],it.propre)}
  });
  const step=d=>{vm+=d;if(vm<0){vm=11;vy--}if(vm>11){vm=0;vy++}render();verifyFR()};
  const weekStep=d=>{weekStart=new Date(weekStart.getFullYear(),weekStart.getMonth(),weekStart.getDate()+d*7,12);quick="all";render();verifyFR()};
  on("weekPrev","click",()=>weekStep(-1));on("weekNext","click",()=>weekStep(1));on("weekToday","click",()=>{weekStart=mondayOf(today);weekStep(0)});
  on("weekGrid","click",e=>{const action=e.target.closest("[data-empty-action]")?.dataset.emptyAction;if(action==="reset-all"){resetFilters();return}if(action==="all-period"){period="TOUS";apply();return}const row=e.target.closest("[data-week-id]");if(row){const it=byId(+row.dataset.weekId);if(it)openDrawer([it],it.propre)}});
  addEventListener("hashchange",()=>{if(ITEMS.length)openDeepLink(true)});
  on("prev","click",()=>step(-1));
  on("next","click",()=>step(1));
  on("mtoday","click",()=>{vy=today.getFullYear();vm=today.getMonth();render();verifyFR()});
  on("mfz","click",e=>{const c=e.target.closest("[data-id]");if(c){const it=byId(+c.dataset.id);it&&openDrawer([it],it.propre)}});
  let x0=null,y0=null;const mv=$("monthView");
  if(mv){
    mv.addEventListener("touchstart",e=>{x0=e.touches[0].clientX;y0=e.touches[0].clientY},{passive:true});
    mv.addEventListener("touchend",e=>{if(x0===null)return;const dx=e.changedTouches[0].clientX-x0,dy=e.changedTouches[0].clientY-y0;if(Math.abs(dx)>70&&Math.abs(dx)>Math.abs(dy)*1.5)step(dx<0?1:-1);x0=null},{passive:true});
  }
  const open=e=>{const hf=e.target.closest("[data-fav]");if(hf){const f=byId(+hf.dataset.fav);f&&toggleFav(f);return}const c=e.target.closest(".rw,.pc");if(c){const it=byId(+c.dataset.id);it&&openDrawer([it],it.propre)}};
  ["list","wall"].forEach(id=>{
    on(id,"click",e=>{
      if(e.target.closest("#more, #more2")){limit+=PAGE;render();verifyFR();return}
      const act=e.target.closest("[data-empty-action]")?.dataset.emptyAction;
      if(act==="all-period"){period="TOUS";apply();return}
      if(act==="reset-all"){resetFilters();return}
      open(e);
    });
    on(id,"keydown",e=>{if((e.key==="Enter"||e.key===" ")&&e.target.classList.contains("rw")){e.preventDefault();const it=byId(+e.target.dataset.id);it&&openDrawer([it],it.propre)}});
  });
  on("spot","click",()=>{const it=byId(+$("spot")?.dataset.id);if(!it)return;const p=eff(it),same=ITEMS.filter(i=>eff(i).kind==="jour"&&eff(i).sortKey===p.sortKey);openDrawer(same.length>1?[it,...same.filter(i=>i!==it)]:[it],same.length>1?dateLabel(it):it.propre)});
  on("grid","click",e=>{const c=e.target.closest("[data-day]");if(c)openDrawer($("grid")._by.get(+c.dataset.day)||[],`${c.dataset.day} ${MOIS[vm]} ${vy}`)});
  document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!$("oc-film-player").classList.contains("is-open")&&!e.defaultPrevented)closeAll();trap(e);if(view==="mois"&&!$("oc-film-player").classList.contains("is-open")&&!$("dr")?.classList.contains("open")&&!$("side").classList.contains("open")&&!/input|textarea|select/i.test(document.activeElement.tagName)){if(e.key==="ArrowLeft")step(-1);else if(e.key==="ArrowRight")step(1)}});
}

/* ═══ API (fetch, repli JSONP) ═══ */
const apiURL=extra=>{const u=new URL(GAS_URL);u.searchParams.set("format","json");if(TOKEN)u.searchParams.set("token",TOKEN);u.searchParams.set("_t",Date.now());Object.entries(extra||{}).forEach(([k,v])=>{if(v!==undefined&&v!==null&&v!=="")u.searchParams.set(k,v)});return u};
function validate(raw){if(!raw||raw.error)throw new Error((raw&&raw.error&&raw.error.message)||raw.error||"vide");if(raw.unchanged)return raw;if(!Array.isArray(raw.items))throw new Error("format");return raw}
async function viaFetch(since){const c=new AbortController(),t=setTimeout(()=>c.abort(),12e3);try{const r=await fetch(apiURL(since?{since}:null),{signal:c.signal,redirect:"follow"});if(!r.ok)throw new Error("HTTP "+r.status);return validate(await r.json())}finally{clearTimeout(t)}}
function jsonp(n=1,max=3,since){return new Promise((res,rej)=>{const cb="handleGAS_"+Math.round(Math.random()*1e9);let sc,t;
  const end=()=>{clearTimeout(t);delete window[cb];sc&&sc.parentNode&&sc.parentNode.removeChild(sc)},retry=err=>{end();n<max?setTimeout(()=>jsonp(n+1,max,since).then(res,rej),800*n):rej(err)};
  window[cb]=d=>{end();try{res(validate(d))}catch(e){rej(e)}};sc=document.createElement("script");sc.src=apiURL(Object.assign(since?{since}:{},{callback:cb})).toString();sc.onerror=()=>retry(new Error("JSONP"));t=setTimeout(()=>retry(new Error("Timeout")),12e3);document.head.appendChild(sc)})}
const getData=since=>viaFetch(since).catch(()=>jsonp(1,3,since));
const readCache=()=>{try{const c=JSON.parse(localStorage.getItem(CACHE_KEY));return c&&c.data&&Array.isArray(c.data.items)?c:null}catch(e){return null}},writeCache=d=>{try{localStorage.setItem(CACHE_KEY,JSON.stringify({data:d,ts:Date.now()}))}catch(e){}};
const hideLoad=()=>{const o=$("load");if(o){o.classList.add("hide");setTimeout(()=>o.remove(),400)}};
const setNote=ts=>{const m=Math.max(0,Math.round((Date.now()-ts)/6e4));$("note").textContent=(m<1?"Actualisé à l’instant":`Actualisé il y a ${m} min`)+" · vérification automatique toutes les 3 minutes"+(UPDATED?` · données du ${new Intl.DateTimeFormat("fr-FR",{timeZone:"Europe/Paris",dateStyle:"short",timeStyle:"short"}).format(new Date(UPDATED))}`:"")};
function show(d,ts,final=true){hydrate(d);buildFilters();render();hideLoad();checkWatchReminders();ts&&setNote(ts);openDeepLink(final)}
function load(){if(loading)return loading;const cache=readCache();if(!ITEMS.length&&cache&&cache.data.items.length)show(cache.data,cache.ts,false);
  const b=$("refresh");b.disabled=true;b.textContent="↻ Actualisation…";
  loading=(async()=>{try{
    const since=(ITEMS.length&&UPDATED)?new Date(UPDATED).toISOString():null;
    const d=await getData(since);
    $("loadError")?.remove();
    if(d.unchanged){if(Object.hasOwn(d,"calendarEditorial")){setEditorial(d.calendarEditorial);if(cache?.data){cache.data.calendarEditorial=d.calendarEditorial;writeCache(cache.data)}buildFilters();render()}lastOK=Date.now();setNote(Date.now());openDeepLink(true);return}
    writeCache(d);show(d,Date.now());lastOK=Date.now();verifyFR()}
    catch(err){console.error(err);if(!ITEMS.length){hideLoad();$("main").insertAdjacentHTML("afterbegin",`<div class="state" id="loadError" style="grid-column:1/-1"><b>Le programme ne répond pas.</b><button class="cta" id="retry" type="button">Réessayer</button></div>`);$("retry").onclick=()=>load()}$("note").textContent=ITEMS.length?"Actualisation impossible : dernières données conservées.":"Impossible de récupérer les sorties."}
    finally{b.disabled=false;b.textContent="Actualiser ↻";loading=null}})();return loading}



/* ═══ Header du site (offset sticky) ═══ */
function syncHeader(){
  const h=document.getElementById("siteHeader")||document.querySelector("body > header");
  const rect=h?.getBoundingClientRect();const v=rect?Math.max(0,Math.round(rect.bottom)):0;
  document.documentElement.style.setProperty("--hh",v+"px");
}
const hdrObs=new MutationObserver(syncHeader);hdrObs.observe(document.body,{childList:true});setTimeout(()=>hdrObs.disconnect(),5000);
syncHeader();addEventListener("load",syncHeader);addEventListener("resize",syncHeader);addEventListener("scroll",debounce(syncHeader,80),{passive:true});setTimeout(syncHeader,400);setTimeout(syncHeader,1500);
init();loadSiteReviews();load();
setInterval(tickFavCountdowns,1000);
setInterval(checkWatchReminders,60_000);
setInterval(()=>{if(document.visibilityState==="visible")load()},POLL);
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible"){checkWatchReminders();if(Date.now()-lastOK>POLL)load()}});

window.addEventListener("pageshow",e=>{if(e.persisted){favs=readFavs();buildFilters();render()}});
