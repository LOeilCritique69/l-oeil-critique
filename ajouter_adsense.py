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

const forbidden='header,footer,nav,aside,dialog,[role="dialog"],form,iframe,video,.oc-film-player,.hp-player__dialog,.cal-shell,.cal-content,[hidden]';
const safe=e=>e && !e.closest(forbidden) && e.getClientRects().length>0;
function start(){
 if(config.requireConsent && window.ocAdsConsent!==true)return;
 if(document.querySelector('.oc-global-ad,ins.adsbygoogle')) return;
 if(/spideytrack|devine-le-film|mentions|confidentialit|contact|a_propos|assets\/js\/sheets|google[\da-f]+\.html/.test(path))return;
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
 let loader;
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
  const activate=()=>{if(box.dataset.requested)return;box.dataset.requested='1';
   const ins=document.createElement('ins');ins.className='adsbygoogle';ins.style.display='block';ins.dataset.adClient=PUB;ins.dataset.adSlot=SLOTS[i%SLOTS.length];ins.dataset.adFormat='auto';ins.dataset.fullWidthResponsive='true';box.append(ins);
   const observer=new MutationObserver(()=>{if(ins.dataset.adStatus==='unfilled'){box.hidden=true;observer.disconnect();}else if(ins.dataset.adStatus==='filled'){observer.disconnect();}});observer.observe(ins,{attributes:true,attributeFilter:['data-ad-status']});
   load().then(()=>{(window.adsbygoogle=window.adsbygoogle||[]).push({});}).catch(()=>{box.hidden=true;observer.disconnect();});
  };
  if('IntersectionObserver'in window){const io=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){io.disconnect();activate();}},{rootMargin:'180px'});io.observe(box);}else activate();
 });
}
window.addEventListener('oc:ads-consent',start);
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
'''
CSS = '''/* L'Œil Critique — publicités non intrusives */
.oc-global-ad{box-sizing:border-box;display:block;width:100%;max-width:760px;margin:32px auto;padding:10px 0;clear:both;text-align:center;min-height:120px;position:static;overflow:hidden}
.oc-global-ad .oc-ad-label{display:block;font:11px/1.5 system-ui,sans-serif;opacity:.65;letter-spacing:.08em;margin-bottom:8px}
.oc-global-ad ins.adsbygoogle{display:block;width:100%;min-height:90px;max-width:100%}
.oc-global-ad[hidden],.oc-global-ad:has(ins[data-ad-status="unfilled"]){display:none!important}
@media(max-width:600px){.oc-global-ad{margin:24px auto;max-width:100%;min-height:120px}}
@media print{.oc-global-ad{display:none!important}}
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
    if not EXCLUDE.search(rel):
        result=re.sub(r'</head\s*>',lambda m:'\n'+IMPORTS+m.group(),result,count=1,flags=re.I)
    # Stabiliser les espaces autour des imports pour les exécutions suivantes.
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
