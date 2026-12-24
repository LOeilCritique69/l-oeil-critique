import { connectLambda, getStore } from "@netlify/blobs";
import { createHash } from "node:crypto";
const ORIGINS=new Set(["https://www.l-oeil-critique.com","https://l-oeil-critique.com","https://l-oeil-critique.netlify.app"]);
const json=(statusCode,headers,body)=>({statusCode,headers,body:JSON.stringify(body)});
export const handler=async(event)=>{
  const origin=event.headers?.origin||"";const headers={"Content-Type":"application/json","Access-Control-Allow-Origin":ORIGINS.has(origin)?origin:"https://www.l-oeil-critique.com","Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"Content-Type","Vary":"Origin"};
  if(event.httpMethod==="OPTIONS")return{statusCode:204,headers,body:""};
  if(event.httpMethod!=="POST")return json(405,headers,{error:"Méthode refusée"});
  if(origin&&!ORIGINS.has(origin))return json(403,headers,{error:"Origine refusée"});
  try{
    const body=JSON.parse(event.body||"{}");const action=body.action||"subscribe";const subscription=body.subscription;
    if(!subscription||typeof subscription.endpoint!=="string"||!subscription.endpoint.startsWith("https://")||subscription.endpoint.length>2500)return json(400,headers,{error:"Abonnement invalide"});
    const key="sub-"+createHash("sha256").update(subscription.endpoint).digest("hex");connectLambda(event);const store=getStore("loeil-critique-push", { region: "eu-central-1" });
    if(action==="unsubscribe"){await store.delete(key);return json(200,headers,{ok:true,removed:true});}
    const prefs=body.prefs||{};
    const clean={
      news:prefs.news!==false,dates:prefs.dates!==false,favorites:prefs.favorites!==false,
      categories:Array.isArray(prefs.categories)?prefs.categories.filter(x=>["🎬 Films","📺 Séries","🍿 Animés","🎮 Jeux","🎪 Événements","📦 Autre","🎵 Music"].includes(x)).slice(0,8):[],
      favoriteKeys:Array.isArray(prefs.favoriteKeys)?[...new Set(prefs.favoriteKeys.filter(x=>typeof x==="string"&&x.length>0&&x.length<140).map(x=>createHash("sha256").update(x).digest("hex")))].slice(0,300):[]
    };
    await store.set(key,JSON.stringify({subscription,prefs:clean,updatedAt:new Date().toISOString()}));
    return json(200,headers,{ok:true});
  }catch(e){return json(400,headers,{error:e.message||"Requête invalide"});}
};
