import { getStore } from "@netlify/blobs";
export default async () => {
  const store=getStore({name:"loeil-critique-push",region:"eu-central-1"});
  const {blobs}=await store.list({prefix:"sub-"});
  const cutoff=Date.now()-180*86400000;
  let removed=0;
  for(const blob of (blobs||[])){
    const record=await store.get(blob.key,{type:"json"});
    const updated=Date.parse(record?.updatedAt||"");
    if(!record?.subscription||!updated||updated<cutoff){await store.delete(blob.key);removed++;}
  }
  return new Response(JSON.stringify({ok:true,removed}),{headers:{"Content-Type":"application/json"}});
};
export const config={schedule:"@monthly"};
