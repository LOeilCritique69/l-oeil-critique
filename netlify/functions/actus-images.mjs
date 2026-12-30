// Ne lit que des sources déjà publiées par la rédaction. Aucune URL passée par le visiteur.
const API='https://script.google.com/macros/s/AKfycbwQe6wGGkeOKyNqnrSPbn4ybjaP9ktf-LkMqTTQYNDPGfGAUx6j0wAH4ELj5eH8AHVoyA/exec';
const hosts=new Set(('variety.com au.variety.com deadline.com hollywoodreporter.com thewrap.com allocine.fr boxofficepro.fr tvline.com tvseriesfinale.com tvinsider.com people.com parade.com the-numbers.com prnewswire.com gundam-official.com fr.gundam-official.com itv.com broadbandtvnews.com jechange.fr independent.co.uk afp.com rci.fm elysee.fr ecranlarge.com premiere.fr lefilmfrancais.com lefigaro.fr lemonde.fr franceinfo.fr francetvinfo.fr leparisien.fr bfmtv.com numerama.com ign.com jeuxvideo.com anime-news-network.com animenewsnetwork.com netflix.com about.netflix.com disney.fr marvel.com warnerbros.fr sonypictures.fr canalplus.com').split(' '));
function source(value){
 try{const u=new URL(value);return u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&hosts.has(u.hostname.replace(/^www\./,''))?u.href:null}catch{return null}
}
function unescapeHtml(s){
 return s.replace(/&(?:amp|quot|apos|#(?:\d{1,7}|x[\da-f]{1,6}));/gi,x=>{
  if(x[1]!=='#')return {amp:'&',quot:'"',apos:"'"}[x.slice(1,-1).toLowerCase()];
  const i=x[2].toLowerCase()==='x'?parseInt(x.slice(3),16):parseInt(x.slice(2),10);
  return i<=0x10ffff?String.fromCodePoint(i):'';
 });
}
function imageURL(raw,base){
 if(typeof raw!=='string'||raw.length>1800||!raw.trim())return '';
 try{
  const u=new URL(unescapeHtml(raw.trim()),base);
  if(u.protocol!=='https:'||u.port||u.username||u.password||!/^([a-z0-9-]+\.)+[a-z]{2,}$/i.test(u.hostname)||/\.(local|internal|localhost|test|invalid|lan|home|arpa)$/.test(u.hostname))return '';
  if(/(?:^|[\/_.-])(?:logo|avatar|favicon|placeholder|default|no[-_]?image|tracking|pixel|spacer)(?:[\/_.-]|$)|\.(?:svg|ico|html?|mp4)$/i.test(u.pathname))return '';
  return u.href;
 }catch{return ''}
}
function findImage(html,base){
 const values=new Map();
 for(const [tag] of html.replace(/<!--[\s\S]*?-->|<script\b[^>]*>[\s\S]*?<\/script>/gi,'').matchAll(/<(?:meta|link)\b[^>]{1,5000}>/gi)){
  const fields={};
  for(const a of tag.matchAll(/\s([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g))fields[a[1].toLowerCase()]=a[2]??a[3]??a[4];
  const key=(fields.property||fields.name||fields.rel||fields.itemprop||'').toLowerCase().trim();
  const url=imageURL(fields.content||fields.href,base);
  if(url&&!values.has(key))values.set(key,url);
 }
 for(const key of ['og:image:secure_url','og:image','og:image:url','twitter:image','twitter:image:src','image_src','image'])if(values.has(key))return values.get(key);
 for(const a of html.matchAll(/<script\b[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)){
  try{
   const obj=JSON.parse(a[1]);
   for(const node of [].concat(obj?.['@graph']||obj)){
    if(!/Article|NewsPosting|BlogPosting/i.test(node?.['@type']))continue;
    for(const entry of [].concat(node.image||[])){
     const url=imageURL(entry?.url||entry?.contentUrl||entry,base);
     if(url)return url;
    }
   }
  }catch{}
 }
 return '';
}
async function inspect(url){
 const signal=AbortSignal.timeout(2400);
 for(let i=0;i<3 && url;i++){
  const r=await fetch(url,{signal,redirect:'manual',headers:{Accept:'text/html','User-Agent':'LOeilCritique/1.0 (+https://l-oeil-critique.netlify.app/)'}});
  if(r.status>=300&&r.status<400&&r.headers.get('location')){
   await r.body?.cancel();url=source(new URL(r.headers.get('location'),url).href);continue;
  }
  if(!r.ok||!r.headers.get('content-type')?.includes('html')){await r.body?.cancel();return ''}
  const reader=r.body.getReader(),decoder=new TextDecoder();
  let head='',size=0;
  try{
   while(size<320000){
    const {value,done}=await reader.read();if(done)break;
    head+=decoder.decode(value.subarray(0,320000-size),{stream:true});size+=value.length;
    if(/<\/head\s*>/i.test(head))break;
   }
  }finally{await reader.cancel().catch(()=>{})}
  return findImage(head.split(/<\/head\s*>/i)[0],url);
 }
 return '';
}
const reply=(data,status=200,ttl=0)=>new Response(JSON.stringify(data),{status,headers:{
 'Content-Type':'application/json; charset=utf-8','Cache-Control':ttl?'public, max-age=120':'no-store',
 'Netlify-CDN-Cache-Control':ttl?'public, s-maxage='+ttl:'no-store','Netlify-Vary':'query=semaine|page','X-Content-Type-Options':'nosniff'
}});
export default async function handler(req){
 const params=new URL(req.url).searchParams;
 const week=params.get('semaine'),page=params.get('page')||'1';
 if(req.method!=='GET'||[...params.keys()].some(k=>!['semaine','page'].includes(k))||!/^\d{4}-\d\d-\d\d$/.test(week)||!/^([1-9]\d?|100)$/.test(page))return reply([],400);
 const d=new Date(week+'T00:00Z');
 if(d.getUTCDay()!==6||d.toISOString().slice(0,10)!==week||d.getTime()>Date.now()+8*86400000||week<'2026-01-01')return reply([],400);
 try{
  const feed=await fetch(API+'?type=actus&semaine='+week+'&page='+page,{signal:AbortSignal.timeout(5000)});
  if(!feed.ok)throw Error();
  const data=await feed.json();
  if(data.type!=='actus'||!Array.isArray(data.items)||data.page!==Number(page))throw Error();
  const queue=data.items.filter(x=>x.semaine===week&&(!x.statut||x.statut==='Publié')).slice(0,12);
  const hits=[],seen=new Map(),until=Date.now()+5400;
  async function worker(){
   while(queue.length&&Date.now()<until){
    const item=queue.shift();
    const urls=[...new Set([item.url,...(item.sources||[]).map(x=>x.url)].map(source).filter(Boolean))].slice(0,3);
    for(const url of urls){
     if(Date.now()>until)break;
     if(!seen.has(url))seen.set(url,inspect(url).catch(()=>''));
     const image=await seen.get(url);
     if(image){hits.push({url:item.url,source:url,image});break}
    }
   }
  }
  await Promise.all(Array.from({length:6},worker));
  return reply(hits,200,hits.length?21600:300);
 }catch{return reply([],502)}
}
