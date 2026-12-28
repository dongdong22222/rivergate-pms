// Notification-only service worker: never intercept fetch or cache PMS data.
self.addEventListener("install",event=>event.waitUntil(self.skipWaiting()));
self.addEventListener("activate",event=>event.waitUntil(self.clients.claim()));
self.addEventListener("push",event=>{
 let data={};try{data=event.data?.json()||{}}catch{}
 event.waitUntil(self.registration.showNotification(String(data.title||"REM").slice(0,120),{
  body:String(data.body||"Mở REM để xem thông báo.").slice(0,240),
  icon:"/rem/app192.png",badge:"/rem/app192.png",tag:String(data.tag||"rem").slice(0,100),
  data:{url:"/team"}
 }).catch(()=>self.registration.showNotification("REM",{body:"Có cập nhật mới. Mở REM để xem.",data:{url:"/team"}})));
});
self.addEventListener("notificationclick",event=>{
 event.notification.close();
 event.waitUntil((async()=>{
  const list=await self.clients.matchAll({type:"window",includeUncontrolled:true});
  const client=list.find(c=>new URL(c.url).origin===self.location.origin&&new URL(c.url).pathname==="/team");
  if(client)return client.focus();
  return self.clients.openWindow("/team");
 })());
});
