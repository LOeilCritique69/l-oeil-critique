#!/usr/bin/env python3
"""L'Œil Critique — placements AdSense contrôlés. Python 3.9+, sans dépendance."""
import argparse
import hashlib
import html
import fnmatch
import json
import re
import shutil
from pathlib import Path
from datetime import datetime

ROOT = Path(__file__).resolve().parent
BASE = '/l_oeil_critique/'
JS = r'''(() => {
'use strict';
const PUB='ca-pub-4853981456641483', SLOTS=['6792970480','5399997766'];
const path=decodeURIComponent(location.pathname).toLowerCase();
const config=__CONFIG__;
if(config.disabled || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) || new URLSearchParams(location.search).has('noads'))return;
const glob=(p)=>new RegExp('^'+p.split('*').map(x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('.*')+'$','i');
if(config.exclusions.some(p=>glob(p).test(path)))return;
if(/spideytrack|devine-le-film|mentions|confidentialit|contact|a_propos|assets\/js\/sheets|google[\da-f]+\.html/.test(path))return;

// Seule la CMP peut autoriser les annonces. Un retrait invalide aussi les
// callbacks déjà en attente, même si le visiteur accepte de nouveau ensuite.
let session=null;
let boxes=[];
function restore(slot){
 slot.io?.disconnect();
 slot.observer?.disconnect();
 slot.ins?.remove();
 slot.box.dataset.mode='local';
}
let loader;
let channel;
function revoke(){
 const previous=session;
 session=null;
 window.ocAdsConsent=false;
 if(!previous)return;
 for(const slot of previous)restore(slot);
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
 // Google Advertising Products (755). Exiger la finalité 1 et les bases
 // des annonces de base. Google lit le signal TCF pour la personnalisation.
 // https://support.google.com/adsense/answer/9804260
 const google=755;
 return data?.cmpStatus==='loaded' && data.gdprApplies===true &&
  ['tcloaded','useractioncomplete'].includes(data.eventStatus) &&
  typeof data.tcString==='string' && data.tcString.trim().length>0 &&
  data.vendor?.consents?.[google]===true &&
  data.purpose?.consents?.[1]===true &&
  [2,7,9,10].every(id=>data.purpose?.consents?.[id]===true ||
   (data.vendor?.legitimateInterests?.[google]===true && data.purpose?.legitimateInterests?.[id]===true));
}
function init(){
 boxes=placeBoxes();
 // Les cadres locaux ne font aucune requête publicitaire.
 if(!config.requireConsent){setConsent(true);return;}
 revoke();
 // Les autres onglets peuvent bloquer les annonces, jamais donner leur accord.
 try{
  channel=new BroadcastChannel('oc-ads-consent');
  channel.onmessage=event=>{if(event.data==='revoke')setConsent(false,false);};
 }catch{/* Stockage isolé ou navigateur sans BroadcastChannel. */}
 const fc=window.googlefc=window.googlefc||{};
 fc.callbackQueue=fc.callbackQueue||[];
 function showChoices(){
  if(document.getElementById('oc-ad-choices'))return;
  const button=document.createElement('button');
  button.id='oc-ad-choices';
  button.type='button';
  button.textContent='Préférences publicitaires';
  button.addEventListener('click',()=>{
   setConsent(false,true);
   if(typeof window.googlefc?.showRevocationMessage==='function'){
    window.googlefc.showRevocationMessage();
   }else{
    button.textContent='Google indisponible. Réessayer les préférences publicitaires';
   }
  });
  // Le lecteur vidéo a lui aussi un footer, invisible quand il est fermé.
  (document.querySelector('footer .footer-col:last-child')||document.querySelector('body > footer')||document.body).append(button);
 }
 let listening=false;
 function listen(){
  if(typeof window.googlefc?.showRevocationMessage==='function')showChoices();
  if(listening||typeof window.__tcfapi!=='function')return;
  listening=true;
  try{
   window.__tcfapi('addEventListener',2,(data,ok)=>{
    // L'événement TCF peut être le premier signal exploitable, notamment
    // si l'API de retrait est installée après CONSENT_API_READY.
    if(ok===true && data?.gdprApplies===true)showChoices();
    setConsent(ok===true && googleConsent(data),Boolean(session)||data?.eventStatus==='useractioncomplete');
   });
  }catch{listening=false;revoke();}
 }
 fc.callbackQueue.push({CONSENT_API_READY:listen});
 fc.callbackQueue.push({CONSENT_DATA_READY:listen});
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
function placeBoxes(){
 if(document.querySelector('.oc-global-ad,ins.adsbygoogle'))return [];
 const route=path.replace(/\/$/,'').replace(/\.html$/,'');
 const main=document.querySelector('main');
 const targets=[];
 const after=e=>{if(!safe(e)||!e.parentElement||e.parentElement.closest(forbidden)||targets.includes(e))return;
 const y=e.getBoundingClientRect().bottom+scrollY;
 if(targets.some(t=>Math.abs(t.getBoundingClientRect().bottom+scrollY-y)<config.minSpacing))return;
 targets.push(e);};
 if(!route||route==='/index'){
  after(document.querySelector('.hp-hero')||document.querySelector('[aria-labelledby="hp-title-une"]'));
  // Le bloc des sorties est dans la barre latérale, exclue des annonces.
  after(main);
 }else if(/\/(calendrier|calendar)$/.test(route)){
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
  // Pour une critique courte, garder la publicité hors du texte.
  if(!targets.length)after(document.querySelector('.article-content')||main||document.querySelector('.container'));
 }else{
  // Les listes très longues (dont les bandes-annonces) ont un premier
  // emplacement visible avant la grille. Ne jamais couper une carte.
  after(document.querySelector('.ba-head,.list-page-header,.arc-head,.hero-section,.hub-nav,.films-header'));
  after(main);
 }
 const limit=matchMedia('(max-width: 600px)').matches?config.mobileMax:config.desktopMax;
 const promos=[
  ['/l_oeil_critique/bande-annonces.html','Les bandes-annonces'],
  ['/l_oeil_critique/pages/tier-lists.html','Les classements cinéma'],
  ['/l_oeil_critique/pages/critique-films.html','Les critiques de films'],
  ['/l_oeil_critique/pages/calendrier.html','Le calendrier des sorties']
 ].filter(([href])=>href.slice(0,-5)!==route);
 return targets.slice(0,limit).map((target,i)=>{
  const box=document.createElement('div');
  box.className='oc-global-ad';
  box.setAttribute('aria-label','Publicité');
  box.dataset.mode='local';
  const label=document.createElement('span');
  label.className='oc-ad-label';
  label.textContent='Publicité';
  box.append(label);
  // Autopromotion sans traceur lorsque Google ne peut pas servir d'annonce.
  const promo=document.createElement('a');
  promo.className='oc-ad-local';
  const [href,title]=promos[i%promos.length];
  promo.href=href;
  promo.textContent='L’Œil Critique · '+title;
  box.append(promo);
  target.after(box);
  return box;
 });
}

function start(current){
 const active=()=>session===current && window.ocAdsConsent===true;
 function load(){if(loader)return loader;loader=new Promise((resolve,reject)=>{
  if(window.adsbygoogle&&window.adsbygoogle.loaded){resolve();return;}
  const old=document.querySelector('script[src*="pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"]');
  if(old){resolve();return;}
  const s=document.createElement('script');s.async=true;s.crossOrigin='anonymous';s.src='https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client='+PUB;s.onload=resolve;s.onerror=()=>{loader=null;s.remove();reject();};document.head.append(s);
 });return loader;}
 boxes.forEach((box,i)=>{
  const slot={box};
  current.push(slot);
  const activate=()=>{
   if(!active()||slot.ins||!box.isConnected)return;
   const ins=slot.ins=document.createElement('ins');
   ins.className='adsbygoogle';
   ins.style.display='block';
   ins.dataset.adClient=PUB;
   ins.dataset.adSlot=SLOTS[i%SLOTS.length];
   ins.dataset.adFormat='auto';
   ins.dataset.fullWidthResponsive='true';
   box.dataset.mode='google';
   box.append(ins);
   slot.observer=new MutationObserver(()=>{
    if(!active())return;
    if(ins.dataset.adStatus==='unfilled')restore(slot);
    else if(ins.dataset.adStatus==='filled')slot.observer.disconnect();
   });
   slot.observer.observe(ins,{attributes:true,attributeFilter:['data-ad-status']});
   load().then(()=>{
    if(active() && box.isConnected && ins.isConnected)(window.adsbygoogle=window.adsbygoogle||[]).push({});
   }).catch(()=>{if(active())restore(slot);});
  };
  if('IntersectionObserver'in window){const io=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){io.disconnect();activate();}},{rootMargin:'180px'});slot.io=io;io.observe(box);}else activate();
 });
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
'''
CSS = '''/* L'Œil Critique — publicités non intrusives */
.oc-global-ad {
  box-sizing: border-box;
  display: block;
  width: min(754px, 100% - 24px);
  margin: 24px auto;
  padding: 10px 12px 12px;
  border: 1px solid var(--line-on-ink, rgba(242, 237, 226, .18));
  border-radius: 12px;
  background: var(--ink-2, #16181f);
  text-align: center;
  flex: none;
  clear: both;
  position: static;
}
.oc-global-ad .oc-ad-label {
  display: block;
  color: #b8bac5;
  font: 500 10px/14px var(--font-mono, monospace);
  letter-spacing: .14em;
  text-transform: uppercase;
}
.oc-global-ad .oc-ad-local {
  display: inline-block;
  padding: 8px 0 2px;
  font: 500 14px/1.5 system-ui, sans-serif;
  color: #e6c381;
  text-underline-offset: .22em;
}
.oc-global-ad[data-mode="google"] { min-height: 134px; }
.oc-global-ad[data-mode="google"] .oc-ad-label { margin-bottom: 8px; }
.oc-global-ad[data-mode="google"] .oc-ad-local,
.oc-global-ad[hidden] { display: none !important; }
.oc-global-ad ins.adsbygoogle{display:block;width:100%;min-height:90px;max-width:100%}
@media(max-width:600px){.oc-global-ad{margin:18px auto;padding-inline:6px}}
#oc-ad-choices{display:block;max-width:100%;margin:0;padding:.5rem 0;background:none;color:inherit;font:inherit;font-size:.9rem;text-align:left;text-decoration:underline;text-underline-offset:.2em;border:0;cursor:pointer}
#oc-ad-choices:focus-visible{outline:2px solid currentColor;outline-offset:3px}
@media print{.oc-global-ad,#oc-ad-choices{display:none!important}}
'''
IMPORTS = f'<link rel="stylesheet" href="{BASE}css/ads.css">\n<script defer src="{BASE}assets/js/ads.js"></script>\n'
SCRIPT = re.compile(r'<script\b[^>]*\bsrc\s*=\s*[\"\'][^\"\']*(?:/ads\.js|pagead2\.googlesyndication\.com/pagead/js/adsbygoogle\.js)[^\"\']*[\"\'][^>]*>\s*</script\s*>',re.I)
STYLE = re.compile(r'<link\b[^>]*\bhref\s*=\s*[\"\'][^\"\']*/ads\.css(?:\?[^\"\']*)?[\"\'][^>]*>',re.I)
PUSH = re.compile(r'<script\b[^>]*>\s*\(\s*(?:window\.)?adsbygoogle\s*=\s*(?:window\.)?adsbygoogle\s*\|\|\s*\[\s*\]\s*\)\.push\(\s*\{\s*\}\s*\)\s*;?\s*</script\s*>',re.I)
INS = re.compile(r'<ins\b(?=[^>]*\bclass\s*=\s*[\"\'][^\"\']*\badsbygoogle\b)[^>]*>\s*</ins\s*>',re.I)
EXCLUDE = re.compile(r'spideytrack|devine-le-film|mentions|confidentialit|contact|a_propos|assets/js/sheets|google[\da-f]+\.html',re.I)

def transform(source, rel):
    if not re.search(r'</head\s*>',source,re.I) or not re.search(r'<body\b',source,re.I): return source,'fragment ignoré'
    # Ne pas modifier les templates HTML présents dans les scripts inline.
    parts=re.split(r'(<script\b[^>]*>.*?</script\s*>)',source,flags=re.I|re.S)
    for i,part in enumerate(parts):
        if i%2: parts[i]='' if SCRIPT.fullmatch(part) or PUSH.fullmatch(part) else part
        else: parts[i]=INS.sub('',STYLE.sub('',part))
    result=''.join(parts)
    # Conserver les imports déjà corrects à leur place dans le head, même
    # quand le générateur SEO a ajouté des métadonnées après eux.
    if not EXCLUDE.search(rel):
        head = re.split(r'</head\s*>', source, maxsplit=1, flags=re.I)[0]
        if head.count(IMPORTS) == 1 and result == source.replace(IMPORTS, '\n\n', 1):
            result = source
        else:
            result=re.sub(r'</head\s*>',lambda m:'\n'+IMPORTS+m.group(),result,count=1,flags=re.I)
            result=re.sub(r'\n{2,}(?=<link rel="stylesheet" href="/l_oeil_critique/css/ads.css">)', '\n',result)
    warning=''
    if re.search(r'adsbygoogle|oc-global-ad',result.replace(IMPORTS,''),re.I): warning='ancien code publicitaire à vérifier manuellement'
    return result,warning

DEFAULT = {"disabled": False, "requireConsent": True, "minSpacing": 700, "mobileMax": 1, "desktopMax": 3, "thresholds": [300,800,1500], "exclusions": []}

def digest(data): return hashlib.sha256(data).hexdigest()

def restore(root, backup):
    manifest=json.loads((backup/'manifest.json').read_text(encoding='utf-8'))
    for item in manifest:
        f=(root/item['file']).resolve()
        if not f.is_relative_to(root): raise ValueError('Chemin interdit')
        if not f.exists() or digest(f.read_bytes())!=item['after']: raise ValueError('Fichier modifié depuis : '+item['file'])
    for item in manifest:
        f=root/item['file']
        if item['existed']: shutil.copy2(backup/item['file'],f)
        else: f.unlink()
    print('Restauration terminée.')

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--apply',action='store_true',help='appliquer après sauvegarde');p.add_argument('--root',type=Path,default=ROOT);p.add_argument('--restore',type=Path);p.add_argument('--check',action='store_true');p.add_argument('--report',type=Path);args=p.parse_args();root=args.root.resolve()
    if not (root/'l_oeil_critique').is_dir() or not (root/'index.html').is_file():p.error('placer le script à la racine du dépôt ou utiliser --root')
    if args.restore: restore(root,args.restore.resolve());return
    configfile=root/'ads-config.json'
    config=DEFAULT.copy()
    if configfile.exists(): config.update(json.loads(configfile.read_text(encoding='utf-8')))
    if not (0<=config['mobileMax']<=config['desktopMax']<=3 and config['minSpacing']>=400 and len(config['thresholds'])==3 and sorted(config['thresholds'])==config['thresholds']):p.error('Configuration publicitaire invalide')
    changes={};report=[]
    if not configfile.exists():changes[configfile]=json.dumps(config,ensure_ascii=False,indent=2)+'\n' 
    for f in [root/'index.html',*sorted((root/'l_oeil_critique').rglob('*.html'))]:
        if f.is_symlink():continue
        rel=f.relative_to(root).as_posix()
        if 'assets/js/sheets/' in rel.lower():continue
        try: old=f.read_bytes().decode('utf-8');new,note=transform(old,rel)
        except UnicodeError:report.append({'file':rel,'note':'encodage non UTF-8 : ignoré'});continue
        if new!=old:changes[f]=new
        report.append({'file':rel,'changed':new!=old,'note':note})
    for rel,content in [('l_oeil_critique/assets/js/ads.js',JS.replace('__CONFIG__',json.dumps(config,ensure_ascii=True))),('l_oeil_critique/css/ads.css',CSS)]:
        f=root/rel
        if not f.exists() or f.read_text(encoding='utf-8')!=content:changes[f]=content
    print(f'{len(report)} pages examinées ; {len(changes)} fichiers à modifier.')
    for item in report:
        if item.get('note'):print(item['file'],':',item['note'])
    if args.report: args.report.write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
    if args.check: raise SystemExit(1 if changes or any('ancien code' in x.get('note','') for x in report) else 0)
    if not args.apply:print('Simulation uniquement. Relancer avec --apply pour modifier.');return
    backup=root.parent/(root.name+'_ads_backup_'+datetime.now().strftime('%Y%m%d_%H%M%S_%f'));backup.mkdir()
    manifest=[{'file':f.relative_to(root).as_posix(),'existed':f.exists(),'after':digest(content.encode('utf-8'))} for f,content in changes.items()]
    (backup/'manifest.json').write_text(json.dumps(manifest,indent=2),encoding='utf-8')
    for f in changes:
        if f.exists(): dest=backup/f.relative_to(root);dest.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(f,dest)
    (backup/'rapport.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
    for f,content in changes.items():f.parent.mkdir(parents=True,exist_ok=True);f.write_bytes(content.encode('utf-8'))
    print('Sauvegarde et rapport :',backup)
if __name__=='__main__':main()
