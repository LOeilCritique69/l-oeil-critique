/* Le mercredi ouvre la semaine de cinéma en France. Jamais de date déduite d'une année. */
(function(host){
  'use strict';
  const C = host.OC;
  const labels = new Map([['film','Film'],['serie','Série'],['jeu','Jeu vidéo'],['anime','Animé']]);
  const label = item => labels.get(item.kind) || 'Vidéo';
  const add = (day,n) => new Date(Date.parse(day)+n*86400000).toISOString().slice(0,10);
  const wednesday = day => add(day,-((new Date(day).getUTCDay()+4)%7));
  const short = (day,year) => new Date(day).toLocaleDateString('fr-FR',{
    day:'numeric', month:'short', year:year?'numeric':undefined, timeZone:'UTC'
  });
  function period(day,offset=0){
    const from = add(wednesday(day),7*offset);
    const to = add(from,6);
    return {from,to,range:short(from,from.slice(0,4)!==to.slice(0,4))+' – '+short(to,true)};
  }
  function exact(item){
    const check = item.date_check || {};
    const value = item.release_iso;
    if(item.date_conflict || check.status==='a_confirmer' || !C.iso(value)) return '';
    if([check.fr,check.result?.fr].some(d=>d && d!==value)) return '';
    return value;
  }
  function evidence(item){
    const status = item.date_check?.status;
    if(!exact(item) || !(Number(item.verified_fr)>=3)) return '';
    if(!['tmdb_fr','source_fr','source_fr_et_tmdb'].includes(status)) return '';
    if(status!=='source_fr' && !(item.date_check.fr || item.date_check.result?.fr)) return '';
    const href = C.safe(item.evidence);
    return href.startsWith('https://') ? href : '';
  }
  function inPeriod(item,week){
    return item.kind==='film' && C.norm(item.platform)==='cinema' &&
      item.release_iso>=week.from && item.release_iso<=week.to && !!evidence(item);
  }
  function dateText(item){
    const day = exact(item);
    if(day) return (evidence(item)?'':'Date annoncée · ')+C.stamp(day);
    if(item.date_conflict || item.release_iso) return 'Date à confirmer';
    const raw = String(item.release_label||'').trim();
    return /^(?:[a-zéûôè]+\s+)?20\d\d$/i.test(raw) ? raw+' · à confirmer' : '';
  }
  const api = {label,period,exact,evidence,inPeriod,dateText};
  if(typeof module!=='undefined' && module.exports) module.exports=api;
  else host.Seances=api;
})(globalThis);
