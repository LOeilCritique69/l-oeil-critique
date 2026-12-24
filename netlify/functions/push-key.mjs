const ORIGINS=new Set(["https://www.l-oeil-critique.com","https://l-oeil-critique.com","https://l-oeil-critique.netlify.app"]);
export const handler=async(event)=>{
  const origin=event.headers?.origin||"";const headers={"Content-Type":"application/json","Access-Control-Allow-Origin":ORIGINS.has(origin)?origin:"https://www.l-oeil-critique.com","Access-Control-Allow-Methods":"GET, OPTIONS","Access-Control-Allow-Headers":"Content-Type","Vary":"Origin"};
  if(event.httpMethod==="OPTIONS")return{statusCode:204,headers,body:""};
  if(event.httpMethod!=="GET")return{statusCode:405,headers,body:JSON.stringify({error:"Méthode refusée"})};
  const publicKey=process.env.VAPID_PUBLIC_KEY;
  if(!publicKey)return{statusCode:503,headers,body:JSON.stringify({error:"Notifications non configurées"})};
  return{statusCode:200,headers,body:JSON.stringify({publicKey})};
};
