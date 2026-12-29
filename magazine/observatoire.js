(function(){
'use strict';
const S=window.Suivi,C=window.OC,e=C.esc,$=s=>document.getElementById(s);
const q=$('serieQuery'),service=$('service'),preuve=$('preuve'),out=$('resultats'),params=new URLSearchParams(location.search);
let data=[],state=S.states.includes(params.get('statut'))?params.get('statut'):'',focus=params.get('serie')||'',opened=new Set(),pending=true;
q.value=params.get('q')||'';
preuve.value=params.get('source')==='officiel'?'officiel':params.get('source')==='presse'?'presse':'';
function url(){
 const query=new URLSearchParams();
 for(const [k,v] of Object.entries({q:q.value.trim(),statut:state,plateforme:service.value,source:preuve.value,serie:focus}))if(v)query.set(k,v);
 history.replaceState(null,'',location.pathname+(query.size||query.toString()?'?'+query:''));
}
function card(x){
 const key=S.id(x),title=e(x.titre),txt=x.conflict?'Deux sources de même date divergent. Consultez le détail avant de conclure.':e(x.texte);
 const cal='/l_oeil_critique/pages/calendrier.html?view=agenda&period=TOUS&q='+encodeURIComponent(x.titre);
 const timeline=x.history.map(a=>'<li><time>'+e(C.stamp(a.date))+'</time><div><b>'+S.labels[a.statut]+' · '+(a.officiel?'Annonce officielle':'Selon la presse')+'</b><p>'+e(a.texte)+'</p><a target="_blank" rel="noopener noreferrer" href="'+e(C.safe(a.url))+'">'+e(a.source)+' ↗</a>'+(C.safe(a.article)?' · <a href="'+e(C.safe(a.article))+'">Lire la brève</a>':'')+'</div></li>').join('');
 return '<details class="serie" data-key="'+key+'" '+(opened.has(key)||focus===key?'open':'')+'><summary><span class="titreSerie"><strong>'+title+'</strong><span>'+e(x.plateforme)+'</span></span><span class="badge '+x.statut+'">'+S.labels[x.statut]+'</span><span class="preuve">'+(x.officiel?'Annonce officielle':'Selon la presse')+'<time>'+e(C.stamp(x.date))+'</time></span><span class="expand" aria-hidden="true"></span></summary><div class="chrono">'+(x.conflict?'<p>'+txt+'</p>':'')+'<ol>'+timeline+'</ol><div class="actions"><a href="'+cal+'">Rechercher au calendrier →</a><a href="'+S.address(x)+'">Lien permanent</a><button type="button" data-share="'+key+'">Copier le lien</button></div></div></details>';
}
function draw(){
 const search=C.searchable;
 const all=data.filter(x=>(!service.value||service.value===x.plateforme)&&(!preuve.value||preuve.value===(x.officiel?'officiel':'presse'))&&C.score(q.value,search({title:x.titre,aliases:[x.plateforme,...(x.alias||[])]})));
 const rows=all.filter(x=>(!focus||S.id(x)===focus)&&(!state||x.statut===state));
 const buttons=$('statuts'),selected=document.activeElement?.dataset?.filter;
 buttons.innerHTML=['',...S.states].map(k=>'<button type="button" aria-pressed="'+(k===state)+'" data-filter="'+k+'">'+(S.labelsPL[k]||'Toutes')+' <span>'+all.filter(x=>!k||x.statut===k).length+'</span></button>').join('');
 if(selected!==undefined)Array.from(buttons.children).find(b=>b.dataset.filter===selected)?.focus({preventScroll:true});
 $('nombre').textContent=rows.length+' série'+(rows.length===1?'':'s')+(focus?' · Lien direct':'');
 out.innerHTML=(focus?'<button id="backList">← Toutes les séries</button>':'')+(rows.map(card).join('')||'<p class="vide">'+(pending?'Recherche en cours…':!data.length?'Les sources sont indisponibles.':focus?'Ce lien ne correspond plus à une série suivie.':'Aucune série ne correspond à ces filtres.')+'</p>');
 if($('backList'))$('backList').onclick=reset;
}
function change(){params.delete('plateforme');focus='';opened.clear();url();draw()}
function reset(){q.value=service.value=preuve.value=state='';change()}
$('resetObs').onclick=reset;q.oninput=change;service.onchange=preuve.onchange=change;
$('statuts').onclick=ev=>{const b=ev.target.closest('button');if(b){state=b.dataset.filter;change()}};
out.addEventListener('toggle',event=>{const el=event.target;if(el.isConnected&&el.dataset.key){if(el.open)opened.add(el.dataset.key);else opened.delete(el.dataset.key)}},true);
out.onclick=async ev=>{const key=ev.target.dataset.share;if(!key)return;
 const target=location.origin+'/series/?serie='+encodeURIComponent(key);
 try{await navigator.clipboard.writeText(target);ev.target.textContent='Lien copié'}catch{ev.target.textContent=target}
};
function show(all,offline=false){
 data=S.assemble(all);
 const value=service.value||params.get('plateforme');
 service.length=1;
 for(const p of [...new Set(data.map(x=>x.plateforme))].sort())service.add(new Option(p,p));
 if(value)service.value=value;
 if(service.selectedIndex<0)service.value='';
 $('fresh').textContent=(data.length?'Dernière source du '+C.stamp(data[0].date):'')+(offline?' · Actualisation indisponible':'');
 draw();
}
(async()=>{const initial=await S.base();show(initial);const result=await S.live();pending=false;show(initial.concat(result.data),result.offline)})();
})();
