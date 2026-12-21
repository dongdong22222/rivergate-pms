"use client";
import type {Batch} from "./normalize";
export type Status = {
 approved:boolean; enabled:boolean; since:string; period:number; next:number; last:number;
 total:number; added:number; review:number; changes:number; err:string; proof:number;
 pages:number; matched:number; deluxe:number; cool:number; busy:boolean; cur:number; pagesNow:number;
};
export type Reply = {state?:Status;note?:string;batch?:Batch;receipt?:string;valid?:boolean};
const ID="pmdgpemppgodkjmknmpebldbabofphpd";
export const production=()=>typeof window!=="undefined"&&window.location.origin==="https://rivergate-pms.vercel.app";
export function bridge(actor:string,cmd:string,extra:Record<string,unknown>={}):Promise<Reply>{
 return new Promise((resolve,reject)=>{
  if(!production())return reject(Error("Mở REM chính thức trên Vercel."));
  const c=(globalThis as any).chrome?.runtime;
  if(!c?.sendMessage)return reject(Error("Chưa thấy tiện ích REM Chrome."));
  const timer=setTimeout(()=>reject(Error("Tiện ích chưa phản hồi; thử lại sau.")),190000);
  try{c.sendMessage(ID,{v:23,cmd,actor,...extra},(r:Reply)=>{
   clearTimeout(timer);
   if(c.lastError||!r)return reject(Error("Chưa kết nối tiện ích REM Chrome."));
   if(r.note==="other")return reject(Error("Tiện ích đang liên kết Admin khác."));
   resolve(r);
  })}catch{clearTimeout(timer);reject(Error("Chưa kết nối tiện ích REM Chrome."))}
 });
}
export const reason:Record<string,string>={
 login:"Đăng nhập Noburi cùng hồ sơ Chrome rồi thử lại.",branch:"Không xác nhận được chi nhánh hoặc mã đơn.",format:"Cấu trúc API khác mẫu.",moved:"Danh sách vừa đổi. Sẽ thử lại.",limit:"Quá giới hạn đọc.",rate:"Nguồn giới hạn lượt đọc; đợi 60 phút.",network:"Chưa đọc được Noburi.",rem:"Kiểm tra đăng nhập và kết nối REM.",stale:"Lịch vừa thay đổi; sẽ thử lại.",wait:"Chờ ít nhất một phút giữa hai lượt đọc.",busy:"Đang có lượt đọc khác.",clock:"Kiểm tra giờ trên máy.",test:"Chạy Kiểm tra Noburi trong tiện ích trước.",stopped:"Đã dừng lượt đọc."
};
