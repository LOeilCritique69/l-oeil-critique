(() => {
'use strict';
const PUB='ca-pub-4853981456641483', SLOTS=['6792970480','5399997766'];
const path=decodeURIComponent(location.pathname).toLowerCase();
const config={"disabled": false, "requireConsent": true, "minSpacing": 700, "mobileMax": 1, "desktopMax": 3, "thresholds": [300, 800, 1500], "exclusions": []};
if(config.disabled || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) || new URLSearchParams(location.search).has('noads'))return;
const glob=(p)=>new RegExp('^'+p.split('*').map(x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('.*')+'$','i');
if(config.exclusions.some(p=>glob(p).test(path)))return;
if(/spideytrack|devine-le-film|mentions|confidentialit|contact|a_propos|assets\/js\/sheets|google[\da-f]+\.html/.test(path))return;

// Seule la CMP peut autoriser les annonces. Un retrait invalide aussi les
// callbacks déjà en attente, même si le visiteur accepte de nouveau ensuite.
let session=null;
let loader;
let channel;
function revoke(){
 const previous=session;
 session=null;
 window.ocAdsConsent=false;
 if(!previous)return;
 for(const slot of previous){
  slot.io?.disconnect();
  slot.observer?.disconnect();
  slot.box.remove();
 }
}
function setConsent(granted,notifyPeers=Boolean(session)){
 if(!granted){
  revoke();
  if(notifyPeers)channel?.postMessage('revoke');
 }
 else if(!session){
  window.ocAdsConsent=true;
  session=[];
  start(session);
 }
 window.dispatchEvent(new Event('oc:ads-consent'));
}
window.addEventListener('oc:ads-consent',()=>{
 if(window.ocAdsConsent!==true)revoke();
});

function googleConsent(data){
 // Google Advertising Products (755). Par prudence, aucun affichage
 // en cas de consentement partiel ou de statut géographique indéterminé.
 const google=755;
 return data?.cmpStatus==='loaded' && data.gdprApplies===true &&
  ['tcloaded','useractioncomplete'].includes(data.eventStatus) &&
  typeof data.tcString==='string' && data.tcString.trim().length>0 &&
  data.vendor?.consents?.[google]===true &&
  [1,3,4].every(id=>data.purpose?.consents?.[id]===true) &&
  [2,7,9,10].every(id=>data.purpose?.consents?.[id]===true ||
   (data.vendor?.legitimateInterests?.[google]===true && data.purpose?.legitimateInterests?.[id]===true));
}
function init(){
 if(!config.requireConsent){setConsent(true);return;}
 revoke();
 // Les autres onglets peuvent bloquer les annonces, jamais donner leur accord.
 try{
  channel=new BroadcastChannel('oc-ads-consent');
  channel.onmessage=event=>{if(event.data==='revoke')setConsent(false,false);};
 }catch{/* Stockage isolé ou navigateur sans BroadcastChannel. */}
 const fc=window.googlefc=window.googlefc||{};
 fc.callbackQueue=fc.callbackQueue||[];
 let listening=false;
 function listen(){
  if(listening||typeof window.__tcfapi!=='function')return;
  listening=true;
  try{
   window.__tcfapi('addEventListener',2,(data,ok)=>{
    setConsent(ok===true && googleConsent(data),Boolean(session)||data?.eventStatus==='useractioncomplete');
   });
  }catch{listening=false;revoke();}
 }
 fc.callbackQueue.push({CONSENT_API_READY:()=>{
  listen();
  if(typeof window.googlefc.showRevocationMessage!=='function'||document.getElementById('oc-ad-choices'))return;
  const button=document.createElement('button');
  button.id='oc-ad-choices';
  button.type='button';
  button.textContent='Préférences publicitaires';
  button.addEventListener('click',()=>{
   setConsent(false,true);
   window.googlefc.showRevocationMessage();
  });
  (document.querySelector('footer .footer-col:last-child')||document.querySelector('footer')||document.body).append(button);
 }});
 listen();
 if(listening||document.querySelector('script[src*="fundingchoicesmessages.google.com/"]'))return;
 // Charger le message Confidentialité et messages indépendamment d'AdSense.
 if(!window.frames.googlefcPresent){
  const marker=document.createElement('iframe');
  marker.name='googlefcPresent';
  marker.hidden=true;
  marker.title='Google Privacy & Messaging';
  document.body.append(marker);
 }
 const cmp=document.createElement('script');
 cmp.async=true;
 cmp.src='https://fundingchoicesmessages.google.com/i/'+PUB.replace(/^ca-/,'')+'?ers=1';
 cmp.onload=listen;
 cmp.onerror=revoke;
 document.head.append(cmp);
}

const forbidden='header,footer,nav,aside,dialog,[role="dialog"],form,iframe,video,.oc-film-player,.hp-player__dialog,.cal-shell,.cal-content,[hidden]';
const safe=e=>e && !e.closest(forbidden) && e.getClientRects().length>0;
function start(current){
 const active=()=>session===current && window.ocAdsConsent===true;
 if(document.querySelector('.oc-global-ad,ins.adsbygoogle')) return;
 const targets=[];
 const after=e=>{if(!safe(e)||!e.parentElement||e.parentElement.closest(forbidden)||targets.includes(e))return;
 const y=e.getBoundingClientRect().bottom+scrollY;
 if(targets.some(t=>Math.abs(t.getBoundingClientRect().bottom+scrollY-y)<config.minSpacing))return;
 targets.push(e);};
 if(path==='/'||path==='/index.html'){
  after(document.querySelector('[aria-labelledby="hp-title-une"]'));
  after(document.querySelector('[aria-labelledby="hp-title-upcoming"]'));
 }else if(/calendrier\.html$|calendar\.html$/.test(path)){
  after(document.querySelector('.cal-data-note'));
 }else if(/\/articles\//.test(path)&&!/blocs_|tendances/.test(path)){
  const groups=[...document.querySelectorAll('article,main,.critique,.article-content,.article,.content')]; if(!groups.length)groups.push(document.body);
  const candidates=groups.map(g=>({g,p:[...g.querySelectorAll('p')].filter(p=>safe(p)&&p.textContent.trim().length>=100&&!p.closest('a,button,blockquote,figcaption,.ad,.adsbygoogle'))})).filter(x=>x.p.length>=4);
  candidates.sort((a,b)=>b.p.length-a.p.length);
  const ps=candidates[0]?.p||[];
  const words=ps.reduce((n,p)=>n+p.textContent.trim().split(/\s+/).length,0);
  const limit=words<config.thresholds[0]?0:words<config.thresholds[1]?1:words<config.thresholds[2]?2:3;
  const eligible=ps.slice(2,-2).filter(p=>!p.nextElementSibling?.matches('figure,img,figcaption,video,iframe')&&!p.closest('li,table,details'));
  for(let i=1;i<=limit;i++){const idx=Math.floor(i*eligible.length/(limit+1));const e=eligible[idx];if(e)after(e);}
 }else if(/bande[-_]annonces|tier-list|jeux-video|reviews\.html|critique-films|critique-series|\/news\/|\/movies\//.test(path)){
  after(document.querySelector('main'));
 }
 if(!targets.length)return;
 function load(){if(loader)return loader;loader=new Promise((resolve,reject)=>{
  if(window.adsbygoogle&&window.adsbygoogle.loaded){resolve();return;}
  const old=document.querySelector('script[src*="pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"]');
  if(old){resolve();return;}
  const s=document.createElement('script');s.async=true;s.crossOrigin='anonymous';s.src='https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client='+PUB;s.onload=resolve;s.onerror=reject;document.head.append(s);
 });return loader;}
 targets.slice(0,matchMedia('(max-width: 600px)').matches?config.mobileMax:config.desktopMax).forEach((target,i)=>{
  const box=document.createElement('div');box.className='oc-global-ad';box.setAttribute('aria-label','Publicité');
  const label=document.createElement('span');label.className='oc-ad-label';label.textContent='Publicité';box.append(label);
  target.after(box);
  const slot={box};
  current.push(slot);
  const activate=()=>{if(!active()||box.dataset.requested)return;box.dataset.requested='1';
   const ins=document.createElement('ins');ins.className='adsbygoogle';ins.style.display='block';ins.dataset.adClient=PUB;ins.dataset.adSlot=SLOTS[i%SLOTS.length];ins.dataset.adFormat='auto';ins.dataset.fullWidthResponsive='true';box.append(ins);
   const observer=new MutationObserver(()=>{if(ins.dataset.adStatus==='unfilled'){box.hidden=true;observer.disconnect();}else if(ins.dataset.adStatus==='filled'){observer.disconnect();}});observer.observe(ins,{attributes:true,attributeFilter:['data-ad-status']});
   slot.observer=observer;
   load().then(()=>{
    if(active() && box.isConnected)(window.adsbygoogle=window.adsbygoogle||[]).push({});
   }).catch(()=>{box.hidden=true;observer.disconnect();});
  };
  if('IntersectionObserver'in window){const io=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){io.disconnect();activate();}},{rootMargin:'180px'});slot.io=io;io.observe(box);}else activate();
 });
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
