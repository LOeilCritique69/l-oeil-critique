import { connectLambda, getStore } from "@netlify/blobs";
import webpush from "web-push";
const json=(statusCode,body)=>({statusCode,headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
export const handler=async(event)=>{
  if(event.httpMethod!=="POST")return json(405,{error:"Méthode refusée"});
  const expected=process.env.PUSH_ADMIN_TOKEN||"";const auth=event.headers?.authorization||event.headers?.Authorization||"";
  if(!expected||auth!==`Bearer ${expected}`)return json(401,{error:"Non autorisé"});
  const {VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT}=process.env;
  if(!VAPID_PUBLIC_KEY||!VAPID_PRIVATE_KEY||!VAPID_SUBJECT)return json(503,{error:"VAPID non configuré"});
  let payload;try{payload=JSON.parse(event.body||"{}")}catch{return json(400,{error:"JSON invalide"})}
  const kind=String(payload.kind||"news");
  console.log("[push-send] Démarrage", { kind, at: new Date().toISOString() });
  const message={title:String(payload.title||"L'Œil Critique"),body:String(payload.body||"Une information du calendrier a été mise à jour."),url:String(payload.url||"/pages/calendrier.html"),tag:String(payload.tag||`loeil-${kind}-${Date.now()}`),kind};
  if(message.title.length>90||message.body.length>220||message.url.length>500)return json(400,{error:"Message trop long"});
  webpush.setVapidDetails(VAPID_SUBJECT,VAPID_PUBLIC_KEY,VAPID_PRIVATE_KEY);
  connectLambda(event);const store=getStore("loeil-critique-push", { region: "eu-central-1" });const {blobs}=await store.list({prefix:"sub-"});let sent=0,skipped=0,removed=0,errors=0;
  console.log("[push-send] Abonnements trouvés", { count: (blobs || []).length });
  for(const blob of (blobs||[])){
    try{
      const record=await store.get(blob.key,{type:"json"});if(!record?.subscription){await store.delete(blob.key);removed++;continue}
      const updated=Date.parse(record.updatedAt||"");
      if(!updated||Date.now()-updated>180*86400000){await store.delete(blob.key);removed++;continue}
      const prefs=record.prefs||{};
      if(kind==="news"&&prefs.news===false){skipped++;continue}
      if(kind==="dates"&&prefs.dates===false){skipped++;continue}
      if(kind==="favorites"){
        if(prefs.favorites===false||!payload.favoriteKey||!(prefs.favoriteKeys||[]).includes(payload.favoriteKey)){skipped++;continue}
      }
      if(payload.category&&Array.isArray(prefs.categories)&&prefs.categories.length&&!prefs.categories.includes(payload.category)){skipped++;continue}
      try{await webpush.sendNotification(record.subscription,JSON.stringify(message),{TTL:60*60*24});sent++}
      catch(e){if(e.statusCode===404||e.statusCode===410){await store.delete(blob.key);removed++;console.warn("[push-send] Abonnement expiré supprimé", { statusCode: e.statusCode });}else{errors++;console.error("[push-send] Échec web-push", { name: e.name, statusCode: e.statusCode, code: e.code });}}
    }catch(e){errors++;console.error("[push-send] Échec de lecture/traitement d’un abonnement", { name: e.name, statusCode: e.statusCode, code: e.code });}
  }
  console.log("[push-send] Bilan", { sent, skipped, removed, errors });
  return json(200,{ok:true,sent,skipped,removed,errors});
};
