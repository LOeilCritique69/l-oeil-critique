const CACHE_NAME="loeil-calendar-shell-v1";
self.addEventListener("install",event=>{self.skipWaiting()});
self.addEventListener("activate",event=>{event.waitUntil(self.clients.claim())});
self.addEventListener("push",event=>{
  let data={};try{data=event.data?event.data.json():{}}catch(e){data={body:event.data?.text?.()||"Une information du calendrier a changé."}}
  const title=String(data.title||"L'Œil Critique").slice(0,90);
  const options={body:String(data.body||"Une information du calendrier a été mise à jour.").slice(0,220),tag:String(data.tag||"loeil-calendar"),renotify:false,icon:"/assets/img/logo_chef_doeuvre_processed_copy.jpg",badge:"/assets/img/logo_chef_doeuvre_processed_copy.jpg",data:{url:data.url||"/pages/calendrier.html"}};
  event.waitUntil(self.registration.showNotification(title,options));
});
self.addEventListener("notificationclick",event=>{
  event.notification.close();
  const target=new URL(event.notification.data?.url||"/pages/calendrier.html",self.location.origin);
  if(target.origin!==self.location.origin)return;
  event.waitUntil(self.clients.matchAll({type:"window",includeUncontrolled:true}).then(list=>{
    for(const client of list){if(new URL(client.url).origin===self.location.origin){client.navigate(target.href);return client.focus()}}
    return self.clients.openWindow(target.href);
  }));
});
