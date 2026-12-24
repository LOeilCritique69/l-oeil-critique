const CORS_HEADERS={"Content-Type":"application/json; charset=utf-8","Access-Control-Allow-Origin":"*","Access-Control-Allow-Methods":"GET, OPTIONS","Access-Control-Allow-Headers":"Content-Type"};
const ALLOWED_PATHS=[/^search\/(?:movie|tv|multi)$/,/^find\/tt\d+$/,/^movie\/\d+$/,/^tv\/\d+$/,/^movie\/\d+\/release_dates$/];
const ALLOWED_PARAMS=new Set(["append_to_response","external_source","include_adult","include_video_language","language","page","query","region","year"]);
function validParam(name,value){if(!ALLOWED_PARAMS.has(name)||value.length>180)return false;if(name==="append_to_response")return value==="videos";if(name==="external_source")return value==="imdb_id";if(name==="include_adult")return value==="true"||value==="false";if(name==="include_video_language")return /^[a-z]{2}(?:,[a-z]{2}|,null)*$/i.test(value);if(name==="language")return /^[a-z]{2}(?:-[A-Z]{2})?$/.test(value);if(name==="page")return /^[1-9]\d{0,2}$/.test(value);if(name==="region")return /^[A-Z]{2}$/.test(value);if(name==="year")return /^\d{4}$/.test(value);return name==="query"&&value.trim().length>0;}
exports.handler=async(event)=>{
 if(event.httpMethod==="OPTIONS")return{statusCode:204,headers:CORS_HEADERS,body:""};
 if(event.httpMethod!=="GET")return{statusCode:405,headers:CORS_HEADERS,body:JSON.stringify({error:"Méthode refusée"})};
 if(process.env.TMDB_COMMERCIAL_LICENSED!=="true")return{statusCode:403,headers:CORS_HEADERS,body:JSON.stringify({error:"TMDB suspendu pour le calendrier jusqu'à obtention de la licence commerciale écrite."})};
 const apiKey=process.env.TMDB_API_KEY;if(!apiKey)return{statusCode:503,headers:CORS_HEADERS,body:JSON.stringify({error:"Service TMDB indisponible"})};
 const params=event.queryStringParameters||{},path=params.path||"";if(!ALLOWED_PATHS.some(rule=>rule.test(path)))return{statusCode:400,headers:CORS_HEADERS,body:JSON.stringify({error:"Requête TMDB refusée"})};
 const upstream=new URLSearchParams({api_key:apiKey});for(const[name,value]of Object.entries(params)){if(name==="path")continue;if(typeof value!=="string"||!validParam(name,value))return{statusCode:400,headers:CORS_HEADERS,body:JSON.stringify({error:"Paramètre TMDB refusé"})};upstream.set(name,value)}
 try{const response=await fetch(`https://api.themoviedb.org/3/${path}?${upstream}`,{headers:{Accept:"application/json"}});return{statusCode:response.status,headers:{...CORS_HEADERS,"Cache-Control":"public, max-age=300"},body:await response.text()}}catch{return{statusCode:502,headers:CORS_HEADERS,body:JSON.stringify({error:"TMDB injoignable"})}}
};
