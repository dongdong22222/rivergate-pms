"use client";
import {useEffect,useState} from "react";
import {db} from "../../Access";
import "./push.css";
type Reply={configured?:boolean;publicKey?:string|null;active?:boolean;ok?:boolean;status?:string;error?:string};
async function api(p:object):Promise<Reply>{
 const token=(await db().auth.getSession()).data.session?.access_token;
 if(!token)throw Error("Phiên đăng nhập đã hết hạn.");
 const r=await fetch("/api/rem-push",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify(p),signal:AbortSignal.timeout(15000)});
 const v=await r.json();if(!r.ok)throw Error(v.error||"Chưa kết nối được.");return v;
}
function supported(){return typeof window!=="undefined"&&window.isSecureContext&&"serviceWorker" in navigator&&"PushManager" in window&&"Notification" in window;}
function keyBytes(s:string):Uint8Array<ArrayBuffer>{
 const raw=atob(s.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(s.length/4)*4,"="));
 return Uint8Array.from(raw,c=>c.charCodeAt(0));
}
export async function stopPushOnLogout(){
 if(!supported())return;
 try{
  const reg=await navigator.serviceWorker.getRegistration("/team");
  if(!reg||!reg.active?.scriptURL.endsWith("/rem-push-sw.js"))return;
  const sub=await reg.pushManager.getSubscription();
  if(sub){try{await api({op:"disable",endpoint:sub.endpoint})}catch{} await sub.unsubscribe()}
 }catch{/* Logout remains available if the device is offline. Disable all from settings if needed. */}
}
export default function PushSettings(){
 const [registration,R]=useState<ServiceWorkerRegistration|null>(null),[publicKey,K]=useState(""),[permission,P]=useState<NotificationPermission|"unsupported">("unsupported");
 const [active,A]=useState(false),[busy,B]=useState(true),[message,M]=useState(""),[ready,Ready]=useState(false);
 async function check(){
  M("");B(true);Ready(false);
  try{
   if(!supported()){P("unsupported");M("Trên iPhone: mở REM trong Safari, Thêm vào MH chính, sau đó mở biểu tượng REM.");return}
   P(Notification.permission);
   const config=await api({op:"config"});
   if(!config.configured||!config.publicKey){M("Máy chủ chưa cấu hình Web Push.");return}
   K(config.publicKey);
   const reg=await navigator.serviceWorker.register("/rem-push-sw.js",{scope:"/team"});
   const current=await navigator.serviceWorker.ready;
   if(current.scope!==reg.scope||current.active?.scriptURL!==new URL("/rem-push-sw.js",location.origin).href)throw Error("Service worker chưa sẵn sàng. Tải lại REM.");
   R(current);
   const sub=await current.pushManager.getSubscription();
   A(!!sub&&(await api({op:"status",endpoint:sub.endpoint})).active===true);
   Ready(true);
  }catch(e){M(e instanceof Error?e.message:"Kiểm tra kết nối.")}finally{B(false)}
 }
 useEffect(()=>{void check()},[]);
 async function enable(){
  if(!registration||!publicKey||busy)return;
  B(true);M("");
  try{
   // Permission is requested directly from the user's tap, before any network await.
   const permission=await Notification.requestPermission();P(permission);
   if(permission!=="granted"){M("Bạn chưa cho phép thông báo. Kiểm tra Cài đặt thông báo điện thoại.");return}
   let sub=await registration.pushManager.getSubscription();
   const expected=keyBytes(publicKey);
   if(sub){
    const prev=sub.options.applicationServerKey;
    if(!prev||new Uint8Array(prev).length!==expected.length||new Uint8Array(prev).some((x,i)=>x!==expected[i])){
     await api({op:"disable",endpoint:sub.endpoint});await sub.unsubscribe();sub=null;
    }
   }
   if(!sub)sub=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:expected});
   await api({op:"register",subscription:sub.toJSON()});
   A(true);M("Đã bật. Bấm Gửi thử rồi kiểm tra điện thoại.");
  }catch(e){M(e instanceof Error?e.message:"Chưa bật được thông báo.")}finally{B(false)}
 }
 async function act(op:"disable"|"test"|"disableAll"){
  if(!registration||busy)return;
  if(op==="disableAll"&&!confirm("Tắt thông báo REM trên tất cả thiết bị của tài khoản này?"))return;
  B(true);M("");
  try{
   const sub=await registration.pushManager.getSubscription();
   if(op==="disableAll"){
    await api({op});if(sub)await sub.unsubscribe();A(false);M("Đã tắt tất cả thiết bị.");return;
   }
   if(!sub)throw Error("Chưa bật thiết bị này.");
   const reply=await api({op,endpoint:sub.endpoint});
   if(op==="disable"){await sub.unsubscribe();A(false);M("Đã tắt thông báo trên thiết bị.")}
   else if(reply.status==="sent")M("Nhà cung cấp push đã nhận yêu cầu. Kiểm tra thông báo thực tế trên điện thoại.");
   else {if(reply.status==="expired")A(false);M("Gửi thử chưa thành công: "+String(reply.status||"không rõ")+".")}
  }catch(e){M(e instanceof Error?e.message:"Chưa hoàn thành.")}finally{B(false)}
 }
 return <section className="remPush48">
  <div className="remPushHead"><div><h2>Thông báo điện thoại</h2><p>Nhận thông báo trực tiếp từ REM. Telegram tiếp tục chạy độc lập.</p></div><span data-on={active}>{active?"Đang bật":"Chưa bật"}</span></div>
  <div className="remPushCard"><h3>Thiết bị này</h3>
   <div className="remPushStatus"><span>Quyền thông báo</span><strong>{permission==="granted"?"Đã cho phép":permission==="denied"?"Đã chặn":permission==="default"?"Chưa cấp":"Không khả dụng"}</strong></div>
   <div className="remPushActions">
    <button type="button" className="go" disabled={busy||!ready||active} onClick={()=>void enable()}>Bật thông báo</button>
    <button type="button" disabled={busy||!active||!ready} onClick={()=>void act("test")}>Gửi thử</button>
    <button type="button" disabled={busy||!active} onClick={()=>void act("disable")}>Tắt thiết bị</button>
    <button type="button" disabled={busy} onClick={()=>void check()}>Kiểm tra lại</button>
    <button type="button" disabled={busy||!ready} onClick={()=>void act("disableAll")}>Tắt tất cả thiết bị</button>
   </div>
   <p role="status">{busy?"Đang kiểm tra…":message}</p>
   <p>Chỉ tài khoản Admin. Thông báo màn hình khóa không chứa tên khách, giá tiền hay mã đặt phòng. Mở REM để xem chi tiết.</p>
  </div>
  <div className="remPushCard"><h3>iPhone / iPad</h3><ol><li>Mở REM bằng Safari và chọn Chia sẻ.</li><li>Chọn Thêm vào màn hình chính; mở REM từ biểu tượng mới.</li><li>Đăng nhập Admin, vào Thông báo điện thoại, bấm Bật thông báo.</li></ol><p>Cần iOS/iPadOS 16.4 trở lên. Có thể bị chặn bởi chế độ Tập trung hoặc hệ điều hành.</p></div>
  <div className="remPushCard"><h3>Sự kiện nhận được</h3><ul><li>Thay đổi booking và công suất PMS</li><li>AI đề xuất và xác minh giá Noburi</li><li>Lỗi, mất tín hiệu và phục hồi</li><li>Báo cáo định kỳ</li></ul><p>Không chạy thêm AI. Hệ thống gửi từng đợt từ nhật ký hiện có.</p></div>
 </section>
}
