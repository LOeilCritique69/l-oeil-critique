let cachedToken=null;
let tokenExpires=0;
const ORIGIN="https://l-oeil-critique.netlify.app";
const headers={"Content-Type":"application/json; charset=utf-8","Access-Control-Allow-Origin":ORIGIN,"Access-Control-Allow-Methods":"GET, OPTIONS","Access-Control-Allow-Headers":"Content-Type","Vary":"Origin"};
async function getToken(){
  if(cachedToken&&Date.now()<tokenExpires)return cachedToken;
  const id=process.env.IGDB_CLIENT_ID,secret=process.env.IGDB_CLIENT_SECRET;
  if(!id||!secret)throw new Error("Identifiants IGDB absents");
  const r=await fetch("https://id.twitch.tv/oauth2/token?"+new URLSearchParams({client_id:id,client_secret:secret,grant_type:"client_credentials"}),{method:"POST"});
  if(!r.ok)throw new Error("Authentification Twitch HTTP "+r.status);
  const d=await r.json();cachedToken=d.access_token;tokenExpires=Date.now()+Math.max(60,(d.expires_in||3600)-120)*1000;return cachedToken;
}
export const handler=async(event)=>{
  if(event.httpMethod==="OPTIONS")return{statusCode:204,headers,body:""};
  if(event.httpMethod!=="GET")return{statusCode:405,headers,body:JSON.stringify({error:"Méthode refusée"})};
  if(process.env.IGDB_COMMERCIAL_PARTNER_APPROVED!=="true")return{statusCode:403,headers,body:JSON.stringify({error:"IGDB désactivé jusqu'à acceptation au programme partenaire commercial."})};
  const q=(event.queryStringParameters?.q||"").trim(),year=event.queryStringParameters?.y||"";
  if(!q||q.length>120||/[\r\n]/.test(q)||(year&&!/^\d{4}$/.test(year)))return{statusCode:400,headers,body:JSON.stringify({error:"Recherche invalide"})};
  try{
    const id=process.env.IGDB_CLIENT_ID,token=await getToken();
    const safe=q.replace(/[;"\\]/g," ").replace(/\s+/g," ").trim().slice(0,120);
    const query=`search "${safe}"; fields name,summary,total_rating,first_release_date,cover.image_id,videos.video_id,videos.name,url; limit 10;`;
    const r=await fetch("https://api.igdb.com/v4/games",{method:"POST",headers:{"Client-ID":id,Authorization:"Bearer "+token,"Content-Type":"text/plain"},body:query});
    if(!r.ok)return{statusCode:r.status,headers,body:JSON.stringify({error:"IGDB HTTP "+r.status})};
    const rows=await r.json();const target=q.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]/g,"");
    const hit=(rows||[]).map((g,i)=>{const n=String(g.name||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]/g,"");const y=g.first_release_date?new Date(g.first_release_date*1000).getUTCFullYear():0;const nameScore=n===target?10:(n.includes(target)||target.includes(n)?4:0);const yearScore=year&&y?(y===+year?3:(Math.abs(y-(+year))<=1?1:0)):0;return{g,i,score:nameScore+yearScore}}).sort((a,b)=>b.score-a.score||a.i-b.i)[0]?.g;
    if(!hit)return{statusCode:200,headers,body:JSON.stringify({name:""})};
    const video=(hit.videos||[]).find(v=>/trailer/i.test(v.name||""))||(hit.videos||[])[0];
    const poster=hit.cover?.image_id?`https://images.igdb.com/igdb/image/upload/t_cover_big/${hit.cover.image_id}.jpg`:"";
    return{statusCode:200,headers:{...headers,"Cache-Control":"public, max-age=21600"},body:JSON.stringify({name:hit.name,poster,score:hit.total_rating?Math.round(hit.total_rating)/10:null,summary:hit.summary||"",trailer:video?.video_id?`https://www.youtube.com/watch?v=${video.video_id}`:"",url:hit.url||"https://www.igdb.com/"})};
  }catch(e){return{statusCode:502,headers,body:JSON.stringify({error:e.message||"IGDB indisponible"})};}
};
