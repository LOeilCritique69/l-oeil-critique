(function(){
'use strict';
const keys=['loeil_calendrier_favs_v1','oc3-mes-fiches','loeil_calendar_followed_groups_v1','loeil_watchlist_v1'];
const by=id=>document.getElementById(id);
const read=()=>keys.map((k,i)=>JSON.parse(localStorage.getItem(k))??(i===0?[...readFavs()]:i===1?[]:{}));
const text=(s,n)=>typeof s==='string'&&s.length<=n&&!/[<>\x00]/.test(s);
function checked(a){
 if(!Array.isArray(a)||a.length!==4)throw Error();
 return a.map((v,i)=>{
  if(i<2){
   if(!Array.isArray(v)||v.length>8000||v.some(x=>!text(x,500)||(i===1&&!/^[a-z0-9-]+$/.test(x))))throw Error();
   return v;
  }
  if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).length>(i===2?100:8000))throw Error();
  const out=Object.create(null);
  for(const [k,x] of Object.entries(v)){
   if(!text(k,500)||Object.prototype.hasOwnProperty.call(Object.prototype,k))throw Error();
   if(i===2){if(!/^(kw|tag):/.test(k)||!text(x,100))throw Error();out[k]=x;continue}
   if(!x||!['decouvrir','attente','vu','abandonne'].includes(x.status)||typeof x.note!=='string'||x.note.length>5000)throw Error();
   out[k]={status:x.status,note:x.note,remind:x.remind===true,remindedFor:text(x.remindedFor,300)?x.remindedFor:'',updatedAt:Number(x.updatedAt)||0};
  }
  return out;
 });
}
by('export3').onclick=()=>{
 try{
  const blob=new Blob([JSON.stringify({format:'loeil-suivi-1',values:checked(read())},null,2)],{type:'application/json'});
  const a=document.createElement('a');a.download='suivi-oeil-critique.json';a.href=URL.createObjectURL(blob);a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
 }catch{alert('Export impossible. Vérifie le stockage de ce navigateur.')}
};
by('import3').onclick=()=>by('data3').click();
by('data3').onchange=async ev=>{
 const file=ev.target.files[0];ev.target.value='';if(!file)return;
 try{
  if(file.size>5000000)throw Error();
  const data=JSON.parse(await file.text());if(data.format!=='loeil-suivi-1')throw Error();
  const previous=keys.map(k=>localStorage.getItem(k)),old=checked(read()),next=checked(data.values);
  const merged=checked(old.map((v,i)=>i<2?[...new Set(v.concat(next[i]))]:{...v,...next[i]}));
  if(!confirm('Fusionner les favoris, groupes et notes ? En cas de conflit, la sauvegarde importée sera prioritaire.'))return;
  try{keys.forEach((k,i)=>localStorage.setItem(k,JSON.stringify(merged[i])))}
  catch(error){keys.forEach((k,i)=>previous[i]===null?localStorage.removeItem(k):localStorage.setItem(k,previous[i]));throw error}
  location.reload();
 }catch{alert('Impossible d’importer cette sauvegarde. Vérifie son format, sa taille et l’espace disponible.')}
};
})();
