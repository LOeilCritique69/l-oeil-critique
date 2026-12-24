// Netlify Functions (Node 18+) · POST JSON de même origine -> Apps Script.
// Copier vers le dossier Functions déjà configuré dans le dépôt Netlify.
// Aucun secret ni URL privée en dur : variables de serveur uniquement.
const MAX_BODY_BYTES = 7000;
const kinds = new Set(["date", "missing", "other"]);
const json = (statusCode, result, headers={}) => ({
  statusCode,
  headers: {"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store", ...headers},
  body: JSON.stringify(result)
});
const fail = (status, code, message, headers) => json(status,{ok:false,code,message},headers);
const text = v => typeof v==="string"?v.trim():"";
function reportData(r) {
  if (!r||typeof r!=="object"||Array.isArray(r)) return null;
  const limits={kind:12,title:240,suggestion:1000,sourceUrl:1500,id:180,key:1000,category:100,platform:120};
  const out={};
  for (const [k,max] of Object.entries(limits)) {
    if (r[k]!==undefined&&typeof r[k]!=="string") return null;
    out[k]=text(r[k]);
    if (out[k].length>max) return null;
  }
  if (!kinds.has(out.kind)||!out.title||out.suggestion.length<5||
      (out.kind==="date"&&!out.id&&!out.key)) return null;
  if (out.sourceUrl) {
    try {
      const u=new URL(out.sourceUrl);
      if (!["http:","https:"].includes(u.protocol)||!u.hostname||u.username||u.password) return null;
    } catch {return null;}
  }
  return out;
}
function allowedOrigin(event) {
  const origin=event.headers?.origin||event.headers?.Origin;
  if (!origin) return true;
  const host=event.headers?.["x-forwarded-host"]||event.headers?.host;
  const scheme=event.headers?.["x-forwarded-proto"]||"https";
  let current;
  try {current=host?new URL(scheme+"://"+host).origin:"";}catch{current="";}
  const configured=[process.env.URL,process.env.DEPLOY_PRIME_URL,process.env.DEPLOY_URL,
    ...(process.env.CALENDAR_ALLOWED_ORIGINS||"").split(",").map(s=>s.trim())].filter(Boolean);
  const allowed=new Set([current,...configured.map(s=>{try{return new URL(s).origin;}catch{return "";}})]);
  return allowed.has(origin);
}
export const handler = async (event) => {
  if (event.httpMethod!=="POST") return fail(405,"METHOD_NOT_ALLOWED","Méthode non autorisée.",{"Allow":"POST"});
  if (!allowedOrigin(event)) return fail(403,"FORBIDDEN","Origine non autorisée.");
  if (!/^application\/json(?:\s*;|$)/i.test(event.headers?.["content-type"]||event.headers?.["Content-Type"]||""))
    return fail(415,"BAD_CONTENT_TYPE","JSON attendu.");
  let raw,data;
  try {
    raw=event.isBase64Encoded?Buffer.from(event.body||"","base64").toString("utf8"):(event.body||"");
    if (Buffer.byteLength(raw,"utf8")>MAX_BODY_BYTES) return fail(413,"TOO_LARGE","Signalement trop long.");
    data=JSON.parse(raw);
  } catch {return fail(400,"BAD_JSON","Signalement invalide.");}
  if (!data||typeof data!=="object"||Array.isArray(data)) return fail(400,"INVALID_REPORT","Signalement invalide.");
  if (data.honeypot) return json(200,{ok:true,message:"Signalement reçu."});
  const report=reportData(data.report||data);
  if (!report) return fail(400,"INVALID_REPORT","Complète le titre et le détail du signalement.");
  const endpoint=process.env.CALENDAR_GAS_URL,secret=process.env.CALENDAR_REPORT_SECRET;
  if (!endpoint||!secret||secret.length<32) return fail(503,"UNCONFIGURED","Les signalements sont temporairement indisponibles.");
  let target;
  try {
    target=new URL(endpoint);
    if (target.protocol!=="https:"||target.hostname!=="script.google.com"||!/^\/macros\/s\/[a-zA-Z0-9_-]+\/exec\/?$/.test(target.pathname)||target.username||target.password||target.search||target.hash) throw new Error();
  } catch {return fail(503,"UNCONFIGURED","Les signalements sont temporairement indisponibles.");}
  try {
    const response=await fetch(target,{
      method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({action:"calendarReport",secret,report,honeypot:""}),
      redirect:"follow",signal:AbortSignal.timeout(8500)
    });
    if (!response.ok) return fail(502,"UPSTREAM","Le service ne répond pas pour le moment.");
    const result=await response.json();
    if (result?.ok===true) return json(200,{ok:true,message:"Merci ! Ton signalement sera vérifié avant toute modification."});
    if (["RATE_LIMIT","QUEUE_FULL","BUSY"].includes(result?.code)) {
      return fail(429,result.code,"La file de modération est occupée. Réessaie plus tard.",{"Retry-After":"60"});
    }
    if (result?.code==="INVALID_REPORT") return fail(400,"INVALID_REPORT","Signalement invalide.");
    if (result?.code==="UNAUTHORIZED") return fail(503,"UNCONFIGURED","Les signalements sont temporairement indisponibles.");
    return fail(502,"UPSTREAM","Impossible d’enregistrer ce signalement pour le moment.");
  } catch {return fail(502,"UPSTREAM","Impossible de joindre le calendrier pour le moment.");}
};
